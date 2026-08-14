/**
 * remark-mermaid — hand Mermaid code fences to the browser instead of Shiki.
 *
 * Converts ```mermaid fences into a placeholder div carrying the diagram source
 * base64-encoded, so the syntax highlighter never touches it and the client can
 * recover the exact original text. Rendering happens in the browser, which keeps
 * diagrams theme-aware — and because the PDF export drives a real browser, they
 * appear in the PDF too.
 */

import { visit } from 'unist-util-visit';

export function remarkMermaid() {
  return (tree) => {
    visit(tree, 'code', (node, index, parent) => {
      if (node.lang !== 'mermaid' || !parent || index === null) return;
      const encoded = Buffer.from(node.value, 'utf8').toString('base64');
      parent.children[index] = {
        type: 'html',
        value:
          `<figure class="mermaid-figure">` +
          `<div class="mermaid-diagram" data-diagram="${encoded}" role="img" aria-label="Diagram">` +
          `<noscript><pre>${node.value
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')}</pre></noscript>` +
          `</div></figure>`,
      };
    });
  };
}
