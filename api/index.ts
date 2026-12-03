import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApiApp, ensureSupabaseCatalogSynced } from '../src/server/app.ts';

const app = createApiApp();
let catalogSyncPromise: Promise<void> | null = null;

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!catalogSyncPromise) {
    catalogSyncPromise = ensureSupabaseCatalogSynced().catch(() => {});
  }
  await catalogSyncPromise;
  app(req as never, res as never);
}
