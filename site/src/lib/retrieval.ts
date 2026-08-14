/**
 * Retrieval over the document.
 *
 * Lexical (BM25) rather than vector search, which is the right call for this
 * corpus rather than a compromise. The document's vocabulary is highly
 * distinctive — galcanezumab, sphenopalatine, PACAP, verapamil — and exact term
 * matching on names like those beats embedding similarity, which tends to blur
 * drug names within a class together. It also costs nothing to run, needs no
 * embedding API, and produces identical results on every rebuild.
 *
 * Three adjustments sit on top of plain BM25:
 *   - a phrase bonus, so "high flow oxygen" outranks three separate hits;
 *   - reference lists are demoted, being inventories of links rather than prose;
 *   - results are diversified across pages, so one long section cannot fill the
 *     entire context window and hide a better answer elsewhere.
 */

// Explicit extension: Vite resolves it either way, but Node's type-stripping
// (used by the offline retrieval and eval scripts) requires it.
import { expansionTerms } from './synonyms.ts';

export type Chunk = {
  id: string;
  text: string;
  breadcrumb: string;
  heading: string;
  part: string;
  partLabel: string;
  pageTitle: string;
  url: string;
  type: 'prose' | 'table' | 'diagram' | 'references';
  evidenceTags: string[];
  tokens: number;
};

const STOPWORDS = new Set(
  ('a an and are as at be but by for from has have how i in is it its of on or that the this to was what when where which who why with you your' +
    ' do does did can could should would will may might must about into than then there their them these those it\'s')
    .split(' ')
);

/** Keeps hyphens and internal dots so "BOL-148" and "3.1" survive as single terms. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’']/g, '')
    .split(/[^a-z0-9µ.\-]+/)
    .map((t) => t.replace(/^[.\-]+|[.\-]+$/g, ''))
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

export type Index = {
  chunks: Chunk[];
  docFreq: Map<string, number>;
  termFreq: Map<string, number>[];
  lengths: number[];
  avgLength: number;
  /** Terms appearing in each chunk's breadcrumb — its section path. */
  headingTerms: Set<string>[];
};

/**
 * Build the index structures from a chunk list. Shared by the Worker and by the
 * offline retrieval check, so what gets tested is what actually runs.
 */
export function buildIndex(chunks: Chunk[]): Index {
  const docFreq = new Map<string, number>();
  const termFreq: Map<string, number>[] = [];
  const lengths: number[] = [];
  const headingTerms: Set<string>[] = [];

  for (const chunk of chunks) {
    const tokens = tokenize(chunk.text);
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    for (const t of tf.keys()) docFreq.set(t, (docFreq.get(t) ?? 0) + 1);
    termFreq.push(tf);
    lengths.push(tokens.length);
    headingTerms.push(new Set(tokenize(chunk.breadcrumb)));
  }

  return {
    chunks,
    docFreq,
    termFreq,
    lengths,
    headingTerms,
    avgLength: lengths.reduce((a, b) => a + b, 0) / Math.max(lengths.length, 1),
  };
}

let cached: Index | null = null;
let loading: Promise<Index> | null = null;

/**
 * Build the index once per isolate. Cloudflare keeps an isolate warm across
 * requests, so this cost is paid on cold start only.
 */
export async function getIndex(assetsFetch: (req: Request) => Promise<Response>, origin: string): Promise<Index> {
  if (cached) return cached;
  if (loading) return loading;

  loading = (async () => {
    const res = await assetsFetch(new Request(`${origin}/search/chunks.json`));
    if (!res.ok) throw new Error(`chunk index unavailable (${res.status})`);
    const { chunks } = (await res.json()) as { chunks: Chunk[] };
    cached = buildIndex(chunks);
    return cached;
  })();

  try {
    return await loading;
  } finally {
    loading = null;
  }
}

const K1 = 1.2;
const B = 0.75;

/** How much a term appearing in a section's own heading path is worth. */
const HEADING_BOOST = 2.2;

/** Expansion terms count for less than the words the reader actually typed. */
const EXPANSION_WEIGHT = 0.55;

export type Hit = { chunk: Chunk; score: number };

export function search(index: Index, query: string, limit = 8): Hit[] {
  const terms = tokenize(query);
  if (!terms.length) return [];

  // Bridge everyday phrasing to the document's clinical vocabulary.
  const expanded = expansionTerms(terms);
  const weighted: [string, number][] = [
    ...terms.map((t) => [t, 1] as [string, number]),
    ...expanded.map((t) => [t, EXPANSION_WEIGHT] as [string, number]),
  ];

  const { chunks, docFreq, termFreq, lengths, avgLength, headingTerms } = index;
  const N = chunks.length;
  const phrase = query.toLowerCase().trim();
  const usePhrase = phrase.split(/\s+/).length >= 2;

  const scored: Hit[] = chunks.map((chunk, i) => {
    let score = 0;
    for (const [term, weight] of weighted) {
      const tf = termFreq[i].get(term);
      if (!tf) continue;
      const df = docFreq.get(term) ?? 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const norm = tf * (K1 + 1);
      const denom = tf + K1 * (1 - B + (B * lengths[i]) / avgLength);
      let termScore = idf * (norm / denom);

      // A section actually *about* the term beats one that mentions it in
      // passing. Section titles in this document are unusually descriptive, so
      // this is a strong signal — it is what lifts "1.1 High-Flow Oxygen" above
      // the dozens of pages that merely reference oxygen.
      if (headingTerms[i].has(term)) termScore *= HEADING_BOOST;

      score += termScore * weight;
    }

    // Reward a literal phrase hit — "high-flow oxygen" as a unit means more than
    // the three words scattered through a paragraph.
    if (usePhrase && score > 0 && chunk.text.toLowerCase().includes(phrase)) score *= 1.5;

    // Reference lists match drug names constantly without explaining anything.
    if (chunk.type === 'references') score *= 0.55;

    return { chunk, score };
  });

  const ranked = scored.filter((h) => h.score > 0).sort((a, b) => b.score - a.score);

  // Diversify: at most three passages from any one page, so a single long
  // section cannot crowd out a better answer elsewhere in the document.
  const perPage = new Map<string, number>();
  const picked: Hit[] = [];
  const overflow: Hit[] = [];

  for (const hit of ranked) {
    if (picked.length >= limit) break;
    const page = hit.chunk.url.split('#')[0];
    const n = perPage.get(page) ?? 0;
    if (n >= 3) {
      overflow.push(hit);
      continue;
    }
    perPage.set(page, n + 1);
    picked.push(hit);
  }
  for (const hit of overflow) {
    if (picked.length >= limit) break;
    picked.push(hit);
  }

  return picked;
}

/**
 * Assemble the retrieved passages into the numbered context the model reads.
 * Numbering is what makes citation checkable: the model cites [3], and the UI
 * can resolve [3] to a real URL rather than trusting a title it invented.
 */
export function buildContext(hits: Hit[], tokenBudget = 6000) {
  const blocks: string[] = [];
  const sources: { n: number; url: string; breadcrumb: string; evidenceTags: string[] }[] = [];
  let used = 0;

  hits.forEach((hit) => {
    if (used + hit.chunk.tokens > tokenBudget) return;
    const n = blocks.length + 1;
    used += hit.chunk.tokens;
    blocks.push(
      `[${n}] ${hit.chunk.breadcrumb}\n` +
        (hit.chunk.evidenceTags.length ? `Evidence classes present: ${hit.chunk.evidenceTags.join(', ')}\n` : '') +
        `---\n${hit.chunk.text}`
    );
    sources.push({
      n,
      url: hit.chunk.url,
      breadcrumb: hit.chunk.breadcrumb,
      evidenceTags: hit.chunk.evidenceTags,
    });
  });

  return { context: blocks.join('\n\n'), sources, tokensUsed: used };
}
