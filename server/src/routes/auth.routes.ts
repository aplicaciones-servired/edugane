import { Router } from 'express';
import { z } from 'zod';
import { type AuthenticatedRequest, createAuthMiddleware } from '../middleware/auth.js';
import { isHttpsRequest, loginRateLimiter } from '../middleware/security.js';
import type { LmsRepository } from '../repositories/lmsRepository.js';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  revokeToken,
  signToken,
  toPublicUser,
  verifyPasswordTimingSafe
} from '../utils/auth.js';

const loginSchema = z.object({
  cedula: z.string().min(4, 'Ingresa tu número de cédula.').max(40),
  password: z.string().min(4, 'La contraseña debe tener al menos 4 caracteres.').max(100)
});

export function createAuthRouter(repo: LmsRepository): Router {
  const router = Router();
  const { optionalAuth, requireAuth } = createAuthMiddleware(repo);

  router.post('/login', loginRateLimiter, async (req, res, next) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Datos de acceso inválidos.',
          issues: parsed.error.issues
        });
        return;
      }

      const user = await repo.findUserByCedula(parsed.data.cedula);
      const valid = verifyPasswordTimingSafe(parsed.data.password, user?.passwordHash);
      if (!user || !valid) {
        res.status(401).json({ error: 'Cédula o contraseña incorrectos.' });
        return;
      }

      const token = signToken(user);
      res.setHeader('Set-Cookie', buildSessionCookie(token, isHttpsRequest(req)));
      res.json({
        user: toPublicUser(user)
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/logout', optionalAuth, (req: AuthenticatedRequest, res) => {
    if (req.authTokenPayload) {
      revokeToken(req.authTokenPayload.jti, req.authTokenPayload.exp);
    }
    res.setHeader('Set-Cookie', buildClearSessionCookie(isHttpsRequest(req)));
    res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  return router;
}
