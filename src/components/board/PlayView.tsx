/**
 * PlayView — the `mode="play"` third of the board island.
 *
 * A full game against Stockfish, in the browser, on the same single Chessground
 * component (`BoardSurface.tsx`) as the replayer and the exercises.
 *
 * ── The engine is loaded ON A CLICK, and nothing sooner ────────────────────
 * Hydrating this view renders a form. It fetches nothing. The 3.6 MB engine is
 * `await import()`ed inside the start handler, so:
 *   - a reader who opens /jouer/ to see what it is pays nothing;
 *   - a reader who never opens /jouer/ certainly pays nothing;
 *   - the site's "no request without an explicit click" rule holds here too,
 *     and `tests/e2e/play.spec.ts` asserts it against the network log.
 * Never hoist that import to the top of the file.
 *
 * ── Stockfish is just a MoveProvider ───────────────────────────────────────
 * This view asks `provider.nextMove(fen)` and applies what comes back. It does
 * not know it is talking to an engine, and must not learn: v2's online play is
 * a different `MoveProvider` (a Durable Object socket) behind the same call.
 * That is the seam — see `@lib/chess/opponent`.
 *
 * ── Both inputs, one path ──────────────────────────────────────────────────
 * Dragging a piece and typing "Cf3" both land in `playMove`. There is no
 * accessible variant of the game to drift out of sync.
 *
 * ── Full screen and captured pieces live AROUND the board ─────────────────
 * The board stays sober (Critical Feature 16). Full screen changes attributes
 * on the shell that wraps everything here — never the tree, so the game, the
 * board and a search in flight survive it (`useFullscreen.ts`). The captured
 * rows are DERIVED from the move history on every render
 * (`@lib/chess/captures`); nothing about them is stored.
 *
 * ── A game in progress survives a reload; Débutant may take a move back ───
 * After every move the game is saved as its MOVE LIST (`@lib/chess/saved-game`),
 * tagged with the progress store's owner. On return, a saved game that replays
 * legally is offered back ("Reprendre la partie"); position, captured rows,
 * turn and whether the engine owes a reply all come back from the replay. Any
 * result goes through `claimFinish`, so a game is recorded once however many
 * tabs held it. "Annuler le coup" (Débutant only) removes plies from the same
 * history; the first press of a game says, before it applies, that the game
 * will earn no points — and `recordGame(…, { takenBack: true })` keeps that
 * promise by writing the result to the history and to nothing that scores.
 *
 * ⚠️ chess.js is fetched at hydration ONLY when a saved game exists — it is
 * what proves the game replays before it is offered. The engine still waits
 * for a click.
 */

import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import BoardSurface from './BoardSurface';
import { useMoveSource } from './useMoveSource';
import { useFullscreen } from './useFullscreen';
import CapturedRow from './CapturedRow';
import MoveInput, { type MoveInputLabels } from './MoveInput';
import { delay, remainingFloorMs, thinkingFloorMs } from '@lib/motion';
import type { MoveProvider } from '@lib/chess/opponent';
import type { EngineLevel, LevelId } from '@lib/engine/stockfish';
import type { MoveTextResult } from '@lib/chess/notation';
import { displaySan } from '@lib/chess/san-display';
import {
  deriveMaterial,
  NO_MATERIAL,
  type CaptureWords,
  type MoveFacts,
} from '@lib/chess/captures';
import { type GameOutcome, readProgress, recordGame } from '@lib/progress';
import { refreshScore } from '@lib/score';
import { CHILD_EVENT } from '@lib/child';
import {
  claimFinish,
  discardGame,
  moveCount,
  newSavedGameId,
  replayMoves,
  saveGame,
  savedGameFor,
  takebackPlies,
  toUci,
  TAKEBACK_LEVEL,
  type SavedGame,
} from '@lib/chess/saved-game';
/* ⚠️ The one sound module. No oscillator is built here — see src/lib/sound.ts. */
import { initSound, play as playSound, voiceForMove } from '@lib/sound';
import './replayer.css';
import './play.css';

export interface PlayLabels {
  readonly board: string;
  readonly setupHeading: string;
  readonly colourLegend: string;
  readonly white: string;
  readonly black: string;
  readonly levelLegend: string;
  /** Level id → its translated name. */
  readonly levels: Readonly<Record<LevelId, string>>;
  readonly start: string;
  readonly startNote: string;
  readonly loading: string;
  readonly loadError: string;
  readonly retryLoad: string;
  readonly thinking: string;
  readonly yourTurn: string;
  readonly moveList: string;
  readonly resign: string;
  readonly newGame: string;
  readonly status: string;
  readonly youWin: string;
  readonly youLose: string;
  readonly checkmate: string;
  readonly stalemate: string;
  readonly draw: string;
  readonly repetition: string;
  readonly material: string;
  readonly fiftyMove: string;
  readonly resigned: string;
  readonly check: string;
  readonly move: MoveInputLabels;
  /** The full-screen toggle's two labels. */
  readonly screen: { readonly enter: string; readonly exit: string };
  /** The words the captured rows' screen-reader sentence is built from. */
  readonly captures: CaptureWords;
  /** The offer of a saved game. `movesMany` carries `{n}`. */
  readonly resume: {
    readonly heading: string;
    readonly continue: string;
    readonly movesOne: string;
    readonly movesMany: string;
  };
  /** "Annuler le coup" and the one sentence said before its first use. */
  readonly takeback: {
    readonly button: string;
    readonly warning: string;
    readonly confirm: string;
    readonly keep: string;
    readonly marked: string;
  };
}

/**
 * The game being played, as `saved-game` stores it minus the moves (those are
 * read off chess.js at each save). Held in a ref as well as state: the engine's
 * reply lands in a callback created before a resume set the colour, and the
 * result must be judged by the game's colour, never a stale closure's.
 */
type GameMeta = Omit<SavedGame, 'moves'>;

/** Whose game a new one is — the progress store's owner, as CF88 defines it. */
function currentOwner(): string | null {
  return readProgress().owner ?? null;
}

export interface PlayViewProps {
  readonly locale: 'fr' | 'en';
  readonly labels: PlayLabels;
  readonly coordinates?: boolean;
}

type Phase = 'setup' | 'loading' | 'playing' | 'over';

/** Everything the view needs about the position, recomputed after each move. */
interface Snapshot {
  readonly fen: string;
  readonly turn: 'white' | 'black';
  readonly dests: ReadonlyMap<string, readonly string[]>;
  readonly lastMove: readonly [string, string] | undefined;
  readonly inCheck: boolean;
  readonly history: readonly { san: string; color: 'w' | 'b' }[];
  /** What the captured rows are derived from — the history, not a tally. */
  readonly moves: readonly MoveFacts[];
  readonly over: boolean;
}

const NO_ARROWS: readonly never[] = [];
const NO_CIRCLES: readonly string[] = [];
const NO_DESTS: ReadonlyMap<string, readonly string[]> = new Map();

const LEVEL_IDS: readonly LevelId[] = ['debutant', 'intermediaire', 'avance'];

/* Four corners out (enter) and four corners in (exit). Drawn, not a font
   glyph, so it inherits the button's colour in every theme. */
const ENTER_ICON = 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5';
const EXIT_ICON = 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5';

export default function PlayView(props: PlayViewProps) {
  const { locale, labels, coordinates = true } = props;

  const [phase, setPhase] = useState<Phase>('setup');
  const [colour, setColour] = useState<'white' | 'black'>('white');
  const [levelId, setLevelId] = useState<LevelId>('debutant');
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [thinking, setThinking] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [focusSignal, setFocusSignal] = useState(0);
  /**
   * ⚠️ FALSE UNTIL THIS ISLAND HAS HYDRATED, AND THE START BUTTON DEPENDS ON IT.
   *
   * The setup form is SERVER-RENDERED — it is the same markup before and after
   * hydration, `data-phase="setup"` included. So until the island's JS arrives
   * the button is a button in appearance only: pressing it runs no handler,
   * nothing changes, and **nothing tells the reader their press was
   * swallowed.** Measured by delaying the island chunk: the press is lost in
   * silence, and the reader is left looking at an unchanged form.
   *
   * `client:visible` makes that window wider than it sounds — hydration is not
   * even REQUESTED until the island scrolls into view, so on a phone, on a
   * slow connection, the gap is between "the form is readable" and "the form
   * works".
   *
   * ⚠️ IT IS ALSO THE ONLY HONEST READINESS SIGNAL A TEST CAN WAIT ON, and its
   * absence is what made `play.spec.ts` flake at three consecutive gates —
   * every wait available to the spec was satisfied by the server's HTML. Same
   * `data-ready` convention as the exercise board.
   */
  const [hydrated, setHydrated] = useState(false);
  /* The game in play (null in setup) and the saved one on offer (null when
     there is none, or it is not this reader's, or it does not replay). */
  const [meta, setMeta] = useState<GameMeta | null>(null);
  const metaRef = useRef<GameMeta | null>(null);
  const [offer, setOffer] = useState<SavedGame | null>(null);
  /* The take-back warning is open: shown once per game, before it applies. */
  const [confirming, setConfirming] = useState(false);
  const phaseRef = useRef<Phase>('setup');
  phaseRef.current = phase;
  const takebackRef = useRef<HTMLButtonElement | null>(null);
  const applyRef = useRef<HTMLButtonElement | null>(null);
  const statusRef = useRef<HTMLDivElement | null>(null);
  const startRef = useRef<HTMLButtonElement | null>(null);
  /* Which door the last move came through. See useMoveSource.ts. */
  const moveSource = useMoveSource();
  /**
   * Whether the game was STARTED by a pointer.
   *
   * Game start is not a move, so `moveSource` has nothing to say about it — but
   * it has the same symptom: tapping "Commencer" used to focus the move field,
   * open the keyboard and scroll the board away before the reader had seen it.
   *
   * A keyboard player genuinely needs focus placed somewhere, because the whole
   * setup form (and the button they were on) is replaced by the board — leaving
   * focus on the document body. So the modality of the ACTIVATION decides, on
   * the same principle as the modality of a move: `pointerdown` fires before
   * submit for a tap or click and never for Enter or Space on the button.
   */
  const startedByPointer = useRef(false);

  /* The element that goes full screen: the board AND its controls. */
  const shellRef = useRef<HTMLDivElement | null>(null);
  const screen = useFullscreen(shellRef);

  /* chess.js and the engine arrive lazily and live in refs: they are mutable
     objects, not render state. The view re-renders off `snapshot` instead. */
  const gameRef = useRef<import('chess.js').Chess | null>(null);
  const providerRef = useRef<MoveProvider | null>(null);
  const chessModuleRef = useRef<typeof import('chess.js') | null>(null);
  const notationRef = useRef<typeof import('@lib/chess/notation') | null>(null);
  const levelsRef = useRef<Readonly<Record<LevelId, EngineLevel>> | null>(null);

  /**
   * Bumped on every new game and on unmount. A search already in flight cannot
   * be un-asked, so its answer is checked against this and dropped if stale —
   * otherwise "New game" mid-think drops the previous game's move onto the new
   * board.
   */
  const generation = useRef(0);

  /* Arms the gesture latch and the achievement listener. Creates no
     `AudioContext` — see the note on the same call in ExerciseView. */
  useEffect(() => {
    initSound();
  }, []);

  /* The engine is a Worker with a WASM heap. Leaving one running after the
     reader has navigated away costs a phone real battery. */
  useEffect(() => {
    return () => {
      generation.current += 1;
      providerRef.current?.dispose();
      providerRef.current = null;
    };
  }, []);

  /**
   * Is there a game of THIS reader's to offer back?
   *
   * Shape and owner first, from storage alone. Only then is chess.js fetched —
   * so a reader with nothing saved still fetches nothing at hydration — and
   * the moves replayed: a game that does not replay legally, or that replays
   * to a finished position, is discarded without a word.
   */
  const lookForSavedGame = useCallback(async () => {
    if (phaseRef.current !== 'setup') return;
    const owner = currentOwner();
    const saved = savedGameFor(owner);
    if (!saved) {
      setOffer(null);
      return;
    }
    let chessModule: typeof import('chess.js');
    try {
      chessModule = chessModuleRef.current ?? (await import('chess.js'));
    } catch {
      /* chess.js did not load: offer nothing now, keep the game for next time. */
      return;
    }
    chessModuleRef.current = chessModule;
    if (!replayMoves(() => new chessModule.Chess(), saved.moves)) {
      discardGame(owner, saved.id);
      setOffer(null);
      return;
    }
    /* A switch on "Qui joue ?" may have landed during the import. */
    if (currentOwner() !== owner || phaseRef.current !== 'setup') return;
    setOffer(saved);
  }, []);

  useEffect(() => {
    setHydrated(true);
    void lookForSavedGame();
    /* Another child chosen while the offer is up: theirs, or none. */
    const onChild = () => void lookForSavedGame();
    window.addEventListener(CHILD_EVENT, onChild);
    return () => window.removeEventListener(CHILD_EVENT, onChild);
  }, [lookForSavedGame]);

  /** Write the game as it stands — its moves, and nothing derived from them. */
  const persistGame = useCallback((game: import('chess.js').Chess) => {
    const m = metaRef.current;
    if (!m) return;
    saveGame({ ...m, moves: game.history({ verbose: true }).map(toUci) });
  }, []);

  /* The warning takes focus when it opens, so a keyboard or screen-reader
     user meets the sentence before either button. */
  useEffect(() => {
    if (confirming) applyRef.current?.focus();
  }, [confirming]);

  const snapshotOf = useCallback((game: import('chess.js').Chess): Snapshot => {
    const dests = new Map<string, string[]>();
    for (const move of game.moves({ verbose: true })) {
      const list = dests.get(move.from);
      if (list) list.push(move.to);
      else dests.set(move.from, [move.to]);
    }
    const history = game.history({ verbose: true });
    const last = history.at(-1);
    return {
      fen: game.fen(),
      turn: game.turn() === 'w' ? 'white' : 'black',
      dests,
      lastMove: last ? ([last.from, last.to] as const) : undefined,
      inCheck: game.isCheck(),
      history: history.map((m) => ({ san: m.san, color: m.color })),
      moves: history.map((m) => ({
        color: m.color,
        from: m.from,
        to: m.to,
        captured: m.captured,
        promotion: m.promotion,
        flags: m.flags,
      })),
      over: game.isGameOver(),
    };
  }, []);

  /** Translate a finished position into something to announce. */
  const describeEnd = useCallback(
    (game: import('chess.js').Chess, side: 'white' | 'black'): string => {
      if (game.isCheckmate()) {
        // The side to move is the side that has been mated.
        const loser = game.turn() === 'w' ? 'white' : 'black';
        const readerLost = loser === side;
        return `${labels.checkmate}. ${readerLost ? labels.youLose : labels.youWin}`;
      }
      if (game.isStalemate()) return labels.stalemate;
      if (game.isInsufficientMaterial()) return labels.material;
      if (game.isThreefoldRepetition()) return labels.repetition;
      if (game.isDraw()) return labels.fiftyMove;
      return labels.draw;
    },
    [labels],
  );

  /**
   * A game ended. Announce it, record it, and re-score (E3).
   *
   * ─────────────────────────────────────────────────────────────────────────
   * ⚠️ NOTHING RECORDED A RESULT BEFORE E3. `/jouer/` printed a sentence and
   * forgot the game the moment the reader pressed "new game" — so a win over
   * Avancé, the single strongest piece of evidence this site can gather about a
   * student, was thrown away. `recordGame` is the new namespace in
   * `progress.ts`; the ledger reads only the wins from it.
   *
   * ⚠️ A LOSS IS RECORDED AND COSTS NOTHING. It is written because a record of
   * what happened is worth keeping and v2-S3 will sync it, and it is read by no
   * scoring rule at all. This is a teaching tool: losing to a 2000-strength
   * engine is the normal outcome and must never subtract from anything.
   * ─────────────────────────────────────────────────────────────────────────
   *
   * Both call sites go through here, so the "did the reader win" question is
   * answered once. Getting it inverted in one of two copies would silently
   * award points for losing.
   */
  const finish = useCallback(
    (game: import('chess.js').Chess) => {
      const m = metaRef.current;
      if (!m) return;
      setResult(describeEnd(game, m.colour));
      setPhase('over');
      setConfirming(false);

      const outcome: GameOutcome = game.isCheckmate()
        ? (game.turn() === 'w' ? 'white' : 'black') === m.colour
          ? 'loss'
          : 'win'
        : 'draw';
      /* ⚠️ ONCE PER GAME, WHEREVER IT WAS PLAYED FROM. `claimFinish` clears
         the saved copy and remembers the id in one write; a second tab that
         resumed the same game, or finishes it again, records nothing. */
      if (!claimFinish(m.owner, m.id)) return;
      recordGame(m.level, outcome, m.takenBack ? { takenBack: true } : {});
      /* Recompute and announce — a first win at this level is an achievement,
         and it must land now rather than on the reader's next page load. */
      refreshScore();
    },
    [describeEnd],
  );

  /** Ask the opponent for a move and play it. */
  const opponentMove = useCallback(async () => {
    const game = gameRef.current;
    const provider = providerRef.current;
    if (!game || !provider || game.isGameOver()) return;

    const mine = generation.current;
    setThinking(true);

    /* The apparent thinking time is a FLOOR, not an added wait — see motion.ts.
       Fixed per move, before the search starts, so the randomisation cannot be
       influenced by how long the engine happened to take. */
    const startedAt = Date.now();
    const floorMs = thinkingFloorMs();

    let uci: string | null = null;
    try {
      uci = await provider.nextMove(game.fen());
    } catch {
      // A dead engine must not look like a thinking one. The game freezes with
      // the board intact rather than pretending a move happened.
      uci = null;
    }
    // Superseded by a new game, a resign, or an unmount.
    if (mine !== generation.current) return;

    /* Hold the "thinking" state for whatever is left of the floor. At Débutant
       the search returns in single-digit ms, so without this the reply lands in
       the same frame as the reader's own move and reads as a glitch rather than
       as an opponent. When the search outlasts the floor this is zero and the
       move plays immediately. */
    const remaining = remainingFloorMs(startedAt, floorMs);
    if (remaining > 0) {
      await delay(remaining);
      /* Re-checked AFTER the wait, not only before it. A new game, a resign or
         an unmount during the floor would otherwise drop the previous game's
         move onto the new board — the same class of bug `generation` exists for,
         reachable through a second await. */
      if (mine !== generation.current) return;
    }

    setThinking(false);
    if (!uci) return;

    try {
      game.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        ...(uci.length > 4 ? { promotion: uci[4] } : {}),
      });
    } catch {
      return;
    }
    /* The engine's move gets the same voices as the reader's — an opponent you
       cannot hear is half a game. `voiceForMove` owns the priority. */
    playSound(voiceForMove({ san: game.history().at(-1), isCheck: game.isCheck() }));
    setSnapshot(snapshotOf(game));
    if (game.isGameOver()) {
      finish(game);
      return;
    }
    persistGame(game);
    /* Back to the reader. Focus returns to the field only if they TYPED the
       move that provoked this reply — see useMoveSource.ts. */
    if (moveSource.lastWasText()) setFocusSignal((prev) => prev + 1);
  }, [finish, persistGame, snapshotOf]);

  /**
   * A move by the reader — from a drag OR from the text field. Both arrive here.
   */
  const playMove = useCallback(
    (from: string, to: string, promotion?: string | undefined) => {
      const game = gameRef.current;
      const m = metaRef.current;
      if (!game || !m || thinking || game.isGameOver()) return;
      if ((game.turn() === 'w' ? 'white' : 'black') !== m.colour) return;

      try {
        game.move({ from, to, ...(promotion ? { promotion } : { promotion: 'q' }) });
      } catch {
        // Chessground holds `dests` so a drag cannot get here illegally, and the
        // text field resolves against chess.js before calling. Belt and braces.
        return;
      }

      playSound(voiceForMove({ san: game.history().at(-1), isCheck: game.isCheck() }));
      setSnapshot(snapshotOf(game));
      if (game.isGameOver()) {
        finish(game);
        return;
      }
      /* Saved BEFORE the engine is asked: a reload during its search comes
         back to the engine's turn, and the resume asks it again. */
      persistGame(game);
      void opponentMove();
    },
    [finish, opponentMove, persistGame, snapshotOf, thinking],
  );

  /**
   * Start: this is the click that is allowed to fetch 3.6 MB.
   *
   * `resume` is a saved game to continue; null starts a new one from the form.
   * Both end in the same place — a chess.js board, a meta, a live engine —
   * and a resumed board is the replay of its moves, nothing else.
   */
  const start = useCallback(async (resume: SavedGame | null) => {
    setLoadError(false);
    setPhase('loading');
    generation.current += 1;
    const mine = generation.current;
    const side = resume?.colour ?? colour;
    const levelOfGame = resume?.level ?? levelId;

    try {
      const [chessModule, notationModule, engineModule] = await Promise.all([
        import('chess.js'),
        import('@lib/chess/notation'),
        import('@lib/engine/stockfish'),
      ]);
      if (mine !== generation.current) return;

      chessModuleRef.current = chessModule;
      notationRef.current = notationModule;
      levelsRef.current = engineModule.LEVELS;

      const level = engineModule.LEVELS[levelOfGame];
      if (providerRef.current) {
        // Reuse the running worker across games — the download is the expensive
        // part and it has already happened.
        engineModule.setEngineLevel(providerRef.current, level);
      } else {
        providerRef.current = await engineModule.createStockfish(level);
      }
      if (mine !== generation.current) return;

      let game: import('chess.js').Chess;
      if (resume) {
        const replayed = replayMoves(() => new chessModule.Chess(), resume.moves);
        if (!replayed) {
          /* Checked when offered; re-checked here because storage is shared
             with other tabs. Unplayable: gone, silently, back to the form. */
          discardGame(resume.owner, resume.id);
          setOffer(null);
          setPhase('setup');
          return;
        }
        game = replayed;
      } else {
        game = new chessModule.Chess();
      }
      const next: GameMeta = resume
        ? { id: resume.id, owner: resume.owner, colour: resume.colour, level: resume.level, takenBack: resume.takenBack }
        : { id: newSavedGameId(), owner: currentOwner(), colour: side, level: levelOfGame, takenBack: false };
      metaRef.current = next;
      setMeta(next);
      setColour(next.colour);
      setLevelId(next.level);
      setConfirming(false);
      setOffer(null);

      gameRef.current = game;
      setSnapshot(snapshotOf(game));
      setResult(null);
      setPhase('playing');

      /* The engine moves when it is its turn: at the start as black, and on a
         resumed game that was saved while it was thinking. */
      if ((game.turn() === 'w' ? 'white' : 'black') !== next.colour) void opponentMove();
      else if (!startedByPointer.current) setFocusSignal((prev) => prev + 1);
      startedByPointer.current = false;
    } catch {
      if (mine !== generation.current) return;
      setLoadError(true);
      setPhase('setup');
    }
  }, [colour, levelId, opponentMove, snapshotOf]);

  const resign = useCallback(() => {
    // Bump first: a search in flight must not land on a resigned game.
    generation.current += 1;
    providerRef.current?.cancel?.();
    setThinking(false);
    setConfirming(false);
    setResult(`${labels.resigned} ${labels.youLose}`);
    setPhase('over');
    /* Recorded as a loss, which costs nothing — see `finish`. It does NOT go
       through `finish`: there is no finished position to describe, and asking
       chess.js who was mated in a game nobody mated would be wrong. Once per
       game, like every result (`claimFinish`). */
    const m = metaRef.current;
    if (m && claimFinish(m.owner, m.id)) {
      recordGame(m.level, 'loss', m.takenBack ? { takenBack: true } : {});
    }
  }, [labels]);

  /**
   * "Nouvelle partie". Mid-game it ABANDONS: the saved game is dropped and no
   * result is recorded — exactly as before saving existed, when the game was
   * simply forgotten.
   */
  const newGame = useCallback(() => {
    generation.current += 1;
    providerRef.current?.cancel?.();
    const m = metaRef.current;
    if (m && phaseRef.current === 'playing') discardGame(m.owner, m.id);
    metaRef.current = null;
    setMeta(null);
    setConfirming(false);
    setThinking(false);
    setSnapshot(null);
    setResult(null);
    gameRef.current = null;
    setPhase('setup');
  }, []);

  /**
   * "Annuler le coup" — Débutant only. Removes the student's last move and the
   * engine's reply; while the engine is still thinking, only the student's
   * move, and the search is cancelled (`generation` drops its answer and
   * `cancel()` stops it, so the next search is answered for its own position).
   * The game is marked, saved with the mark, and will earn no points.
   */
  const takeBack = useCallback(() => {
    const game = gameRef.current;
    const m = metaRef.current;
    if (!game || !m || m.level !== TAKEBACK_LEVEL || phaseRef.current !== 'playing') return;
    const plies = takebackPlies(game.history().length, m.colour);
    if (plies === 0) return;

    generation.current += 1;
    providerRef.current?.cancel?.();
    setThinking(false);
    for (let i = 0; i < plies; i += 1) game.undo();

    const next: GameMeta = { ...m, takenBack: true };
    metaRef.current = next;
    setMeta(next);
    setConfirming(false);
    persistGame(game);
    setSnapshot(snapshotOf(game));
    /* Focus stays on the button when there is more to take back; otherwise it
       would fall to <body>, so it goes to the status line, which now says the
       game will earn no points. */
    const more = takebackPlies(game.history().length, m.colour) > 0;
    window.requestAnimationFrame(() => {
      if (more) takebackRef.current?.focus();
      else statusRef.current?.focus();
    });
  }, [persistGame, snapshotOf]);

  /** The button: the warning the first time in a game, the take-back after. */
  const pressTakeBack = useCallback(() => {
    if (metaRef.current?.takenBack) takeBack();
    else setConfirming(true);
  }, [takeBack]);

  const keepMove = useCallback(() => {
    setConfirming(false);
    window.requestAnimationFrame(() => takebackRef.current?.focus());
  }, []);

  /** "Nouvelle partie" on the offer: the saved game is abandoned. */
  const discardOffer = useCallback(() => {
    if (offer) discardGame(offer.owner, offer.id);
    setOffer(null);
    window.requestAnimationFrame(() => startRef.current?.focus());
  }, [offer]);

  const resolveText = useCallback(
    (text: string): MoveTextResult => {
      const notation = notationRef.current;
      const game = gameRef.current;
      if (!notation || !game) return { kind: 'unreadable' };
      return notation.resolveMoveText(game.fen(), text, locale);
    },
    [locale],
  );

  const myTurn =
    phase === 'playing' && !thinking && snapshot !== null && snapshot.turn === colour;

  /* ── Setup ─────────────────────────────────────────────────────────────── */
  /**
   * The shell: what goes full screen, and the toolbar that sends it there.
   *
   * ⚠️ THE TOGGLE IS SERVER-RENDERED, SO IT SHIPS DISABLED (Critical Feature
   * 76). Before hydration a press would run no handler at all.
   */
  const shell = (content: ComponentChildren, stage: 'setup' | 'game') => (
    <div
      class="mcc-play-shell"
      ref={shellRef}
      data-testid="play-shell"
      data-screen={screen.mode}
      data-stage={stage}
    >
      <div class="mcc-play-toolbar">
        <button
          type="button"
          class="mcc-play-button mcc-play-screen"
          data-testid="play-screen"
          disabled={!hydrated}
          onClick={screen.toggle}
          aria-keyshortcuts={screen.mode === 'off' ? undefined : 'Escape'}
        >
          <svg
            class="mcc-play-screen-icon"
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
          >
            <path d={screen.mode === 'off' ? ENTER_ICON : EXIT_ICON} />
          </svg>
          <span>{screen.mode === 'off' ? labels.screen.enter : labels.screen.exit}</span>
        </button>
      </div>
      {content}
    </div>
  );

  if ((phase === 'setup' || phase === 'loading') && offer) {
    /* A game of this reader's to offer back. Only ever rendered on the client
       (storage is read after hydration), so its buttons are live when drawn. */
    const busy = phase === 'loading';
    const n = moveCount(offer.moves.length);
    const summary = [
      labels.levels[offer.level],
      offer.colour === 'white' ? labels.white : labels.black,
      n === 1 ? labels.resume.movesOne : labels.resume.movesMany.replace('{n}', String(n)),
    ].join(' · ');
    return shell(
      <div
        class="mcc-play mcc-play-setup"
        data-testid="play"
        data-phase={phase}
        data-ready={hydrated ? 'true' : 'false'}
      >
        <section class="mcc-play-resume" data-testid="play-resume" aria-labelledby="play-resume-heading">
          <h2 id="play-resume-heading" class="mcc-play-resume-heading">
            {labels.resume.heading}
          </h2>
          <p class="mcc-play-resume-summary" data-testid="play-resume-summary">
            {summary}
          </p>
          {offer.takenBack && <p class="mcc-play-unscored">{labels.takeback.marked}</p>}
          <div class="mcc-play-resume-actions">
            <button
              type="button"
              class="mcc-play-start"
              data-testid="play-resume-continue"
              disabled={busy}
              onPointerDown={() => {
                startedByPointer.current = true;
              }}
              onClick={() => void start(offer)}
            >
              {busy ? labels.loading : labels.resume.continue}
            </button>
            <button
              type="button"
              class="mcc-play-button"
              data-testid="play-resume-discard"
              disabled={busy}
              onClick={discardOffer}
            >
              {labels.newGame}
            </button>
          </div>
          <p class="mcc-play-note">{labels.startNote}</p>
          <p class="mcc-play-error" role="alert" data-testid="play-error">
            {loadError ? labels.loadError : ''}
          </p>
        </section>
      </div>,
      'setup',
    );
  }

  if (phase === 'setup' || phase === 'loading') {
    const busy = phase === 'loading';
    return shell(
      <div
        class="mcc-play mcc-play-setup"
        data-testid="play"
        data-phase={phase}
        data-ready={hydrated ? 'true' : 'false'}
      >
        <form
          class="mcc-play-form"
          onSubmit={(event) => {
            event.preventDefault();
            /* `hydrated` for the same reason the button carries it: Enter in a
               radio group submits the form without going through the button,
               so a disabled button alone does not close the window. */
            if (!busy && hydrated) void start(null);
          }}
        >
          <fieldset class="mcc-play-fieldset" disabled={busy || !hydrated}>
            <legend>{labels.colourLegend}</legend>
            <div class="mcc-play-options">
              {(['white', 'black'] as const).map((side) => (
                <label key={side} class="mcc-play-option">
                  <input
                    type="radio"
                    name="colour"
                    value={side}
                    checked={colour === side}
                    onChange={() => setColour(side)}
                  />
                  <span>{side === 'white' ? labels.white : labels.black}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset class="mcc-play-fieldset" disabled={busy || !hydrated}>
            <legend>{labels.levelLegend}</legend>
            <div class="mcc-play-options">
              {LEVEL_IDS.map((id) => (
                <label key={id} class="mcc-play-option">
                  <input
                    type="radio"
                    name="level"
                    value={id}
                    checked={levelId === id}
                    onChange={() => setLevelId(id)}
                  />
                  <span>{labels.levels[id]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <button
            type="submit"
            class="mcc-play-start"
            /* ⚠️ `!hydrated` IS NOT BELT AND BRACES — see the flag's note above.
               Without it this is a live-looking button with no handler behind
               it, and a press in that window is swallowed silently. Disabled
               is the honest state: it says "not yet" instead of lying. */
            disabled={busy || !hydrated}
            ref={startRef}
            /* Tap or click sets this; Enter/Space on the button never fires
               pointerdown, so a keyboard player still gets focus placed. */
            onPointerDown={() => {
              startedByPointer.current = true;
            }}
            data-testid="play-start"
          >
            {busy ? labels.loading : labels.start}
          </button>
          {/* Said before the click, not after: a reader on metered data is
              entitled to know what pressing this will cost them. */}
          <p class="mcc-play-note">{labels.startNote}</p>

          <p class="mcc-play-error" role="alert" data-testid="play-error">
            {loadError ? labels.loadError : ''}
          </p>
        </form>
      </div>,
      'setup',
    );
  }

  /* ── Playing ───────────────────────────────────────────────────────────── */
  const fen = snapshot?.fen ?? '';
  const rows: { n: number; white?: string; black?: string }[] = [];
  for (let i = 0; i < (snapshot?.history.length ?? 0); i += 2) {
    const row: { n: number; white?: string; black?: string } = { n: Math.floor(i / 2) + 1 };
    const w = snapshot?.history[i];
    const b = snapshot?.history[i + 1];
    /* Printed in the page's language — the letters the move field takes. */
    if (w) row.white = displaySan(w.san, locale);
    if (b) row.black = displaySan(b.san, locale);
    rows.push(row);
  }

  /* Derived here, every render, from the moves — see @lib/chess/captures. */
  const material = snapshot ? deriveMaterial(snapshot.moves) : NO_MATERIAL;
  const opponent = colour === 'white' ? 'black' : 'white';

  return shell(
    <div
      class="mcc-play"
      data-testid="play"
      data-phase={phase}
      /* Always true here — this branch only renders on the client — but kept
         so `[data-testid="play"][data-ready="true"]` means the same thing in
         every phase rather than vanishing once the game starts. */
      data-ready="true"
      data-thinking={thinking ? 'true' : 'false'}
      data-turn={snapshot?.turn ?? ''}
    >
      <div class="mcc-play-board">
        {/* The opponent sits at the top of the board, so their row does too. */}
        <CapturedRow side={opponent} position="top" material={material} words={labels.captures} />
        <BoardSurface
          fen={fen}
          orientation={colour}
          turnColor={snapshot?.turn ?? 'white'}
          coordinates={coordinates}
          arrows={NO_ARROWS}
          circles={NO_CIRCLES}
          label={labels.board}
          interactive={true}
          {...(snapshot?.lastMove ? { lastMove: snapshot.lastMove } : {})}
          {...(snapshot?.inCheck ? { check: snapshot.turn } : {})}
          {...(myTurn && snapshot
            ? { movableColor: colour, dests: snapshot.dests, onMove: moveSource.viaPointer(playMove) }
            : { dests: NO_DESTS })}
        />
        <CapturedRow side={colour} position="bottom" material={material} words={labels.captures} />

        <p class="mcc-play-turn" data-testid="play-turn">
          {phase === 'over' ? '' : thinking ? labels.thinking : labels.yourTurn}
        </p>
      </div>

      <div class="mcc-play-side">
        {/* Polite: the result and the check announcement must reach a screen
            reader without interrupting a move the reader is mid-way through. */}
        <div
          class="mcc-play-status"
          role="status"
          aria-live="polite"
          aria-label={labels.status}
          data-testid="play-status"
          ref={statusRef}
          /* Focusable by script only: where focus goes when the last move
             there was to take back has been taken back. */
          tabIndex={-1}
        >
          {result ? (
            <p class="mcc-play-result" data-testid="play-result">
              {result}
            </p>
          ) : snapshot?.inCheck ? (
            <p class="mcc-play-check">{labels.check}</p>
          ) : (
            <p class="mcc-play-quiet">{thinking ? labels.thinking : labels.yourTurn}</p>
          )}
          {/* Said for as long as the game lasts, and after: this game will
              not score, and the student was told so before it applied. */}
          {meta?.takenBack && (
            <p class="mcc-play-unscored" data-testid="play-unscored">
              {labels.takeback.marked}
            </p>
          )}
        </div>


        {phase === 'playing' && (
          <MoveInput
            id="play-move"
            labels={labels.move}
            resolve={resolveText}
            onMove={moveSource.viaText(playMove)}
            disabled={!myTurn}
            focusSignal={focusSignal}
          />
        )}

        <h2 class="mcc-side-heading">{labels.moveList}</h2>
        <ol class="mcc-movelist" data-testid="play-move-list">
          {rows.map((row) => (
            <li key={row.n} class="mcc-move-row">
              {/* ONE interpolated text node — see the hydration note in
                  ReplayView.tsx. */}
              <span class="mcc-move-number">{`${row.n}.`}</span>
              <span class="mcc-move">{row.white ?? ''}</span>
              <span class="mcc-move">{row.black ?? ''}</span>
            </li>
          ))}
        </ol>

        <div class="mcc-play-actions">
          {/* Débutant only — not hidden-and-present at the other levels, simply
              not there. Disabled, not hidden, when there is nothing to take
              back, so the button does not jump in and out of the layout. */}
          {phase === 'playing' && meta?.level === TAKEBACK_LEVEL && (
            <button
              type="button"
              class="mcc-play-button"
              ref={takebackRef}
              onClick={pressTakeBack}
              disabled={takebackPlies(snapshot?.history.length ?? 0, meta.colour) === 0}
              data-testid="play-takeback"
            >
              {labels.takeback.button}
            </button>
          )}
          {phase === 'playing' && (
            <button type="button" class="mcc-play-button" onClick={resign} data-testid="play-resign">
              {labels.resign}
            </button>
          )}
          <button type="button" class="mcc-play-button" onClick={newGame} data-testid="play-new">
            {labels.newGame}
          </button>
        </div>

        {/* ⚠️ THE WARNING COMES BEFORE THE TAKE-BACK, NOT AFTER IT. Once per
            game: the first press opens this and changes nothing; only
            "Annuler quand même" applies. */}
        {phase === 'playing' && confirming && (
          <div
            class="mcc-play-confirm"
            role="group"
            aria-labelledby="play-takeback-warning"
            data-testid="play-takeback-confirm"
          >
            <p id="play-takeback-warning" class="mcc-play-confirm-text">
              {labels.takeback.warning}
            </p>
            <div class="mcc-play-confirm-actions">
              <button
                type="button"
                class="mcc-play-button mcc-play-button-strong"
                ref={applyRef}
                onClick={takeBack}
                data-testid="play-takeback-apply"
              >
                {labels.takeback.confirm}
              </button>
              <button
                type="button"
                class="mcc-play-button"
                onClick={keepMove}
                data-testid="play-takeback-keep"
              >
                {labels.takeback.keep}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    'game',
  );
}
