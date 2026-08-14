/**
 * build-graph.mjs — measure the knowledge graph from the document.
 *
 * The vocabulary is curated (scripts/data/entities.mjs); everything else here is
 * measured. Each entity's weight is how often the document actually discusses
 * it, its links are the passages it appears in, and its untyped edges are real
 * co-occurrence within a single chunk — which is a tight enough window that two
 * entities sharing one usually are being discussed together, not merely filed
 * near each other.
 *
 * Curated relations are layered on top as labelled, directed edges. They carry
 * the document's argument, which co-occurrence alone cannot express: "oxygen
 * near Australia" and "galcanezumab failed in chronic CH" are the same shape to
 * a co-occurrence counter and completely different claims to a reader.
 */

import fs from 'node:fs';
import path from 'node:path';
import { PATHS } from './config.mjs';
import { ENTITIES, ENTITY_TYPES, RELATIONS } from './data/entities.mjs';

const chunksFile = path.join(PATHS.publicDir, 'search', 'chunks.json');
if (!fs.existsSync(chunksFile)) {
  console.error('build-graph: run `npm run chunks` first — the graph is measured from the chunk index.');
  process.exit(1);
}
const { chunks } = JSON.parse(fs.readFileSync(chunksFile, 'utf8'));

/* --------------------------------------------------------------- matchers */

/**
 * Compile each entity's patterns into one regex. Short acronyms stay
 * case-sensitive: matching /\bATI\b/i would hit "ati" inside ordinary words and
 * /\bICON\b/i would swallow every "icon".
 */
function compile(entity) {
  const sources = entity.match.map((m) => {
    if (m instanceof RegExp) return { source: m.source, flags: m.flags };
    const escaped = m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const isShortAcronym = m.length < 5 && m === m.toUpperCase() && /^[A-Z0-9()\-.]+$/.test(m);
    return { source: `\\b${escaped}\\b`, flags: isShortAcronym ? '' : 'i' };
  });
  const caseSensitive = sources.filter((s) => !s.flags.includes('i'));
  const caseInsensitive = sources.filter((s) => s.flags.includes('i'));
  return {
    cs: caseSensitive.length ? new RegExp(caseSensitive.map((s) => s.source).join('|'), 'g') : null,
    ci: caseInsensitive.length ? new RegExp(caseInsensitive.map((s) => s.source).join('|'), 'gi') : null,
  };
}

const compiled = new Map(ENTITIES.map((e) => [e.id, compile(e)]));

function countIn(text, id) {
  const { cs, ci } = compiled.get(id);
  let n = 0;
  if (cs) n += (text.match(cs) || []).length;
  if (ci) n += (text.match(ci) || []).length;
  return n;
}

/* ------------------------------------------------------------- measurement */

const nodes = new Map(
  ENTITIES.map((e) => [
    e.id,
    {
      id: e.id,
      label: e.label,
      type: e.type,
      mentions: 0,
      chunks: 0,
      // Where to send a reader who clicks the node: the passages that discuss it
      // most, best-first.
      links: [],
      parts: new Set(),
      evidenceTags: new Map(),
    },
  ])
);

const pairCounts = new Map();
const pairEvidence = new Map();

for (const chunk of chunks) {
  // Reference lists are link inventories; counting entity hits there inflates
  // every drug name without indicating the document discusses it there.
  if (chunk.type === 'references') continue;

  const present = [];
  for (const entity of ENTITIES) {
    const n = countIn(chunk.text, entity.id);
    if (!n) continue;
    present.push(entity.id);

    const node = nodes.get(entity.id);
    node.mentions += n;
    node.chunks += 1;
    node.parts.add(chunk.partLabel);
    for (const tag of chunk.evidenceTags) {
      node.evidenceTags.set(tag, (node.evidenceTags.get(tag) || 0) + 1);
    }
    node.links.push({
      url: chunk.url,
      breadcrumb: chunk.breadcrumb,
      part: chunk.partLabel,
      weight: n,
      evidenceTags: chunk.evidenceTags,
    });
  }

  for (let i = 0; i < present.length; i++) {
    for (let j = i + 1; j < present.length; j++) {
      const key = [present[i], present[j]].sort().join('|');
      pairCounts.set(key, (pairCounts.get(key) || 0) + 1);
      if (!pairEvidence.has(key)) pairEvidence.set(key, []);
      if (pairEvidence.get(key).length < 6) {
        pairEvidence.get(key).push({ url: chunk.url, breadcrumb: chunk.breadcrumb });
      }
    }
  }
}

/* ------------------------------------------------------------------- edges */

const relationKeys = new Set(RELATIONS.map(([a, b]) => [a, b].sort().join('|')));

const edges = [];

// Curated relations first — these are always drawn, whatever their co-occurrence.
for (const [source, target, label, claim] of RELATIONS) {
  if (!nodes.has(source) || !nodes.has(target)) {
    console.warn(`  WARNING: relation references unknown entity: ${source} -> ${target}`);
    continue;
  }
  const key = [source, target].sort().join('|');
  edges.push({
    source,
    target,
    label,
    claim,
    kind: 'stated',
    weight: pairCounts.get(key) || 1,
    passages: pairEvidence.get(key) || [],
  });
}

/**
 * Co-occurrence edges, thresholded. Without a floor the graph becomes a hairball
 * in which every drug touches every jurisdiction; the threshold rises with how
 * common the two entities are, so a link between two rarely-mentioned entities
 * still counts while "Australia near oxygen" has to clear a real bar.
 */
const MIN_CO = 3;
for (const [key, count] of pairCounts) {
  if (relationKeys.has(key)) continue;
  const [a, b] = key.split('|');
  const na = nodes.get(a);
  const nb = nodes.get(b);
  if (!na || !nb) continue;

  // Normalised association: how much more often these two appear together than
  // their individual frequencies would predict.
  const expected = (na.chunks * nb.chunks) / chunks.length;
  const lift = count / Math.max(expected, 0.5);
  if (count < MIN_CO || lift < 1.2) continue;

  edges.push({
    source: a,
    target: b,
    label: null,
    claim: `Discussed together in ${count} passages.`,
    kind: 'cooccurrence',
    weight: count,
    lift: Number(lift.toFixed(2)),
    passages: pairEvidence.get(key) || [],
  });
}

/* ------------------------------------------------------------------- output */

const outNodes = [...nodes.values()]
  .filter((n) => n.chunks > 0)
  .map((n) => ({
    id: n.id,
    label: n.label,
    type: n.type,
    typeLabel: ENTITY_TYPES[n.type]?.label ?? n.type,
    colour: ENTITY_TYPES[n.type]?.colour ?? '#888',
    mentions: n.mentions,
    passages: n.chunks,
    parts: [...n.parts],
    evidenceTags: Object.fromEntries([...n.evidenceTags].sort((a, b) => b[1] - a[1])),
    links: n.links.sort((a, b) => b.weight - a.weight).slice(0, 12),
  }));

const present = new Set(outNodes.map((n) => n.id));
const outEdges = edges.filter((e) => present.has(e.source) && present.has(e.target));

const dropped = ENTITIES.filter((e) => !present.has(e.id));

const graph = {
  generatedAt: new Date().toISOString(),
  types: ENTITY_TYPES,
  nodes: outNodes,
  edges: outEdges,
};

fs.mkdirSync(path.join(PATHS.publicDir, 'search'), { recursive: true });
fs.writeFileSync(path.join(PATHS.publicDir, 'search', 'graph.json'), JSON.stringify(graph));

/* ------------------------------------------------------------------ report */

const byType = {};
for (const n of outNodes) byType[n.type] = (byType[n.type] || 0) + 1;
const stated = outEdges.filter((e) => e.kind === 'stated').length;

console.log(`\ngraph: ${outNodes.length} nodes, ${outEdges.length} edges (${stated} stated, ${outEdges.length - stated} co-occurrence)`);
console.log(`  by type  ${Object.entries(byType).map(([k, v]) => `${k} ${v}`).join('  ')}`);
console.log(`\n  most-discussed:`);
for (const n of [...outNodes].sort((a, b) => b.passages - a.passages).slice(0, 10)) {
  console.log(`    ${String(n.passages).padStart(4)} passages  ${n.label}`);
}
if (dropped.length) {
  console.log(`\n  not found in the document (${dropped.length}): ${dropped.map((d) => d.id).join(', ')}`);
}
console.log('');
