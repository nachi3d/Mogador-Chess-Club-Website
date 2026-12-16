/**
 * `deriveMaterial()` against an INDEPENDENT replay and against the board.
 *
 * Run by `scripts/check-captures.mjs`, a step of `npm run build`. Real chess.js
 * generates the games; nothing here is mocked.
 *
 * Two oracles, neither of which shares code with the thing under test:
 *
 *   1. ORIGIN TRACKING. Every piece is tagged with what it was at move zero and
 *      carried square to square — castling rooks and en passant included. A
 *      captured piece is counted as its origin. That is the rule ("a promoted
 *      pawn that is later captured counts as a pawn lost") stated as a
 *      simulation instead of as a set of promoted squares.
 *   2. THE FINAL POSITION. The material difference must equal the material
 *      actually on the board at the end, counted off the FEN.
 *
 * ⚠️ A RUN THAT NEVER SAW THE CASE IT EXISTS FOR MUST NOT PASS. Random games
 * reach promotions, and captured promoted pieces, only sometimes — so the run
 * counts them and fails if there were too few to mean anything.
 */
import { Chess, type Move } from 'chess.js';
import {
  deriveMaterial,
  describeCaptures,
  PIECE_VALUE,
  type CaptureWords,
  type CapturedRole,
  type Material,
} from '@lib/chess/captures';

let checks = 0;
let failures = 0;

function check(ok: boolean, label: string, detail = ''): void {
  checks += 1;
  if (ok) return;
  failures += 1;
  console.log(`FAIL ${label}${detail ? `\n     ${detail}` : ''}`);
}

const sorted = (roles: readonly string[]) => [...roles].sort().join('');

/* ── Oracle 1: carry every piece's ORIGIN through the game ─────────────── */

function originReplay(moves: readonly Move[]): { w: string[]; b: string[] } {
  const start = new Chess();
  const board = new Map<string, string>(); // square → origin role
  for (const row of start.board()) {
    for (const cell of row) if (cell) board.set(cell.square, cell.type);
  }
  const taken: { w: string[]; b: string[] } = { w: [], b: [] };
  for (const m of moves) {
    const victimSquare = m.flags.includes('e') ? `${m.to[0]}${m.from[1]}` : m.to;
    if (m.captured) {
      const origin = board.get(victimSquare);
      if (origin === undefined) throw new Error(`oracle lost track of ${victimSquare}`);
      taken[m.color].push(origin);
      board.delete(victimSquare);
    }
    const mover = board.get(m.from);
    if (mover === undefined) throw new Error(`oracle lost track of ${m.from}`);
    board.delete(m.from);
    board.set(m.to, mover); // a promoted pawn keeps origin 'p'
    if (m.flags.includes('k') || m.flags.includes('q')) {
      const rank = m.from[1];
      const [rookFrom, rookTo] = m.flags.includes('k') ? [`h${rank}`, `f${rank}`] : [`a${rank}`, `d${rank}`];
      const rook = board.get(rookFrom);
      if (rook === undefined) throw new Error(`oracle lost the castling rook on ${rookFrom}`);
      board.delete(rookFrom);
      board.set(rookTo, rook);
    }
  }
  return taken;
}

/* ── Oracle 2: the material on the board at the end ─────────────────────── */

function boardDiff(game: Chess): number {
  let diff = 0;
  for (const row of game.board()) {
    for (const cell of row) {
      if (!cell || cell.type === 'k') continue;
      diff += (cell.color === 'w' ? 1 : -1) * PIECE_VALUE[cell.type as CapturedRole];
    }
  }
  return diff;
}

/** `moves` may be passed in: `history()` replays the whole game, which made
 *  the random run quadratic. */
function verify(game: Chess, label: string, moves: readonly Move[] = game.history({ verbose: true })): Material {
  const got = deriveMaterial(moves);
  const want = originReplay(moves);
  check(
    sorted(got.white) === sorted(want.w),
    `${label}: White's captures`,
    `got ${got.white.join('') || '—'}, want ${sorted(want.w) || '—'}`,
  );
  check(
    sorted(got.black) === sorted(want.b),
    `${label}: Black's captures`,
    `got ${got.black.join('') || '—'}, want ${sorted(want.b) || '—'}`,
  );
  check(got.diff === boardDiff(game), `${label}: material difference`, `got ${got.diff}, board says ${boardDiff(game)}`);
  return got;
}

function play(line: readonly string[], fen?: string): Chess {
  const game = fen ? new Chess(fen) : new Chess();
  for (const san of line) game.move(san);
  return game;
}

/* ── Named cases: the ones the rule is about ────────────────────────────── */

{
  /* The /jouer/ spec's line: White promotes on a8 by taking the rook, and
     Black takes the new queen. Black has taken ONE PAWN, not a queen. */
  const m = verify(
    play(['e4', 'd5', 'exd5', 'c6', 'dxc6', 'Na6', 'cxb7', 'Bd7', 'bxa8=Q', 'Qxa8']),
    'promoted queen captured',
  );
  check(m.white.join('') === 'rppp', 'promoted queen captured: White row is rook then three pawns', m.white.join(''));
  check(m.black.join('') === 'p', 'promoted queen captured: Black row is ONE PAWN', m.black.join(''));
  check(m.diff === 7, 'promoted queen captured: White is +7', String(m.diff));
}

{
  /* Under-promotion: a knight that was a pawn, taken, is a pawn lost. */
  const m = verify(
    play(['e4', 'd5', 'exd5', 'c6', 'dxc6', 'Na6', 'cxb7', 'Bd7', 'bxa8=N', 'Qxa8']),
    'promoted knight captured',
  );
  check(m.black.join('') === 'p', 'promoted knight captured: Black row is ONE PAWN', m.black.join(''));
}

{
  /* A promoted piece that MOVES before it is taken: the mark travels with it. */
  const m = verify(
    play(['e4', 'd5', 'exd5', 'c6', 'dxc6', 'Na6', 'cxb7', 'Bd7', 'bxa8=Q', 'Nb4', 'Qxa7', 'Nc6', 'Qa4', 'Bc8', 'Qxc6+', 'Bd7', 'Qd5', 'Qa5', 'Qe5', 'Qxe5+']),
    'promoted queen moves, then is captured',
  );
  check(m.black.join('') === 'p', 'promoted queen that moved: Black row is ONE PAWN', m.black.join(''));
}

{
  /* En passant takes a pawn that is not on the destination square. */
  const m = verify(play(['e4', 'a6', 'e5', 'd5', 'exd6']), 'en passant');
  check(m.white.join('') === 'p' && m.diff === 1, 'en passant: White took a pawn, +1', `${m.white.join('')} ${m.diff}`);
}

{
  /* Castling moves a rook nobody should lose track of. */
  verify(play(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O', 'Nf6', 'Re1', 'O-O']), 'castling both sides');
}

{
  /* Both sides promote, and one promoted queen takes the other: White's b-pawn
     queens on b8, Black's a-pawn queens on a1 and walks up to a8, where
     White's new queen takes it. White has taken ONE PAWN. From a position, to
     stay short. */
  const m = verify(
    play(['b8=Q', 'a1=Q', 'Kf2', 'Qa8', 'Qxa8'], '8/1P5k/8/8/8/8/p5K1/8 w - - 0 1'),
    'promoted queen takes promoted queen',
  );
  check(m.white.join('') === 'p', 'promoted takes promoted: White took ONE PAWN', m.white.join(''));
}

/* ── Random games: thousands of positions nobody hand-picked ────────────── */

/* A small deterministic generator, so a failure names a reproducible seed. */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const GAMES = 100;
let promotions = 0;
let promotedCaptured = 0;
for (let seed = 1; seed <= GAMES; seed += 1) {
  const rand = lcg(seed);
  const game = new Chess();
  const history: Move[] = [];
  for (let ply = 0; ply < 300; ply += 1) {
    /* No isGameOver(): its repetition check replays the history every ply and
       made the run quadratic. A position with no legal move ends the game;
       a drawn one simply keeps going, which only adds more positions. */
    /* SAN strings, not verbose moves: chess.js builds two FENs for every
       verbose move, which made generation the slow part by far. */
    const moves = game.moves();
    if (moves.length === 0) break;
    /* Lean towards pawn pushes and promotions so the case under test is
       common rather than rare. Still every move is legal and random. */
    const pawnish = moves.filter((san) => /^[a-h]/.test(san)); // pawn moves
    const pool = pawnish.length > 0 && rand() < 0.45 ? pawnish : moves;
    const pick = pool[Math.floor(rand() * pool.length)];
    if (!pick) break;
    history.push(game.move(pick));
  }
  promotions += history.filter((m) => m.promotion).length;
  const before = failures;
  verify(game, `random game seed ${seed}`, history);
  if (failures > before && failures > 20) break;
  /* Count captures of promoted pieces with the oracle's own bookkeeping. */
  const origin = originReplay(history);
  const plain = history.filter((m) => m.captured).map((m) => m.captured);
  const byOrigin = [...origin.w, ...origin.b];
  promotedCaptured += byOrigin.filter((r) => r === 'p').length - plain.filter((r) => r === 'p').length;
}
check(promotions >= 300, `random games reached enough promotions (${promotions})`);
check(promotedCaptured >= 60, `random games captured enough promoted pieces (${promotedCaptured})`);

/* ── The sentence a screen reader hears ─────────────────────────────────── */

const FR: CaptureWords = {
  whiteTook: 'Les blancs ont pris : {list}',
  blackTook: 'Les noirs ont pris : {list}',
  whiteNone: 'Les blancs n’ont rien pris',
  blackNone: 'Les noirs n’ont rien pris',
  ahead: 'Avance matérielle : {n}',
  names: {
    q: { one: 'dame', many: 'dames' },
    r: { one: 'tour', many: 'tours' },
    b: { one: 'fou', many: 'fous' },
    n: { one: 'cavalier', many: 'cavaliers' },
    p: { one: 'pion', many: 'pions' },
  },
  numbers: ['', '', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit'],
};

{
  const m: Material = { white: ['q', 'p', 'p'], black: ['n', 'p', 'p', 'p', 'p', 'p', 'p'], diff: 3 };
  const white = describeCaptures('white', m, FR);
  check(
    white === 'Les blancs ont pris : dame, deux pions. Avance matérielle : 3.',
    'FR sentence, White ahead',
    white,
  );
  const black = describeCaptures('black', m, FR);
  check(black === 'Les noirs ont pris : cavalier, six pions.', 'FR sentence, Black behind', black);
  const none = describeCaptures('white', { white: [], black: [], diff: 0 }, FR);
  check(none === 'Les blancs n’ont rien pris.', 'FR sentence, nothing taken', none);
  const promotedOnly = describeCaptures('white', { white: [], black: [], diff: 8 }, FR);
  check(
    promotedOnly === 'Les blancs n’ont rien pris. Avance matérielle : 8.',
    'FR sentence, ahead by promotion alone',
    promotedOnly,
  );
}

if (failures > 0) {
  console.log(`\n${failures} of ${checks} checks failed.`);
  process.exit(1);
}
console.log(
  `PASS ${checks} checks — ${GAMES} random games, ${promotions} promotions, ` +
    `${promotedCaptured} promoted pieces captured.`,
);
