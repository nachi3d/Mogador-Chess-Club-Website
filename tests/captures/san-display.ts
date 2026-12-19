/**
 * `displaySan()` — the move lists' notation in the page's language.
 *
 * Run by `check.ts` (scripts/check-captures.mjs), with real chess.js
 * generating the moves.
 *
 * THE RULE: what a move list prints is what the move field reads back as the
 * same move. On the French page the list prints C, F, D, R, T; the field
 * (`resolveMoveText`, @lib/chess/notation) takes them. So every printed move
 * of random games — and every legal move of sampled positions, where the
 * collisions live (R is the king in French, the rook in English) — is fed
 * back to the field and must resolve to the same from, to and promotion.
 *
 * The English page prints standard SAN untouched, and the French text never
 * keeps an English piece letter.
 */
import { Chess, type Move } from 'chess.js';
import { displaySan } from '@lib/chess/san-display';
import { resolveMoveText } from '@lib/chess/notation';

type Check = (ok: boolean, label: string, detail?: string) => void;

export interface SanDisplayCounts {
  moves: number;
  promotions: number;
  castles: number;
  /** French moves printed with each letter — every one must be seen. */
  letters: Record<'R' | 'D' | 'T' | 'F' | 'C', number>;
}

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/* Positions where the letters collide or the rare shapes live. */
const SET_UPS = [
  // King and both rooks can reach d1/f1: Rd1 (roi) vs Td1 (tour), and castling both ways.
  'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',
  'r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1',
  // Promotions, with and without capture, to every piece.
  '1n1n4/2P1P3/8/8/8/8/5k2/K7 w - - 0 1',
  // Two knights and two rooks that need disambiguating.
  '4k3/8/8/8/8/2N3N1/8/R3K2R w - - 0 1',
  // A queen and a king next to each other.
  '8/8/8/3k4/8/3QK3/8/8 w - - 0 1',
];

export function runSanDisplayChecks(check: Check): SanDisplayCounts {
  const counts: SanDisplayCounts = {
    moves: 0,
    promotions: 0,
    castles: 0,
    letters: { R: 0, D: 0, T: 0, F: 0, C: 0 },
  };

  /* ── The table ────────────────────────────────────────────────────────── */
  const table: [string, string][] = [
    ['e4', 'e4'],
    ['Nf3', 'Cf3'],
    ['Bxf7+', 'Fxf7+'],
    ['Qh5', 'Dh5'],
    ['Ke7', 'Re7'],
    ['Rxe1#', 'Txe1#'],
    ['Nbd2', 'Cbd2'],
    ['R1e2', 'T1e2'],
    ['exd8=Q+', 'exd8=D+'],
    ['b8=N', 'b8=C'],
    ['O-O', 'O-O'],
    ['O-O-O', 'O-O-O'],
    ['fxe5', 'fxe5'],
    ['bxc3', 'bxc3'],
  ];
  for (const [en, fr] of table) {
    check(displaySan(en, 'fr') === fr, `FR prints ${en} as ${fr}`, displaySan(en, 'fr'));
    check(displaySan(en, 'en') === en, `EN prints ${en} untouched`, displaySan(en, 'en'));
  }

  /* ── The round trip ───────────────────────────────────────────────────── */
  const roundTrip = (fen: string, move: Move) => {
    counts.moves += 1;
    const fr = displaySan(move.san, 'fr');
    const en = displaySan(move.san, 'en');
    check(en === move.san, 'EN prints standard SAN', `${move.san} → ${en}`);
    /* K, Q, N and B have no French reading; an R left as the rook is caught
       by the round trip below, which would play the king instead. */
    check(!/[KQNB]/.test(fr), 'FR keeps no English piece letter', `${move.san} → ${fr}`);
    if (move.promotion) counts.promotions += 1;
    if (move.flags.includes('k') || move.flags.includes('q')) counts.castles += 1;
    for (const letter of Object.keys(counts.letters) as (keyof SanDisplayCounts['letters'])[]) {
      if (fr.includes(letter)) counts.letters[letter] += 1;
    }
    const back = resolveMoveText(fen, fr, 'fr');
    const same =
      back.kind === 'ok' &&
      back.move.from === move.from &&
      back.move.to === move.to &&
      (back.move.promotion ?? '') === (move.promotion ?? '');
    check(same, 'what the French list prints, the French field plays back', `${fen} ${move.san} → ${fr} → ${JSON.stringify(back)}`);
    const backEn = resolveMoveText(fen, en, 'en');
    check(
      backEn.kind === 'ok' && backEn.move.from === move.from && backEn.move.to === move.to,
      'what the English list prints, the English field plays back',
      `${fen} ${move.san}`,
    );
  };

  for (const fen of SET_UPS) {
    const board = new Chess(fen);
    for (const move of board.moves({ verbose: true })) roundTrip(fen, move);
  }

  const random = lcg(0x5a17);
  for (let g = 0; g < 14; g += 1) {
    const game = new Chess();
    for (let ply = 0; ply < 120; ply += 1) {
      const moves = game.moves({ verbose: true });
      if (moves.length === 0) break;
      const fen = game.fen();
      /* Every 20th position, every legal move: the collisions are there. */
      if (ply % 20 === 7) for (const m of moves) roundTrip(fen, m);
      const move = moves[Math.floor(random() * moves.length)]!;
      roundTrip(fen, move);
      game.move(move);
    }
  }

  check(counts.moves >= 2000, 'enough moves printed to mean anything', String(counts.moves));
  check(counts.promotions >= 8, 'promotions printed', String(counts.promotions));
  check(counts.castles >= 4, 'castling printed', String(counts.castles));
  for (const [letter, n] of Object.entries(counts.letters)) {
    check(n >= 20, `French letter ${letter} printed`, String(n));
  }
  return counts;
}
