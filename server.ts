import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createApiApp, ensureSupabaseCatalogSynced } from './src/server/app.ts';
import { isSupabaseConfigured, supabaseStore } from './src/server/supabaseStore.ts';

const PORT = 3000;

async function startServer(): Promise<void> {
  const app = createApiApp();

  // ---- Frontend Serving (Vite Dev Middleware or Built Static Dist) ----
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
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
        });
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start The Physical Education server:', err);
  process.exit(1);
});
