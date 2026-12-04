import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import type { Profile } from '../types/database.ts';
import { adminPhase3Store } from './adminPhase3Store.ts';
import { cbtStore, verifySessionToken } from './store.ts';
import { isSupabaseConfigured, supabaseStore } from './supabaseStore.ts';

export interface AuthenticatedRequest extends Request {
  user?: Profile;
}

const PORT = 3000;

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

export async function attachOptionalUser(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (token) {
      if (isSupabaseConfigured()) {
        const sbProfile = await supabaseStore.resolveUserFromAccessToken(token);
        if (sbProfile) {
          req.user = sbProfile;
          next();
          return;
        }
      }
      const payload = verifySessionToken(token);
      if (payload) {
        const profile = isSupabaseConfigured()
          ? (await supabaseStore.getProfileById(payload.sub)) ?? cbtStore.getProfileById(payload.sub)
          : cbtStore.getProfileById(payload.sub);
        if (profile) {
          req.user = profile;
        }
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

export function createBaseExpressApp(): Express {
  const app = express();
  app.use(express.json({ limit: '16mb' }));
  app.use((req, res, next) => {
    void attachOptionalUser(req as AuthenticatedRequest, res, next);
  });
  return app;
}
