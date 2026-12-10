import { Router, type Request, type Response } from 'express';
import { createAuthMiddleware } from '../middleware/auth.js';
import { uploadRateLimiter } from '../middleware/security.js';
import type { LmsRepository } from '../repositories/lmsRepository.js';
import {
  checkMinioHealth,
  extractMinioKeyFromUrl,
  fetchMinioObject,
  getMinioConfig,
  uploadVideoToMinio
} from '../services/minioService.js';

const ALLOWED_VIDEO_EXTENSIONS = /\.(mp4|webm|mov|m4v|ogg|mkv)$/i;

function isValidVideoUpload(filename: string, contentType: string): boolean {
  if (contentType.toLowerCase().startsWith('video/')) return true;
  if (ALLOWED_VIDEO_EXTENSIONS.test(filename)) return true;
  return false;
}

export function createMediaRouter(repo: LmsRepository): Router {
  const router = Router();
  const { requireAuth, requireRole } = createAuthMiddleware(repo);

  router.get('/status', requireRole('instructor', 'admin'), async (_req: Request, res: Response) => {
    const status = await checkMinioHealth();
    res.json(status);
  });

  router.post(
    '/videos/upload',
    requireRole('instructor', 'admin'),
    uploadRateLimiter,
    async (req: Request, res: Response, next) => {
      try {
        const cfg = getMinioConfig();
        const rawHeaderName =
          typeof req.headers['x-file-name'] === 'string'
            ? req.headers['x-file-name']
            : typeof req.query.filename === 'string'
              ? req.query.filename
              : 'video.mp4';

        let originalFilename = 'video.mp4';
        try {
          originalFilename = decodeURIComponent(rawHeaderName).trim() || 'video.mp4';
        } catch {
          originalFilename = rawHeaderName.trim() || 'video.mp4';
        }

        const rawContentType =
          typeof req.headers['content-type'] === 'string'
            ? req.headers['content-type'].split(';')[0].trim()
            : 'video/mp4';

        const contentType = rawContentType || 'video/mp4';
        if (!isValidVideoUpload(originalFilename, contentType)) {
          res.status(400).json({
            error: 'Solo se permiten archivos de video (MP4, WebM, MOV, OGG o MKV).'
          });
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;

        for await (const chunk of req) {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          totalBytes += buf.byteLength;
          if (totalBytes > cfg.maxUploadBytes) {
            const maxMb = Math.round(cfg.maxUploadBytes / (1024 * 1024));
            res.status(413).json({
              error: `El video supera el tamaño máximo permitido (${maxMb} MB).`
            });
            return;
          }
          chunks.push(buf);
        }

        if (totalBytes === 0) {
          res.status(400).json({ error: 'No se recibió ningún contenido de video.' });
          return;
        }

        const buffer = Buffer.concat(chunks, totalBytes);
        const uploaded = await uploadVideoToMinio({
          buffer,
          originalFilename,
          contentType: contentType === 'application/octet-stream' ? 'video/mp4' : contentType
        });

        res.status(201).json(uploaded);
      } catch (error) {
        next(error);
      }
    }
  );

  router.get('/stream', requireAuth, async (req: Request, res: Response, next) => {
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      const rawKey = typeof req.query.key === 'string' ? req.query.key.trim() : '';

      let objectKey: string | null = null;
      if (rawUrl) {
        objectKey = extractMinioKeyFromUrl(rawUrl);
      } else if (rawKey) {
        const clean = rawKey.replace(/^\/+/, '');
        objectKey = clean && !clean.includes('..') ? clean : null;
      }

      if (!objectKey) {
        res.status(400).json({
          error: 'La URL del video no pertenece al bucket de MinIO configurado.'
        });
        return;
      }

      const rangeHeader =
        typeof req.headers.range === 'string' ? req.headers.range : undefined;

      const upstream = await fetchMinioObject(objectKey, rangeHeader);
      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status).json({
          error: `No se pudo obtener el video desde MinIO (HTTP ${upstream.status}).`
        });
        return;
      }

      const headersToForward: Record<string, string | number> = {
        'Content-Type': upstream.headers.get('content-type') || 'video/mp4',
        'Accept-Ranges': upstream.headers.get('accept-ranges') || 'bytes'
      };

      const contentLength = upstream.headers.get('content-length');
      if (contentLength) {
        headersToForward['Content-Length'] = contentLength;
      }

      const contentRange = upstream.headers.get('content-range');
      if (contentRange) {
        headersToForward['Content-Range'] = contentRange;
      }

      const cacheControl = upstream.headers.get('cache-control');
      if (cacheControl) {
        headersToForward['Cache-Control'] = cacheControl;
      }

      res.writeHead(upstream.status, headersToForward);

      if (!upstream.body) {
        res.end();
        return;
      }

      const reader = upstream.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          res.write(value);
        }
      }
      res.end();
    } catch (error) {
      if (!res.headersSent) {
        next(error);
      } else {
        res.end();
      }
    }
  });

  return router;
}
