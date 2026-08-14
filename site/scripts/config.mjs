/**
 * Shared configuration for the content pipeline.
 *
 * The master markdown file is the single source of truth. Everything the site
 * shows — pages, search index, chunk index, knowledge graph, exports — is
 * derived from it by the scripts in this directory. Editing the master file and
 * re-running `npm run build` is the entire monthly update workflow.
 */

import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));

export const PATHS = {
  root: path.resolve(here, '..', '..'),
  master: path.resolve(here, '..', '..', 'cluster-headache-master-reference.md'),
  docs: path.resolve(here, '..', 'src', 'content', 'docs'),
  // Hand-written pages, copied into the docs collection during the build. Kept
  // separate so the generated directory can be wiped and rebuilt freely.
  staticPages: path.resolve(here, '..', 'content-static'),
  generated: path.resolve(here, '..', 'src', 'generated'),
  publicDir: path.resolve(here, '..', 'public'),
};

export const SITE = {
  title: 'Cluster Headache: The Master Reference',
  shortTitle: 'CH Master Reference',
  url: 'https://clusterfuk.world',
  description:
    'An independent, continuously updated reference on cluster headache — evidence-tagged, sourced, and honest about what is contested.',
};

/**
 * Stable URL slugs for the top-level (`#`) sections.
 *
 * These are curated rather than derived because public reference pages get
 * linked to from elsewhere, and a URL that changes when a heading is reworded
 * is a broken link. Keys are matched against the start of the heading text.
 * Anything unmatched falls back to an auto-generated slug and prints a warning.
 */
export const PART_SLUGS = [
  ['Part I', 'history-and-nature'],
  ['Part II', 'mechanism'],
  ['Part III', 'epidemiology'],
  ['Part IV', 'diagnosis'],
  ['Part V', 'treatment'],
  ['Part VI', 'citizen-science'],
  ['Part VII', 'frontier'],
  ['Unresolved Conflicts', 'unresolved-conflicts'],
  ['Open Questions', 'open-questions'],
  ["Editor's Queries", 'editors-queries'],
  ['Watchlist', 'watchlist'],
  ['Changelog', 'changelog'],
];

/** Short labels for the sidebar, keyed by part slug. */
export const PART_LABELS = {
  '': 'Start here',
  'history-and-nature': 'I · History & Nature',
  mechanism: 'II · Mechanism',
  epidemiology: 'III · Epidemiology',
  diagnosis: 'IV · Diagnosis & Differentials',
  treatment: 'V · Treatment',
  'citizen-science': 'VI · Citizen Science',
  frontier: 'VII · The Frontier',
};

/** Top-level sections that are a single page regardless of length. */
export const BACK_MATTER = new Set([
  'unresolved-conflicts',
  'open-questions',
  'editors-queries',
  'watchlist',
  'changelog',
]);

/**
 * Page-splitting thresholds, in words.
 *
 * A Part longer than MAX_PART_WORDS is split at its `##` sections; a section
 * longer than MAX_SECTION_WORDS is split again at `###`. The second threshold
 * is deliberately higher — Parts should break into their natural sections
 * readily, but a coherent section (high-flow oxygen, say) is better read whole
 * with a good in-page contents list than fragmented across six pages.
 *
 * Only genuinely trivial fragments are merged into their predecessor. A short
 * section with a distinct title is still a legitimate page, and burying it
 * under a neighbour's heading hides it from the sidebar.
 */
export const SPLIT = {
  MAX_PART_WORDS: 3200,
  MAX_SECTION_WORDS: 6500,
  MIN_PAGE_WORDS: 250,
};

/**
 * Cross-reference (`§x.y`) resolution scopes.
 *
 * Section numbers restart per Part, so a pointer normally resolves inside its
 * own Part. Two exceptions:
 *
 * NAMESPACES — Parts I, II and III were split out of a single source chapter
 * and share one numbering run (§1–2 in I, §3 in II, §4 in III), so pointers
 * legitimately cross between them.
 *
 * CONSOLIDATED — the back-matter sections summarise the whole document, so
 * their pointers are expected to reach into any Part.
 *
 * Anything else pointing outside its own Part is treated as drift (the master
 * document discloses this in Editor's Queries) and left as plain text rather
 * than turned into a confidently wrong link.
 */
export const XREF = {
  NAMESPACES: [['history-and-nature', 'mechanism', 'epidemiology']],
  CONSOLIDATED: new Set(['unresolved-conflicts', 'open-questions', 'watchlist']),
  // Editor's Queries quotes broken pointers as its subject matter. Linking them
  // would turn a description of a problem into an instance of it.
  NO_LINK: new Set(['editors-queries']),
};

export const EVIDENCE_TAGS = [
  'PEER-REVIEWED',
  'PREPRINT/TRIAL',
  'CITIZEN-SCIENCE',
  'COMMUNITY-REPORT',
  'HISTORICAL/CULTURAL',
  'OFFICIAL/POLICY',
];
