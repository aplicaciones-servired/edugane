import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import type { PublicUser, User, UserRole } from '../types/lms.js';

const DEFAULT_JWT_SECRET = 'edugane-dev-secret-change-in-production';
const JWT_SECRET = process.env.JWT_SECRET || DEFAULT_JWT_SECRET;
const TOKEN_TTL_SECONDS = 60 * 60 * 8; // 8 horas
const DUMMY_SALT = '00112233445566778899aabbccddeeff';

export const SESSION_COOKIE_NAME = 'edugane_session';

export interface AuthTokenPayload {
  sub: string;
  jti: string;
  cedula: string;
  role: UserRole;
  name: string;
  iat: number;
  exp: number;
}

// Lista en memoria de tokens revocados por logout (se limpia automáticamente al expirar)
const revokedTokens = new Map<string, number>();

export function isDefaultJwtSecret(): boolean {
  return JWT_SECRET === DEFAULT_JWT_SECRET;
}

export function normalizeCedula(value: string): string {
  return value.replace(/[\s.-]+/g, '').trim();
}

export function normalizeUpperText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleUpperCase('es-CO');
}

export function areaDedupeKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const expectedBuffer = Buffer.from(expectedHex, 'hex');
  const actualBuffer = scryptSync(password, salt, 64);
  if (expectedBuffer.length !== actualBuffer.length) return false;
  return timingSafeEqual(expectedBuffer, actualBuffer);
}

export function verifyPasswordTimingSafe(
  password: string,
  storedHash: string | null | undefined
): boolean {
  if (!storedHash) {
    // Ejecuta scrypt dummy para mitigar ataques de enumeración de cédula por tiempo
    scryptSync(password, DUMMY_SALT, 64);
    return false;
  }
  return verifyPassword(password, storedHash);
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function signToken(user: Pick<User, 'id' | 'cedula' | 'role' | 'name'>): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: user.id,
      jti: randomUUID(),
      cedula: user.cedula,
      role: user.role,
      name: user.name,
      iat: now,
      exp: now + TOKEN_TTL_SECONDS
    } satisfies AuthTokenPayload)
  );
  const signature = createHmac('sha256', JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');

  return `${header}.${payload}.${signature}`;
}

export function revokeToken(jti: string | undefined, exp: number | undefined): void {
  if (!jti) return;
  const now = Math.floor(Date.now() / 1000);
  for (const [key, expiresAt] of revokedTokens.entries()) {
    if (expiresAt < now) revokedTokens.delete(key);
  }
  revokedTokens.set(jti, exp && exp > now ? exp : now + TOKEN_TTL_SECONDS);
}

export function isTokenRevoked(jti: string | undefined): boolean {
  if (!jti) return false;
  const expiresAt = revokedTokens.get(jti);
  if (!expiresAt) return false;
  if (expiresAt < Math.floor(Date.now() / 1000)) {
    revokedTokens.delete(jti);
    return false;
  }
  return true;
}

export function verifyToken(token: string): AuthTokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts;
    const expectedSig = createHmac('sha256', JWT_SECRET)
      .update(`${header}.${payload}`)
      .digest('base64url');

    const sigBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expectedSig);
    if (
      sigBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(sigBuffer, expectedBuffer)
    ) {
      return null;
    }

    const decoded = JSON.parse(base64UrlDecode(payload)) as AuthTokenPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!decoded.sub || !decoded.exp || decoded.exp < now) {
      return null;
    }
    if (isTokenRevoked(decoded.jti)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader?: string | string[]): Record<string, string> {
  const raw = Array.isArray(cookieHeader) ? cookieHeader.join('; ') : cookieHeader;
  if (!raw) return {};
  const result: Record<string, string> = {};
  for (const pair of raw.split(';')) {
    const idx = pair.indexOf('=');
    if (idx <= 0) continue;
    const name = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (!name) continue;
    try {
      result[name] = decodeURIComponent(val);
    } catch {
      result[name] = val;
    }
  }
  return result;
}

function shouldUseSecureCookie(isHttpsRequest: boolean): boolean {
  const envVal = (process.env.COOKIE_SECURE || '').toLowerCase();
  if (envVal === 'true') return true;
  if (envVal === 'false') return false;
  return isHttpsRequest;
}

export function buildSessionCookie(token: string, isHttpsRequest: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/api',
    `Max-Age=${TOKEN_TTL_SECONDS}`
  ];
  if (shouldUseSecureCookie(isHttpsRequest)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearSessionCookie(isHttpsRequest: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/api',
    'Max-Age=0'
  ];
  if (shouldUseSecureCookie(isHttpsRequest)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function toPublicUser(user: User): PublicUser {
  const { passwordHash: _, ...publicUser } = user;
  return publicUser;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}
