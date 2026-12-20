/**
 * THE LEDGER — one summation, two callers (v2-S4 part 2).
 *
 * ═════════════════════════════════════════════════════════════════════════
 * WHY THIS FILE EXISTS. E3 put the one computation in `ScoreResolver.astro`,
 * which is `is:inline` and reads the reader's own `localStorage`. That is still
 * right for the reader — it has to land in the first paint, so it cannot import
 * a module.
 *
 * v2-S4 adds a SECOND caller with the same question and a different source of
 * rows: `/admin/eleve/` shows a prof what a student has, and those records come
 * from Supabase rather than from this device. A prof looking at a total that
 * disagrees with the total the student is looking at is the worst possible
 * failure of a progression display — both numbers look plausible, and the
 * student is the one who has to argue about it.
 *
 * So the summation moves here, as a pure function over ROWS, and the inline
 * resolver keeps its own copy for the first-paint reason above.
 *
 * ⚠️ THAT DUPLICATION IS DELIBERATE AND IT IS PINNED. `progression.spec.ts`
 * seeds a store, reads `window.MCC_SCORE` out of the live page, runs THIS
 * function over the same records and the same catalogue, and asserts every
 * number matches. A divergence fails there rather than in a room at Dar Souiri.
 * It is the same trade the storage keys make, with the same remedy.
 *
 * ⚠️ NO POLICY LIVES HERE EITHER. Every award value, threshold and condition
 * arrives in the `catalogue` argument, computed at build time by
 * `scoreboard.ts` from `points.ts`. This file sums numbers and compares them.
 *
 * ⚠️ PURE, AND IT MUST STAY PURE. No DOM, no `localStorage`, no Supabase, no
 * `astro:content`. The admin page imports it, a spec imports it in Node, and
 * neither may drag a backend in behind it.
 * ═════════════════════════════════════════════════════════════════════════
 */

/** The engine levels, in ladder order. Mirrors `points.ts`. */
const LEVELS = ['debutant', 'intermediaire', 'avance'] as const;

/** The award buckets a total is broken into. */
export type LedgerSource = 'basics' | 'lessons' | 'exercises' | 'games' | 'attendance';

/**
 * The three plain lines a learner, a parent and a prof read (v0.39): what was
 * LEARNED on the site, what was WON against the engine, and what being AT the
 * club earned. Learning is the three content buckets added together.
 */
export interface PointLines {
  readonly learning: number;
  readonly games: number;
  readonly attendance: number;
}

export function pointLines(sources: Readonly<Record<LedgerSource, number>>): PointLines {
  return {
    learning: sources.basics + sources.lessons + sources.exercises,
    games: sources.games,
    attendance: sources.attendance,
  };
}

/**
 * One scoreable unit, exactly as `scoreboard.ts` serialises it.
 *
 * Restated structurally rather than imported, because `scoreboard.ts` imports
 * `astro:content` and chess.js — pulling it in here would make this file
 * unimportable from a spec and would put the content collections into the admin
 * bundle. The field names are one letter for the reason given there.
 */
export interface LedgerEntry {
  readonly k: readonly string[];
  readonly p: number;
  readonly h: number;
  readonly s: 'basics' | 'lessons' | 'exercises' | 'games';
  readonly m?: 1;
}

export interface LedgerCatalogue {
  readonly entries: readonly LedgerEntry[];
  readonly wins: Readonly<Record<string, number>>;
  readonly winCap: number;
  /** The thirty steps, lowest first: piece `id`, grade `g`, threshold `min`. */
  readonly ranks: readonly { readonly id: string; readonly g?: string; readonly min: number }[];
  /** Points per session marked PRESENT. Absent from a pre-v0.39 catalogue → 0. */
  readonly attendance?: number;
}

/** What one board's record looks like, from either source. */
export interface LedgerRecord {
  readonly solved?: boolean;
  readonly hintUsed?: boolean;
}

/*
 * ⚠️⚠️ TEACHER AWARDS ARE NOT POINTS ANY MORE (0016). They are JETONS, the
 * shop's currency, summed in Postgres by `jeton_balances()` and never here.
 * Points are declarative — the client writes the progress behind them — and
 * jetons buy real objects, so they come only from rows a student cannot write.
 * Adding `point_awards` back into this sum would make the two numbers read as
 * one, which is exactly what Seàn's decision (2026-09-22) exists to prevent.
 */

export interface LedgerInput {
  readonly exercises: Readonly<Record<string, LedgerRecord>>;
  readonly games: Readonly<Record<string, { readonly wins?: number }>>;
  /**
   * Sessions marked PRESENT — a count of `attendance` rows with that status,
   * read under RLS by whoever is asking (v0.39). A guest, and an account no
   * prof has marked, simply has none.
   */
  readonly attendance?: number;
}

export interface LedgerResult {
  readonly points: number;
  readonly sources: Readonly<Record<LedgerSource, number>>;
  /** Catalogue entries fully solved, of every kind. */
  readonly solvedEntries: number;
  /**
   * STANDALONE EXERCISES solved — catalogue entries of source `exercises`.
   *
   * ⚠️ THE ONLY NUMBER THAT MAY BE PRINTED AS "N exercices résolus", and what
   * "Dix exercices résolus" counts (v0.34.0). Counting solved ROWS instead —
   * what the prof and family cards did — counted tutorial steps, every board
   * of every lesson, and slugs since cut from the site: 73–76 for a student
   * who had done everything, against 40 exercises.
   */
  readonly solvedExercises: number;
  /** True when any completed entry ends in checkmate. */
  readonly mate: boolean;
  /** The piece held — `pion` … `dame`. */
  readonly rank: string;
  /** The grade it is held in — `fantassin` … `general`. */
  readonly grade: string;
  /** 0–29: where on the thirty-step ladder. */
  readonly step: number;
  /** The next step's piece and grade, or null at Général, Dame. */
  readonly next: string | null;
  readonly nextGrade: string | null;
  /** Sessions counted — the attendance line divided by its award. */
  readonly sessions: number;
  readonly remaining: number;
  /** 0–1 through the current rank's band; 1 at the top rank. */
  readonly progress: number;
}

/** A non-negative whole number, or 0 — the same posture as `progress.ts`. */
function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

/**
 * Sum a set of records against a catalogue.
 *
 * ⚠️ AN ENTRY PAYS ONLY WHEN ALL ITS KEYS ARE SOLVED, and pays the reduced
 * award if ANY of them used a hint. That is what makes a multi-board lesson
 * award on its last board, and what makes re-solving worth nothing — `solved`
 * is a boolean, so there is no "have they done this before" branch anywhere and
 * no anti-farming code to write.
 */
export function computeLedger(
  catalogue: LedgerCatalogue,
  input: LedgerInput,
): LedgerResult {
  const sources: Record<LedgerSource, number> = {
    basics: 0,
    lessons: 0,
    exercises: 0,
    games: 0,
    attendance: 0,
  };

  const solved = (key: string) => input.exercises[key]?.solved === true;
  const hinted = (key: string) => input.exercises[key]?.hintUsed === true;

  let solvedEntries = 0;
  let solvedExercises = 0;
  let mate = false;

  for (const entry of catalogue.entries) {
    let all = true;
    let usedHint = false;
    for (const key of entry.k) {
      if (!solved(key)) all = false;
      if (hinted(key)) usedHint = true;
    }
    if (!all) continue;
    solvedEntries += 1;
    if (entry.s === 'exercises') solvedExercises += 1;
    if (entry.m) mate = true;
    sources[entry.s] += usedHint ? entry.h : entry.p;
  }

  /* ⚠️ Wins only. Losses and draws are recorded and cost nothing, ever. */
  for (const level of LEVELS) {
    const wins = count(input.games[level]?.wins);
    sources.games += Math.min(wins, catalogue.winCap) * (catalogue.wins[level] ?? 0);
  }

  /* ⚠️ PRESENT ONLY, ONCE PER SESSION — the caller counts rows whose primary
     key is (session, child), so a session cannot be counted twice. */
  const sessions = count(input.attendance);
  sources.attendance = sessions * count(catalogue.attendance);

  const points =
    sources.basics + sources.lessons + sources.exercises + sources.games + sources.attendance;

  let index = 0;
  for (let i = 0; i < catalogue.ranks.length; i += 1) {
    if (points >= catalogue.ranks[i]!.min) index = i;
  }
  const rank = catalogue.ranks[index]!;
  const next = catalogue.ranks[index + 1] ?? null;
  const span = next ? next.min - rank.min : 0;

  return {
    points,
    sources,
    solvedEntries,
    solvedExercises,
    mate,
    rank: rank.id,
    grade: rank.g ?? 'fantassin',
    step: index,
    next: next ? next.id : null,
    nextGrade: next ? (next.g ?? 'fantassin') : null,
    sessions,
    remaining: next ? Math.max(0, next.min - points) : 0,
    progress: next && span > 0 ? Math.min(1, (points - rank.min) / span) : 1,
  };
}
