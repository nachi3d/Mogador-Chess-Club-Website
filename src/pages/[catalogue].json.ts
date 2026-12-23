/**
 * `/devoirs.json` — the homework catalogue (0019): every exercise and every
 * completable lesson, titles in both languages, keys in the journey's scheme.
 *
 * ⚠️ EMITTED ONLY WHEN ACCOUNTS ARE ON (Critical Feature 18) — hence the odd
 * file name: a static endpoint has no "skip" switch, a dynamic one decides
 * through `getStaticPaths()`, the same pattern as every account route.
 *
 * ⚠️ A FILE, NOT A BLOB IN THE HOME PAGE. Only a signed-in learner who HAS a
 * homework fetches it — same origin, never a Supabase request — so a guest's
 * home page carries none of its weight.
 */
import type { APIRoute } from 'astro';
import { AUTH_ENABLED } from '@config/auth';
import { homeworkCatalogue } from '@lib/journey';

export const prerender = true;

export function getStaticPaths() {
  return AUTH_ENABLED ? [{ params: { catalogue: 'devoirs' } }] : [];
}

export const GET: APIRoute = async () =>
  new Response(JSON.stringify(await homeworkCatalogue()), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
