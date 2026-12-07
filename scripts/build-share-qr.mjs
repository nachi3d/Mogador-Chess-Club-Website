#!/usr/bin/env node
/**
 * The share sheet's QR codes, generated from `src/config/site.ts`.
 *
 *   npm install --no-save qrcode-generator@1.4.4
 *   node scripts/build-share-qr.mjs
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ RUN BY HAND, LIKE `build-icons.mjs` AND `build-engine.mjs`, AND THE OUTPUT
 * IS COMMITTED. `qrcode-generator` (MIT — GPL-compatible, credited on
 * /mentions-legales/) is deliberately NOT a dependency: a Cloudflare build
 * needs nothing to install, and the browser receives an SVG file, never a QR
 * library. Same transient-install pattern as Stockfish.
 *
 * ⚠️ ONE SOURCE OF TRUTH FOR THE URL. The origin is read out of `site.ts` —
 * the same `url:` the canonical links use — and written next to the SVGs in
 * `src/data/share-qr.json`. `ShareDialog.astro` compares that record against
 * `site.url` at BUILD time and fails the build when they disagree, so a domain
 * change can never ship a QR code pointing at the old host. The fix it names
 * is this script.
 *
 * ⚠️ THE QUIET ZONE AND THE LIGHT GROUND ARE IN THE SVG ITSELF. A QR code
 * needs dark modules on a light ground with four modules of margin; a dark
 * theme drawing it straight onto its own page fails to scan. Baking the white
 * plate and the margin into the file makes the code readable under every
 * theme, mode and stylesheet — and `share.spec.ts` proves it by decoding a
 * screenshot of the rendered element in all four themes, dark mode included.
 *
 * ⚠️ ONE `<path>`, `shape-rendering="crispEdges"`, integer module coordinates.
 * Anti-aliased module edges are what makes a phone camera hesitate.
 * ═════════════════════════════════════════════════════════════════════════
 */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

let qrcode;
try {
  qrcode = require('qrcode-generator');
} catch {
  console.error(
    '\n  qrcode-generator is not installed — and it is deliberately not a dependency.\n' +
      '  Install it transiently first:\n\n' +
      '    npm install --no-save qrcode-generator@1.4.4\n',
  );
  process.exit(1);
}

/* The origin, read from the config file rather than imported: this script runs
   in plain Node and `site.ts` is TypeScript with path aliases. The regex is
   anchored on the one `url:` line the hostname rule in CLAUDE.md names. */
const siteSource = readFileSync(join(ROOT, 'src/config/site.ts'), 'utf8');
const match = /^\s{2}url: '(https:\/\/[^']+)',$/m.exec(siteSource);
if (!match) {
  console.error('  Could not find `url: \'https://…\'` in src/config/site.ts.');
  process.exit(1);
}
const origin = match[1].replace(/\/$/, '');

/** Home page per locale — FR at the root, EN under /en/. Never anything else. */
const targets = { fr: `${origin}/`, en: `${origin}/en/` };

const QUIET = 4;
/* ECC level M: 15% recovery, a smaller symbol than Q/H for a URL this short,
   which matters more on a phone held at arm's length across a table. */
const LEVEL = 'M';

function svgFor(text) {
  const qr = qrcode(0, LEVEL);
  qr.addData(text, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  const size = n + QUIET * 2;
  let d = '';
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (qr.isDark(r, c)) d += `M${c + QUIET} ${r + QUIET}h1v1h-1z`;
    }
  }
  return {
    modules: n,
    svg:
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" ` +
      `shape-rendering="crispEdges">` +
      `<rect width="${size}" height="${size}" fill="#ffffff"/>` +
      `<path fill="#000000" d="${d}"/></svg>\n`,
  };
}

mkdirSync(join(ROOT, 'public/share'), { recursive: true });
const record = { origin, level: LEVEL, quiet: QUIET, codes: {} };
for (const [locale, url] of Object.entries(targets)) {
  const { svg, modules } = svgFor(url);
  const file = `/share/qr-${locale}.svg`;
  writeFileSync(join(ROOT, 'public', file), svg);
  record.codes[locale] = { url, file, modules };
  console.log(`  ${file}  ←  ${url}  (${modules}×${modules} modules)`);
}
writeFileSync(join(ROOT, 'src/data/share-qr.json'), JSON.stringify(record, null, 2) + '\n');
console.log('  src/data/share-qr.json');
