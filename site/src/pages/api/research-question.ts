/**
 * POST /api/research-question — queue a question the document cannot answer.
 *
 * These are arguably the most valuable thing the site collects: a live list of
 * what people actually need to know and the reference does not yet say. They
 * feed the weekly research pass, and `npm run queue` exports them as a ready-made
 * research brief.
 */

import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

export const prerender = false;

const MAX_QUESTION_LENGTH = 800;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export const POST: APIRoute = async ({ request }) => {
  const db = (env as any).DB as D1Database | undefined;

  const body = (await request.json().catch(() => null)) as
    | { question?: string; context?: string; contact?: string }
    | null;

  const question = body?.question?.trim();
  if (!question) return json({ error: 'No question supplied.' }, 400);
  if (question.length > MAX_QUESTION_LENGTH) return json({ error: 'That question is too long.' }, 400);

  // Contact is optional and only stored if volunteered — the site asks for
  // nothing else and sets no cookies.
  const contact = body?.contact?.trim().slice(0, 200) || null;
  if (contact && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact)) {
    return json({ error: 'That email address does not look right — or you can leave it blank.' }, 400);
  }

  if (!db) {
    // No database bound (local development, or before the D1 setup step).
    // Log it rather than failing, so the interface can still be exercised.
    console.log('[research-question]', JSON.stringify({ question, contact }));
    return json({ ok: true, stored: false, message: 'Noted — thank you.' });
  }

  try {
    await db.prepare(
      `INSERT INTO research_questions (question, context, contact, created_at, status)
       VALUES (?, ?, ?, datetime('now'), 'new')`
    )
      .bind(question, body?.context?.slice(0, 2000) ?? null, contact)
      .run();
  } catch (err) {
    console.error('failed to store research question', err);
    return json({ error: 'That could not be saved just now. Please try again shortly.' }, 500);
  }

  return json({
    ok: true,
    stored: true,
    message: 'Added to the queue for the next research pass. Thank you — questions like this are how the document improves.',
  });
};
