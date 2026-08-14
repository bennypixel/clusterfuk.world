/**
 * build-chunks.mjs — the retrieval index the assistant answers from.
 *
 * Chunking follows the document's own structure rather than a fixed window.
 * The master reference is written as a hierarchy of numbered sections, most of
 * them a self-contained argument about one thing, so a heading and its body is
 * already the right unit of retrieval. Fixed-size windows would cut across those
 * boundaries and strand figures away from the study they belong to.
 *
 * Three rules do most of the work:
 *
 *   Breadcrumbs are prepended to every chunk. A passage reading "78% at 15
 *   minutes versus 20% on air" is ambiguous alone and unambiguous under
 *   "Treatment › High-flow oxygen › Evidence base". Retrieval quality depends on
 *   this more than on anything else here.
 *
 *   Tables are never split. Several of the document's most useful passages are
 *   comparison tables, and half a table is worse than none.
 *
 *   Evidence tags travel with the chunk, so the assistant can tell the reader
 *   whether an answer rests on a randomised trial or a forum thread.
 */

import fs from 'node:fs';
import path from 'node:path';
import { PATHS, EVIDENCE_TAGS } from './config.mjs';
import { parseHeadings, stripSectionNumber, toPlainText, evidenceTags } from './lib/markdown.mjs';

const TARGET_TOKENS = 500;   // preferred chunk size
const MAX_TOKENS = 900;      // hard ceiling before a section is subdivided
const MIN_TOKENS = 90;       // below this, fold into a neighbour

const estimateTokens = (s) => Math.ceil(s.length / 4);

const master = fs.readFileSync(PATHS.master, 'utf8');
const { lines } = parseHeadings(master);
const manifest = JSON.parse(fs.readFileSync(path.join(PATHS.generated, 'manifest.json'), 'utf8'));

const slice = (from, to) => lines.slice(from, to).join('\n').trim();

/* ------------------------------------------------------------ block splitter */

const RULE_RE = /^\s*(-{3,}|\*{3,}|_{3,})\s*$/;
const LIST_ITEM_RE = /^\s*(?:[-*+]\s|\d+[a-z]?[.)]\s)/;

/**
 * Split a section body into atomic blocks. Fenced code and table rows each stay
 * whole; prose splits on blank lines; and every list item starts a new block.
 *
 * The list rule matters because the per-Part reference lists run to two hundred
 * consecutive lines with no blank line between them — without it, an entire
 * reference list becomes one indivisible block several thousand tokens long.
 * Splitting per item costs nothing, because the packer immediately recombines
 * them up to the target size.
 */
function toBlocks(md) {
  const src = md.split('\n');
  const blocks = [];
  let buf = [];
  let mode = 'prose';

  const flush = () => {
    const text = buf.join('\n').trim();
    // Horizontal rules are separators, not content.
    if (text && !RULE_RE.test(text)) blocks.push({ text, kind: mode === 'prose' ? 'prose' : mode });
    buf = [];
    mode = 'prose';
  };

  for (const line of src) {
    const isTableRow = /^\s*\|/.test(line);
    const isFence = /^\s*(```|~~~)/.test(line);

    if (mode === 'fence') {
      buf.push(line);
      if (isFence) flush();
      continue;
    }
    if (isFence) {
      flush();
      mode = 'fence';
      buf.push(line);
      continue;
    }
    if (isTableRow) {
      if (mode !== 'table') {
        flush();
        mode = 'table';
      }
      buf.push(line);
      continue;
    }
    if (mode === 'table') flush();

    if (line.trim() === '') {
      flush();
      continue;
    }
    if (LIST_ITEM_RE.test(line) && buf.length) flush();
    buf.push(line);
  }
  flush();
  return blocks;
}

/**
 * A table longer than the ceiling is split by rows, with the header repeated on
 * each part so every piece is readable on its own. Nothing in the document needs
 * this today; it is here because the document grows monthly and a silently
 * truncated table would be an invisible failure.
 */
function splitOversizedTable(block) {
  if (block.kind !== 'table' || estimateTokens(block.text) <= MAX_TOKENS) return [block];

  const rows = block.text.split('\n');
  const headerDepth = rows.findIndex((r) => /^\s*\|[\s:|-]+\|\s*$/.test(r));
  if (headerDepth < 0) return [block];

  const header = rows.slice(0, headerDepth + 1);
  const body = rows.slice(headerDepth + 1);
  const headerTokens = estimateTokens(header.join('\n'));

  const parts = [];
  let group = [];
  let tokens = headerTokens;
  for (const row of body) {
    const t = estimateTokens(row);
    if (group.length && tokens + t > MAX_TOKENS) {
      parts.push({ kind: 'table', text: [...header, ...group].join('\n') });
      group = [];
      tokens = headerTokens;
    }
    group.push(row);
    tokens += t;
  }
  if (group.length) parts.push({ kind: 'table', text: [...header, ...group].join('\n') });
  return parts;
}

/**
 * Pack blocks into chunks of roughly TARGET_TOKENS, never splitting a block and
 * never exceeding MAX_TOKENS unless a single block already does. When a section
 * has to be split, the last paragraph carries over so a claim separated from its
 * qualifier still retrieves with it.
 */
function packBlocks(blocks) {
  const out = [];
  let current = [];
  let tokens = 0;

  for (const block of blocks) {
    const t = estimateTokens(block.text);
    if (current.length && tokens + t > MAX_TOKENS) {
      out.push(current);
      const tail = current[current.length - 1];
      current = tail.kind === 'prose' && estimateTokens(tail.text) < 200 ? [tail] : [];
      tokens = current.reduce((n, b) => n + estimateTokens(b.text), 0);
    }
    current.push(block);
    tokens += t;
    if (tokens >= TARGET_TOKENS) {
      out.push(current);
      current = [];
      tokens = 0;
    }
  }
  if (current.length) out.push(current);
  return out;
}

/* ------------------------------------------------------------------ chunking */

const chunks = [];
let seq = 0;

for (const part of manifest.parts) {
  for (const page of part.pages) {
    // Sections within the page, in document order, each owning the text between
    // its heading and the next heading of any level.
    const sections = [];
    const hs = page.headings;

    if (!hs.length) {
      sections.push({ heading: null, from: page.sourceFrom + 1, to: page.sourceTo, path: [] });
    } else {
      const lead = slice(page.sourceFrom + 1, hs[0].line);
      if (lead) sections.push({ heading: null, from: page.sourceFrom + 1, to: hs[0].line, path: [] });

      for (let i = 0; i < hs.length; i++) {
        const h = hs[i];
        const bodyEnd = i + 1 < hs.length ? hs[i + 1].line : page.sourceTo;
        // Ancestor headings give the section its path within the page.
        const pathParts = [];
        for (let j = i - 1; j >= 0; j--) {
          if (hs[j].level < h.level && (!pathParts.length || hs[j].level < pathParts[0].level)) {
            pathParts.unshift(hs[j]);
          }
        }
        sections.push({
          heading: h,
          from: h.line + 1,
          to: bodyEnd,
          path: pathParts.map((p) => stripSectionNumber(p.text)),
        });
      }
    }

    for (const section of sections) {
      const body = slice(section.from, section.to);
      if (!body) continue;

      const headingText = section.heading ? section.heading.text : page.title;
      const anchor = section.heading ? section.heading.anchor : null;
      const breadcrumb = [
        part.label,
        page.title,
        ...section.path,
        section.heading ? stripSectionNumber(section.heading.text) : null,
      ]
        .filter(Boolean)
        // Collapse the common case where a page title and its only heading repeat.
        .filter((v, i, a) => a.indexOf(v) === i)
        .join(' › ');

      const packs = packBlocks(toBlocks(body).flatMap(splitOversizedTable));
      if (!packs.length) continue;

      packs.forEach((blocks, i) => {
        const raw = blocks.map((b) => b.text).join('\n\n');
        const kinds = new Set(blocks.map((b) => b.kind));
        const type = page.isReferences
          ? 'references'
          : kinds.has('fence')
            ? 'diagram'
            : kinds.has('table') && kinds.size === 1
              ? 'table'
              : 'prose';

        chunks.push({
          id: `c${String(++seq).padStart(4, '0')}`,
          // The text the retriever matches against and the model reads. The
          // breadcrumb is part of it deliberately — it is what makes an isolated
          // figure interpretable.
          text: `${breadcrumb}\n\n${raw}`,
          breadcrumb,
          heading: stripSectionNumber(headingText),
          sectionNumber: section.heading?.number ?? null,
          part: part.slug,
          partLabel: part.label,
          pageTitle: page.title,
          url: anchor ? `${page.url}#${anchor}` : page.url,
          type,
          evidenceTags: evidenceTags(raw, EVIDENCE_TAGS),
          tokens: estimateTokens(raw),
          partOf: packs.length > 1 ? { index: i + 1, of: packs.length } : null,
        });
      });
    }
  }
}

/* --------------------------------------------- fold stubs into their neighbour */

const merged = [];
for (const chunk of chunks) {
  const prev = merged[merged.length - 1];
  const mergeable =
    prev &&
    chunk.tokens < MIN_TOKENS &&
    prev.url.split('#')[0] === chunk.url.split('#')[0] &&
    prev.tokens + chunk.tokens <= MAX_TOKENS &&
    prev.type === chunk.type;

  if (mergeable) {
    prev.text += `\n\n${chunk.heading !== prev.heading ? `${chunk.heading}\n\n` : ''}${chunk.text.split('\n\n').slice(1).join('\n\n')}`;
    prev.tokens += chunk.tokens;
    prev.evidenceTags = [...new Set([...prev.evidenceTags, ...chunk.evidenceTags])];
  } else {
    merged.push(chunk);
  }
}

/* --------------------------------------------------------------------- write */

const outDir = path.join(PATHS.publicDir, 'search');
fs.mkdirSync(outDir, { recursive: true });

const payload = {
  generatedAt: new Date().toISOString(),
  source: manifest.source,
  documentWords: manifest.stats.words,
  chunkCount: merged.length,
  chunks: merged,
};
fs.writeFileSync(path.join(outDir, 'chunks.json'), JSON.stringify(payload));

/* -------------------------------------------------------------------- report */

const byType = {};
const byPart = {};
for (const c of merged) {
  byType[c.type] = (byType[c.type] || 0) + 1;
  byPart[c.partLabel] = (byPart[c.partLabel] || 0) + 1;
}
const tokens = merged.map((c) => c.tokens).sort((a, b) => a - b);
const pct = (p) => tokens[Math.floor((tokens.length - 1) * p)];
const bytes = fs.statSync(path.join(outDir, 'chunks.json')).size;

console.log(`\nchunks: ${merged.length} from ${manifest.stats.words.toLocaleString()} words  (${(bytes / 1024).toFixed(0)} KB index)`);
console.log(`  tokens/chunk  min ${tokens[0]}  p50 ${pct(0.5)}  p90 ${pct(0.9)}  max ${tokens[tokens.length - 1]}`);
console.log(`  by type       ${Object.entries(byType).map(([k, v]) => `${k} ${v}`).join('  ')}`);
console.log(`  oversized     ${merged.filter((c) => c.tokens > MAX_TOKENS).length} (single blocks that cannot be split — tables and diagrams)`);
console.log(`  untagged      ${merged.filter((c) => !c.evidenceTags.length && c.type === 'prose').length} prose chunks carry no evidence tag`);
console.log('');
for (const [label, n] of Object.entries(byPart)) console.log(`    ${String(n).padStart(4)}  ${label}`);
console.log('');

fs.writeFileSync(
  path.join(PATHS.generated, 'chunk-stats.json'),
  JSON.stringify({ count: merged.length, bytes, byType, byPart, tokenPercentiles: { p50: pct(0.5), p90: pct(0.9) } }, null, 2)
);
