/**
 * POST /api/ask — answer a question from the document, and only from it.
 *
 * Retrieval runs first. If nothing in the document matches, the request never
 * reaches a model: there is no point paying for a call in order to be told the
 * answer is not there. When passages do match, they are the model's only source,
 * and the reply streams so a multi-second wait does not look like a hang.
 */

import type { APIRoute } from 'astro';
// Bindings, vars and secrets. `Astro.locals.runtime.env` was removed in Astro 6;
// this is the supported route, and it works identically in dev and production.
import { env } from 'cloudflare:workers';
import { getIndex, search, buildContext } from '../../lib/retrieval';
import { systemPrompt, userPrompt, NOT_FOUND_MARKER } from '../../lib/prompt';

export const prerender = false;

const DEFAULT_MODEL = 'google/gemini-2.5-flash';
const MAX_QUESTION_LENGTH = 800;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const ndjson = (stream: ReadableStream) =>
  new Response(stream, {
    headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' },
  });

export const POST: APIRoute = async ({ request, url }) => {
  const apiKey = (env as any).OPENROUTER_API_KEY;

  const body = (await request.json().catch(() => null)) as { question?: string } | null;
  const question = body?.question?.trim();

  if (!question) return json({ error: 'Ask a question and I will look it up.' }, 400);
  if (question.length > MAX_QUESTION_LENGTH) {
    return json({ error: `That question is longer than ${MAX_QUESTION_LENGTH} characters. Try a shorter one.` }, 400);
  }
  if (!apiKey) {
    return json(
      {
        error:
          'The assistant is not configured yet — no model key is set. Search, the graph and the document itself all work normally.',
      },
      503
    );
  }

  let hits;
  try {
    const assets = (env as any).ASSETS;
    const index = await getIndex(
      assets ? (req: Request) => assets.fetch(req) : (req: Request) => fetch(req),
      url.origin
    );
    hits = search(index, question, 8);
  } catch (err) {
    console.error('retrieval failed', err);
    return json({ error: 'The document index could not be loaded. Please try again shortly.' }, 500);
  }

  if (!hits.length) {
    return ndjson(
      plainStream(
        'I could not find anything in the document that speaks to that. It may be worth rephrasing — the document uses clinical terms for most things.\n\n' +
          NOT_FOUND_MARKER,
        []
      )
    );
  }

  const { context, sources } = buildContext(hits);
  const models = [
    (env as any).CHAT_MODEL ?? DEFAULT_MODEL,
    (env as any).CHAT_MODEL_FALLBACK,
  ].filter(Boolean) as string[];

  let lastError = '';
  for (const model of models) {
    let upstream: Response;
    try {
      upstream = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${apiKey}`,
          'content-type': 'application/json',
          'HTTP-Referer': (env as any).SITE_URL ?? 'https://clusterfuk.world',
          'X-Title': (env as any).SITE_NAME ?? 'Cluster Headache Master Reference',
        },
        body: JSON.stringify({
          model,
          stream: true,
          temperature: 0.1,
          max_tokens: 1200,
          messages: [
            { role: 'system', content: systemPrompt() },
            { role: 'user', content: userPrompt(question, context) },
          ],
        }),
      });
    } catch (err) {
      lastError = String(err).slice(0, 300);
      continue;
    }

    if (upstream.ok && upstream.body) return ndjson(relay(upstream.body, sources, model));

    lastError = `${upstream.status} ${(await upstream.text().catch(() => '')).slice(0, 300)}`;
    console.error(`model ${model} failed: ${lastError}`);
  }

  return json({ error: 'The model could not be reached just now. Please try again shortly.', detail: lastError }, 502);
};

/**
 * Re-emit OpenRouter's SSE as newline-delimited JSON. Sources go first so the
 * interface can render citation links while the text is still arriving.
 */
function relay(body: ReadableStream<Uint8Array>, sources: unknown[], model: string) {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const line = (obj: unknown) => encoder.encode(JSON.stringify(obj) + '\n');

  return new ReadableStream({
    async start(controller) {
      controller.enqueue(line({ type: 'sources', sources, model }));
      const reader = body.getReader();
      let buffer = '';

      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const raw of lines) {
            const trimmed = raw.trim();
            if (!trimmed.startsWith('data:')) continue;
            const payload = trimmed.slice(5).trim();
            if (payload === '[DONE]') continue;
            try {
              const delta = JSON.parse(payload)?.choices?.[0]?.delta?.content;
              if (delta) controller.enqueue(line({ type: 'delta', text: delta }));
            } catch {
              // Keep-alive comments and split frames are normal; ignore them.
            }
          }
        }
        controller.enqueue(line({ type: 'done' }));
      } catch (err) {
        console.error(err);
        controller.enqueue(line({ type: 'error', message: 'The answer was cut short.' }));
      } finally {
        controller.close();
        reader.releaseLock();
      }
    },
  });
}

/** Same wire format, for replies that need no model call. */
function plainStream(text: string, sources: unknown[]) {
  const encoder = new TextEncoder();
  const line = (obj: unknown) => encoder.encode(JSON.stringify(obj) + '\n');
  return new ReadableStream({
    start(controller) {
      controller.enqueue(line({ type: 'sources', sources }));
      controller.enqueue(line({ type: 'delta', text }));
      controller.enqueue(line({ type: 'done' }));
      controller.close();
    },
  });
}
