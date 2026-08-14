/**
 * export-queue.mjs — turn reader questions into a research brief.
 *
 * Pulls the questions the assistant could not answer out of D1 and writes them
 * as a markdown brief, grouped and deduplicated, ready to drop into the weekly
 * research pass. Questions asked repeatedly are surfaced first: if several
 * people ask the same thing, that is the strongest signal available about what
 * the document is missing.
 *
 *   npm run queue                 new questions only
 *   npm run queue -- --all        everything, whatever its status
 *   npm run queue -- --mark       mark exported questions as queued
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { PATHS } from './config.mjs';

const args = process.argv.slice(2);
const all = args.includes('--all');
const mark = args.includes('--mark');

const DB = 'clusterfuk-questions';

function d1(sql) {
  try {
    const out = execFileSync(
      'npx',
      ['wrangler', 'd1', 'execute', DB, '--remote', '--json', '--command', sql],
      { cwd: path.join(PATHS.root, 'site'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    );
    // wrangler prints progress lines before the JSON payload.
    const start = out.indexOf('[');
    if (start < 0) return [];
    return JSON.parse(out.slice(start))?.[0]?.results ?? [];
  } catch (err) {
    console.error(
      `\n  Could not read the queue.\n` +
        `  Check that the D1 database "${DB}" exists and is bound — see docs/DEPLOY.md.\n\n` +
        `  ${String(err.stderr ?? err).slice(0, 300)}\n`
    );
    process.exit(1);
  }
}

const rows = d1(
  `SELECT id, question, contact, created_at, status FROM research_questions
   ${all ? '' : "WHERE status = 'new'"}
   ORDER BY created_at DESC`
);

if (!rows.length) {
  console.log(`\n  No ${all ? '' : 'new '}questions in the queue.\n`);
  process.exit(0);
}

/* ------------------------------------------------------ group near-duplicates */

const normalise = (q) =>
  q.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

const groups = new Map();
for (const row of rows) {
  const key = normalise(row.question);
  if (!groups.has(key)) groups.set(key, { question: row.question, rows: [] });
  groups.get(key).rows.push(row);
}

const ordered = [...groups.values()].sort((a, b) => b.rows.length - a.rows.length);
const today = new Date().toISOString().slice(0, 10);

const brief = [
  `# Research queue — ${today}`,
  '',
  `${rows.length} question${rows.length === 1 ? '' : 's'} the document could not answer, ` +
    `in ${ordered.length} distinct group${ordered.length === 1 ? '' : 's'}.`,
  '',
  'Ordered by how many people asked. Repeated questions are the strongest available',
  'signal about what the reference is missing.',
  '',
  '---',
  '',
  ...ordered.flatMap(({ question, rows: group }) => [
    `## ${question}`,
    '',
    `*Asked ${group.length} time${group.length === 1 ? '' : 's'}` +
      `, most recently ${group[0].created_at}.` +
      (group.some((r) => r.contact) ? ' Someone asked to be told the answer.' : '') +
      '*',
    '',
    `- [ ] Researched`,
    `- [ ] Added to the document, or recorded as a genuine gap in Open Questions`,
    '',
  ]),
  '---',
  '',
  '## Contacts to notify',
  '',
  ...(() => {
    const contacts = rows.filter((r) => r.contact);
    if (!contacts.length) return ['_Nobody asked to be notified._', ''];
    return [
      ...contacts.map((r) => `- ${r.contact} — "${r.question}"`),
      '',
    ];
  })(),
].join('\n');

const outPath = path.join(PATHS.root, 'research-prompts', `queue-${today}.md`);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, brief, 'utf8');

console.log(`\n  ${rows.length} question(s) in ${ordered.length} group(s)`);
console.log(`  Written to research-prompts/queue-${today}.md\n`);
for (const g of ordered.slice(0, 8)) {
  console.log(`    ${String(g.rows.length).padStart(3)}×  ${g.question.slice(0, 70)}`);
}

if (mark) {
  const ids = rows.map((r) => r.id).join(',');
  d1(`UPDATE research_questions SET status = 'queued' WHERE id IN (${ids})`);
  console.log(`\n  Marked ${rows.length} question(s) as queued.`);
}
console.log('');
