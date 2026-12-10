import type { NextFunction, Request, Response } from 'express';
import type { LmsRepository } from '../repositories/lmsRepository.js';
import type { PublicUser, UserRole } from '../types/lms.js';
import {
  type AuthTokenPayload,
  parseCookies,
  SESSION_COOKIE_NAME,
  toPublicUser,
  verifyToken
} from '../utils/auth.js';

export interface AuthenticatedRequest extends Request {
  authUser?: PublicUser;
  authTokenPayload?: AuthTokenPayload;
}

export function createAuthMiddleware(repo: LmsRepository) {
  const extractSession = async (
    req: AuthenticatedRequest
  ): Promise<{ user: PublicUser; payload: AuthTokenPayload } | undefined> => {
    const cookies = parseCookies(req.headers.cookie);
    let token = cookies[SESSION_COOKIE_NAME];

    if (!token) {
      const authHeader = req.headers.authorization;
      if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
        token = authHeader.slice('Bearer '.length).trim();
      }
    }

    if (!token) return undefined;
    const payload = verifyToken(token);
    if (!payload) return undefined;

    const user = await repo.findUserById(payload.sub);
    if (!user) return undefined;

    return { user: toPublicUser(user), payload };
  };

  const optionalAuth = async (
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const session = await extractSession(req);
      if (session) {
        req.authUser = session.user;
        req.authTokenPayload = session.payload;
      }
      next();
    } catch (error) {
      next(error);
    }
  };

  const requireAuth = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.authUser) {
        const session = await extractSession(req);
        if (session) {
          req.authUser = session.user;
          req.authTokenPayload = session.payload;
        }
      }
      if (!req.authUser) {
        res.status(401).json({ error: 'Debes iniciar sesión para continuar.' });
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  };

  const requireRole = (...roles: UserRole[]) => {
    return async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        if (!req.authUser) {
          const session = await extractSession(req);
          if (session) {
            req.authUser = session.user;
            req.authTokenPayload = session.payload;
          }
        }
        if (!req.authUser) {
          res.status(401).json({ error: 'Debes iniciar sesión para continuar.' });
          return;
        }
        if (!roles.includes(req.authUser.role)) {
          res.status(403).json({
            error: 'No tienes permisos suficientes para realizar esta acción.'
          });
          return;
        }
        next();
      } catch (error) {
        next(error);
      }
    };
  };

  return { optionalAuth, requireAuth, requireRole };
}
