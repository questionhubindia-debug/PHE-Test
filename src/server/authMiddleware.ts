import zlib from 'node:zlib';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import type { Profile } from '../types/database.ts';
import { adminPhase3Store } from './adminPhase3Store.ts';
import { getCachedTokenProfile, setCachedTokenProfile } from './cache.ts';
import {
  buildPasscodeAdminProfile,
  cbtStore,
  PASSCODE_ADMIN_USER_ID,
  signSessionToken,
  verifySessionToken,
} from './store.ts';
import { isSupabaseConfigured, supabaseStore } from './supabaseStore.ts';

export interface AuthenticatedRequest extends Request {
  user?: Profile;
  rawBody?: Buffer;
}

const PORT = 3000;
const SESSION_COOKIE_NAME = 'tpe_session';
const SESSION_COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days
const LOCAL_TOKEN_CACHE_TTL_MS = 300_000; // 5 minutes
const GZIP_MIN_BYTES = 1024;

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

export function extractCookieToken(req: Request): string | null {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === SESSION_COOKIE_NAME) {
      const rawVal = part.slice(eqIdx + 1).trim();
      try {
        return decodeURIComponent(rawVal) || null;
      } catch {
        return rawVal || null;
      }
    }
  }
  return null;
}

function isHttpsRequest(req: Request): boolean {
  const forwardedProto = ((req.headers['x-forwarded-proto'] as string) || '').split(',')[0].trim().toLowerCase();
  return req.secure || forwardedProto === 'https' || Boolean(process.env.VERCEL);
}

export function setSessionCookie(req: Request, res: Response, profile: Profile): string {
  const sessionToken = signSessionToken(profile);
  const secure = isHttpsRequest(req);
  const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  const isCrossSiteFrame = secFetchSite === 'cross-site';
  const sameSite = secure && isCrossSiteFrame ? 'None' : 'Lax';
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionToken)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${SESSION_COOKIE_MAX_AGE_SEC}`,
    `SameSite=${sameSite}`,
  ];
  if (secure) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
  return sessionToken;
}

export function clearSessionCookie(req: Request, res: Response): void {
  const secure = isHttpsRequest(req);
  const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  const sameSite = secure && secFetchSite === 'cross-site' ? 'None' : 'Lax';
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    `SameSite=${sameSite}`,
  ];
  if (secure) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

async function resolveProfileFromToken(token: string): Promise<Profile | null> {
  // 1. Sub-millisecond in-memory cache hit for both HMAC session tokens & Supabase JWTs
  const cached = getCachedTokenProfile(token);
  if (cached) {
    return cached;
  }

  // 2. Local HMAC session token (2-part: payload.sig) — verified locally in <0.1ms with zero Supabase Auth network call
  const payload = verifySessionToken(token);
  if (payload) {
    if (
      payload.sub === PASSCODE_ADMIN_USER_ID &&
      payload.role === 'admin' &&
      Boolean(process.env.ADMIN_PASSCODE?.trim())
    ) {
      const adminProfile = buildPasscodeAdminProfile();
      setCachedTokenProfile(token, adminProfile, LOCAL_TOKEN_CACHE_TTL_MS);
      return adminProfile;
    }
    const profile = isSupabaseConfigured()
      ? (await supabaseStore.getProfileById(payload.sub)) ?? cbtStore.getProfileById(payload.sub)
      : cbtStore.getProfileById(payload.sub);
    if (profile) {
      setCachedTokenProfile(token, profile, LOCAL_TOKEN_CACHE_TTL_MS);
      return profile;
    }
    return null;
  }

  // 3. Only attempt Supabase JWT verification for 3-part JWTs (header.payload.signature)
  if (isSupabaseConfigured() && token.split('.').length === 3) {
    const sbProfile = await supabaseStore.resolveUserFromAccessToken(token);
    if (sbProfile) {
      return sbProfile;
    }
  }

  return null;
}

export async function attachOptionalUser(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  // Skip cookie/token parsing completely for non-API requests (static assets, Vite chunks, HTML)
  if (!req.path.startsWith('/api/')) {
    next();
    return;
  }

  try {
    const bearerToken = extractBearerToken(req);
    const cookieToken = extractCookieToken(req);

    if (bearerToken) {
      const profile = await resolveProfileFromToken(bearerToken);
      if (profile) {
        req.user = profile;
        next();
        return;
      }
    }

    if (cookieToken && cookieToken !== bearerToken) {
      const profile = await resolveProfileFromToken(cookieToken);
      if (profile) {
        req.user = profile;
      }
    }
  } catch {
    // Unauthenticated if token resolution fails
  }
  next();
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  if (req.user.role !== 'admin' && adminPhase3Store.isUserSuspended(req.user.user_id)) {
    res.status(403).json({ error: 'This student account has been suspended by an administrator.' });
    return;
  }
  next();
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Admin privileges are required to access this resource.' });
    return;
  }
  next();
}

export function getAppOrigin(req: Request): string {
  const forwardedHost = ((req.headers['x-forwarded-host'] as string) || '').split(',')[0].trim();
  const rawHost = forwardedHost || (req.headers.host || '').trim();
  if (rawHost && !/^localhost(:\d+)?$/i.test(rawHost) && !/^127\.0\.0\.1(:\d+)?$/.test(rawHost)) {
    const proto = ((req.headers['x-forwarded-proto'] as string) || 'https').split(',')[0].trim();
    return `${proto}://${rawHost}`.replace(/\/$/, '');
  }
  const configured = (process.env.APP_URL || '').trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  return `${proto}://${rawHost || `localhost:${PORT}`}`;
}

export function isSchemaMissingError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return msg.includes('schema cache') || msg.includes('does not exist') || msg.includes('pgrst205');
}

function apiJsonGzipMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (!req.path.startsWith('/api/')) {
    next();
    return;
  }
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (!/\bgzip\b/i.test(acceptEncoding)) {
    next();
    return;
  }

  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (res.headersSent || res.getHeader('Content-Encoding')) {
      return originalJson(body);
    }
    try {
      const jsonStr = JSON.stringify(body);
      if (!jsonStr || Buffer.byteLength(jsonStr, 'utf8') < GZIP_MIN_BYTES) {
        return originalJson(body);
      }
      const compressed = zlib.gzipSync(Buffer.from(jsonStr, 'utf8'), { level: 4 });
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', String(compressed.length));
      res.end(compressed);
      return res;
    } catch {
      return originalJson(body);
    }
  }) as Response['json'];

  next();
}

export function createBaseExpressApp(): Express {
  const app = express();
  app.use(apiJsonGzipMiddleware);
  app.use(
    express.json({
      limit: '16mb',
      verify: (req, _res, buf) => {
        const incoming = req as AuthenticatedRequest;
        if (incoming.originalUrl?.startsWith('/api/webhooks/')) {
          incoming.rawBody = buf;
        }
      },
    })
  );
  app.use((req, res, next) => {
    void attachOptionalUser(req as AuthenticatedRequest, res, next);
  });
  return app;
}
