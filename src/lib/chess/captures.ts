/**
 * Captured pieces and the material difference, DERIVED from a game's moves.
 *
 * Pure: no DOM, no Preact, no chess.js. The caller hands in the move history
 * (chess.js's verbose moves satisfy `MoveFacts` structurally) and gets back
 * what each side has taken and who is ahead. Nothing here is stored — the
 * rows on `/jouer/` are recomputed from the history on every render, so they
 * cannot drift from the game they describe.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ A PROMOTED PAWN THAT IS CAPTURED IS A PAWN LOST, NOT A QUEEN.
 *
 * chess.js reports `captured` as the piece STANDING on the square — a pawn
 * promoted to a queen and then taken reads `captured: 'q'`. Counting that
 * would show the capturing side holding a second queen the other side never
 * had, and the row would claim more than was ever on the board. So the
 * squares holding a promoted piece are tracked through the history, and a
 * capture there is counted by what the piece STARTED as.
 *
 * ⚠️ THE NUMBER IS THE MATERIAL ON THE BOARD, AND IT IS NOT THE SAME SUM.
 * The difference counts what actually left the board (the queen's 9) plus what
 * a promotion added (+8 for a queen). Over a promoted pawn's whole life that
 * nets to the pawn it was — which is the rule above, reached from the other
 * side. `scripts/check-captures.mjs` checks both against an independent
 * replay and against the final position, over thousands of random games.
 * ─────────────────────────────────────────────────────────────────────────
 */

/** The pieces that can be taken. A king never is. */
export type CapturedRole = 'q' | 'r' | 'b' | 'n' | 'p';

/** The subset of a chess.js verbose move this module reads. */
export interface MoveFacts {
  readonly color: 'w' | 'b';
  readonly from: string;
  readonly to: string;
  /** The piece standing on the captured square, if this move took one. */
  readonly captured?: string | undefined;
  /** The piece a pawn became, if this move promoted. */
  readonly promotion?: string | undefined;
  /** chess.js flags: `e` en passant, `k`/`q` castling, `p` promotion, … */
  readonly flags: string;
}

export interface Material {
  /** Black pieces White has taken, highest value first. */
  readonly white: readonly CapturedRole[];
  /** White pieces Black has taken, highest value first. */
  readonly black: readonly CapturedRole[];
  /** White's material minus Black's, in pawns. Positive: White is ahead. */
  readonly diff: number;
}

/** The conventional values. The bishop and the knight tie at 3. */
export const PIECE_VALUE: Readonly<Record<CapturedRole, number>> = {
  q: 9,
  r: 5,
  b: 3,
  n: 3,
  p: 1,
};

/** Display order: highest value first, the bishop before the knight. */
export const ROLE_ORDER: readonly CapturedRole[] = ['q', 'r', 'b', 'n', 'p'];

export const NO_MATERIAL: Material = { white: [], black: [], diff: 0 };

function isRole(value: string | undefined): value is CapturedRole {
  return value === 'q' || value === 'r' || value === 'b' || value === 'n' || value === 'p';
}

function byValue(roles: readonly CapturedRole[]): CapturedRole[] {
  return [...roles].sort((a, b) => ROLE_ORDER.indexOf(a) - ROLE_ORDER.indexOf(b));
}

export function deriveMaterial(moves: readonly MoveFacts[]): Material {
  /* Squares holding a piece that started as a pawn. Moved with the piece,
     cleared when it is taken. */
  const promoted = new Set<string>();
  const taken: Record<'w' | 'b', CapturedRole[]> = { w: [], b: [] };
  let diff = 0;

  for (const move of moves) {
    const sign = move.color === 'w' ? 1 : -1;

    if (isRole(move.captured)) {
      /* En passant takes a pawn that is NOT on the destination square. It is
         never a promoted piece (a promoted piece is never a pawn), but the
         square is computed properly so the set stays truthful. */
      const victimSquare = move.flags.includes('e') ? `${move.to[0]}${move.from[1]}` : move.to;
      const wasPawn = promoted.delete(victimSquare);
      taken[move.color].push(wasPawn ? 'p' : move.captured);
      /* What left the board is the piece as it stood — the queen's 9. The
         promotion's +8 was added when it happened; together they net to 1. */
      diff += sign * PIECE_VALUE[move.captured];
    }

    if (promoted.delete(move.from)) promoted.add(move.to);

    /* Castling moves a rook as well. A PROMOTED rook can never castle — the
       right is lost as soon as the original rook leaves or is taken — so the
       rook's journey never touches `promoted`, and is not replayed here. */

    if (isRole(move.promotion)) {
      promoted.add(move.to);
      diff += sign * (PIECE_VALUE[move.promotion] - PIECE_VALUE.p);
    }
  }

  return { white: byValue(taken.w), black: byValue(taken.b), diff };
}

/* ═══ The replayer: rows at a cursor ════════════════════════════════════
   Lessons and traps step through a STORED line, forwards, back, and by
   jumps. The rows there are the SAME rule applied to the moves the cursor
   stands on — never a running tally kept as the reader steps, which would be
   right going forwards and wrong the first time someone steps back. */

const INITIAL_PLACEMENT = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

/**
 * True when a line starts with every piece on its starting square — the only
 * case in which the difference is true of the WHOLE game. A line set up from
 * a diagram already has pieces off the board, and a "+N" counting only the
 * line's own captures would contradict the position the reader is looking
 * at. Compared on the placement alone: counters do not put pieces back.
 */
export function startsFromInitialPosition(fen: string): boolean {
  return fen.split(' ')[0] === INITIAL_PLACEMENT;
}

/**
 * The rows at a replayer's cursor. `cursor` is a ply index as in
 * `@lib/chess/replay` — -1 before any move — and is clamped to the line, as
 * the view clamps it. With `showLead` false (a set-up start) the difference is
 * 0, so neither the "+N" nor the sentence's lead clause is produced.
 */
export function materialAt(moves: readonly MoveFacts[], cursor: number, showLead: boolean): Material {
  /* Cursor c has played plies 0..c, so the prefix is c + 1 moves long. */
  const played = Math.max(0, Math.min(cursor, moves.length - 1) + 1);
  const material = deriveMaterial(moves.slice(0, played));
  return showLead ? material : { ...material, diff: 0 };
}

/**
 * Which rows a line ever needs. A side gets a row if, at some cursor, its row
 * would show something — a capture, or a lead when leads are shown. A row is
 * drawn for the WHOLE line or not at all, so stepping never adds or removes
 * one and the board never moves under the reader's finger; and a line with no
 * capture draws nothing, not two empty strips.
 */
export function rowsInLine(moves: readonly MoveFacts[], showLead: boolean): { white: boolean; black: boolean } {
  const rows = { white: false, black: false };
  for (let cursor = 0; cursor < moves.length; cursor += 1) {
    const m = materialAt(moves, cursor, showLead);
    if (m.white.length > 0 || m.diff > 0) rows.white = true;
    if (m.black.length > 0 || m.diff < 0) rows.black = true;
  }
  return rows;
}

/** Consecutive runs of the same role, for drawing and for wording. */
export function groupRoles(roles: readonly CapturedRole[]): { role: CapturedRole; count: number }[] {
  const groups: { role: CapturedRole; count: number }[] = [];
  for (const role of byValue(roles)) {
    const last = groups.at(-1);
    if (last && last.role === role) last.count += 1;
    else groups.push({ role, count: 1 });
  }
  return groups;
}

/**
 * The words the screen-reader sentence is built from. Resolved on the server
 * by `PlayBoard.astro`, so the island never imports the i18n layer.
 */
export interface CaptureWords {
  /** "Les blancs ont pris : {list}" */
  readonly whiteTook: string;
  readonly blackTook: string;
  /** "Les blancs n’ont rien pris" */
  readonly whiteNone: string;
  readonly blackNone: string;
  /** "Avance matérielle : {n}" — the full stop is added by the sentence. */
  readonly ahead: string;
  /** Singular and plural name per role: `{ one: 'dame', many: 'dames' }`. */
  readonly names: Readonly<Record<CapturedRole, { readonly one: string; readonly many: string }>>;
  /** Number words, indexed by the number: `[, , 'deux', 'trois', …]`. */
  readonly numbers: readonly string[];
}

/**
 * "Les blancs ont pris : dame, deux pions. Avance matérielle : 3."
 *
 * One of a role is its bare name ("dame"); several are a number word and the
 * plural ("deux pions"). A side that has taken nothing says so, rather than
 * leaving a row a screen reader announces as empty.
 */
export function describeCaptures(
  side: 'white' | 'black',
  material: Material,
  words: CaptureWords,
): string {
  const roles = side === 'white' ? material.white : material.black;
  const list = groupRoles(roles)
    .map(({ role, count }) =>
      count === 1
        ? words.names[role].one
        : `${words.numbers[count] ?? String(count)} ${words.names[role].many}`,
    )
    .join(', ');
  const took =
    list === ''
      ? side === 'white'
        ? words.whiteNone
        : words.blackNone
      : (side === 'white' ? words.whiteTook : words.blackTook).replace('{list}', list);
  const lead = side === 'white' ? material.diff : -material.diff;
  return lead > 0 ? `${took}. ${words.ahead.replace('{n}', String(lead))}.` : `${took}.`;
}
