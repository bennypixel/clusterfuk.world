/**
 * build-exports.mjs — the whole document as one file, in three formats.
 *
 * All three come from the same source as the site, so a download can never be a
 * different document from the one on the page. Each is prefixed with the notice,
 * because a file that travels without it is exactly the failure mode the notice
 * exists to prevent.
 *
 * The Mermaid diagrams are rendered once, in a real browser, and embedded as
 * images — so they survive into Word and PDF rather than degrading to a wall of
 * diagram source.
 *
 * PDF rendering uses whichever Chromium-family browser is already installed. If
 * none is found the PDF is skipped with a warning rather than failing the build;
 * the other two formats do not need one.
 *
 * This must run BEFORE `astro build`, not after. The files are written into
 * public/, and Astro copies public/ into the output as part of its build — so
 * running this afterwards leaves the downloads on disk but absent from the
 * deployed site. That failure hides on a machine that has built before, because
 * the previous run's files are already sitting in public/ waiting to be copied.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { PATHS, SITE } from './config.mjs';

const outDir = path.join(PATHS.publicDir, 'downloads');
const workDir = path.join(PATHS.root, 'site', '.astro', 'export');
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(workDir, { recursive: true });

const BASENAME = 'cluster-headache-master-reference';
const master = fs.readFileSync(PATHS.master, 'utf8');
const today = new Date().toISOString().slice(0, 10);

/* ------------------------------------------------------------------ notice */

const NOTICE = `> **Important — please read before using this document.**
>
> **This is not medical advice.** It is an independent, privately maintained
> research summary, revised continuously, and it may contain errors, omissions or
> findings that have since been superseded. Nothing in it is a recommendation.
> Treatment decisions belong with a qualified clinician who knows your history.
>
> Several treatments described here carry serious documented risks, and the legal
> status and availability of others differ by country. Descriptions are included
> for completeness, not as encouragement.
>
> **This copy is a snapshot.** The document is revised monthly; this file was
> generated on ${today}. The current version is always at ${SITE.url}.
> If you pass this file on, please keep this notice attached — a stale copy
> presented as current is how good information becomes bad information.
>
> **If you are in crisis**, please reach a person now: Lifeline 13 11 14
> (Australia) · Samaritans 116 123 (UK) · 988 (US & Canada) · or find a service
> in your country at findahelpline.com.
>
> Full notice: ${SITE.url}/disclaimer/

---

`;

/* --------------------------------------------------------------- print css */

const PRINT_CSS = `
:root { --ink:#1a1d21; --muted:#5a6068; --rule:#d8d4cc; --accent:#0f5b6b; }
* { box-sizing: border-box; }
body {
  font-family: "Iowan Old Style", Palatino, Georgia, serif;
  font-size: 10.5pt; line-height: 1.55; color: var(--ink);
  max-width: none; margin: 0; padding: 0;
}
h1, h2, h3, h4, h5 {
  font-family: system-ui, "Segoe UI", sans-serif;
  line-height: 1.25; page-break-after: avoid; break-after: avoid;
  color: #0d1013;
}
h1 { font-size: 20pt; margin: 0 0 .6em; page-break-before: always; }
h1:first-of-type { page-break-before: avoid; }
h2 { font-size: 14pt; margin: 1.6em 0 .5em; padding-top: .35em; border-top: 1px solid var(--rule); }
h3 { font-size: 11.5pt; margin: 1.2em 0 .4em; }
h4 { font-size: 10.5pt; margin: 1em 0 .3em; color: var(--muted); }
p, li { orphans: 3; widows: 3; }
a { color: var(--accent); text-decoration: none; }

blockquote {
  margin: 1em 0; padding: .6em 1em;
  background: #f6f3ed; border-left: 3px solid var(--accent);
  font-size: 9.5pt; page-break-inside: avoid;
}
table {
  width: 100%; border-collapse: collapse; font-size: 8.5pt;
  font-family: system-ui, sans-serif; margin: 1em 0;
  page-break-inside: avoid; break-inside: avoid;
}
th, td { border: 1px solid var(--rule); padding: 4px 6px; text-align: left; vertical-align: top; }
th { background: #f2efe9; font-weight: 600; }
img { max-width: 100%; height: auto; page-break-inside: avoid; }
code { font-size: 9pt; background: #f2efe9; padding: 1px 3px; border-radius: 2px; }
pre { font-size: 8pt; background: #f6f3ed; padding: .7em; overflow-wrap: break-word; white-space: pre-wrap; }

#TOC { page-break-after: always; font-family: system-ui, sans-serif; font-size: 9.5pt; }
#TOC > ul { list-style: none; padding-left: 0; }
#TOC ul ul { padding-left: 1.1em; }
#TOC a { color: var(--ink); }

header#title-block-header { page-break-after: always; padding-top: 25vh; text-align: center; }
header#title-block-header h1.title { font-size: 26pt; border: 0; }
`;

/* ---------------------------------------------------- browser for rendering */

function findBrowser() {
  const candidates =
    process.platform === 'win32'
      ? [
          `${process.env.ProgramFiles}\\Google\\Chrome\\Application\\chrome.exe`,
          `${process.env['ProgramFiles(x86)']}\\Google\\Chrome\\Application\\chrome.exe`,
          `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
          `${process.env.ProgramFiles}\\Microsoft\\Edge\\Application\\msedge.exe`,
          `${process.env['ProgramFiles(x86)']}\\Microsoft\\Edge\\Application\\msedge.exe`,
        ]
      : process.platform === 'darwin'
        ? [
            '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
            '/Applications/Chromium.app/Contents/MacOS/Chromium',
          ]
        : [
            process.env.CHROME_PATH,
            '/usr/bin/google-chrome',
            '/usr/bin/google-chrome-stable',
            '/usr/bin/chromium',
            '/usr/bin/chromium-browser',
          ];

  return candidates.filter(Boolean).find((p) => fs.existsSync(p)) ?? null;
}

/* ------------------------------------------------------- diagram extraction */

const diagrams = [];
const withPlaceholders = master.replace(/```mermaid\n([\s\S]*?)```/g, (_, source) => {
  const n = diagrams.length + 1;
  diagrams.push({ n, source: source.trim(), file: `diagram-${n}.png` });
  return `![Diagram ${n}](diagram-${n}.png)`;
});

/**
 * Render each diagram in a real browser and screenshot it. Done once here rather
 * than per-format, so PDF and Word show the same picture as the site.
 */
async function renderDiagrams(browserPath) {
  if (!diagrams.length) return true;

  const mermaidJs = path.join(PATHS.root, 'site', 'node_modules', 'mermaid', 'dist', 'mermaid.min.js');
  if (!fs.existsSync(mermaidJs)) {
    console.log('  diagrams: mermaid not found in node_modules — skipping');
    return false;
  }

  const puppeteer = await import('puppeteer-core');
  const browser = await puppeteer.launch({
    executablePath: browserPath,
    headless: true,
    args: ['--no-sandbox', '--allow-file-access-from-files'],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1100, height: 900, deviceScaleFactor: 2 });

    // The page is written to disk and navigated to, rather than injected with
    // setContent: a document served from about:blank is not allowed to load
    // file:// scripts, so mermaid would never arrive.
    fs.copyFileSync(mermaidJs, path.join(workDir, 'mermaid.min.js'));
    const html = `<!doctype html><meta charset="utf-8">
      <style>body{margin:0;padding:16px;background:#fff;font-family:system-ui,sans-serif}
        .d{margin:0 0 40px}</style>
      <body>${diagrams.map((d) => `<div class="d" id="d${d.n}"></div>`).join('')}
      <script src="mermaid.min.js"><\/script>
      <script>
        window.__ready = (async () => {
          mermaid.initialize({ startOnLoad:false, theme:'neutral',
            fontFamily:'system-ui, sans-serif', gantt:{ useWidth: 1000 } });
          const sources = ${JSON.stringify(diagrams.map((d) => d.source))};
          for (let i = 0; i < sources.length; i++) {
            try {
              const { svg } = await mermaid.render('m' + i, sources[i]);
              document.getElementById('d' + (i + 1)).innerHTML = svg;
            } catch (e) {
              document.getElementById('d' + (i + 1)).textContent = 'diagram failed: ' + e.message;
            }
          }
          return true;
        })();
      <\/script>`;

    const htmlFile = path.join(workDir, 'diagrams.html');
    fs.writeFileSync(htmlFile, html, 'utf8');
    await page.goto(new URL(`file:///${htmlFile.replace(/\\/g, '/')}`).href, { waitUntil: 'networkidle0' });
    await page.evaluate(() => window.__ready);

    for (const d of diagrams) {
      const el = await page.$(`#d${d.n}`);
      if (!el) continue;
      await el.screenshot({ path: path.join(workDir, d.file), omitBackground: false });
    }
    console.log(`  diagrams: ${diagrams.length} rendered`);
    return true;
  } finally {
    await browser.close();
  }
}

/* -------------------------------------------------------------------- build */

const browserPath = findBrowser();
if (!browserPath) {
  console.log('\n  No Chromium-family browser found — the PDF will be skipped.');
  console.log('  Install Chrome or Edge, or set CHROME_PATH, to enable it.\n');
}

let diagramsReady = false;
if (browserPath) {
  try {
    diagramsReady = await renderDiagrams(browserPath);
  } catch (err) {
    console.log(`  diagrams: rendering failed (${String(err).slice(0, 120)})`);
  }
}

// Source used for the file exports: notice on the front, diagrams as images if
// they rendered, otherwise the original fenced source so nothing is lost.
const exportSource = NOTICE + (diagramsReady ? withPlaceholders : master);
const exportMd = path.join(workDir, `${BASENAME}.md`);
fs.writeFileSync(exportMd, exportSource, 'utf8');

const results = [];

/* -- markdown ------------------------------------------------------------- */

fs.writeFileSync(path.join(outDir, `${BASENAME}.md`), NOTICE + master, 'utf8');
results.push(['Markdown', `${BASENAME}.md`]);

/* -- docx ----------------------------------------------------------------- */

try {
  execFileSync(
    'pandoc',
    [
      exportMd,
      // yaml_metadata_block is disabled deliberately: the document uses `---` as
      // a section separator throughout, and pandoc otherwise reads those pairs
      // as embedded YAML and fails partway through.
      '-f', 'markdown+pipe_tables+footnotes-yaml_metadata_block',
      '-o', path.join(outDir, `${BASENAME}.docx`),
      '--toc', '--toc-depth=3',
      '--resource-path', workDir,
      '--metadata', `title=${SITE.title}`,
      '--metadata', `date=${today}`,
      '--metadata', 'lang=en-AU',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  );
  results.push(['Word', `${BASENAME}.docx`]);
} catch (err) {
  console.log(`  docx: pandoc failed — ${String(err.stderr ?? err).slice(0, 200)}`);
}

/* -- pdf ------------------------------------------------------------------ */

if (browserPath) {
  try {
    await buildPdf(browserPath);
    results.push(['PDF', `${BASENAME}.pdf`]);
  } catch (err) {
    console.log(`  pdf: ${String(err).slice(0, 200)}`);
  }
}

async function buildPdf(executablePath) {
  // pandoc does the markdown-to-HTML conversion so the PDF and the Word file are
  // built from an identical understanding of the source.
  const htmlPath = path.join(workDir, `${BASENAME}.html`);
  execFileSync(
    'pandoc',
    [
      exportMd,
      // yaml_metadata_block is disabled deliberately: the document uses `---` as
      // a section separator throughout, and pandoc otherwise reads those pairs
      // as embedded YAML and fails partway through.
      '-f', 'markdown+pipe_tables+footnotes-yaml_metadata_block',
      '-o', htmlPath,
      '--standalone', '--toc', '--toc-depth=3',
      '--metadata', `title=${SITE.title}`,
      '--metadata', 'lang=en-AU',
      '--css', 'print.css',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  );

  fs.writeFileSync(path.join(workDir, 'print.css'), PRINT_CSS, 'utf8');

  const puppeteer = await import('puppeteer-core');
  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--allow-file-access-from-files'],
  });

  try {
    const page = await browser.newPage();
    await page.goto(new URL(`file:///${htmlPath.replace(/\\/g, '/')}`).href, {
      waitUntil: 'networkidle0',
      timeout: 120000,
    });
    await page.pdf({
      path: path.join(outDir, `${BASENAME}.pdf`),
      format: 'A4',
      printBackground: true,
      margin: { top: '18mm', bottom: '20mm', left: '16mm', right: '16mm' },
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate:
        `<div style="width:100%;font-size:8px;color:#777;padding:0 16mm;` +
        `font-family:system-ui,sans-serif;display:flex;justify-content:space-between">` +
        `<span>Cluster Headache: The Master Reference — not medical advice — ${SITE.url}</span>` +
        `<span class="pageNumber"></span></div>`,
      timeout: 180000,
    });
  } finally {
    await browser.close();
  }
}

/* ------------------------------------------------------------------ report */

console.log('\nexports:');
for (const [label, file] of results) {
  const size = fs.statSync(path.join(outDir, file)).size;
  console.log(`  ${label.padEnd(9)} ${(size / 1024 / 1024).toFixed(2)} MB  public/downloads/${file}`);
}
console.log('');
