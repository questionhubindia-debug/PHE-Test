import type { IncomingMessage, ServerResponse } from 'node:http';
import { createAdminApiApp } from '../src/server/adminApp.ts';

const app = createAdminApiApp();

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  app(req as never, res as never);
}
