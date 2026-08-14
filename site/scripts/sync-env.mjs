/**
 * sync-env.mjs — one place to keep the key.
 *
 * You put the OpenRouter key in `.env` at the repo root. Wrangler, which powers
 * local development for the API routes, reads `.dev.vars` instead. Rather than
 * ask you to maintain two files, this copies one to the other before dev starts.
 *
 * Both files are gitignored. Production does not use either: there the key lives
 * in Cloudflare's secret store (see docs/DEPLOY.md).
 */

import fs from 'node:fs';
import path from 'node:path';
import { PATHS } from './config.mjs';

const envPath = path.join(PATHS.root, '.env');
const devVarsPath = path.resolve(PATHS.root, 'site', '.dev.vars');

if (!fs.existsSync(envPath)) {
  console.log(
    '\n  No .env found at the repo root.\n' +
      '  The site runs fine without one — search, the graph, the document and the\n' +
      '  downloads all work. Only the assistant needs a key.\n' +
      '\n  To enable it: copy .env.example to .env and add your OpenRouter key.\n'
  );
  process.exit(0);
}

const raw = fs.readFileSync(envPath, 'utf8');

// Pass through only what the Worker actually reads, so an unrelated secret in
// .env cannot end up bound to the Worker by accident.
const ALLOWED = new Set([
  'OPENROUTER_API_KEY',
  'CHAT_MODEL',
  'CHAT_MODEL_FALLBACK',
  'SITE_URL',
  'SITE_NAME',
]);

const lines = [];
let found = 0;

for (const line of raw.split(/\r?\n/)) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) continue;
  const eq = trimmed.indexOf('=');
  if (eq < 1) continue;

  const key = trimmed.slice(0, eq).trim();
  let value = trimmed.slice(eq + 1).trim();
  if (!ALLOWED.has(key)) continue;
  if (!value || value.startsWith('sk-or-v1-...')) continue;

  value = value.replace(/^["']|["']$/g, '');
  lines.push(`${key}=${value}`);
  found++;
}

fs.writeFileSync(devVarsPath, lines.join('\n') + '\n', 'utf8');

const hasKey = lines.some((l) => l.startsWith('OPENROUTER_API_KEY='));
console.log(
  hasKey
    ? `  env: ${found} value(s) synced to site/.dev.vars — the assistant is enabled locally.`
    : `  env: .env found but no OPENROUTER_API_KEY set. The assistant will report itself unconfigured.`
);
