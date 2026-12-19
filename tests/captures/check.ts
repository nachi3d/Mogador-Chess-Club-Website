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
 * Then THE REPLAYER'S CURSOR: `materialAt` at every cursor of random lines,
 * from the initial position and from set-up ones, walked forward, back and by
 * jumps, against the same two oracles applied to the prefix the cursor stands
 * on. Plus which rows a line draws at all (`rowsInLine`).
 *
 * Then THE MOVE LISTS' NOTATION (`./san-display.ts`): every printed French
 * move read back by the move field as the same move.
 *
 * Then A GAME IN PROGRESS (`./saved-game.ts`): take-backs mid-game and
 * mid-search, saving and resuming from the moves alone, discarding what does
 * not replay, the owner rule and the record-once rule.
 *
 * ⚠️ A RUN THAT NEVER SAW THE CASE IT EXISTS FOR MUST NOT PASS. Random games
 * reach promotions, and captured promoted pieces, only sometimes — so the run
 * counts them and fails if there were too few to mean anything.
 */
import { Chess, type Move } from 'chess.js';
import {
  deriveMaterial,
  describeCaptures,
  materialAt,
  rowsInLine,
  startsFromInitialPosition,
  PIECE_VALUE,
  type CaptureWords,
  type CapturedRole,
  type Material,
} from '@lib/chess/captures';
import { runSavedGameChecks } from './saved-game';
import { runSanDisplayChecks } from './san-display';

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

function originReplay(moves: readonly Move[], fen?: string): { w: string[]; b: string[] } {
  /* From a set-up position a piece's origin is what it is at move zero: the
     line cannot know which of those pieces were once pawns. */
  const start = fen ? new Chess(fen) : new Chess();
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

/* ── The replayer's cursor: forward, back, jump ────────────────────────────
   The replayer shows the rows AT ITS CURSOR, which moves both ways and jumps.
   `materialAt` is checked at every cursor against the two oracles applied to
   the prefix the cursor stands on, in three orders, because a view that kept
   a running tally would pass a forward walk and fail the moment the reader
   steps back. Cursor -1 is the position before any move, as in replay.ts. */

const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function randomLine(seed: number, plies: number, fen?: string): Move[] {
  const rand = lcg(seed);
  const game = fen ? new Chess(fen) : new Chess();
  const line: Move[] = [];
  for (let ply = 0; ply < plies; ply += 1) {
    const moves = game.moves();
    if (moves.length === 0) break;
    const pick = moves[Math.floor(rand() * moves.length)];
    if (!pick) break;
    line.push(game.move(pick));
  }
  return line;
}

/** What the rows must say at `cursor`, from the oracles alone. */
function expectedAt(line: readonly Move[], cursor: number, fen: string, lead: boolean) {
  const prefix = line.slice(0, cursor + 1);
  const taken = originReplay(prefix, fen);
  const before = boardDiff(new Chess(fen));
  const after = cursor < 0 ? before : boardDiff(new Chess(line[cursor]!.after));
  /* The difference is what CHANGED during the line — and, from a set-up
     position, not shown at all. */
  return { w: sorted(taken.w), b: sorted(taken.b), diff: lead ? after - before : 0 };
}

function walkCursor(line: readonly Move[], fen: string, label: string): number {
  const lead = startsFromInitialPosition(fen);
  const last = line.length - 1;
  const forward = Array.from({ length: line.length + 1 }, (_, i) => i - 1);
  const back = [...forward].reverse();
  const jumps = [last, -1, Math.floor(last / 2), last, 0, -1, last, Math.floor(last / 3)];
  let seen = 0;
  for (const [order, cursors] of [
    ['forward', forward],
    ['back', back],
    ['jump', jumps],
  ] as const) {
    for (const cursor of cursors) {
      const got = materialAt(line, cursor, lead);
      const want = expectedAt(line, cursor, fen, lead);
      const at = `${label}, ${order} to cursor ${cursor}`;
      check(sorted(got.white) === want.w, `${at}: White's row`, `got ${got.white.join('') || '—'}, want ${want.w || '—'}`);
      check(sorted(got.black) === want.b, `${at}: Black's row`, `got ${got.black.join('') || '—'}, want ${want.b || '—'}`);
      check(got.diff === want.diff, `${at}: difference`, `got ${got.diff}, want ${want.diff}`);
      seen += 1;
    }
  }
  /* The view clamps its cursor; past either end is the end. */
  check(
    JSON.stringify(materialAt(line, last + 5, lead)) === JSON.stringify(materialAt(line, last, lead)),
    `${label}: a cursor past the end reads the end`,
  );
  check(
    JSON.stringify(materialAt(line, -5, lead)) === JSON.stringify(materialAt(line, -1, lead)),
    `${label}: a cursor before the start reads the start`,
  );
  return seen;
}

const SETUP_FENS = [
  '5rk1/4q1p1/8/4N3/8/8/8/6KR w - - 0 1', // L'attraction
  '5rk1/6pp/8/6N1/8/8/8/3Q2K1 w - - 0 1', // Le mat étouffé
  'r3k2r/pppq1ppp/2n1bn2/3pp3/3PP3/2N1BN2/PPPQ1PPP/R3K2R w KQkq - 0 1',
  '8/1P5k/8/8/8/8/p5K1/8 w - - 0 1', // both sides promote
];

let cursorPositions = 0;
for (let seed = 1; seed <= 40; seed += 1) {
  cursorPositions += walkCursor(randomLine(seed, 80), INITIAL_FEN, `cursor, initial position, seed ${seed}`);
}
for (const [i, fen] of SETUP_FENS.entries()) {
  for (let seed = 1; seed <= 10; seed += 1) {
    cursorPositions += walkCursor(randomLine(seed * 7 + i, 60, fen), fen, `cursor, set-up ${i}, seed ${seed}`);
  }
}

{
  /* Légal's mate, as the trap page replays it. 6. Bxf7+ is ply 10. */
  const line = play(['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6', 'Nxe5', 'Bxd1', 'Bxf7+', 'Ke7', 'Nd5#']).history({ verbose: true });
  const at = (c: number) => materialAt(line, c, true);
  check(at(-1).white.length === 0 && at(-1).black.length === 0 && at(-1).diff === 0, 'Légal at the start: nothing taken');
  check(at(8).white.join('') === 'p' && at(8).diff === 1, 'Légal after 5. Nxe5: White took a pawn, +1', JSON.stringify(at(8)));
  check(at(9).black.join('') === 'q' && at(9).diff === -8, 'Légal after 5… Bxd1: Black took the queen, Black +8', JSON.stringify(at(9)));
  check(at(7).black.length === 0 && at(7).diff === 0, 'Légal stepped BACK before 5. Nxe5: the capture is gone', JSON.stringify(at(7)));
  check(at(12).white.join('') === 'pp' && at(12).diff === -7, 'Légal at the end: White two pawns, Black +7', JSON.stringify(at(12)));
  const rows = rowsInLine(line, true);
  check(rows.white && rows.black, 'Légal: both sides take, both rows', JSON.stringify(rows));
}

{
  /* L'attraction starts from a set-up position: the rows show what is taken
     DURING the line, and no difference — the rook and queen already off the
     board would make any number a lie. */
  const fen = SETUP_FENS[0]!;
  check(!startsFromInitialPosition(fen), 'a set-up position is not the initial one');
  const line = play(['Rh8+', 'Kxh8', 'Ng6+', 'Kg8', 'Nxe7+'], fen).history({ verbose: true });
  const end = materialAt(line, line.length - 1, startsFromInitialPosition(fen));
  check(end.white.join('') === 'q' && end.black.join('') === 'r', "L'attraction: White took the queen, Black the rook", JSON.stringify(end));
  check(end.diff === 0, "L'attraction: no difference from a set-up position", String(end.diff));
  const rows = rowsInLine(line, false);
  check(rows.white && rows.black, "L'attraction: both rows", JSON.stringify(rows));
}

{
  /* Le mat étouffé: only Black ever takes. White's row would be a permanent
     empty strip above or below the board, so it is not drawn. */
  const fen = SETUP_FENS[1]!;
  const line = play(['Qb3+', 'Kh8', 'Nf7+', 'Kg8', 'Nh6+', 'Kh8', 'Qg8+', 'Rxg8', 'Nf7#'], fen).history({ verbose: true });
  const rows = rowsInLine(line, startsFromInitialPosition(fen));
  check(!rows.white && rows.black, 'Le mat étouffé: Black’s row only', JSON.stringify(rows));
}

{
  /* A line with no capture has no rows at all — not two empty ones. */
  const line = play(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'O-O']).history({ verbose: true });
  const rows = rowsInLine(line, true);
  check(!rows.white && !rows.black, 'Roquer tôt: no capture, no rows', JSON.stringify(rows));
  check(rowsInLine([], true).white === false, 'an empty line has no rows');
}

{
  /* A promotion with no capture changes the difference and nothing else. From
     the initial position that lead is shown, so that side gets its row; from
     a set-up position it is not, and there is nothing to show. */
  const fen = '8/P6k/8/8/8/8/6K1/8 w - - 0 1';
  const line = play(['a8=Q'], fen).history({ verbose: true });
  check(!rowsInLine(line, false).white, 'a promotion alone, no lead shown: no row');
  check(rowsInLine(line, true).white && !rowsInLine(line, true).black, 'a promotion alone, lead shown: the promoter’s row');
}

{
  /* "The initial position" is the placement. The move counters and the
     castling field do not put pieces back on the board. */
  check(startsFromInitialPosition(INITIAL_FEN), 'the initial FEN is the initial position');
  check(
    startsFromInitialPosition('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 7'),
    'the initial placement with other counters is still the initial position',
  );
  check(
    !startsFromInitialPosition('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBN1 w Qkq - 0 1'),
    'a missing rook is not the initial position',
  );
}

{
  /* Random lines must cover the cases the rules are about, or passing means
     nothing: set-up starts, captures on both sides, and promotions. */
  check(cursorPositions >= 5000, `cursor walks covered enough positions (${cursorPositions})`);
}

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

const saved = runSavedGameChecks(check, (moves) => originReplay(moves));
const printed = runSanDisplayChecks(check);

if (failures > 0) {
  console.log(`\n${failures} of ${checks} checks failed.`);
  process.exit(1);
}
console.log(
  `PASS ${checks} checks — ${GAMES} random games, ${promotions} promotions, ` +
    `${promotedCaptured} promoted pieces captured, ${cursorPositions} replayer cursor positions, ` +
    `${saved.takebacks} take-backs (${saved.midSearch} mid-search), ${saved.resumes} resumed positions, ` +
    `${printed.moves} moves printed in French and read back (${printed.promotions} promotions, ${printed.castles} castles).`,
);
