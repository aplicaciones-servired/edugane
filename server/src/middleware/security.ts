import type { NextFunction, Request, RequestHandler, Response } from 'express';

interface RateBucket {
  count: number;
  resetAt: number;
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function isHttpsRequest(req: Request): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') {
    return proto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

export function securityHeaders(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  if (req.path.startsWith('/api/auth') || req.path.startsWith('/api/admin')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
  }
  next();
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message: string;
  keyGenerator?: (req: Request) => string;
}): RequestHandler {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (buckets.size > 5000) {
      for (const [k, b] of buckets.entries()) {
        if (b.resetAt <= now) buckets.delete(k);
      }
    }

    const key = options.keyGenerator ? options.keyGenerator(req) : getClientIp(req);
    const current = buckets.get(key);

    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (current.count >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({ error: options.message });
      return;
    }

    current.count += 1;
    next();
  };
}

export const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message: 'Demasiados intentos de inicio de sesión. Espera unos minutos e intenta de nuevo.',
  keyGenerator: (req) => {
    const body = req.body as { cedula?: unknown } | undefined;
    const cedula = typeof body?.cedula === 'string' ? body.cedula.replace(/[\s.-]+/g, '') : '';
    return `${getClientIp(req)}:${cedula}`;
  }
});

export const apiRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 300,
  message: 'Demasiadas solicitudes. Intenta nuevamente en un momento.'
});

export const uploadRateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  maxRequests: 25,
  message: 'Se alcanzó el límite temporal de subida de videos. Intenta más tarde.'
});

export function createCsrfOriginGuard(allowedOriginsRaw: string): RequestHandler {
  const allowedOrigins = allowedOriginsRaw
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return (req: Request, res: Response, next: NextFunction) => {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      next();
      return;
    }

    const originHeader =
      typeof req.headers.origin === 'string' ? req.headers.origin.trim().replace(/\/+$/, '') : '';
    if (!originHeader) {
      next();
      return;
    }

    if (allowedOrigins.includes('*') || allowedOrigins.includes(originHeader)) {
      next();
      return;
    }

    // Permite mismo origen cuando Nginx hace proxy reverso
    const hostHeader = typeof req.headers.host === 'string' ? req.headers.host.trim() : '';
    if (hostHeader) {
      try {
        const parsedOrigin = new URL(originHeader);
        if (parsedOrigin.host === hostHeader) {
          next();
          return;
        }
      } catch {
        // Origen malformado -> rechazar abajo
      }
    }

    res.status(403).json({ error: 'Origen no autorizado para esta operación.' });
  };
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
