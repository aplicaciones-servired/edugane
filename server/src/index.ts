import './config/env.js';
import express, { type NextFunction, type Request, type Response } from 'express';
import { initializeStorage } from './config/database.js';
import {
  apiRateLimiter,
  createCsrfOriginGuard,
  securityHeaders
} from './middleware/security.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createCoursesRouter } from './routes/courses.routes.js';
import { createDashboardRouter } from './routes/dashboard.routes.js';
import { createMediaRouter } from './routes/media.routes.js';
import { isDefaultJwtSecret } from './utils/auth.js';

async function bootstrap(): Promise<void> {
  const port = Number(process.env.PORT || '4000');
  const clientOrigin =
    process.env.CLIENT_ORIGIN || 'http://localhost:4321,https://edugane.serviredgane.cloud';
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd && isDefaultJwtSecret()) {
    console.warn(
      '[EduGane Security] ADVERTENCIA: Estás usando JWT_SECRET por defecto en producción. Configura una clave aleatoria segura.'
    );
  }

  const { repo, storageMode, storageLabel } = await initializeStorage();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const allowedOrigins = clientOrigin
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  app.use(securityHeaders);

  app.use((req: Request, res: Response, next: NextFunction) => {
    const requestOrigin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    const normalizedOrigin = requestOrigin?.trim().replace(/\/+$/, '');
    if (
      requestOrigin &&
      normalizedOrigin &&
      (allowedOrigins.includes('*') || allowedOrigins.includes(normalizedOrigin))
    ) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    } else if (!requestOrigin && allowedOrigins[0] && allowedOrigins[0] !== '*') {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigins[0]);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type,Authorization,X-File-Name,Range'
    );
    res.setHeader(
      'Access-Control-Expose-Headers',
      'Content-Range,Accept-Ranges,Content-Length'
    );
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.use(createCsrfOriginGuard(clientOrigin));
  app.use(apiRateLimiter);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'edugane-server',
      storageMode,
      storageLabel,
      timestamp: new Date().toISOString()
    });
  });

  app.use('/api/auth', createAuthRouter(repo));
  app.use('/api/media', createMediaRouter(repo));
  app.use('/api', createCoursesRouter(repo));
  app.use('/api', createDashboardRouter(repo, storageLabel));

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'Ruta de API no encontrada.' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[EduGane Error]', err);
    if (isProd) {
      res.status(500).json({ error: 'Error interno del servidor.' });
      return;
    }
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Error interno del servidor.'
    });
  });

  app.listen(port, () => {
    console.log(`[EduGane API] Servidor activo en http://localhost:${port}`);
    console.log(`[EduGane API] Almacenamiento: ${storageLabel}`);
  });
}

bootstrap().catch((error) => {
  console.error('[EduGane Fatal]', error);
  process.exit(1);
});
