import { inflateSync } from 'node:zlib';

/**
 * A QR decoder for `share.spec.ts`, from a PNG SCREENSHOT of the rendered code.
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ A SECOND IMPLEMENTATION ON PURPOSE. The codes are made by
 * `qrcode-generator` (`scripts/build-share-qr.mjs`); decoding them with the
 * same library would agree with its own bugs — the rule `check-contrast.mjs`
 * follows for colour maths. And it adds nothing to `package.json`.
 *
 * ⚠️ IT READS PIXELS, NOT THE SVG SOURCE. What a phone camera sees is the
 * element as painted — after every theme, filter, opacity and stylesheet on
 * the page. A theme that inverted images or dimmed the plate would decode to
 * garbage here, which is the failure this exists to catch.
 *
 * Scope, stated rather than hidden: byte mode, versions 1–10, every EC level
 * table for M (what the generator uses), no error correction APPLIED but
 * every check codeword VERIFIED — a synthetic code rendered crisply has no
 * errors, so a single wrong module anywhere in the data or the check region
 * is a FAILURE here, which is stricter than a real scanner.
 * ═════════════════════════════════════════════════════════════════════════
 */

/* ── PNG → RGBA ─────────────────────────────────────────────────────────── */

export interface Raster {
  readonly width: number;
  readonly height: number;
  /** Luminance 0–255 at (x, y). */
  readonly lum: (x: number, y: number) => number;
}

export function decodePng(png: Buffer): Raster {
  let pos = 8;
  let width = 0;
  let height = 0;
  let colourType = 0;
  const idat: Buffer[] = [];
  while (pos < png.length) {
    const len = png.readUInt32BE(pos);
    const type = png.toString('latin1', pos + 4, pos + 8);
    const data = png.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (data[8] !== 8 || data[12] !== 0) throw new Error('only 8-bit, non-interlaced PNGs');
      colourType = data[9]!;
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  const bpp = colourType === 6 ? 4 : colourType === 2 ? 3 : 0;
  if (!bpp) throw new Error(`unsupported PNG colour type ${colourType}`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const out = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)]!;
    for (let x = 0; x < stride; x += 1) {
      const v = raw[y * (stride + 1) + 1 + x]!;
      const a = x >= bpp ? out[y * stride + x - bpp]! : 0;
      const b = y > 0 ? out[(y - 1) * stride + x]! : 0;
      const c = x >= bpp && y > 0 ? out[(y - 1) * stride + x - bpp]! : 0;
      let pred = 0;
      if (filter === 1) pred = a;
      else if (filter === 2) pred = b;
      else if (filter === 3) pred = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[y * stride + x] = (v + pred) & 0xff;
    }
  }
  return {
    width,
    height,
    lum: (x, y) => {
      const i = y * stride + x * bpp;
      return 0.2126 * out[i]! + 0.7152 * out[i + 1]! + 0.0722 * out[i + 2]!;
    },
  };
}

/**
 * Sample a code occupying the whole raster, `size` units across including a
 * `quiet`-unit margin. Returns the module matrix (true = dark) and whether the
 * quiet zone is entirely light.
 */
export function sampleModules(r: Raster, size: number, quiet: number) {
  const n = size - quiet * 2;
  const at = (u: number, v: number) =>
    r.lum(Math.min(r.width - 1, Math.floor(((u + 0.5) * r.width) / size)),
          Math.min(r.height - 1, Math.floor(((v + 0.5) * r.height) / size))) < 128;
  const matrix: boolean[][] = [];
  for (let row = 0; row < n; row += 1) {
    const line: boolean[] = [];
    for (let col = 0; col < n; col += 1) line.push(at(col + quiet, row + quiet));
    matrix.push(line);
  }
  let quietLight = true;
  for (let v = 0; v < size; v += 1) {
    for (let u = 0; u < size; u += 1) {
      const inside = u >= quiet && u < size - quiet && v >= quiet && v < size - quiet;
      if (!inside && at(u, v)) quietLight = false;
    }
  }
  return { matrix, quietLight };
}

/* ── QR matrix → text ───────────────────────────────────────────────────── */

const ALIGN: Record<number, number[]> = {
  1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34],
  7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50],
};

/** EC level M: [blockCount, totalCodewords, dataCodewords] groups per version. */
const BLOCKS_M: Record<number, [number, number, number][]> = {
  1: [[1, 26, 16]], 2: [[1, 44, 28]], 3: [[1, 70, 44]], 4: [[2, 50, 32]],
  5: [[2, 67, 43]], 6: [[4, 43, 27]], 7: [[4, 49, 31]],
  8: [[2, 60, 38], [2, 61, 39]], 9: [[3, 58, 36], [2, 59, 37]],
  10: [[4, 69, 43], [1, 70, 44]],
};

const MASKS: ((i: number, j: number) => boolean)[] = [
  (i, j) => (i + j) % 2 === 0,
  (i) => i % 2 === 0,
  (_i, j) => j % 3 === 0,
  (i, j) => (i + j) % 3 === 0,
  (i, j) => (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0,
  (i, j) => ((i * j) % 2) + ((i * j) % 3) === 0,
  (i, j) => (((i * j) % 2) + ((i * j) % 3)) % 2 === 0,
  (i, j) => (((i + j) % 2) + ((i * j) % 3)) % 2 === 0,
];

/** Every valid 15-bit format word, computed from the BCH code rather than typed in. */
function formatWords(): { word: number; data: number }[] {
  const out: { word: number; data: number }[] = [];
  for (let data = 0; data < 32; data += 1) {
    let rem = data << 10;
    for (let bit = 14; bit >= 10; bit -= 1) if (rem & (1 << bit)) rem ^= 0x537 << (bit - 10);
    out.push({ word: ((data << 10) | rem) ^ 0x5412, data });
  }
  return out;
}

/* GF(256) over 0x11d — the Reed–Solomon field QR uses. */
const EXP: number[] = [];
const LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i += 1) {
  EXP[i] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 0x100) x ^= 0x11d;
}
const mul = (a: number, b: number) => (a && b ? EXP[(LOG[a]! + LOG[b]!) % 255]! : 0);

/** The check codewords for one block, computed independently of the generator. */
function checkWords(data: number[], ecCount: number): number[] {
  let gen = [1];
  for (let i = 0; i < ecCount; i += 1) {
    const next = Array<number>(gen.length + 1).fill(0);
    gen.forEach((g, j) => {
      next[j]! ^= g;
      next[j + 1]! ^= mul(g, EXP[i]!);
    });
    gen = next;
  }
  const rem = [...data, ...Array<number>(ecCount).fill(0)];
  for (let i = 0; i < data.length; i += 1) {
    const f = rem[i]!;
    if (f) gen.forEach((g, j) => (rem[i + j]! ^= mul(g, f)));
  }
  return rem.slice(data.length);
}

const popcount = (x: number) => x.toString(2).replace(/0/g, '').length;

export function decodeMatrix(m: boolean[][]): string {
  const dim = m.length;
  const version = (dim - 17) / 4;
  if (!Number.isInteger(version) || version < 1 || version > 10) throw new Error(`unsupported size ${dim}`);
  const get = (row: number, col: number) => m[row]![col]!;

  /* Format information — the copy around the top-left finder, read in both
     orientations; whichever lands nearest a valid word wins. */
  const readFormat = (transpose: boolean) => {
    const bit = (x: number, y: number) => (transpose ? get(x, y) : get(y, x));
    let bits = 0;
    const push = (x: number, y: number) => (bits = (bits << 1) | (bit(x, y) ? 1 : 0));
    for (let i = 0; i < 6; i += 1) push(i, 8);
    push(7, 8); push(8, 8); push(8, 7);
    for (let j = 5; j >= 0; j -= 1) push(8, j);
    return bits;
  };
  let best = { distance: 99, data: 0 };
  for (const read of [readFormat(false), readFormat(true)]) {
    for (const { word, data } of formatWords()) {
      const distance = popcount(read ^ word);
      if (distance < best.distance) best = { distance, data };
    }
  }
  if (best.distance > 3) throw new Error('format information unreadable');
  const level = ['M', 'L', 'H', 'Q'][(best.data >> 3) & 3];
  if (level !== 'M') throw new Error(`EC level ${level} is outside this decoder's tables`);
  const mask = MASKS[best.data & 7]!;

  /* Which modules carry data. */
  const fn: boolean[][] = Array.from({ length: dim }, () => Array<boolean>(dim).fill(false));
  const region = (x: number, y: number, w: number, h: number) => {
    for (let r = y; r < y + h; r += 1) for (let c = x; c < x + w; c += 1) fn[r]![c] = true;
  };
  region(0, 0, 9, 9);
  region(dim - 8, 0, 8, 9);
  region(0, dim - 8, 9, 8);
  const centres = ALIGN[version]!;
  const max = centres.length;
  for (let x = 0; x < max; x += 1) {
    for (let y = 0; y < max; y += 1) {
      if ((x === 0 && (y === 0 || y === max - 1)) || (x === max - 1 && y === 0)) continue;
      region(centres[y]! - 2, centres[x]! - 2, 5, 5);
    }
  }
  region(6, 9, 1, dim - 17);
  region(9, 6, dim - 17, 1);
  if (version > 6) {
    region(dim - 11, 0, 3, 6);
    region(0, dim - 11, 6, 3);
  }

  /* The zigzag. */
  const bits: number[] = [];
  let up = true;
  for (let j = dim - 1; j > 0; j -= 2) {
    if (j === 6) j -= 1;
    for (let count = 0; count < dim; count += 1) {
      const i = up ? dim - 1 - count : count;
      for (let col = 0; col < 2; col += 1) {
        const c = j - col;
        if (fn[i]![c]) continue;
        bits.push((get(i, c) !== mask(i, c)) ? 1 : 0);
      }
    }
    up = !up;
  }
  const raw: number[] = [];
  for (let k = 0; k + 8 <= bits.length; k += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b += 1) byte = (byte << 1) | bits[k + b]!;
    raw.push(byte);
  }

  /* De-interleave the data codewords. */
  const blocks: { data: number[]; size: number; ec: number[]; ecSize: number }[] = [];
  for (const [count, total, data] of BLOCKS_M[version]!) {
    for (let b = 0; b < count; b += 1) blocks.push({ data: [], size: data, ec: [], ecSize: total - data });
  }
  const longest = Math.max(...blocks.map((b) => b.size));
  let offset = 0;
  for (let i = 0; i < longest; i += 1) {
    for (const block of blocks) if (i < block.size) block.data.push(raw[offset++]!);
  }
  for (let i = 0; i < blocks[0]!.ecSize; i += 1) {
    for (const block of blocks) block.ec.push(raw[offset++]!);
  }
  /* Every block's check codewords must match its data — so a wrong module
     anywhere in either region fails, not only one the text happens to use. */
  blocks.forEach((block, i) => {
    const want = checkWords(block.data, block.ecSize);
    if (want.some((w, k) => w !== block.ec[k])) {
      throw new Error(`block ${i}: check codewords do not match its data — a module is misread`);
    }
  });
  const data = blocks.flatMap((b) => b.data);

  /* The bit stream: byte mode only. */
  let p = 0;
  const take = (n: number) => {
    let v = 0;
    for (let k = 0; k < n; k += 1) {
      const byte = data[(p >> 3)] ?? 0;
      v = (v << 1) | ((byte >> (7 - (p & 7))) & 1);
      p += 1;
    }
    return v;
  };
  const mode = take(4);
  if (mode !== 0b0100) throw new Error(`mode ${mode.toString(2)} is not byte mode`);
  const length = take(version < 10 ? 8 : 16);
  const bytes: number[] = [];
  for (let k = 0; k < length; k += 1) bytes.push(take(8));
  return Buffer.from(bytes).toString('utf8');
}
