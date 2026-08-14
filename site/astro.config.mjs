// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import cloudflare from '@astrojs/cloudflare';
import { readFileSync } from 'node:fs';

import { rehypeEvidenceTags } from './scripts/lib/rehype-evidence-tags.mjs';
import { remarkMermaid } from './scripts/lib/remark-mermaid.mjs';
import { SITE } from './scripts/config.mjs';

// The sidebar is generated from the master document by `npm run content`, so
// adding or renaming a section upstream reshapes the navigation automatically.
const sidebar = JSON.parse(readFileSync(new URL('./src/generated/sidebar.json', import.meta.url), 'utf8'));

export default defineConfig({
  site: SITE.url,
  // 'always' would 404 the API endpoints, which are posted to without a trailing
  // slash. Content pages are directory-style and resolve either way.
  trailingSlash: 'ignore',

  // Every page is prerendered to static HTML. Only the two API routes under
  // src/pages/api opt out, so the site itself stays a pile of files on a CDN and
  // the assistant is the sole thing that costs anything to run.
  output: 'static',
  adapter: cloudflare({
    // Makes the Cloudflare bindings and secrets available during `astro dev`,
    // so the assistant can be developed and tested locally.
    platformProxy: { enabled: true },
  }),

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
