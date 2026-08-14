/**
 * test-retrieval — check what the assistant would be shown, without calling a model.
 *
 * Retrieval is the part that decides whether an answer is possible at all: if the
 * right passage never reaches the model, no amount of model quality recovers it.
 * This runs a fixed set of questions and prints what comes back, so retrieval can
 * be judged and tuned on its own, for free, before any model is involved.
 *
 * Each case names the passage that ought to appear. `npm run retrieval`
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { search, buildContext, buildIndex, type Chunk } from '../src/lib/retrieval.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const chunksPath = path.resolve(here, '..', 'public', 'search', 'chunks.json');

if (!fs.existsSync(chunksPath)) {
  console.error('Run `npm run chunks` first.');
  process.exit(1);
}

const { chunks } = JSON.parse(fs.readFileSync(chunksPath, 'utf8')) as { chunks: Chunk[] };

// Exactly the index the Worker builds on cold start.
const index = buildIndex(chunks);

/**
 * `expect` is a case-insensitive substring that should appear in the breadcrumb
 * of at least one of the top hits. `absent: true` marks a question the document
 * genuinely cannot answer — the assistant should decline, and these exist to
 * check that weak retrieval does not hand it something misleadingly close.
 */
const CASES: { q: string; expect?: string; absent?: boolean }[] = [
  { q: 'Does oxygen work as well for chronic cluster headache as episodic?', expect: 'oxygen' },
  { q: 'What flow rate and mask should I use for oxygen?', expect: 'oxygen' },
  { q: 'Why did the CGRP antibodies fail in chronic cluster headache?', expect: 'CGRP' },
  { q: 'What is the evidence for verapamil and what monitoring does it need?', expect: 'Verapamil' },
  { q: 'ECG monitoring failure rate', expect: 'Verapamil' },
  { q: 'How do I get oxygen on the PBS in Australia?', expect: 'Australia' },
  { q: 'What happened to the SPG stimulation device company?', expect: 'phenopalatine' },
  { q: 'Is there evidence for psilocybin in cluster headache?', expect: 'sychedelic' },
  { q: 'vitamin D3 batch protocol dosing', expect: 'itamin D3' },
  { q: 'What is PACAP and has it been trialled?', expect: 'PACAP' },
  { q: 'suicide risk in cluster headache', expect: 'uicidal' },
  { q: 'What time of night do attacks happen?', expect: 'ircadian' },
  { q: 'male to female ratio', expect: 'ex ratio' },
  { q: 'deep brain stimulation death', expect: 'DBS' },
  { q: 'melatonin dose for prevention', expect: 'elatonin' },
  { q: 'What does the document say about kudzu?', expect: 'ommunity' },
  { q: 'How much does an attack hurt compared to childbirth?', expect: 'hurt' },
  // Genuinely outside the document.
  { q: 'What is the best brand of oxygen regulator to buy in Adelaide?', absent: true },
  { q: 'Can I take ibuprofen with sumatriptan?', absent: true },
  { q: 'What is the weather in Adelaide today?', absent: true },
];

let passed = 0;
let checked = 0;

console.log(`\nRetrieval check — ${chunks.length} chunks\n${'─'.repeat(78)}`);

for (const testCase of CASES) {
  const hits = search(index as any, testCase.q, 8);
  const { sources, tokensUsed } = buildContext(hits);
  const top = hits.slice(0, 3);

  let verdict = '';
  if (testCase.expect) {
    checked++;
    const rank = hits.findIndex((h) => h.chunk.breadcrumb.toLowerCase().includes(testCase.expect!.toLowerCase()));
    const ok = rank >= 0 && rank < 5;
    if (ok) passed++;
    verdict = ok ? `  ✓ expected passage at rank ${rank + 1}` : `  ✗ "${testCase.expect}" not in top 5`;
  } else if (testCase.absent) {
    verdict = `  · not in the document — the model should decline (top score ${hits[0]?.score.toFixed(1) ?? '0'})`;
  }

  console.log(`\n${testCase.q}${verdict}`);
  console.log(`  ${sources.length} passages, ~${tokensUsed} tokens of context`);
  for (const [i, hit] of top.entries()) {
    console.log(`    ${i + 1}. ${hit.score.toFixed(1).padStart(5)}  ${hit.chunk.breadcrumb.slice(0, 84)}`);
  }
}

console.log(`\n${'─'.repeat(78)}`);
console.log(`${passed}/${checked} expected passages retrieved in the top 5.\n`);
if (passed < checked) process.exitCode = 1;
