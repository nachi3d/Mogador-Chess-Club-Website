#!/usr/bin/env node
/**
 * The sync logic, checked with no network: `tests/sync/scenarios.ts` against
 * the real `src/lib/` modules, with `@lib/supabase` replaced by an in-memory
 * fake that caps reads at 1000 rows and refuses writes RLS would refuse.
 *
 *   node scripts/check-sync.mjs            every scenario
 *   node scripts/check-sync.mjs siblings   one
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ WHY THIS EXISTS: A PAUSED TEST PROJECT BLOCKED THE GATE FOUR TIMES, and
 * every sync spec lives behind it. The v0.34.0 audit found two cross-learner
 * defects with this harness while the project was unreachable. It runs in
 * seconds, needs no credentials, and is a step of `npm run build` — so
 * Cloudflare, `npm run quick`, `test:branch` and every CI job run it.
 *
 * ⚠️ ONE PROCESS PER SCENARIO. The libraries keep module state; a scenario
 * that inherited the last one's active child would prove nothing.
 *
 * ⚠️ esbuild is not a dependency of ours — it is Astro's and Vite's, resolved
 * through them, and pinned by the lockfile like everything else. If it ever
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
    console.error('✗ check-sync: esbuild is not resolvable from this tree (it comes with Astro).');
    process.exit(1);
  }
}

const dir = mkdtempSync(join(tmpdir(), 'mcc-sync-'));
const bundle = join(dir, 'scenarios.mjs');
try {
  await esbuild.build({
    entryPoints: [join(ROOT, 'tests/sync/scenarios.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: bundle,
    logLevel: 'error',
    plugins: [
      {
        name: 'mcc-aliases',
        setup(build) {
          build.onResolve({ filter: /^@lib\/supabase$/ }, () => ({
            path: join(ROOT, 'tests/sync/fake-supabase.ts'),
          }));
          build.onResolve({ filter: /^@(lib|config|i18n)\// }, (args) => {
            const [alias, ...rest] = args.path.split('/');
            const base = { '@lib': 'src/lib', '@config': 'src/config', '@i18n': 'src/i18n' }[alias];
            return { path: join(ROOT, base, `${rest.join('/')}.ts`) };
          });
        },
      },
    ],
  });

  const run = (args) =>
    spawnSync(process.execPath, [bundle, ...args], { encoding: 'utf8', cwd: ROOT, timeout: 30_000 });

  const only = process.argv.slice(2);
  const names = only.length > 0 ? only : run(['--list']).stdout.trim().split('\n').filter(Boolean);
  if (names.length === 0) {
    console.error('✗ check-sync: no scenarios found — a run that checks nothing must not pass.');
    process.exit(1);
  }

  let failed = 0;
  let checks = 0;
  for (const name of names) {
    const r = run([name]);
    const out = `${r.stdout}${r.stderr}`.trim();
    checks += (out.match(/^PASS /gm) ?? []).length;
    if (r.error?.code === 'ETIMEDOUT' || r.signal) {
      failed += 1;
      console.log(`✗ ${name} — did not finish in 30 s (a promise that never settles is a FAILURE, never a skip)
${out.replace(/^/gm, '    ')}`);
      continue;
    }
    if (r.status !== 0) {
      failed += 1;
      console.log(`✗ ${name}\n${out.replace(/^/gm, '    ')}`);
    }
  }
  if (failed > 0) {
    console.error(`\n✗ check-sync: ${failed} of ${names.length} scenarios failed.`);
    process.exit(1);
  }
  console.log(`✓ check-sync: ${names.length} scenarios, ${checks} checks, no network.`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

