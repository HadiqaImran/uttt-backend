import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app.js';
import { ReplayStore } from './replays.js';

// All settings come from environment variables (see .env.example). Empty values use the defaults.
const here = dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DB_PATH || resolve(here, '../data/replays.db');
const corsOrigin = (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:4173').split(',').map((s) => s.trim()).filter(Boolean);
mkdirSync(dirname(dbPath), { recursive: true });

const app = buildApp({ replays: new ReplayStore(dbPath), webRoot: process.env.WEB_ROOT || undefined, corsOrigin });
const port = Number(process.env.PORT || 8787);
await app.listen({ port, host: '0.0.0.0' });
console.log(`UTTT Engine API running on http://localhost:${port}/api/v1 (CORS allowed for: ${corsOrigin.join(', ')})`);
