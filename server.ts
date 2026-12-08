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
import { referralStore } from './src/server/referralStore.ts';

const PORT = 3000;

async function startServer(): Promise<void> {
  const app = createApiApp();

  // ---- Frontend Serving (Vite Dev Middleware or Built Static Dist with Dynamic Per-Route SEO) ----
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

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
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const rawHtml = fs.readFileSync(indexPath, 'utf-8');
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
    app.use(express.static(distDir, { index: false }));
    app.get('*', async (req: Request, res: Response) => {
      try {
        const resolved = await resolveServerSeo(req);
        if (resolved.redirectTo) {
          res.redirect(301, resolved.redirectTo);
          return;
        }
        const distHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');
        const seoHtml = injectSeoIntoHtml(distHtml, resolved);
        res.status(resolved.statusCode).setHeader('Content-Type', 'text/html; charset=utf-8').send(seoHtml);
      } catch {
        res.sendFile(path.join(distDir, 'index.html'));
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const modeLabel = isSupabaseConfigured() ? 'Supabase PostgreSQL' : 'Local Fallback';
    console.log(`The Physical Education (thephysicaleducation.in) listening on http://0.0.0.0:${PORT} [${modeLabel}]`);

    if (isSupabaseConfigured()) {
      void ensureSupabaseCatalogSynced()
        .catch(() => {})
        .finally(() => {
          void supabaseStore.warmHotCaches();
          void referralStore.provisionMissingWalletsForAllUsers().catch(() => {});
        });
    } else {
      void referralStore.provisionMissingWalletsForAllUsers().catch(() => {});
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start The Physical Education server:', err);
  process.exit(1);
});
