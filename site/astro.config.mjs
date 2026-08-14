// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { readFileSync } from 'node:fs';

import { rehypeEvidenceTags } from './scripts/lib/rehype-evidence-tags.mjs';
import { remarkMermaid } from './scripts/lib/remark-mermaid.mjs';
import { SITE } from './scripts/config.mjs';

// The sidebar is generated from the master document by `npm run content`, so
// adding or renaming a section upstream reshapes the navigation automatically.
const sidebar = JSON.parse(readFileSync(new URL('./src/generated/sidebar.json', import.meta.url), 'utf8'));

export default defineConfig({
  site: SITE.url,
  trailingSlash: 'always',
  markdown: {
    remarkPlugins: [remarkMermaid],
    rehypePlugins: [rehypeEvidenceTags],
  },
  integrations: [
    starlight({
      title: SITE.shortTitle,
      description: SITE.description,
      tagline: 'An independent, continuously updated reference',
      favicon: '/favicon.svg',
      customCss: ['./src/styles/theme.css'],
      components: {
        Head: './src/components/Head.astro',
        Footer: './src/components/Footer.astro',
      },
      pagination: true,
      lastUpdated: false,
      credits: false,
      editLink: undefined,
      social: [],
      sidebar: [
        { label: 'Home', link: '/' },
        ...sidebar,
        {
          label: 'Tools',
          items: [
            { label: 'Knowledge graph', link: '/graph/' },
            { label: 'Ask the document', link: '/ask/' },
            { label: 'Download', link: '/download/' },
          ],
        },
        {
          label: 'About',
          items: [
            { label: 'Full contents', link: '/contents/' },
            { label: 'Important notice', link: '/disclaimer/' },
            { label: 'How this is made', link: '/methodology/' },
          ],
        },
      ],
    }),
  ],
});
