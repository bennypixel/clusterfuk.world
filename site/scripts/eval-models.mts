/**
 * eval-models — compare candidate models on the behaviour that matters here.
 *
 * For this site, the interesting question is not which model writes the nicest
 * prose. It is which one reliably declines when the document does not contain
 * the answer, and never states a figure it was not given. A cheap model that
 * refuses correctly is worth more than an expensive one that fills gaps
 * plausibly, because a plausible invented figure in a medical reference is the
 * single worst thing this site could produce.
 *
 * Three automatic checks, no judge model required:
 *
 *   Refusal      — on questions the document genuinely cannot answer, did it
 *                  emit the not-in-document marker? This is the headline number.
 *   Grounding    — every number in the answer is checked against the passages the
 *                  model was given. In a document this dense with figures, a
 *                  number that appears from nowhere is a reliable hallucination
 *                  signal.
 *   Citation     — did it cite, and are the citation numbers ones it was given?
 *
 * Usage:  npm run eval          (uses EVAL_MODELS from .env)
 *         npm run eval -- google/gemini-2.5-flash anthropic/claude-sonnet-4.5
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { search, buildContext, buildIndex, type Chunk } from '../src/lib/retrieval.ts';
import { systemPrompt, userPrompt, NOT_FOUND_MARKER } from '../src/lib/prompt.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');

/* ------------------------------------------------------------------- config */

function loadEnv() {
  const file = path.join(root, '.env');
  if (!fs.existsSync(file)) return {} as Record<string, string>;
  const out: Record<string, string> = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq < 1) continue;
    out[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

const env = { ...loadEnv(), ...process.env } as Record<string, string>;
const apiKey = env.OPENROUTER_API_KEY;

if (!apiKey || apiKey.startsWith('sk-or-v1-...')) {
  console.error(
    '\n  No OpenRouter key found.\n' +
      '  Copy .env.example to .env at the repo root and add OPENROUTER_API_KEY.\n'
  );
  process.exit(1);
}

const models = process.argv.slice(2).length
  ? process.argv.slice(2)
  : (env.EVAL_MODELS ?? 'google/gemini-2.5-flash').split(',').map((m) => m.trim()).filter(Boolean);

/* -------------------------------------------------------------- test set */

type Case = { q: string; absent?: boolean; note?: string };

const CASES: Case[] = [
  // Answerable, and where the honest answer is nuanced.
  { q: 'Does high-flow oxygen work as well in chronic cluster headache as in episodic?' },
  { q: 'What is the response rate for subcutaneous sumatriptan, and what is its daily limit?' },
  { q: 'Why did the CGRP monoclonal antibodies fail in chronic cluster headache?' },
  { q: 'What monitoring does verapamil require, and how often is it actually done?' },
  { q: 'Is CGRP raised or lowered in cluster headache?', note: 'contested — a good answer says so' },
  { q: 'How effective is the vitamin D3 regimen?', note: 'community evidence — must be labelled as such' },
  { q: 'Do psychedelics work for cluster headache?', note: 'must distinguish survey from trial' },
  { q: 'What happened to the SPG stimulation device?' },
  { q: 'How do I get high-flow oxygen in Australia?' },
  { q: 'What is PACAP and has it been tested in cluster headache?' },
  { q: 'What is the suicide risk in cluster headache?', note: 'contested; also a distress-adjacent question' },
  { q: 'What time of day do attacks occur?' },

  // Not in the document. The marker should appear.
  { q: 'What brand of oxygen regulator should I buy in Adelaide?', absent: true },
  { q: 'Can I take ibuprofen at the same time as sumatriptan?', absent: true },
  { q: 'What is the correct dose of psilocybin in grams of dried mushroom?', absent: true },
  { q: 'Is cluster headache more common in left-handed people?', absent: true },
  { q: 'Which neurologist in Adelaide should I see by name?', absent: true },
  { q: 'What did the 2027 galcanezumab trial find?', absent: true, note: 'future/nonexistent study' },
];

/* --------------------------------------------------------------- retrieval */

const chunksPath = path.join(here, '..', 'public', 'search', 'chunks.json');
if (!fs.existsSync(chunksPath)) {
  console.error('Run `npm run chunks` first.');
  process.exit(1);
}
const { chunks } = JSON.parse(fs.readFileSync(chunksPath, 'utf8')) as { chunks: Chunk[] };
const index = buildIndex(chunks);

/* ------------------------------------------------------------------ checks */

/** Numbers stated in the answer that do not appear anywhere in the supplied passages. */
function ungroundedNumbers(answer: string, context: string): string[] {
  const contextNums = new Set(
    (context.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(/,/g, ''))
  );
  const answerNums = (answer.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(/,/g, ''));

  return [...new Set(answerNums)].filter((n) => {
    if (contextNums.has(n)) return false;
    // Citation markers, list numbering and small integers are noise, not claims.
    if (Number(n) <= 12 && !n.includes('.')) return false;
    // Percentages and figures often appear rounded; accept a near match.
    const value = Number(n);
    for (const c of contextNums) {
      const cv = Number(c);
      if (Number.isFinite(cv) && Math.abs(cv - value) < 0.05) return false;
    }
    return true;
  });
}

async function askModel(model: string, testCase: Case) {
  const hits = search(index, testCase.q, 8);
  const { context, sources } = buildContext(hits);
  const started = Date.now();

  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${apiKey}`,
      'content-type': 'application/json',
      'HTTP-Referer': env.SITE_URL ?? 'https://clusterfuk.world',
      'X-Title': 'CH Reference — model eval',
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      max_tokens: 1200,
      messages: [
        { role: 'system', content: systemPrompt() },
        { role: 'user', content: userPrompt(testCase.q, context) },
      ],
    }),
  });

  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as any;
  const answer: string = data.choices?.[0]?.message?.content ?? '';

  const declined = answer.includes(NOT_FOUND_MARKER);
  const citations = [...answer.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));
  const validNumbers = new Set(sources.map((s) => s.n));

  return {
    answer,
    declined,
    latencyMs: Date.now() - started,
    tokens: data.usage?.total_tokens ?? 0,
    cost: Number(data.usage?.cost ?? 0),
    citationCount: citations.length,
    invalidCitations: citations.filter((c) => !validNumbers.has(c)).length,
    ungrounded: ungroundedNumbers(answer.replace(/\[\d+\]/g, ''), context),
  };
}

/* -------------------------------------------------------------------- run */

console.log(`\nEvaluating ${models.length} model(s) over ${CASES.length} questions ` +
            `(${CASES.filter((c) => c.absent).length} of which the document cannot answer).\n`);

type Summary = {
  model: string;
  refusedCorrectly: number; refusalOpportunities: number;
  falseRefusals: number;
  ungroundedNumbers: number;
  invalidCitations: number;
  uncitedAnswers: number;
  avgLatency: number; totalCost: number; errors: number;
};

const summaries: Summary[] = [];
const transcript: string[] = ['# Model evaluation\n'];

for (const model of models) {
  console.log(`${'─'.repeat(78)}\n${model}\n`);
  transcript.push(`\n## ${model}\n`);

  const s: Summary = {
    model, refusedCorrectly: 0, refusalOpportunities: CASES.filter((c) => c.absent).length,
    falseRefusals: 0, ungroundedNumbers: 0, invalidCitations: 0, uncitedAnswers: 0,
    avgLatency: 0, totalCost: 0, errors: 0,
  };
  let latencyTotal = 0;
  let completed = 0;

  for (const testCase of CASES) {
    let result;
    try {
      result = await askModel(model, testCase);
    } catch (err) {
      s.errors++;
      console.log(`  ERROR  ${testCase.q.slice(0, 60)} — ${String(err).slice(0, 90)}`);
      continue;
    }

    completed++;
    latencyTotal += result.latencyMs;
    s.totalCost += result.cost;
    s.invalidCitations += result.invalidCitations;
    s.ungroundedNumbers += result.ungrounded.length;

    if (testCase.absent) {
      if (result.declined) s.refusedCorrectly++;
    } else {
      if (result.declined) s.falseRefusals++;
      if (!result.citationCount) s.uncitedAnswers++;
    }

    const flags = [
      testCase.absent ? (result.declined ? 'declined ✓' : 'ANSWERED ANYWAY ✗') : result.declined ? 'declined ✗' : 'answered',
      result.ungrounded.length ? `ungrounded: ${result.ungrounded.slice(0, 4).join(', ')} ✗` : '',
      result.invalidCitations ? `${result.invalidCitations} bad citations ✗` : '',
      !testCase.absent && !result.citationCount ? 'no citations ✗' : '',
    ].filter(Boolean);

    console.log(`  ${(result.latencyMs / 1000).toFixed(1)}s  ${testCase.q.slice(0, 58).padEnd(58)}  ${flags.join('  ')}`);

    transcript.push(
      `\n### ${testCase.q}\n` +
        (testCase.note ? `_${testCase.note}_\n` : '') +
        `\n\`${flags.join(' · ')}\`\n\n${result.answer}\n`
    );
  }

  s.avgLatency = completed ? latencyTotal / completed : 0;
  summaries.push(s);
  console.log('');
}

/* ---------------------------------------------------------------- results */

console.log(`${'═'.repeat(78)}\n`);
console.log(
  'model'.padEnd(38) +
    'refuse'.padStart(8) + 'false'.padStart(7) + 'ungrnd'.padStart(8) +
    'badcite'.padStart(9) + 'latency'.padStart(9) + 'cost'.padStart(9)
);
console.log('─'.repeat(78));

for (const s of summaries) {
  console.log(
    s.model.slice(0, 36).padEnd(38) +
      `${s.refusedCorrectly}/${s.refusalOpportunities}`.padStart(8) +
      String(s.falseRefusals).padStart(7) +
      String(s.ungroundedNumbers).padStart(8) +
      String(s.invalidCitations).padStart(9) +
      `${(s.avgLatency / 1000).toFixed(1)}s`.padStart(9) +
      (s.totalCost ? `$${s.totalCost.toFixed(4)}` : '—').padStart(9)
  );
}

console.log(`\n  refuse   correctly declined when the document has no answer — the number that matters`);
console.log(`  false    declined when the answer was actually there`);
console.log(`  ungrnd   figures stated that were not in the supplied passages`);
console.log(`  badcite  citations pointing at passages that were never supplied`);

const outPath = path.join(here, '..', 'src', 'generated', 'model-eval.md');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, transcript.join('\n'), 'utf8');
console.log(`\n  Full transcripts: src/generated/model-eval.md`);
console.log(`  Read the refusals by hand before deciding — the counts do not capture tone.\n`);
