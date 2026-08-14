/**
 * rehype-evidence-tags — render the document's evidence tags as pills.
 *
 * Every factual claim in the master document carries a tag such as
 * `[PEER-REVIEWED]` or `[COMMUNITY-REPORT]`. In plain text they are easy to
 * skim past; as coloured pills they become the fastest way to read the page,
 * because the strength of the evidence is visible before the sentence is.
 *
 * Runs at the rehype stage, by which point markdown links are already <a>
 * elements — so any remaining bracketed tag in a text node is literal text and
 * safe to replace. Content inside <pre> is skipped so Mermaid source and code
 * samples are left alone.
 */

import { visit, SKIP } from 'unist-util-visit';
import { EVIDENCE_TAGS } from '../config.mjs';

const CLASS_BY_TAG = {
  'PEER-REVIEWED': 'ev-peer',
  'PREPRINT/TRIAL': 'ev-trial',
  'CITIZEN-SCIENCE': 'ev-citizen',
  'COMMUNITY-REPORT': 'ev-community',
  'HISTORICAL/CULTURAL': 'ev-historical',
  'OFFICIAL/POLICY': 'ev-official',
};

const SHORT_LABEL = {
  'PEER-REVIEWED': 'peer-reviewed',
  'PREPRINT/TRIAL': 'preprint / trial',
  'CITIZEN-SCIENCE': 'citizen science',
  'COMMUNITY-REPORT': 'community report',
  'HISTORICAL/CULTURAL': 'historical',
  'OFFICIAL/POLICY': 'official / policy',
};

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

// Tags appear alone (`[PEER-REVIEWED]`) and with qualifiers
// (`[PEER-REVIEWED, tabulated]`), so allow a trailing clause inside the brackets.
const TAG_RE = new RegExp(
  `\\[(${EVIDENCE_TAGS.map(escapeRe).join('|')})((?:,\\s*[^\\]]{1,40})?)\\]`,
  'g'
);

function pill(tag, qualifier) {
  return {
    type: 'element',
    tagName: 'span',
    properties: {
      className: ['evidence-tag', CLASS_BY_TAG[tag] || 'ev-other'],
      title: `Evidence class: ${SHORT_LABEL[tag] || tag}${qualifier ? ` (${qualifier.replace(/^,\s*/, '')})` : ''}`,
    },
    children: [{ type: 'text', value: SHORT_LABEL[tag] || tag.toLowerCase() }],
  };
}

export function rehypeEvidenceTags() {
  return (tree) => {
    visit(tree, 'element', (node) => {
      if (node.tagName === 'pre') return SKIP;
    });

    visit(tree, 'text', (node, index, parent) => {
      if (!parent || index === null) return;
      if (parent.tagName === 'pre' || parent.tagName === 'script' || parent.tagName === 'style') return;

      const value = node.value;
      TAG_RE.lastIndex = 0;
      if (!TAG_RE.test(value)) return;
      TAG_RE.lastIndex = 0;

      const out = [];
      let last = 0;
      let m;
      while ((m = TAG_RE.exec(value)) !== null) {
        if (m.index > last) out.push({ type: 'text', value: value.slice(last, m.index) });
        out.push(pill(m[1], m[2]));
        last = m.index + m[0].length;
      }
      if (last < value.length) out.push({ type: 'text', value: value.slice(last) });

      // A tag wrapped in backticks becomes <code>[TAG]</code>; unwrap the code
      // element so the pill is not boxed inside a code span.
      if (parent.tagName === 'code' && parent.children.length === 1 && out.length === 1) {
        parent.tagName = 'span';
        parent.properties = { className: ['evidence-tag-wrap'] };
      }

      parent.children.splice(index, 1, ...out);
      return index + out.length;
    });
  };
}
