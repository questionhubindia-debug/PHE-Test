import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createApiApp, ensureSupabaseCatalogSynced } from './src/server/app.ts';
import {
  injectSeoIntoHtml,
  isHtmlPageRequest,
  resolveServerSeo,
} from './src/server/seoHead.ts';
import { isSupabaseConfigured, supabaseStore } from './src/server/supabaseStore.ts';
import { adminPhase3Store } from './src/server/adminPhase3Store.ts';
import { feedbackStore } from './src/server/feedbackStore.ts';
import { premiumStore } from './src/server/premiumStore.ts';
import { referralStore } from './src/server/referralStore.ts';
import { warmDailyChallengeCache } from './src/server/engagementRoutes.ts';

const PORT = 3000;

async function startServer(): Promise<void> {
  const app = createApiApp();

  // ---- Frontend Serving (Vite Dev Middleware or Built Static Dist with Dynamic Per-Route SEO) ----
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    const indexPath = path.resolve(process.cwd(), 'index.html');
    let cachedDevIndexHtml: string | null =
      process.env.DISABLE_HMR === 'true' ? fs.readFileSync(indexPath, 'utf-8') : null;

    app.use(async (req: Request, res: Response, next: NextFunction) => {
      if (!isHtmlPageRequest(req)) {
        next();
        return;
      }
      try {
        const resolved = await resolveServerSeo(req);
        if (resolved.redirectTo) {
          res.redirect(301, resolved.redirectTo);
          return;
        }
        const rawHtml = cachedDevIndexHtml ?? fs.readFileSync(indexPath, 'utf-8');
        if (process.env.DISABLE_HMR === 'true') {
          cachedDevIndexHtml = rawHtml;
        }
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        const seoHtml = injectSeoIntoHtml(transformed, resolved);
        res.status(resolved.statusCode).setHeader('Content-Type', 'text/html; charset=utf-8').send(seoHtml);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const distHtmlPath = path.join(distDir, 'index.html');
    const cachedDistHtml = fs.existsSync(distHtmlPath) ? fs.readFileSync(distHtmlPath, 'utf-8') : null;

    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        index: false,
        maxAge: '365d',
        immutable: true,
      })
    );
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '1h',
      })
    );
    app.get('*', async (req: Request, res: Response) => {
      try {
        const resolved = await resolveServerSeo(req);
        if (resolved.redirectTo) {
          res.redirect(301, resolved.redirectTo);
          return;
        }
        const distHtml = cachedDistHtml ?? fs.readFileSync(distHtmlPath, 'utf-8');
        const seoHtml = injectSeoIntoHtml(distHtml, resolved);
        res.status(resolved.statusCode).setHeader('Content-Type', 'text/html; charset=utf-8').send(seoHtml);
      } catch {
        res.sendFile(distHtmlPath);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const modeLabel = isSupabaseConfigured() ? 'Supabase PostgreSQL' : 'Local Fallback';
    console.log(`The Physical Education (thephysicaleducation.in) listening on http://0.0.0.0:${PORT} [${modeLabel}]`);

    const warmAllStores = () => {
      void Promise.allSettled([
        adminPhase3Store.ensureHydrated(),
        premiumStore.ensureGlobalConfigHydrated(),
        referralStore.ensureHydrated(),
        feedbackStore.ensureHydrated(),
        warmDailyChallengeCache(),
      ]);
      void referralStore.provisionMissingWalletsForAllUsers().catch(() => {});
    };

    if (isSupabaseConfigured()) {
      void ensureSupabaseCatalogSynced()
        .catch(() => {})
        .finally(() => {
          void supabaseStore.warmHotCaches();
          warmAllStores();
        });
    } else {
      warmAllStores();
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start The Physical Education server:', err);
  process.exit(1);
});
