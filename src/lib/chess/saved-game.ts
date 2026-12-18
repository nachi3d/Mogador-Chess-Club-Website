/**
 * A game against the engine that is still IN PROGRESS — kept on the device so a
 * reload, a closed tab or a locked phone does not cost the student their game.
 * And the take-back rule, which lives beside it because both are statements
 * about the same thing: the move history.
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ THE MOVE HISTORY IS THE ONLY STATE. What is stored is the list of moves
 * (UCI), the colour, the level and whether a move was taken back. No FEN, no
 * captured pieces, no "whose turn": the position, the captured rows, the turn
 * and whether the engine owes a reply are all REPLAYED from the moves by
 * chess.js on restore. A stored game whose moves cannot be replayed legally is
 * discarded, silently — it is a broken record, not something to show.
 *
 * ⚠️ ONE GAME PER OWNER, tagged exactly like the progress store (Critical
 * Feature 88): `owner` is the progress store's owner when the game started —
 * a child id, an `account:` tag, or null for a guest. A game is offered only
 * to the owner it was saved for, so the next child on a club tablet never
 * resumes someone else's game, and their own new game does not overwrite it.
 * Sign-out clears every saved game on the device (`releaseDevice`).
 *
 * ⚠️ A GAME IS RECORDED ONCE. `claimFinish(id)` is the gate every result
 * goes through: it clears the saved game and remembers the id, so a second
 * tab still holding the same game — or a stale write that re-saves it — can
 * neither be offered again nor record it again.
 *
 * ⚠️ PURE AND CHESS-FREE. chess.js is lazy on `/jouer/`; this module is
 * imported by the island at hydration, so the replay takes the constructor
 * as an argument instead of importing it.
 * ═════════════════════════════════════════════════════════════════════════
 */
import type { LevelId } from '@lib/engine/stockfish';

export const SAVED_GAME_KEY = 'mcc:play:v1';

/** The levels a stored game may name. Kept in step with `LEVELS` by type. */
export const SAVED_LEVELS = ['debutant', 'intermediaire', 'avance'] as const satisfies readonly LevelId[];

/** The one level at which a move may be taken back. */
export const TAKEBACK_LEVEL: LevelId = 'debutant';

/** More than any real game; a record past it is not a game. */
const MAX_PLIES = 1000;
/** How many finished ids are remembered — far more than tabs anyone opens. */
const FINISHED_MAX = 20;
/** How many owners' games one device keeps. */
const OWNERS_MAX = 8;

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

export type Colour = 'white' | 'black';

export interface SavedGame {
  readonly id: string;
  readonly owner: string | null;
  readonly colour: Colour;
  readonly level: LevelId;
  /** Every move of the game as it stands, in UCI. Taken-back moves are gone. */
  readonly moves: readonly string[];
  /** A move was taken back: the game earns no points, whatever happens. */
  readonly takenBack: boolean;
}

interface Store {
  /** Keyed by `ownerKey(owner)`. */
  games: Record<string, SavedGame>;
  finished: string[];
}

/** The key a game is filed under. A guest is not the empty string by accident. */
export function ownerKey(owner: string | null | undefined): string {
  return owner ? `o:${owner}` : 'guest';
}

/* ── The take-back rule ───────────────────────────────────────────────── */

/**
 * How many plies "Annuler le coup" removes, given the plies played from the
 * initial position and the student's colour.
 *
 *  - The student is to move (the engine has replied): their last move AND the
 *    reply — 2.
 *  - The engine is to move (it is thinking): only the student's move — 1. The
 *    search is cancelled by the caller.
 *  - The student has not moved yet: 0 — nothing to take back. Playing black,
 *    the engine's opening move is not the student's to take back.
 */
export function takebackPlies(plies: number, colour: Colour): number {
  const whiteToMove = plies % 2 === 0;
  const studentToMove = whiteToMove === (colour === 'white');
  if (studentToMove) return plies >= (colour === 'white' ? 2 : 3) ? 2 : 0;
  return plies >= (colour === 'white' ? 1 : 2) ? 1 : 0;
}

/** Whether the button is offered at all, and whether it has anything to do. */
export function canTakeBack(level: string, plies: number, colour: Colour): boolean {
  return level === TAKEBACK_LEVEL && takebackPlies(plies, colour) > 0;
}

/* ── Shape ────────────────────────────────────────────────────────────── */

/** A stored value, read strictly: anything off is null, never a guess. */
export function parseSavedGame(value: unknown): SavedGame | null {
  if (typeof value !== 'object' || value === null) return null;
  const raw = value as Record<string, unknown>;
  const { id, owner, colour, level, moves, takenBack } = raw;
  if (typeof id !== 'string' || id === '') return null;
  if (owner !== null && (typeof owner !== 'string' || owner === '')) return null;
  if (colour !== 'white' && colour !== 'black') return null;
  if (typeof level !== 'string' || !(SAVED_LEVELS as readonly string[]).includes(level)) return null;
  if (!Array.isArray(moves) || moves.length === 0 || moves.length > MAX_PLIES) return null;
  if (!moves.every((m) => typeof m === 'string' && UCI.test(m))) return null;
  if (typeof takenBack !== 'boolean') return null;
  return { id, owner, colour, level: level as LevelId, moves: [...(moves as string[])], takenBack };
}

/**
 * Replay the moves on a fresh board. Null when any move is illegal — or when
 * the game is already over, which a saved game never is: a finished game is
 * recorded and cleared in the same step, so one that replays to an end is a
 * stale copy, and offering it would invite a second record.
 */
export function replayMoves<C extends ReplayBoard>(make: () => C, moves: readonly string[]): C | null {
  const board = make();
  for (const uci of moves) {
    if (!UCI.test(uci)) return null;
    try {
      const ok = board.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        ...(uci.length > 4 ? { promotion: uci[4] } : {}),
      });
      if (!ok) return null;
    } catch {
      return null;
    }
  }
  if (board.isGameOver()) return null;
  return board;
}

/** The part of chess.js the replay needs. */
export interface ReplayBoard {
  move(move: { from: string; to: string; promotion?: string }): unknown;
  isGameOver(): boolean;
}

/** UCI of a chess.js verbose move. */
export function toUci(move: { from: string; to: string; promotion?: string | undefined }): string {
  return `${move.from}${move.to}${move.promotion ?? ''}`;
}

/** Full moves as the move list numbers them — what "N coups" counts. */
export function moveCount(plies: number): number {
  return Math.ceil(plies / 2);
}

/* ── Storage ──────────────────────────────────────────────────────────── */

function storage(): Storage | null {
  try {
    if (typeof globalThis.localStorage === 'undefined') return null;
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

function readStore(): Store {
  const empty: Store = { games: {}, finished: [] };
  try {
    const text = storage()?.getItem(SAVED_GAME_KEY);
    if (!text) return empty;
    const parsed = JSON.parse(text) as Record<string, unknown>;
    const games: Record<string, SavedGame> = {};
    const rawGames = parsed['games'];
    if (typeof rawGames === 'object' && rawGames !== null) {
      for (const [key, value] of Object.entries(rawGames as Record<string, unknown>)) {
        const game = parseSavedGame(value);
        /* Filed under the owner it names, or not at all: a game whose key and
           owner disagree is not trusted to anybody. */
        if (game && ownerKey(game.owner) === key) games[key] = game;
      }
    }
    const finished = Array.isArray(parsed['finished'])
      ? (parsed['finished'] as unknown[]).filter((x): x is string => typeof x === 'string').slice(-FINISHED_MAX)
      : [];
    return { games, finished };
  } catch {
    return empty;
  }
}

function writeStore(store: Store): void {
  try {
    const s = storage();
    if (!s) return;
    if (Object.keys(store.games).length === 0 && store.finished.length === 0) s.removeItem(SAVED_GAME_KEY);
    else s.setItem(SAVED_GAME_KEY, JSON.stringify(store));
  } catch {
    /* A full or refused store costs the resume, never the game itself. */
  }
}

/**
 * The game saved for `owner`, by shape only (legality is the replay's job).
 * A game already recorded is dropped here rather than offered.
 */
export function savedGameFor(owner: string | null): SavedGame | null {
  const store = readStore();
  const key = ownerKey(owner);
  const game = store.games[key];
  if (!game) return null;
  if (store.finished.includes(game.id)) {
    delete store.games[key];
    writeStore(store);
    return null;
  }
  return game;
}

/** Save the game as it stands. A game with no move is not saved — nor kept. */
export function saveGame(game: SavedGame): void {
  const store = readStore();
  const key = ownerKey(game.owner);
  if (store.finished.includes(game.id)) return;
  if (game.moves.length === 0) {
    if (store.games[key]?.id === game.id) delete store.games[key];
    writeStore(store);
    return;
  }
  delete store.games[key];
  store.games[key] = game;
  /* Oldest owners fall off first: insertion order is save order. */
  const keys = Object.keys(store.games);
  for (const k of keys.slice(0, Math.max(0, keys.length - OWNERS_MAX))) delete store.games[k];
  writeStore(store);
}

/** Drop the game saved for `owner` — abandoned, or found unplayable. */
export function discardGame(owner: string | null, id?: string): void {
  const store = readStore();
  const key = ownerKey(owner);
  if (!store.games[key] || (id !== undefined && store.games[key]!.id !== id)) return;
  delete store.games[key];
  writeStore(store);
}

/**
 * The game has a result. True exactly once per id: the caller records the
 * result only when this says so. Clears the saved game in the same write.
 */
export function claimFinish(owner: string | null, id: string): boolean {
  const store = readStore();
  if (store.finished.includes(id)) return false;
  const key = ownerKey(owner);
  if (store.games[key]?.id === id) delete store.games[key];
  store.finished = [...store.finished, id].slice(-FINISHED_MAX);
  writeStore(store);
  return true;
}

/** Sign-out: no game in progress survives the device being handed back. */
export function clearSavedGames(): void {
  try {
    storage()?.removeItem(SAVED_GAME_KEY);
  } catch {
    /* nothing to clear, or nothing allowed */
  }
}

/** A fresh id for one game. */
export function newSavedGameId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    /* fall through */
  }
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
