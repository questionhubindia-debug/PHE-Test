import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHotApiApp } from '../src/server/hotApp.ts';

const app = createHotApiApp();

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  app(req as never, res as never);
}
