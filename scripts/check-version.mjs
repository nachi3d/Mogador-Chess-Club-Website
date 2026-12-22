#!/usr/bin/env node
/**
 * package.json and package-lock.json state the same version — a step of
 * `npm run build`.
 *
 * ⚠️ The lockfile said 0.2.0 from v0.2.0 to v0.41.0: the release routine named
 * package.json only. The bump is `npm version X.Y.Z --no-git-tag-version`,
 * which writes all three fields and nothing else (checked 2026-12-22); this
 * check makes a hand edit of one file fail the build instead of drifting.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const lock = JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8'));
const found = {
  'package.json "version"': pkg.version,
  'package-lock.json "version"': lock.version,
  'package-lock.json packages[""].version': lock.packages?.['']?.version,
};
const bad = Object.entries(found).filter(([, v]) => v !== pkg.version);
if (bad.length) {
  for (const [k, v] of Object.entries(found)) console.error(`  ${k} = ${v}`);
  console.error(
    '✗ check-version: the versions disagree. Bump with `npm version X.Y.Z --no-git-tag-version`, which writes all three.',
  );
  process.exit(1);
}
console.log(`✓ check-version: ${pkg.version} in package.json and package-lock.json`);
