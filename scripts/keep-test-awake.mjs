#!/usr/bin/env node
/**
 * Database reads against the TEST Supabase project, so the free tier does not
 * pause it. Run by `.github/workflows/keep-test-awake.yml`, three times a day.
 *
 *   TEST_PUBLIC_SUPABASE_URL=… TEST_PUBLIC_SUPABASE_ANON_KEY=… \
 *   SUPABASE_PRODUCTION_REF=… node scripts/keep-test-awake.mjs
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ WHY: A PAUSED TEST PROJECT HAS BLOCKED THE GATE FOUR TIMES. Supabase
 * pauses a free project after a week of too little database activity, and a
 * paused project turns every accounts-ON gate job red in a way that reads like
 * a regression.
 *
 * ⚠️⚠️ THE FIRST VERSION WAS GREEN WHILE THE PROJECT PAUSED (Dec 2026). It made
 * ONE read TWICE A WEEK, and GitHub started both runs 16–20 hours late. Supabase's
 * own docs (docs/guides/platform/free-project-pausing, checked 2026-12-16) put
 * the bar at "a few user requests to the database each day over the previous
 * week", and say even that "isn't a guarantee". Two requests a week was below
 * that. ⚠️ WHETHER THAT CAUSED THE PAUSE IS UNCONFIRMED — anon reads may not
 * count as activity at all (docs/reference/testing.md says how to tell). So
 * now, to meet the documented bar and to leave evidence:
 *
 *   - THREE runs a day (the workflow), so one late or skipped schedule still
 *     leaves the day covered;
 *   - several reads per run, each an exact COUNT, which Postgres must execute;
 *   - every read must PROVE it reached Postgres, not just the gateway: a
 *     PostgREST `Content-Range` carrying a numeric total, `Content-Profile`,
 *     and an `sb-project-ref` equal to the TEST project's ref. A 200 from
 *     anything else — the gateway, a Cloudflare page, a different project
 *     behind a stale secret — is a FAILURE.
 *
 * ⚠️ WHAT THIS CANNOT PROMISE: Supabase does not publish the exact threshold.
 * This meets the documented one with margin. If the project pauses anyway, the
 * next run goes red (the host stops resolving) and GitHub mails it — and the
 * pause-warning email Supabase sends a week ahead is the earlier signal.
 *
 * ⚠️ IT FAILS LOUDLY. A paused project does not wake on a REST call: its host
 * stops resolving, or the gateway answers 5xx. Either is a red job naming the
 * cause. Restore the project from the Supabase dashboard.
 *
 * ⚠️ IT REFUSES PRODUCTION, like every other test-credential path here: the
 * project ref in the URL is compared against SUPABASE_PRODUCTION_REF and the
 * job stops if they match or if either is missing. The production ref begins
 * with "vtest" — read the ref, never the vibe of it (CLAUDE.md).
 *
 * Nothing secret is printed: not the URL, not the ref, not the key. The row
 * totals and Supabase request ids are printed, so a log can show what happened.
 * ═════════════════════════════════════════════════════════════════════════
 */

const url = (process.env.TEST_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/$/, '');
const anonKey = (process.env.TEST_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
const productionRef = (process.env.SUPABASE_PRODUCTION_REF ?? '').trim();

/** Reads per run. Each is a separate request and a separate query. */
const READS = 3;

/* ⚠️ THROWS rather than calling process.exit(): exiting with a response body
   still open aborts Node on Windows (a libuv assertion) and the exit code is
   then noise. The one catch at the bottom turns it into a clean exit 1. */
class Red extends Error {}
function fail(why) {
  throw new Red(why);
}

/** The project ref, or a Red. Runs before any request is made. */
function testRef() {
  if (!url || !anonKey) fail('TEST_PUBLIC_SUPABASE_URL and TEST_PUBLIC_SUPABASE_ANON_KEY are required.');
  if (!productionRef) fail('SUPABASE_PRODUCTION_REF is required — without it production cannot be refused.');
  let parsed;
  try {
    parsed = new URL(url).hostname.split('.')[0];
  } catch {
    fail('TEST_PUBLIC_SUPABASE_URL is not a URL.');
  }
  if (!parsed) fail('could not read a project ref from TEST_PUBLIC_SUPABASE_URL.');
  if (parsed === productionRef) fail('the TEST credentials point at PRODUCTION. Refusing.');
  return parsed;
}

let ref;

/** Why a fetch threw, in words a red job should carry. */
function networkCause(error) {
  const cause = error?.cause;
  const code = cause?.code ?? cause?.errors?.[0]?.code ?? error?.code ?? '';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    return 'the project host does not resolve — that is what a PAUSED (or deleted) project looks like. ' +
      'Restore it from the Supabase dashboard.';
  }
  if (error?.name === 'TimeoutError') return 'no answer within 30 s — the project may be paused or restoring.';
  return `the request did not complete (${code || error?.name || 'error'}) — the project may be paused or unreachable.`;
}

async function readOnce(n) {
  const started = Date.now();
  let response;
  try {
    response = await fetch(`${url}/rest/v1/sessions?select=id&limit=1`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        /* An exact count makes Postgres execute a COUNT, and makes PostgREST
           put the total in Content-Range — the proof below. */
        Prefer: 'count=exact',
      },
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    fail(`read ${n}: ${networkCause(error)}`);
  }

  const requestId = response.headers.get('sb-request-id') ?? '—';
  if (response.status !== 200 && response.status !== 206) {
    const code = response.headers.get('sb-error-code');
    fail(`read ${n} answered ${response.status}${code ? ` (${code})` : ''}, request ${requestId} — ` +
      (response.status >= 500
        ? 'the project may be paused, restoring or down. Restore it from the Supabase dashboard.'
        : 'the key or the table is wrong; the read never reached the data.'));
  }

  /* ⚠️ THE PROOF THAT POSTGRES ANSWERED. The gateway can return 2xx on its
     own (a cached page, an error page); only PostgREST writes these, and only
     after running the query. */
  const range = response.headers.get('content-range') ?? '';
  const total = range.match(/\/(\d+)$/)?.[1];
  if (total === undefined) {
    fail(`read ${n} answered ${response.status} WITHOUT a counted Content-Range ("${range || 'none'}") — ` +
      'the gateway answered, not Postgres. That is not activity.');
  }
  if (response.headers.get('content-profile') !== 'public') {
    fail(`read ${n} has no PostgREST Content-Profile — the gateway answered, not Postgres.`);
  }
  if (response.headers.get('sb-project-ref') !== ref) {
    fail(`read ${n} was answered by a DIFFERENT project than TEST_PUBLIC_SUPABASE_URL names — ` +
      'a green run there keeps the wrong project awake.');
  }
  const body = await response.json().catch(() => null);
  if (!Array.isArray(body)) fail(`read ${n} answered without a row list.`);

  console.log(`  read ${n}: ${response.status}, Postgres counted ${total} visible session(s), ` +
    `${Date.now() - started} ms, request ${requestId}`);
}

try {
  ref = testRef();
  console.log('keep-test-awake: reading the test project…');
  for (let n = 1; n <= READS; n += 1) await readOnce(n);
  console.log(`✓ keep-test-awake: ${READS} reads reached Postgres on the test project.`);
} catch (error) {
  console.error(`✗ keep-test-awake: ${error instanceof Red ? error.message : error?.stack ?? error}`);
  process.exitCode = 1;
}
