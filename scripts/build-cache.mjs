/**
 * Input-hash skips for the two slowest CHECKS of `npm run build` — LOCAL ONLY.
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ A SKIP IS A PROOF THAT NOTHING CHANGED, NEVER A GUESS. A check is skipped
 * only when the hash of EVERY input it reads equals the hash recorded the
 * last time it PASSED on this machine. A failed run records nothing.
 *
 * ⚠️ CI NEVER SKIPS. With `CI` set, nothing is read and nothing is written:
 * the gate of record runs every check on every push. So does a Cloudflare
 * build, which starts from a fresh clone with no `.build-cache/`.
 *
 * ⚠️ WHEN IN DOUBT, RUN. No git, an unreadable file, a corrupt record: each
 * means "run the check", never "skip".
 *
 * `npm run build -- --no-cache` (or MCC_NO_CACHE=1) runs everything.
 * Measured 2026-12-22: check-captures 26-68 s, astro check 21-46 s
 * (docs/reference/testing.md → "The build inside the web server").
 * ═════════════════════════════════════════════════════════════════════════
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, '.build-cache');

/** Files the build itself is made of: a change to the skip logic re-runs both. */
const SELF = (p) => p === 'scripts/build.mjs' || p === 'scripts/build-cache.mjs' || p === 'package.json' || p === 'package-lock.json';

const CODE = /\.(ts|tsx|mts|cts|astro|mjs|cjs|js|json)$/;

/**
 * What each check reads. Wider than strictly needed on purpose: an input left
 * out is a stale pass, an input too many is only a run that was not needed.
 */
export const CHECKS = {
  'check-captures': {
    files: (p) =>
      SELF(p) || p === 'scripts/check-captures.mjs' || p.startsWith('tests/captures/') || p.startsWith('src/lib/'),
    env: [],
  },
  /*
   * tsconfig includes "**\/*" minus dist, node_modules, public/sw.js and
   * public/engine. Content ENTRIES (src/content/**) are not code: their shape is
   * validated by Zod in `astro build` and their chess by check-content, both on
   * every build. The schema itself, src/content.config.ts, is code and counts.
   * The accounts flag changes module aliases, so it is part of the key, and so
   * are the .env files Astro reads (hashed, never stored).
   */
  'astro-check': {
    files: (p) =>
      SELF(p) ||
      p.startsWith('.env') ||
      (CODE.test(p) &&
        !p.startsWith('src/content/') &&
        !p.startsWith('public/engine/') &&
        p !== 'public/sw.js' &&
        !p.startsWith('dist/')),
    env: ['PUBLIC_AUTH_ENABLED', 'PUBLIC_FIXTURES'],
  },
};

function trackedAndUntracked() {
  const out = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: ROOT, encoding: 'utf8' });
  const files = out.split('\0').filter(Boolean);
  /* .env files are gitignored, and Astro reads them: add the ones that exist. */
  for (const e of ['.env', '.env.local', '.env.production', '.env.production.local']) {
    if (existsSync(join(ROOT, e))) files.push(e);
  }
  return [...new Set(files)].sort();
}

/** The key, or null when it cannot be computed (then the check runs). */
export function inputKey(name) {
  const spec = CHECKS[name];
  try {
    const h = createHash('sha256');
    h.update(`${name}\0${process.version}\0`);
    /* As the site reads them: only the string 'true' turns a flag on, so unset and
     * 'false' are one key and Playwright's builds share the developer's. */
    for (const v of spec.env) h.update(`${v}=${process.env[v] === 'true'}\0`);
    let n = 0;
    for (const p of trackedAndUntracked()) {
      if (!spec.files(p)) continue;
      const abs = join(ROOT, p);
      if (!existsSync(abs)) continue; // deleted in the working tree
      h.update(`${p}\0`);
      h.update(readFileSync(abs));
      h.update('\0');
      n += 1;
    }
    return { key: h.digest('hex'), files: n };
  } catch {
    return null;
  }
}

function recordPath(name) {
  return join(DIR, `${name}.json`);
}

/** The record of the last pass, if it matches this key. */
export function lastPass(name, key) {
  try {
    const r = JSON.parse(readFileSync(recordPath(name), 'utf8'));
    return r.key === key ? r : null;
  } catch {
    return null;
  }
}

export function recordPass(name, key, files) {
  mkdirSync(DIR, { recursive: true });
  writeFileSync(recordPath(name), `${JSON.stringify({ key, files, passedAt: new Date().toISOString() }, null, 2)}\n`);
}
