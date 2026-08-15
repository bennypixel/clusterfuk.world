# Cluster Headache: The Master Reference

An independent, continuously updated reference on cluster headache — around
80,000 words, evidence-tagged, sourced, and honest about what is contested.

**Read it: [clusterfuk.world](https://clusterfuk.world)**

---

> ### This is not medical advice
>
> It is a privately maintained research summary, revised continuously, and it may
> contain errors, omissions or findings that have since been superseded. Nothing
> in it is a recommendation. Treatment decisions belong with a qualified clinician
> who knows your history.
>
> Several treatments described carry serious documented risks, and legal status
> and availability differ by country. Full notice: **[clusterfuk.world/disclaimer](https://clusterfuk.world/disclaimer/)**
>
> **If you are in crisis**, please reach a person now — Lifeline **13 11 14**
> (Australia) · Samaritans **116 123** (UK) · **988** (US & Canada) · or find a
> service in your country at [findahelpline.com](https://findahelpline.com).

---

## What is here

[`cluster-headache-master-reference.md`](cluster-headache-master-reference.md) is
the document. Everything else builds a website from it.

Three conventions govern the text. Every claim carries a tag saying where it came
from, so the difference between a randomised trial and a message board is visible
on the page. Where sources disagree, both are kept and the disagreement is stated
rather than resolved. And errors noticed during assembly were left in place and
logged rather than silently fixed — see the document's own Unresolved Conflicts,
Open Questions and Editor's Queries sections.

The site adds full-text search, a knowledge graph built from the document, PDF /
Word / Markdown downloads, and an assistant that answers **only** from the text —
no internet, no training-data fallback, and it says so plainly when the answer is
not there.

## Building it

```bash
cd site && npm install && npm run dev
```

The markdown file is the single source of truth: pages, navigation, search index,
knowledge graph, retrieval index and all three downloads are generated from it.
A monthly revision is an edit plus a rebuild. See [docs/DEPLOY.md](docs/DEPLOY.md).

## Corrections

If something here is wrong, it should be fixed. Corrections and better sources are
genuinely welcome — open an issue, or use the assistant on the site, which queues
unanswered questions for the next research pass.

## Licence

The document is shared freely: quote it, print it, give it to your neurologist,
feed it to your own tools. Attribution welcome, not required. The one real request
is that the notice travels with it, and that anything republished makes clear it is
a continuously revised document rather than a settled one — a stale copy presented
as current is how good information turns into bad information.
