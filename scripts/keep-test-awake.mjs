#!/usr/bin/env node
/**
 * One database read against the TEST Supabase project, so the free tier does
 * not pause it. Run by `.github/workflows/keep-test-awake.yml`.
 *
 *   TEST_PUBLIC_SUPABASE_URL=… TEST_PUBLIC_SUPABASE_ANON_KEY=… \
 *   SUPABASE_PRODUCTION_REF=… node scripts/keep-test-awake.mjs
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ WHY: A PAUSED TEST PROJECT HAS BLOCKED THE GATE FOUR TIMES. Supabase
 * pauses a free project after about a week with no database activity, and
 * the gate is the only thing that touches it — so a quiet week between
 * releases meant the next promotion found every accounts-ON job red, and the
 * failure read like a regression until somebody looked at DNS.
 *
 * ⚠️ IT IS A DATABASE READ, NOT A HEALTH PING. The pause counts activity in
 * the database; `/auth/v1/health` touches no table. This is the same read the
 * public agenda build makes — `sessions`, anon key, RLS-visible rows — so it
 * is something the anon key is already trusted to do, and it writes nothing.
 *
 * ⚠️ IT FAILS LOUDLY. A project that is already paused does not wake on a
 * REST call, and a green job over a dead project is the exact silence that
 * cost four gates. Any non-200 fails the job, and GitHub mails the failure.
 *
 * ⚠️ IT REFUSES PRODUCTION, like every other test-credential path here: the
 * project ref in the URL is compared against SUPABASE_PRODUCTION_REF and the
 * job stops if they match or if either is missing. The production ref begins
 * with "vtest" — read the ref, never the vibe of it (CLAUDE.md).
 *
 * Nothing secret is printed: not the URL, not the ref, not the key.
 * ═════════════════════════════════════════════════════════════════════════
 */

const url = (process.env.TEST_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/$/, '');
const anonKey = (process.env.TEST_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
const productionRef = (process.env.SUPABASE_PRODUCTION_REF ?? '').trim();

function fail(why) {
  console.error(`✗ keep-test-awake: ${why}`);
  process.exit(1);
}

if (!url || !anonKey) fail('TEST_PUBLIC_SUPABASE_URL and TEST_PUBLIC_SUPABASE_ANON_KEY are required.');
if (!productionRef) fail('SUPABASE_PRODUCTION_REF is required — without it production cannot be refused.');

let ref;
try {
  ref = new URL(url).hostname.split('.')[0];
} catch {
  fail('TEST_PUBLIC_SUPABASE_URL is not a URL.');
}
if (!ref) fail('could not read a project ref from TEST_PUBLIC_SUPABASE_URL.');
if (ref === productionRef) fail('the TEST credentials point at PRODUCTION. Refusing.');

const started = Date.now();
let response;
try {
  response = await fetch(`${url}/rest/v1/sessions?select=id&limit=1`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
    signal: AbortSignal.timeout(30_000),
  });
} catch (error) {
  fail(`the request did not complete (${error instanceof Error ? error.name : 'error'}) — ` +
    'the project may be paused or deleted. Restore it from the Supabase dashboard.');
}

if (response.status !== 200) {
  fail(`the read answered ${response.status}, not 200 — the project may be paused or still ` +
    'waking up. Restore it from the Supabase dashboard; a paused project does not wake on a read.');
}
const body = await response.json().catch(() => null);
if (!Array.isArray(body)) fail('the read answered 200 without a row list.');

console.log(`✓ keep-test-awake: the test project answered a database read in ${Date.now() - started} ms.`);
