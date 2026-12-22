#!/usr/bin/env node
/**
 * The captured-pieces rule, checked with no browser:
 * `tests/captures/check.ts` against the real `src/lib/chess/captures.ts`, with
 * real chess.js generating the games.
 *
 *   node scripts/check-captures.mjs
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ WHY A BUILD STEP AND NOT ONLY A SPEC. The rows on `/jouer/` are derived
 * from the move history, and the one rule that can go wrong silently — a
 * promoted pawn that is captured counts as a PAWN lost — needs a promotion
 * and a capture of the promoted piece to be seen at all. A browser spec can
 * script one such game; this runs thousands, against an independent replay
 * and against the final position, in a couple of seconds. Same shape as
 * `check-sync.mjs`: esbuild (Astro's) bundles the TypeScript, and if it ever
 * disappears from the tree this fails LOUDLY, never by skipping.
 * ═════════════════════════════════════════════════════════════════════════
 */
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(ROOT, 'package.json'));

let esbuild;
try {
  esbuild = require('esbuild');
} catch {
  try {
    esbuild = createRequire(require.resolve('astro/package.json'))('esbuild');
  } catch {
    console.error('✗ check-captures: esbuild is not resolvable from this tree (it comes with Astro).');
    process.exit(1);
  }
}

const dir = mkdtempSync(join(tmpdir(), 'mcc-captures-'));
const bundle = join(dir, 'check.mjs');
try {
  await esbuild.build({
    entryPoints: [join(ROOT, 'tests/captures/check.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: bundle,
    logLevel: 'error',
    plugins: [
      {
        name: 'mcc-aliases',
        setup(build) {
          build.onResolve({ filter: /^@lib\// }, (args) => ({
            path: join(ROOT, 'src/lib', `${args.path.slice('@lib/'.length)}.ts`),
          }));
        },
      },
    ],
  });

  /*
   * ⚠️ A HANG IS A FAILURE, everywhere — only the budget differs. CI keeps 120 s:
   * a runner is not shared with a desktop, and the limit has never fired there. Locally
   * the same run took 26-90 s on 2026-12-22 depending on what else the machine
   * was doing, so 120 s could fail a build that had found nothing. 600 s is
   * still a hang guard. The games and the assertions are the same in both.
   */
  const LIMIT_S = process.env.CI ? 120 : 600;
  const r = spawnSync(process.execPath, [bundle], { encoding: 'utf8', cwd: ROOT, timeout: LIMIT_S * 1000 });
  const out = `${r.stdout}${r.stderr}`.trim();
  if (r.error?.code === 'ETIMEDOUT' || r.signal) {
    console.error(`✗ check-captures: did not finish in ${LIMIT_S} s (${process.env.CI ? 'CI' : 'local'} budget) — a hang is a FAILURE.\n${out}`);
    process.exit(1);
  }
  if (r.status !== 0 || !/^PASS /m.test(out)) {
    console.error(`${out}\n✗ check-captures: failed.`);
    process.exit(1);
  }
  console.log(`✓ check-captures: ${out.replace(/^PASS /, '')}`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
