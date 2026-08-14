/**
 * Markdown structure utilities shared by the content, chunk and graph builders.
 *
 * Everything here is line-based rather than AST-based on purpose: the master
 * document is hand-authored prose with tables, Mermaid blocks and per-part
 * reference lists, and a line-range model lets each builder slice out exactly
 * the region it needs without re-serialising (and subtly altering) the source.
 */

import GithubSlugger from 'github-slugger';

const HEADING_RE = /^(#{1,6})\s+(.+?)\s*$/;
const FENCE_RE = /^\s*(```+|~~~+)/;

/**
 * Split source into lines and locate every heading that is not inside a fenced
 * code block. Fences matter: the Mermaid Gantt diagrams contain `#` characters
 * and a naive scan would invent headings from them.
 */
export function parseHeadings(source) {
  const lines = source.split(/\r?\n/);
  const headings = [];
  let fence = null;

  lines.forEach((line, i) => {
    const fenceMatch = line.match(FENCE_RE);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (fence === null) fence = marker;
      else if (fence === marker) fence = null;
      return;
    }
    if (fence !== null) return;

    const m = line.match(HEADING_RE);
    if (m) {
      headings.push({
        level: m[1].length,
        text: m[2].replace(/\s+#+\s*$/, ''),
        line: i,
      });
    }
  });

  // Each heading owns everything up to the next heading of the same or higher rank.
  headings.forEach((h, i) => {
    let end = lines.length;
    for (let j = i + 1; j < headings.length; j++) {
      if (headings[j].level <= h.level) {
        end = headings[j].line;
        break;
      }
    }
    h.endLine = end;
    // The heading's own body stops at the first descendant heading.
    h.bodyEnd = i + 1 < headings.length ? Math.min(headings[i + 1].line, end) : end;
  });

  return { lines, headings };
}

/** Nest a flat heading list into a tree by level. */
export function buildTree(headings, minLevel = 1) {
  const roots = [];
  const stack = [];
  for (const h of headings) {
    const node = { ...h, children: [] };
    while (stack.length && stack[stack.length - 1].level >= node.level) stack.pop();
    if (!stack.length || node.level <= minLevel) {
      if (node.level === minLevel) {
        roots.push(node);
        stack.length = 0;
        stack.push(node);
        continue;
      }
    }
    if (stack.length) stack[stack.length - 1].children.push(node);
    else roots.push(node);
    stack.push(node);
  }
  return roots;
}

/**
 * Strip the leading section number from a heading.
 * "3.1.4 ECG monitoring: rationale" -> "ECG monitoring: rationale"
 */
export function stripSectionNumber(text) {
  return text.replace(/^\s*(\d+(?:\.\d+)*)[.)]?\s+/, '').trim();
}

/** Return the leading section number if there is one, else null. */
export function sectionNumber(text) {
  const m = text.match(/^\s*(\d+(?:\.\d+)*)[.)]?\s+/);
  return m ? m[1] : null;
}

const slugger = new GithubSlugger();

/** Slug matching the anchors rehype-slug generates for rendered headings. */
export function anchorSlug(text) {
  slugger.reset();
  return slugger.slug(text);
}

/** URL-safe slug for a page path. Numbers stripped, length-capped at word boundaries. */
export function pageSlug(text, maxLen = 48) {
  const base = stripSectionNumber(stripLeadingLabel(text))
    .toLowerCase()
    .replace(/[’'"]/g, '')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (base.length <= maxLen) return base;
  const parts = base.split('-');
  let out = '';
  for (const p of parts) {
    if (out && (out + '-' + p).length > maxLen) break;
    out = out ? `${out}-${p}` : p;
  }
  return out || base.slice(0, maxLen);
}

/** Drop a "Part V — " style prefix. */
export function stripLeadingLabel(text) {
  return text.replace(/^Part\s+[IVXLC]+\s*[—–-]\s*/i, '').trim();
}

/** Rough word count, ignoring markdown syntax noise. */
export function wordCount(text) {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#*_>|`\[\]()]/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length;
}

/**
 * Convert markdown to a plain-text approximation, for descriptions and for the
 * text that gets embedded. Links collapse to their label, emphasis is dropped,
 * tables keep their cell text.
 */
export function toPlainText(md) {
  return md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^[>\s]*\|/gm, ' ')
    .replace(/\|/g, ' ')
    .replace(/^[-:|\s]+$/gm, ' ')
    .replace(/[*_`#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Shift heading levels so a page's own subheadings start at h2. */
export function shiftHeadings(md, by) {
  const lines = md.split('\n');
  let fence = null;
  return lines
    .map((line) => {
      const fenceMatch = line.match(FENCE_RE);
      if (fenceMatch) {
        const marker = fenceMatch[1][0];
        if (fence === null) fence = marker;
        else if (fence === marker) fence = null;
        return line;
      }
      if (fence !== null) return line;
      const m = line.match(HEADING_RE);
      if (!m) return line;
      const level = Math.min(6, Math.max(1, m[1].length + by));
      return `${'#'.repeat(level)} ${m[2]}`;
    })
    .join('\n');
}

/** Trim leading/trailing blank lines and horizontal rules from a page body. */
export function trimBody(md) {
  let lines = md.split('\n');
  const isNoise = (l) => l.trim() === '' || /^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(l);
  while (lines.length && isNoise(lines[0])) lines.shift();
  while (lines.length && isNoise(lines[lines.length - 1])) lines.pop();
  return lines.join('\n');
}

/** Collect the evidence tags present in a block of markdown. */
export function evidenceTags(md, known) {
  const found = new Set();
  for (const tag of known) {
    if (md.includes(`[${tag}]`)) found.add(tag);
  }
  return [...found];
}
