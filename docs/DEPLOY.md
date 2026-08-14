# Running and deploying this

Everything is generated from one file: `cluster-headache-master-reference.md` at
the repo root. Edit that, rebuild, and the site, search index, knowledge graph,
retrieval index and all three downloads follow. There is nowhere else to update
and no way for the site and the document to disagree.

---

## Day to day

```bash
cd site && npm install
```

```bash
npm run dev
```

That regenerates everything from the master document and serves it at
`http://localhost:4321`. The assistant works locally too, provided a key is set
up (below).

Other commands worth knowing:

| Command | What it does |
|---|---|
| `npm run build` | Full production build, including the PDF, Word and Markdown downloads |
| `npm run retrieval` | Checks what the assistant *would* be shown for a set of test questions. Needs no API key, costs nothing |
| `npm run eval` | Compares models on refusal accuracy and grounding. Needs a key |
| `npm run queue` | Exports reader questions the document could not answer as a research brief |
| `npm run deploy` | Builds and deploys to Cloudflare |

---

## The monthly update

1. Edit `cluster-headache-master-reference.md`. Add an entry to its Changelog.
2. `npm run build`
3. Read the two reports the build produces:
   - `site/src/generated/cross-reference-report.md` — every `§x.y` pointer that
     did not resolve inside its own Part. These are the candidates for
     correction; the build deliberately does not guess.
   - The console summary — page count, chunk sizes, and any graph entity that
     has vanished from the text.
4. `npm run retrieval` — confirms the assistant can still find things.
5. Commit and push. CI rebuilds and deploys.

Adding, renaming or reordering sections needs no code change: navigation, the
contents page, the chunk index and the graph all re-derive themselves. The one
thing worth keeping stable is the top-level Part headings, because their URLs are
pinned in `site/scripts/config.mjs` so that links from elsewhere keep working.

---

## The API key

One key, in one place. `.env` at the repo root — copy `.env.example` and fill it
in. It is gitignored and cannot reach the public repo.

```
OPENROUTER_API_KEY=sk-or-v1-...
CHAT_MODEL=google/gemini-2.5-flash
```

`npm run dev` copies what the Worker needs into `site/.dev.vars` automatically.

**Production does not use `.env`.** Cloudflare keeps secrets in its own store:

```bash
cd site && npx wrangler secret put OPENROUTER_API_KEY
```

Paste the key when prompted. Do this once; it survives redeploys.

### Choosing a model

`npm run eval` runs a fixed question set past several models and scores the
behaviour that actually matters here — whether they decline when the document
has no answer, and whether they state figures they were not given. Set the
candidates in `.env`:

```
EVAL_MODELS=anthropic/claude-sonnet-4.5,google/gemini-2.5-flash,openai/gpt-4.1-mini,meta-llama/llama-3.3-70b-instruct
```

Full transcripts land in `site/src/generated/model-eval.md`. Read the refusals by
hand before deciding — the counts do not capture tone, and tone matters when
someone is asking at three in the morning.

To switch the live model, change `CHAT_MODEL` in `site/wrangler.jsonc` and
redeploy. No code changes.

---

## First-time Cloudflare setup

You will need a free Cloudflare account.

**1. Log in**

```bash
cd site && npx wrangler login
```

**2. Deploy**

```bash
npm run deploy
```

That builds and pushes the site plus the two API routes. It prints a
`*.workers.dev` URL — check it works before pointing the domain at it.

**3. Add the key**

```bash
cd site && npx wrangler secret put OPENROUTER_API_KEY
```

**4. Create the research-question queue** (optional — the site runs fine without
it, and questions are logged rather than stored)

```bash
cd site && npx wrangler d1 create clusterfuk-questions
```

Wrangler prints a `database_id`. Uncomment the `d1_databases` block in
`site/wrangler.jsonc`, paste the id in, then create the table:

```bash
cd site && npx wrangler d1 execute clusterfuk-questions --remote --file=schema.sql
```

Redeploy. `npm run queue` will now export what readers have asked.

**5. Point the domain at it**

In the Cloudflare dashboard, add `clusterfuk.world` as a zone and update the
nameservers at your registrar. Then, under the Worker's Settings → Domains &
Routes, add `clusterfuk.world` and `www.clusterfuk.world` as custom domains.
Certificates are issued automatically.

---

## Costs

Hosting is free and stays free at any traffic this will realistically see:
Cloudflare's free tier covers 100,000 Worker requests a day, unlimited static
bandwidth, and 5 GB of D1 storage. Static pages do not consume Worker requests at
all — only the assistant does.

The only real cost is model tokens, at roughly a fraction of a cent per question
depending on which model you settle on. There is no floor: a month with no
questions costs nothing.

---

## Things worth knowing

**The assistant degrades safely.** With no key configured it reports itself
unconfigured and everything else — the document, search, the graph, the
downloads — carries on working.

**Retrieval is lexical, not vector-based.** That is a deliberate choice, not a
shortcut: the document's vocabulary is highly distinctive, exact matching on drug
names beats embedding similarity, and it costs nothing to run and reproduces
exactly on every build. Everyday phrasing is bridged to clinical vocabulary by a
synonym map in `site/src/lib/synonyms.ts` — that is the file to extend if a
plainly-worded question fails to find something you know is in the document.
`npm run retrieval` is how you check.

**The PDF needs a browser.** It renders through whatever Chromium-family browser
is installed locally (Chrome or Edge on Windows and macOS; set `CHROME_PATH` on
Linux). If none is found the PDF is skipped with a warning and the other two
formats still build.

**Deprecation to tidy up.** Astro 7 has deprecated the `markdown.remarkPlugins`
and `markdown.rehypePlugins` config keys used in `astro.config.mjs`. It still
works and warns on every build; worth migrating to the `unified()` form before it
is removed.
