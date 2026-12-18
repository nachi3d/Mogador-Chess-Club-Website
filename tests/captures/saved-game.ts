/**
 * A game in progress and the take-back, checked against real chess.js — run by
 * `check.ts` (so by `scripts/check-captures.mjs`, a step of `npm run build`).
 *
 * The rules, each against something that does not share its code:
 *
 *   1. TAKE-BACK. Random games at Débutant with take-backs thrown in at the
 *      student's turn AND while the engine is to move. After each one the
 *      position must be exactly the one before the student's last move (from
 *      a FEN recorded when it was played), the student must be to move, and
 *      the captured rows must still match the origin-tracking oracle.
 *   2. RESUME. Every saved game, serialised to JSON and back, replays to the
 *      same FEN, the same SAN history, the same captured rows and the same
 *      side to move — everything from the moves alone.
 *   3. DISCARD. A stored game with one illegal move, or one that replays to
 *      a finished position, does not replay. A malformed record does not parse.
 *   4. OWNER AND ONCE. A game is offered only to its owner; a result is
 *      claimed once per id, and a stale re-save of a claimed game is ignored.
 *
 * ⚠️ A RUN THAT NEVER TOOK A MOVE BACK MID-SEARCH MUST NOT PASS. The run
 * counts both kinds of take-back and fails below a floor.
 */
import { Chess, type Move } from 'chess.js';
import { deriveMaterial, type Material } from '@lib/chess/captures';
import {
  SAVED_GAME_KEY,
  claimFinish,
  clearSavedGames,
  discardGame,
  moveCount,
  parseSavedGame,
  replayMoves,
  saveGame,
  savedGameFor,
  takebackPlies,
  toUci,
  type Colour,
  type SavedGame,
} from '@lib/chess/saved-game';

type Check = (ok: boolean, label: string, detail?: string) => void;
type Oracle = (moves: readonly Move[]) => { w: string[]; b: string[] };

/* The storage the module writes to, as far as it can tell. */
const memory = new Map<string, string>();
(globalThis as unknown as Record<string, unknown>)['localStorage'] = {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, String(v)),
  removeItem: (k: string) => void memory.delete(k),
};

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const sorted = (roles: readonly string[]) => [...roles].sort().join('');
const same = (a: Material, b: Material) =>
  sorted(a.white) === sorted(b.white) && sorted(a.black) === sorted(b.black) && a.diff === b.diff;

export interface SavedGameCounts {
  takebacks: number;
  midSearch: number;
  resumes: number;
}

export function runSavedGameChecks(check: Check, origin: Oracle): SavedGameCounts {
  const counts: SavedGameCounts = { takebacks: 0, midSearch: 0, resumes: 0 };

  /* ── The rule, stated as a table ──────────────────────────────────────── */
  const table: [number, Colour, number][] = [
    [0, 'white', 0], // nothing played
    [1, 'white', 1], // e4, engine thinking: take back e4
    [2, 'white', 2], // e4 e5: both
    [3, 'white', 1],
    [10, 'white', 2],
    [0, 'black', 0], // engine to open: nothing of the student's
    [1, 'black', 0], // engine opened: still nothing of the student's
    [2, 'black', 1], // e4 e5, engine thinking: take back e5
    [3, 'black', 2], // e4 e5 Nf3: both
    [11, 'black', 2],
  ];
  for (const [plies, colour, want] of table) {
    const got = takebackPlies(plies, colour);
    check(got === want, `takebackPlies(${plies}, ${colour})`, `got ${got}, want ${want}`);
  }
  check(moveCount(0) === 0 && moveCount(1) === 1 && moveCount(2) === 1 && moveCount(23) === 12, 'moveCount numbers like the move list');

  /* ── Random games with take-backs, saved and resumed throughout ───────── */
  for (let seed = 1; seed <= 40; seed += 1) {
    const rand = lcg(seed * 7919);
    const colour: Colour = rand() < 0.5 ? 'white' : 'black';
    const game = new Chess();
    /* fens[i] = the position after i plies, written when it was reached. */
    const fens: string[] = [game.fen()];
    /* Kept alongside: chess.js's history() replays the game on every call. */
    const line: Move[] = [];
    let takenBack = false;

    for (let step = 0; step < 120; step += 1) {
      const moves = game.moves({ verbose: true });
      if (moves.length === 0) break;
      const plies = line.length;
      const studentToMove = (game.turn() === 'w') === (colour === 'white');

      /* Take back now and then — at the student's turn, and in the window
         where the engine is to move (it is "thinking"). */
      if (takebackPlies(plies, colour) > 0 && rand() < 0.22) {
        const n = takebackPlies(plies, colour);
        check(n === (studentToMove ? 2 : 1), `seed ${seed}: plies taken back match whose turn it was`, `${n} at ${plies}`);
        for (let i = 0; i < n; i += 1) {
          game.undo();
          line.pop();
        }
        const after = line.length;
        fens.length = after + 1;
        takenBack = true;
        counts.takebacks += 1;
        if (!studentToMove) counts.midSearch += 1;
        check(after === plies - n, `seed ${seed}: ${n} plies removed`);
        check(game.fen() === fens[after], `seed ${seed}: the position before the student's last move`, `${game.fen()} vs ${fens[after]}`);
        check((game.turn() === 'w') === (colour === 'white'), `seed ${seed}: the student is to move after a take-back`);
        const want = origin(line);
        const got = deriveMaterial(line);
        check(
          sorted(got.white) === sorted(want.w) && sorted(got.black) === sorted(want.b),
          `seed ${seed}: captured rows after a take-back`,
          `${got.white.join('')}/${got.black.join('')} vs ${want.w.join('')}/${want.b.join('')}`,
        );
      } else {
        const move = moves[Math.floor(rand() * moves.length)]!;
        line.push(game.move(move));
        fens.push(game.fen());
      }

      /* Save and resume, through JSON, as the device does — sampled: a
         replay is the whole game again, and every step would be quadratic. */
      /* No isGameOver() here: its repetition check replays the history (see
         check.ts). Mate and stalemate already ended the loop; a drawn
         position replays to "over" and is skipped below. */
      if (line.length === 0 || rand() > 0.07) continue;
      const history = line;
      const saved: SavedGame = {
        id: `seed-${seed}`,
        owner: seed % 3 === 0 ? null : `kid-${seed % 5}`,
        colour,
        level: 'debutant',
        moves: history.map(toUci),
        takenBack,
      };
      const parsed = parseSavedGame(JSON.parse(JSON.stringify(saved)));
      check(parsed !== null, `seed ${seed}: a saved game parses`);
      if (!parsed) continue;
      const resumed = replayMoves(() => new Chess(), parsed.moves);
      if (!resumed) {
        /* Only a finished game (a draw the loop played on through) may
           refuse to replay — asked here, rarely, not every step. */
        check(game.isGameOver(), `seed ${seed}: a game in progress replays`);
        continue;
      }
      counts.resumes += 1;
      check(resumed.fen() === game.fen(), `seed ${seed}: resumed FEN`, `${resumed.fen()} vs ${game.fen()}`);
      check(resumed.turn() === game.turn(), `seed ${seed}: resumed side to move`);
      check(resumed.history().join(' ') === game.history().join(' '), `seed ${seed}: resumed SAN history`);
      check(
        same(deriveMaterial(resumed.history({ verbose: true })), deriveMaterial(history)),
        `seed ${seed}: resumed captured rows`,
      );
      check(parsed.takenBack === takenBack, `seed ${seed}: the take-back mark survives a reload`);
    }

    /* ── One illegal move anywhere: the stored game does not replay ─────── */
    const ucis = line.map(toUci);
    if (ucis.length >= 2) {
      const at = Math.floor(rand() * ucis.length);
      const broken = [...ucis];
      /* A move of the right shape that is illegal where it stands: a piece
         to its own square cannot be legal in any position. */
      const sq = broken[at]!.slice(0, 2);
      broken[at] = `${sq}${sq}`;
      check(replayMoves(() => new Chess(), broken) === null, `seed ${seed}: an illegal move at ply ${at} discards the game`);
      const truncated = [...ucis.slice(0, at), 'a1a8q'];
      const ok = replayMoves(() => new Chess(), truncated);
      if (ok) {
        /* Rarely legal by chance; then it must at least be the same game. */
        check(ok.history().length === truncated.length, `seed ${seed}: a lucky legal move is replayed in full`);
      }
    }
  }
  check(counts.takebacks >= 300, `take-backs exercised (${counts.takebacks})`);
  check(counts.midSearch >= 60, `take-backs while the engine was to move (${counts.midSearch})`);
  check(counts.resumes >= 200, `resumed positions (${counts.resumes})`);

  /* ── A finished game never replays as one to resume ───────────────────── */
  check(replayMoves(() => new Chess(), ['f2f3', 'e7e5', 'g2g4', 'd8h4']) === null, 'a checkmated game is not resumable');
  check(replayMoves(() => new Chess(), ['f2f3', 'e7e5', 'g2g4']) !== null, 'one move before mate is resumable');

  /* ── Shape ────────────────────────────────────────────────────────────── */
  const good = { id: 'g1', owner: 'kid-a', colour: 'white', level: 'debutant', moves: ['e2e4'], takenBack: false };
  check(parseSavedGame(good) !== null, 'a well-formed record parses');
  check(parseSavedGame({ ...good, owner: null }) !== null, 'a guest record parses');
  const bad: [string, unknown][] = [
    ['level', { ...good, level: 'expert' }],
    ['colour', { ...good, colour: 'red' }],
    ['no moves', { ...good, moves: [] }],
    ['off-board move', { ...good, moves: ['e2e9'] }],
    ['SAN instead of UCI', { ...good, moves: ['e4'] }],
    ['no mark', { ...good, takenBack: undefined }],
    ['empty owner', { ...good, owner: '' }],
    ['numeric owner', { ...good, owner: 7 }],
    ['no id', { ...good, id: '' }],
    ['not an object', 'e2e4'],
    ['null', null],
  ];
  for (const [label, value] of bad) check(parseSavedGame(value) === null, `a record with ${label} is refused`);

  /* ── Owner, once, sign-out ────────────────────────────────────────────── */
  memory.clear();
  const aya: SavedGame = { id: 'a1', owner: 'aya', colour: 'white', level: 'debutant', moves: ['e2e4', 'e7e5'], takenBack: false };
  const guest: SavedGame = { id: 'g1', owner: null, colour: 'black', level: 'avance', moves: ['d2d4'], takenBack: false };
  saveGame(aya);
  saveGame(guest);
  check(savedGameFor('aya')?.id === 'a1', "Aya's game is offered to Aya");
  check(savedGameFor(null)?.id === 'g1', "the guest's game is offered to a guest");
  check(savedGameFor('badr') === null, "Badr is offered nobody's game");
  check(savedGameFor('account:acct-1') === null, 'an account tag is not a guest');
  const badr: SavedGame = { ...aya, id: 'b1', owner: 'badr' };
  saveGame(badr);
  check(savedGameFor('aya')?.id === 'a1', "Badr's new game does not overwrite Aya's");

  /* A record filed under the wrong owner is trusted to nobody. */
  const store = JSON.parse(memory.get(SAVED_GAME_KEY)!) as { games: Record<string, unknown> };
  store.games['guest'] = { ...aya };
  memory.set(SAVED_GAME_KEY, JSON.stringify(store));
  check(savedGameFor(null) === null, 'a game filed under another owner is not offered');

  check(claimFinish('aya', 'a1') === true, 'the first result of a game is claimed');
  check(claimFinish('aya', 'a1') === false, 'a second result of the same game is refused');
  check(savedGameFor('aya') === null, 'a claimed game is no longer offered');
  saveGame(aya);
  check(savedGameFor('aya') === null, 'a stale tab re-saving a claimed game does not bring it back');
  /* A finished id written by another tab after the save: dropped on read. */
  saveGame({ ...aya, id: 'a2' });
  const s2 = JSON.parse(memory.get(SAVED_GAME_KEY)!) as { finished: string[] };
  s2.finished.push('a2');
  memory.set(SAVED_GAME_KEY, JSON.stringify(s2));
  check(savedGameFor('aya') === null, 'a game another tab finished is not offered');

  saveGame({ ...aya, id: 'a3' });
  discardGame('aya', 'other-id');
  check(savedGameFor('aya')?.id === 'a3', 'discarding another id leaves the game');
  discardGame('aya', 'a3');
  check(savedGameFor('aya') === null, 'an abandoned game is gone');

  saveGame({ ...aya, id: 'a4', moves: [] });
  check(savedGameFor('aya') === null, 'a game with no move is not saved');

  saveGame({ ...aya, id: 'a5' });
  saveGame(badr);
  clearSavedGames();
  check(memory.get(SAVED_GAME_KEY) === undefined, 'sign-out clears every saved game');

  return counts;
}
