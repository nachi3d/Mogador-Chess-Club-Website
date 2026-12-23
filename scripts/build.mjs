#!/usr/bin/env node
/**
 * `npm run build` — every step, in order, stopping at the first failure.
 *
 *   npm run build                  # local: two checks may be skipped, see below
 *   npm run build -- --no-cache    # run every step, whatever was recorded
 *
 * ⚠️ THE ORDER IS THE CONTRACT. The CLAUDE.md size guard and the content check
 * come first so a broken rule file or an illegal line stops the build in
 * seconds; check-contrast stays ahead of anything that renders a colour; the
 * agenda is fetched before `astro build` bakes it; the service worker is last
 * because it precaches what `astro build` wrote.
 *
 * ⚠️ ONLY check-captures AND astro check CAN BE SKIPPED, ONLY LOCALLY, and only
 * when their inputs hash to the value recorded at their last pass on this
 * machine (scripts/build-cache.mjs). `CI` set → nothing is skipped, nothing is
 * recorded. Every other step runs every time.
 *
 * ⚠️ AN UNKNOWN ARGUMENT FAILS CLOSED — `db-push.mjs` once ignored a flag it did
 * not read and applied what it said it had not.
 */
import { spawnSync } from 'node:child_process';
import { CHECKS, ROOT, inputKey, lastPass, recordPass } from './build-cache.mjs';

const args = process.argv.slice(2);
const unknown = args.filter((a) => a !== '--no-cache');
if (unknown.length) {
  console.error(`✗ build: unknown argument(s) ${unknown.join(' ')}. The only one is --no-cache.`);
  process.exit(2);
}
const CI = Boolean(process.env.CI);
const NO_CACHE = args.includes('--no-cache') || process.env.MCC_NO_CACHE === '1';
const useCache = !CI && !NO_CACHE;

/* Eleven steps since v0.41.0: check-version joined after the size guard. */
const STEPS = [
  { cmd: 'node scripts/check-claude-md.mjs' },
  { cmd: 'node scripts/check-version.mjs' },
  { cmd: 'node scripts/check-content.mjs' },
  { cmd: 'node scripts/check-contrast.mjs' },
  { cmd: 'node scripts/check-sync.mjs' },
  { cmd: 'node scripts/check-captures.mjs', cache: 'check-captures' },
  { cmd: 'node scripts/fetch-agenda.mjs' },
  { cmd: 'astro check', cache: 'astro-check' },
  { cmd: 'astro build' },
  { cmd: 'node scripts/check-island-controls.mjs' },
  { cmd: 'node scripts/build-sw.mjs' },
];

for (const name of STEPS.filter((s) => s.cache).map((s) => s.cache)) {
  if (!CHECKS[name]) throw new Error(`build: no input list for ${name}`);
}

if (CI) console.log('build: CI — every step runs, nothing is skipped.');
else if (NO_CACHE) console.log('build: --no-cache — every step runs.');

for (const step of STEPS) {
  let key = null;
  /* The key is taken BEFORE the run, so an edit made while it runs is not recorded as passed. */
  if (step.cache && !CI) key = inputKey(step.cache);
  if (step.cache && useCache) {
    const hit = key && lastPass(step.cache, key.key);
    if (hit) {
      console.log(
        `↷ ${step.cmd} — skipped: its ${key.files} input files are unchanged since it passed at ${hit.passedAt}. ` +
          '`npm run build -- --no-cache` runs it.',
      );
      continue;
    }
  }
  const t = Date.now();
  const r = spawnSync(step.cmd, { cwd: ROOT, stdio: 'inherit', shell: true });
  if (r.status !== 0) {
    console.error(`✗ build: "${step.cmd}" failed (exit ${r.status ?? r.signal}).`);
    process.exit(r.status || 1);
  }
  /* A pass with --no-cache is still a pass for these inputs: record it. CI never records. */
  if (step.cache && !CI) {
    if (key) recordPass(step.cache, key.key, key.files);
  }
  if (step.cache) console.log(`  ${step.cmd}: ${((Date.now() - t) / 1000).toFixed(1)} s`);
}
