/**
 * build-content.mjs — split the master reference into site pages.
 *
 * Reads cluster-headache-master-reference.md and emits:
 *   src/content/docs/<part>/<page>.md   Starlight pages
 *   src/generated/manifest.json         page + heading map (feeds chunks, graph, exports)
 *   src/generated/sidebar.json          Starlight sidebar config
 *
 * Nothing factual is altered. The only rewrites are navigational: heading levels
 * are shifted so each page starts at h2, `[^n]` footnote markers become live
 * links into the relevant reference list, and `§x.y` cross-references become
 * links where — and only where — the target resolves unambiguously within the
 * same Part.
 */

import fs from 'node:fs';
import path from 'node:path';
import { PATHS, SITE, PART_SLUGS, PART_LABELS, BACK_MATTER, SPLIT, XREF, EVIDENCE_TAGS } from './config.mjs';
import {
  parseHeadings,
  buildTree,
  stripSectionNumber,
  sectionNumber,
  anchorSlug,
  pageSlug,
  stripLeadingLabel,
  wordCount,
  toPlainText,
  shiftHeadings,
  trimBody,
  evidenceTags,
} from './lib/markdown.mjs';

const source = fs.readFileSync(PATHS.master, 'utf8');
const { lines, headings } = parseHeadings(source);
const slice = (from, to) => lines.slice(from, to).join('\n');

const warnings = [];
const stats = {
  footnotesLinked: 0,
  sectionRefsLinked: 0,
  sectionRefsCrossPart: 0,
  sectionRefsUnresolved: [],
};

/* ---------------------------------------------------------------- structure */

const tree = buildTree(headings, 1);
if (!tree.length) throw new Error('No level-1 headings found in the master document.');

function partSlugFor(text) {
  // Match the roman numeral exactly — a plain startsWith would let "Part I"
  // swallow Parts II, III and IV.
  const roman = text.match(/^Part\s+([IVXLC]+)\b/i);
  if (roman) {
    const key = `Part ${roman[1].toUpperCase()}`;
    return PART_SLUGS.find(([prefix]) => prefix === key)?.[1] ?? null;
  }
  for (const [prefix, slug] of PART_SLUGS) {
    if (!prefix.startsWith('Part ') && text.startsWith(prefix)) return slug;
  }
  return null;
}

/** Plan the pages for one top-level section. */
function planPart(node, partSlug, partTitle) {
  const full = slice(node.line, node.endLine);
  const singlePage = () => [{
    title: node.text,
    headingNode: node,
    from: node.line,
    to: node.endLine,
    shiftBy: 1 - node.level,
    isIndex: true,
  }];

  if (BACK_MATTER.has(partSlug)) return singlePage();
  if (wordCount(full) <= SPLIT.MAX_PART_WORDS || !node.children.length) return singlePage();

  const pages = [];
  const introTo = node.children[0].line;
  const intro = trimBody(slice(node.line + 1, introTo));

  // The Part's own introduction becomes the group's index page. Even a thin one
  // is kept: the sidebar group needs a landing page to point at.
  pages.push({
    title: partTitle,
    headingNode: node,
    from: node.line,
    to: introTo,
    shiftBy: 1 - node.level,
    isIndex: true,
    thinIntro: wordCount(intro) < 40,
  });

  for (const child of node.children) {
    const childText = slice(child.line, child.endLine);
    if (wordCount(childText) > SPLIT.MAX_SECTION_WORDS && child.children.length) {
      // Section is too long to read as one page: split it at its own children,
      // keeping the section's lead-in attached to the first resulting page.
      const grandIntroTo = child.children[0].line;
      pages.push({
        title: child.text,
        headingNode: child,
        from: child.line,
        to: grandIntroTo,
        shiftBy: 1 - child.level,
      });
      for (const gc of child.children) {
        pages.push({
          title: gc.text,
          headingNode: gc,
          from: gc.line,
          to: gc.endLine,
          shiftBy: 1 - gc.level,
          parentTitle: child.text,
        });
      }
    } else {
      pages.push({
        title: child.text,
        headingNode: child,
        from: child.line,
        to: child.endLine,
        shiftBy: 1 - child.level,
      });
    }
  }

  return mergeStubs(pages);
}

/**
 * Fold pages below the minimum length into the preceding page, so the sidebar
 * lists substantial sections rather than a scatter of two-paragraph stubs.
 * Reference lists are never merged — they are the target of footnote links.
 */
function mergeStubs(pages) {
  const out = [];
  for (const page of pages) {
    const words = wordCount(slice(page.from, page.to));
    const isRefs = /^References\b/i.test(stripSectionNumber(page.title));
    const prev = out[out.length - 1];
    const canMerge =
      prev &&
      !isRefs &&
      !/^References\b/i.test(stripSectionNumber(prev.title)) &&
      words < SPLIT.MIN_PAGE_WORDS &&
      prev.to === page.from;

    if (canMerge) {
      prev.to = page.to;
      prev.merged = [...(prev.merged || []), page.title];
    } else {
      out.push(page);
    }
  }
  // An index page that is only a stub heading still stays; drop the redundant
  // "thin intro" flag once neighbours have merged into it.
  return out;
}

const parts = [];
for (const node of tree) {
  const isDocTitle = node.line === 0;
  // Front matter lives at the site root rather than under a path segment.
  const partSlug = isDocTitle ? '' : partSlugFor(node.text);
  if (!isDocTitle && !partSlug) {
    warnings.push(`No stable slug configured for top-level heading "${node.text}" — using an auto-generated one. Add it to PART_SLUGS in scripts/config.mjs to lock the URL.`);
  }
  const slug = isDocTitle ? '' : partSlug || pageSlug(node.text);
  const partTitle = isDocTitle ? 'About this reference' : node.text;

  let planned;
  if (isDocTitle) {
    // Front matter: each `##` is its own page; the generated contents page
    // replaces the static Table of Contents.
    planned = node.children
      .filter((c) => !/^table of contents$/i.test(c.text.trim()))
      .map((c) => ({
        title: c.text,
        headingNode: c,
        from: c.line,
        to: c.endLine,
        shiftBy: 1 - c.level,
      }));
  } else {
    planned = planPart(node, slug, partTitle);
  }

  parts.push({ slug, title: node.text, partTitle, node, pages: planned });
}

/* ------------------------------------------------------- global anchor maps */

// Assign URLs before rendering, so cross-reference rewriting can resolve targets.
// A Part that fits on one page owns the Part URL outright (/watchlist/, not
// /watchlist/watchlist/); front matter sits at the site root.
const usedSlugs = new Set();
for (const part of parts) {
  const single = part.pages.length === 1 && part.slug;
  part.pages.forEach((page, i) => {
    let base;
    if (single || (page.isIndex && part.pages.length > 1)) base = 'index';
    else base = pageSlug(page.title) || `section-${i + 1}`;

    const prefix = part.slug ? `${part.slug}/` : '';
    let candidate = `${prefix}${base}`;
    let n = 2;
    while (usedSlugs.has(candidate)) candidate = `${prefix}${base}-${n++}`;
    usedSlugs.add(candidate);

    page.docSlug = candidate;
    page.url = candidate.endsWith('index')
      ? `/${prefix}`
      : `/${candidate}/`;
  });
}

// section number -> page + anchor, both Part-scoped and document-wide.
const sectionIndex = new Map(); // `${partSlug}|${number}` -> { url, anchor, label }
const globalSectionIndex = new Map(); // number -> [{ url, anchor, label }]
const refPageByPart = new Map(); // partSlug -> references page url
const crossRefLog = [];

for (const part of parts) {
  const partLabel = PART_LABELS[part.slug] || stripLeadingLabel(part.title);
  for (const page of part.pages) {
    const inPage = headings.filter((h) => h.line >= page.from && h.line < page.to);
    for (const h of inPage) {
      const num = sectionNumber(h.text);
      if (!num) continue;
      const entry = {
        part: part.slug,
        url: page.url,
        anchor: anchorSlug(h.text),
        label: `${partLabel} · ${h.text}`,
      };
      const key = `${part.slug}|${num}`;
      if (sectionIndex.has(key)) sectionIndex.get(key).ambiguous = true;
      else sectionIndex.set(key, entry);

      if (!globalSectionIndex.has(num)) globalSectionIndex.set(num, []);
      globalSectionIndex.get(num).push(entry);
    }
    if (/^References\b/i.test(stripSectionNumber(page.title))) {
      refPageByPart.set(part.slug, page.url);
    }
  }
}

/* ------------------------------------------------------------ body rewrites */

/** Give each entry in a reference list an anchor so footnotes can target it. */
function anchorReferenceList(md) {
  return md.replace(/^(\s*)(\d+)([a-z]?)\.\s+/gm, (m, indent, n, suffix) =>
    `${indent}${n}${suffix}. <span id="ref-${n}${suffix}"></span>`);
}

/** Turn `[^12]` into a link to entry 12 of this Part's reference list. */
function linkFootnotes(md, partSlug) {
  const refUrl = refPageByPart.get(partSlug);
  if (!refUrl) return md;
  return md.replace(/\[\^(\d+[a-z]?)\]/g, (m, n) => {
    stats.footnotesLinked++;
    return `[${n}](${refUrl}#ref-${n})`;
  });
}

/**
 * Turn `§3.1.4` into a link.
 *
 * Resolution is same-Part first, then across the whole document if exactly one
 * section carries that number. The second pass matters because Parts I–III were
 * split out of a single source chapter and share one numbering run, so Part I
 * legitimately points at §3.6 in Part II.
 *
 * Cross-Part links carry a title attribute naming the destination, so a reader
 * who lands somewhere unexpected can see it immediately. That is deliberate:
 * the master document discloses that some of its own pointers have drifted, and
 * every such link is also written to cross-reference-report.md for review.
 */
function linkSectionRefs(md, partSlug, pageTitle) {
  return md.replace(/§(\d+(?:\.\d+)*)/g, (m, num) => {
    const local = sectionIndex.get(`${partSlug}|${num}`);
    if (local && !local.ambiguous) {
      stats.sectionRefsLinked++;
      crossRefLog.push({ from: partSlug, page: pageTitle, ref: num, scope: 'same-part', to: local.label });
      return `[§${num}](${local.url}#${local.anchor})`;
    }

    if (!XREF.NO_LINK.has(partSlug)) {
      const namespace = XREF.NAMESPACES.find((group) => group.includes(partSlug));
      const candidates = (globalSectionIndex.get(num) || []).filter((entry) =>
        XREF.CONSOLIDATED.has(partSlug) ? true : namespace?.includes(entry.part)
      );
      if (candidates.length === 1) {
        const hit = candidates[0];
        stats.sectionRefsLinked++;
        stats.sectionRefsCrossPart++;
        crossRefLog.push({ from: partSlug, page: pageTitle, ref: num, scope: 'cross-part', to: hit.label });
        return `[§${num}](${hit.url}#${hit.anchor} "${hit.label.replace(/"/g, "'")}")`;
      }
    }

    // Points outside its own Part with no shared numbering run: almost certainly
    // the drift the master document flags. Left as plain text and reported.
    stats.sectionRefsUnresolved.push({
      from: partSlug,
      page: pageTitle,
      ref: num,
      reason: (globalSectionIndex.get(num) || []).length
        ? `exists elsewhere (${(globalSectionIndex.get(num) || []).map((e) => e.label).join('; ')})`
        : 'no section with this number anywhere',
    });
    return m;
  });
}

function describe(md) {
  const text = toPlainText(
    md
      .split('\n')
      .filter((l) => !l.startsWith('#'))
      .join('\n')
  );
  if (!text) return SITE.description;
  const cut = text.slice(0, 190);
  const trimmed = cut.length < text.length ? cut.replace(/\s+\S*$/, '') + '…' : cut;
  return trimmed.replace(/"/g, "'");
}

/* -------------------------------------------------------------------- emit */

/**
 * Before wiping the generated directory, check whether anyone has edited a
 * hand-written page in place. `src/content/docs/` looks exactly like somewhere
 * you would edit the site, and it is destroyed and rebuilt on every run — so
 * silently discarding those edits is a trap worth closing rather than
 * documenting.
 */
if (fs.existsSync(PATHS.docs) && fs.existsSync(PATHS.staticPages)) {
  const edited = fs
    .readdirSync(PATHS.staticPages)
    .filter((file) => /\.mdx?$/.test(file))
    .filter((file) => {
      const generated = path.join(PATHS.docs, file);
      if (!fs.existsSync(generated)) return false;
      return fs.readFileSync(generated, 'utf8') !== fs.readFileSync(path.join(PATHS.staticPages, file), 'utf8');
    });

  if (edited.length) {
    const rescueDir = path.resolve(PATHS.root, 'site', '.astro', 'rescued');
    fs.mkdirSync(rescueDir, { recursive: true });
    for (const file of edited) {
      fs.copyFileSync(path.join(PATHS.docs, file), path.join(rescueDir, file));
    }
    console.error(
      `\n  STOPPED — edits found in the generated directory.\n\n` +
        `  These pages differ from their source in content-static/:\n` +
        edited.map((f) => `    src/content/docs/${f}`).join('\n') +
        `\n\n  That directory is rebuilt from scratch on every build, so continuing\n` +
        `  would have discarded the changes. Copies have been saved to:\n` +
        `    site/.astro/rescued/\n\n` +
        `  Move the edits into site/content-static/ and run again. That is the\n` +
        `  directory to edit — it is version-controlled and survives builds.\n`
    );
    process.exit(1);
  }
}

fs.rmSync(PATHS.docs, { recursive: true, force: true });
fs.mkdirSync(PATHS.docs, { recursive: true });
fs.mkdirSync(PATHS.generated, { recursive: true });

const manifest = { generatedAt: null, source: path.basename(PATHS.master), parts: [] };

for (const part of parts) {
  const partEntry = {
    slug: part.slug,
    title: part.title,
    label: PART_LABELS[part.slug] || stripLeadingLabel(part.title),
    pages: [],
  };

  for (const page of part.pages) {
    const raw = slice(page.from, page.to);
    const isRefs = /^References\b/i.test(stripSectionNumber(page.title));

    // Drop the page's own heading — the frontmatter title renders it — then
    // shift the remaining headings so subsections start at h2.
    const withoutOwnHeading = raw.split('\n').slice(1).join('\n');
    let body = shiftHeadings(withoutOwnHeading, page.shiftBy);
    if (isRefs) body = anchorReferenceList(body);
    body = linkFootnotes(body, part.slug);
    body = linkSectionRefs(body, part.slug, stripLeadingLabel(page.title));
    body = trimBody(body);

    const tags = evidenceTags(raw, EVIDENCE_TAGS);
    const words = wordCount(raw);
    const pageHeadings = headings
      .filter((h) => h.line > page.from && h.line < page.to)
      .map((h) => ({
        level: h.level + page.shiftBy,
        text: h.text,
        anchor: anchorSlug(h.text),
        number: sectionNumber(h.text),
        line: h.line,
        endLine: Math.min(h.endLine, page.to),
      }));

    const title = stripLeadingLabel(page.title);
    const frontmatter = [
      '---',
      `title: ${JSON.stringify(title)}`,
      `description: ${JSON.stringify(describe(body))}`,
      'sidebar:',
      `  label: ${JSON.stringify(sidebarLabel(page, part))}`,
      '---',
      '',
    ].join('\n');

    const outPath = path.join(PATHS.docs, `${page.docSlug}.md`);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, frontmatter + body + '\n', 'utf8');

    partEntry.pages.push({
      slug: page.docSlug,
      url: page.url,
      title,
      sidebarLabel: sidebarLabel(page, part),
      words,
      evidenceTags: tags,
      isReferences: isRefs,
      merged: page.merged || [],
      sourceFrom: page.from,
      sourceTo: page.to,
      headings: pageHeadings,
    });
  }

  manifest.parts.push(partEntry);
}

/** Sidebar labels keep the section number — it is how the document refers to itself. */
function sidebarLabel(page, part) {
  if (page.isIndex && part.pages.length > 1) return 'Overview';
  const num = sectionNumber(page.title);
  const text = stripSectionNumber(stripLeadingLabel(page.title));
  return num ? `${num} ${text}` : text;
}

/* --------------------------------------------------- generated index pages */

const contentsBody = manifest.parts
  .map((part) => {
    const items = part.pages
      .map((p) => {
        const subs = p.headings
          .filter((h) => h.level === 2)
          .map((h) => `    - [${stripSectionNumber(h.text)}](${p.url}#${h.anchor})`)
          .join('\n');
        return `- [${p.sidebarLabel === 'Overview' ? p.title : p.sidebarLabel}](${p.url})${subs ? '\n' + subs : ''}`;
      })
      .join('\n');
    return `## ${part.label}\n\n${items}`;
  })
  .join('\n\n');

fs.writeFileSync(
  path.join(PATHS.docs, 'contents.md'),
  `---
title: "Full contents"
description: "Every part, section and subsection of the Cluster Headache Master Reference, with direct links."
sidebar:
  label: "Full contents"
  order: 3
tableOfContents: false
---

Generated from the document itself, so it never drifts out of step with the text.

${contentsBody}
`,
  'utf8'
);

/* ------------------------------------------- hand-written pages, copied in */

if (fs.existsSync(PATHS.staticPages)) {
  const copied = fs.readdirSync(PATHS.staticPages).filter((f) => /\.mdx?$/.test(f));
  for (const file of copied) {
    fs.copyFileSync(path.join(PATHS.staticPages, file), path.join(PATHS.docs, file));
  }
  console.log(`  hand-written pages copied: ${copied.length}`);
}

/* -------------------------------------------------------------- sidebar cfg */

// Single-page parts become flat sidebar links rather than a group wrapping one
// identically-named item.
const sidebar = manifest.parts.map((part) =>
  part.pages.length === 1 && part.slug
    ? { label: part.label, link: part.pages[0].url }
    : {
        label: part.label,
        collapsed: part.slug !== '',
        items: part.pages.map((p) => ({ label: p.sidebarLabel, link: p.url })),
      }
);

fs.writeFileSync(path.join(PATHS.generated, 'sidebar.json'), JSON.stringify(sidebar, null, 2));

manifest.generatedAt = new Date().toISOString();
manifest.stats = {
  parts: manifest.parts.length,
  pages: manifest.parts.reduce((n, p) => n + p.pages.length, 0),
  words: manifest.parts.reduce((n, p) => n + p.pages.reduce((m, q) => m + q.words, 0), 0),
  footnotesLinked: stats.footnotesLinked,
  sectionRefsLinked: stats.sectionRefsLinked,
  sectionRefsUnresolved: stats.sectionRefsUnresolved.length,
};
fs.writeFileSync(path.join(PATHS.generated, 'manifest.json'), JSON.stringify(manifest, null, 2));

/* ------------------------------------------------------------------ report */

console.log(`\ncontent: ${manifest.stats.pages} pages across ${manifest.stats.parts} parts, ${manifest.stats.words.toLocaleString()} words\n`);
for (const part of manifest.parts) {
  console.log(`  ${part.label}  (${part.pages.length} page${part.pages.length === 1 ? '' : 's'})`);
  for (const p of part.pages) {
    const merged = p.merged.length ? `  +${p.merged.length} merged` : '';
    console.log(`    ${String(p.words).padStart(6)}w  ${p.url}${merged}`);
  }
}
console.log(`\n  footnote markers linked : ${stats.footnotesLinked}`);
console.log(`  §refs linked            : ${stats.sectionRefsLinked} (${stats.sectionRefsCrossPart} resolved across Parts — see report)`);
console.log(`  §refs left as plain text: ${stats.sectionRefsUnresolved.length}`);

// A reviewable list of every cross-reference that did not resolve within its own
// Part. These are the candidates for correction in the master document.
const crossPart = crossRefLog.filter((r) => r.scope === 'cross-part');
const reportLines = [
  '# Cross-reference resolution report',
  '',
  `Generated ${new Date().toISOString().slice(0, 10)} by \`npm run content\`. Not published — this is a maintenance aid.`,
  '',
  'The master document notes that some of its own `§x.y` pointers reflect an earlier',
  'numbering of their sections. The build links them anyway (a navigable pointer is',
  'more useful than a dead one) but every pointer that did not resolve inside its own',
  'Part is listed here for review. Correcting them in the master document is the fix;',
  'nothing needs to change in the site.',
  '',
  `## Resolved across Parts (${crossPart.length})`,
  '',
  '| In Part | On page | Pointer | Resolved to |',
  '|---|---|---|---|',
  ...crossPart.map((r) => `| ${r.from || '(front matter)'} | ${r.page} | §${r.ref} | ${r.to} |`),
  '',
  `## Unresolved — left as plain text (${stats.sectionRefsUnresolved.length})`,
  '',
  'These point outside their own Part with no shared numbering run, which is the',
  'signature of the drift disclosed in Editor\'s Queries. Each is a candidate for',
  'correction in the master document.',
  '',
  stats.sectionRefsUnresolved.length
    ? ['| In Part | On page | Pointer | Note |', '|---|---|---|---|',
       ...stats.sectionRefsUnresolved.map((r) => `| ${r.from || '(front matter)'} | ${r.page} | §${r.ref} | ${r.reason} |`)].join('\n')
    : '_None._',
  '',
];
fs.writeFileSync(path.join(PATHS.generated, 'cross-reference-report.md'), reportLines.join('\n'), 'utf8');
console.log(`  report written          : src/generated/cross-reference-report.md`);

for (const w of warnings) console.log(`\n  WARNING: ${w}`);
console.log('');
