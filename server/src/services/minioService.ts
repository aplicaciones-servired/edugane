import { createHash, createHmac, randomUUID } from 'node:crypto';
import { slugify } from '../utils/auth.js';

export interface MinioConfig {
  endpoint: string;
  port: number;
  accessKey: string;
  secretKey: string;
  bucket: string;
  useSsl: boolean;
  prefix: string;
  maxUploadBytes: number;
  protocol: 'http' | 'https';
  hostHeader: string;
  baseUrl: string;
}

export interface MinioHealthResult {
  ok: boolean;
  endpoint: string;
  port: number;
  bucket: string;
  statusCode: number | null;
  message: string;
}

export interface MinioUploadResult {
  url: string;
  key: string;
  bucket: string;
  sizeBytes: number;
  contentType: string;
}

const S3_REGION = 'us-east-1';
const S3_SERVICE = 's3';

export function getMinioConfig(): MinioConfig {
  const endpoint = (process.env.MINIO_ENDPOINT || '10.98.98.116').trim();
  const port = Number(process.env.MINIO_PORT || '9000');
  const accessKey = (process.env.MINIO_ACCESS_KEY || '').trim();
  const secretKey = (process.env.MINIO_SECRET_KEY || '').trim();
  const bucket = (process.env.MINIO_BUCKET || 'edugane').trim();
  const useSsl = (process.env.MINIO_USE_SSL || 'false').toLowerCase() === 'true';
  const rawPrefix = (process.env.MINIO_VIDEO_PREFIX || 'videos').trim();
  const prefix = rawPrefix.replace(/^\/+|\/+$/g, '');
  const maxMb = Number(process.env.MAX_VIDEO_UPLOAD_MB || '250');

  const protocol: 'http' | 'https' = useSsl ? 'https' : 'http';
  const isDefaultPort = (protocol === 'http' && port === 80) || (protocol === 'https' && port === 443);
  const hostHeader = isDefaultPort ? endpoint : `${endpoint}:${port}`;
  const baseUrl = `${protocol}://${hostHeader}`;

  return {
    endpoint,
    port,
    accessKey,
    secretKey,
    bucket,
    useSsl,
    prefix,
    maxUploadBytes: Math.max(1, maxMb) * 1024 * 1024,
    protocol,
    hostHeader,
    baseUrl
  };
}

function encodeRfc3986(str: string): string {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

export function encodeS3Path(path: string): string {
  const clean = path.replace(/^\/+/, '');
  if (!clean) return '/';
  return `/${clean.split('/').map(encodeRfc3986).join('/')}`;
}

function sha256Hex(payload: Uint8Array | Buffer | string): string {
  return createHash('sha256').update(payload).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest();
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8)
  };
}

interface SignedS3RequestOptions {
  method: 'HEAD' | 'GET' | 'PUT' | 'DELETE';
  objectPath: string;
  body?: Uint8Array | Buffer;
  extraHeaders?: Record<string, string>;
  timeoutMs?: number;
}

async function sendSignedS3Request(options: SignedS3RequestOptions): Promise<Response> {
  const cfg = getMinioConfig();
  if (!cfg.accessKey || !cfg.secretKey) {
    throw new Error('Faltan credenciales MINIO_ACCESS_KEY / MINIO_SECRET_KEY en el servidor.');
  }

  const canonicalUri = encodeS3Path(options.objectPath);
  const url = `${cfg.baseUrl}${canonicalUri}`;
  const { amzDate, dateStamp } = formatAmzDate(new Date());
  const payloadHash = options.body ? sha256Hex(options.body) : sha256Hex('');

  const headerMap: Record<string, string> = {
    host: cfg.hostHeader,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate
  };

  if (options.extraHeaders) {
    for (const [k, v] of Object.entries(options.extraHeaders)) {
      if (v !== undefined && v !== '') {
        headerMap[k.toLowerCase()] = v.trim();
      }
    }
  }

  const sortedKeys = Object.keys(headerMap).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headerMap[k]}\n`).join('');
  const signedHeaders = sortedKeys.join(';');

  const canonicalRequest = [
    options.method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash
  ].join('\n');

  const credentialScope = `${dateStamp}/${S3_REGION}/${S3_SERVICE}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest)
  ].join('\n');

  const kDate = hmacSha256(`AWS4${cfg.secretKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, S3_REGION);
  const kService = hmacSha256(kRegion, S3_SERVICE);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const fetchHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(headerMap)) {
    if (k !== 'host') {
      fetchHeaders[k] = v;
    }
  }
  fetchHeaders.authorization = authorization;

  const controller = options.timeoutMs ? new AbortController() : undefined;
  const timer =
    controller && options.timeoutMs
      ? setTimeout(() => controller.abort(), options.timeoutMs)
      : undefined;

  try {
    return await fetch(url, {
      method: options.method,
      headers: fetchHeaders,
      body: options.body ? Buffer.from(options.body) : undefined,
      signal: controller?.signal
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function extractMinioKeyFromUrl(videoUrl: string): string | null {
  try {
    const cfg = getMinioConfig();
    const parsed = new URL(videoUrl);
    const parsedPort = parsed.port
      ? Number(parsed.port)
      : parsed.protocol === 'https:'
        ? 443
        : 80;

    if (parsed.hostname !== cfg.endpoint || parsedPort !== cfg.port) {
      return null;
    }

    const expectedPrefix = `/${cfg.bucket}/`;
    if (!parsed.pathname.startsWith(expectedPrefix)) {
      return null;
    }

    const encodedKey = parsed.pathname.slice(expectedPrefix.length);
    if (!encodedKey) return null;
    return encodedKey.split('/').map(decodeURIComponent).join('/');
  } catch {
    return null;
  }
}

export async function checkMinioHealth(): Promise<MinioHealthResult> {
  const cfg = getMinioConfig();
  try {
    const response = await sendSignedS3Request({
      method: 'HEAD',
      objectPath: cfg.bucket,
      timeoutMs: 3000
    });
    const ok = response.status >= 200 && response.status < 300;
    return {
      ok,
      endpoint: cfg.endpoint,
      port: cfg.port,
      bucket: cfg.bucket,
      statusCode: response.status,
      message: ok
        ? `MinIO conectado (${cfg.endpoint}:${cfg.port}/${cfg.bucket})`
        : response.status === 404
          ? `MinIO conectado, el bucket "${cfg.bucket}" se creará al subir el primer video.`
          : `MinIO respondió HTTP ${response.status}`
    };
  } catch (error) {
    return {
      ok: false,
      endpoint: cfg.endpoint,
      port: cfg.port,
      bucket: cfg.bucket,
      statusCode: null,
      message: `No se pudo conectar con MinIO en ${cfg.endpoint}:${cfg.port}: ${
        error instanceof Error ? error.message : String(error)
      }`
    };
  }
}

export async function ensureBucketExists(): Promise<void> {
  const cfg = getMinioConfig();
  const head = await sendSignedS3Request({
    method: 'HEAD',
    objectPath: cfg.bucket,
    timeoutMs: 5000
  });

  if (head.ok) return;

  if (head.status === 404) {
    const createRes = await sendSignedS3Request({
      method: 'PUT',
      objectPath: cfg.bucket,
      timeoutMs: 5000
    });
    if (!createRes.ok && createRes.status !== 409) {
      const errText = await createRes.text().catch(() => '');
      throw new Error(
        `No se pudo crear el bucket "${cfg.bucket}" en MinIO (HTTP ${createRes.status}): ${errText}`
      );
    }
    return;
  }

  if (head.status === 403) {
    throw new Error(`Acceso denegado al bucket "${cfg.bucket}" en MinIO (HTTP 403).`);
  }

  throw new Error(`Error al verificar bucket "${cfg.bucket}" en MinIO (HTTP ${head.status}).`);
}

function pickExtension(originalFilename: string, contentType: string): string {
  const match = originalFilename.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
  if (match) return match[1];
  if (contentType.includes('webm')) return 'webm';
  if (contentType.includes('quicktime')) return 'mov';
  if (contentType.includes('ogg')) return 'ogg';
  return 'mp4';
}

export async function uploadVideoToMinio(params: {
  buffer: Buffer;
  originalFilename: string;
  contentType: string;
}): Promise<MinioUploadResult> {
  const cfg = getMinioConfig();
  await ensureBucketExists();

  const ext = pickExtension(params.originalFilename, params.contentType);
  const baseName = params.originalFilename.replace(/\.[^.]+$/, '');
  const safeBase = slugify(baseName) || 'video';
  const fileName = `${Date.now()}-${randomUUID().slice(0, 6)}-${safeBase}.${ext}`;
  const key = cfg.prefix ? `${cfg.prefix}/${fileName}` : fileName;

  const response = await sendSignedS3Request({
    method: 'PUT',
    objectPath: `${cfg.bucket}/${key}`,
    body: params.buffer,
    extraHeaders: {
      'content-type': params.contentType
    }
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`MinIO rechazó la subida (HTTP ${response.status}): ${detail}`);
  }

  const url = `${cfg.baseUrl}${encodeS3Path(`${cfg.bucket}/${key}`)}`;

  return {
    url,
    key,
    bucket: cfg.bucket,
    sizeBytes: params.buffer.byteLength,
    contentType: params.contentType
  };
}

export async function fetchMinioObject(key: string, rangeHeader?: string): Promise<Response> {
  const cfg = getMinioConfig();
  const extraHeaders: Record<string, string> = {};
  if (rangeHeader) {
    extraHeaders.range = rangeHeader;
  }

  return sendSignedS3Request({
    method: 'GET',
    objectPath: `${cfg.bucket}/${key}`,
    extraHeaders
  });
}

export async function deleteMinioObject(key: string): Promise<boolean> {
  const cfg = getMinioConfig();
  const res = await sendSignedS3Request({
    method: 'DELETE',
    objectPath: `${cfg.bucket}/${key}`,
    timeoutMs: 5000
  });
  return res.ok || res.status === 204 || res.status === 404;
}
