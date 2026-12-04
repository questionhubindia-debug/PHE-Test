import type { Express } from 'express';
import { createHotApiApp } from './hotApp.ts';
import { registerAdminBundleRoutes } from './adminApp.ts';

export { ensureSupabaseCatalogSynced } from './adminApp.ts';

export function createApiApp(): Express {
  const app = createHotApiApp();
  registerAdminBundleRoutes(app);
  return app;
}
