/**
 * THE POINT LEDGER — policy, and only policy (E3).
 *
 * Direction: `docs/direction/mcc-direction-esthetique.md` § B1–B3 and the
 * addendum § E8. This file holds the numbers and the rules that produce them.
 * It computes no totals and reads no storage — see the split below.
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ POINTS ARE DERIVED, NEVER BANKED. THIS IS THE RULE OF THE WHOLE FEATURE.
 *
 * There is no `points` number in `localStorage`, and there must never be one.
 * A total is recomputed from the work behind it — which exercises are solved,
 * which lessons are complete, which games were won — every time it is read.
 *
 * The reason is not tidiness. A stored balance is a number a student can type
 * into a devtools console in three clicks, and once it is stored the site has
 * no way to tell an earned 400 from a typed one. A derived total is exactly as
 * good as the records behind it: to fake it you have to fake the solves, and
 * faking the solves is indistinguishable from doing them as far as this
 * codebase can ever know locally.
 *
 * ⚠️ WHILE POINTS ARE LOCAL THEY ARE DECLARATIVE, AND THAT IS ACCEPTED.
 * See CLAUDE.md → "Anti-cheat". Once accounts land the balance is computed
 * SERVER-SIDE from actually-solved exercises and never accepted from the
 * client. Nothing in this file may become a wire format for a client-supplied
 * total.
 * ═════════════════════════════════════════════════════════════════════════
 *
 * ── WHY THIS FILE IS PURE ────────────────────────────────────────────────
 * `ExerciseView` and `PlayView` are islands. They may import this; they may
 * NOT import anything reaching `astro:content`, which would pull the whole
 * content graph into the client bundle. So:
 *
 *   points.ts      (here)  policy — award values, rank table, achievements
 *   scoreboard.ts          BUILD TIME — turns content into a catalogue
 *   ScoreResolver.astro    serialises the catalogue, sums it in the browser
 *
 * ⚠️ THE RESOLVER SUMS VALUES; IT DOES NOT KNOW THE RULES. Every award below
 * is evaluated at BUILD time and shipped as a plain number per entry, exactly
 * as `MCC_THEMES` ships each theme's board and pieces. The inline script adds
 * up numbers it was handed, so the policy in this file cannot drift from what
 * a reader is shown — there is no second copy of it to drift.
 */

/** The three club levels, as used everywhere else. */
export type Level = 'debutant' | 'intermediaire' | 'avance';

/** Where a point came from. Drives the breakdown on `/progres/`. */
export type PointSource = 'basics' | 'lessons' | 'exercises' | 'games';

/**
 * ⚠️ THE LEDGER CARRIES AN ORIGIN AND A REASON, AND THAT IS FOR v2-S4.
 *
 * Teacher-awarded points need roles, so they are NOT built here. What IS built
 * is the shape that can carry them: an entry already says where it came from
 * and why, so adding a second origin later is a new `PointSource` and a new
 * producer — not a migration of anything already written.
 *
 * `origin: 'derived'` is the only value this session ever produces. A future
 * `'teacher'` entry would carry the awarding prof and a note; it would arrive
 * from the database rather than from the catalogue, and every consumer below
 * already sums a list of entries rather than a single number.
 */
export interface LedgerEntry {
  readonly id: string;
  readonly source: PointSource;
  readonly points: number;
  readonly origin: 'derived';
}

/* ─────────────────────────── the award table ─────────────────────────── */

/**
 * A tutorial step. Flat and small: thirteen of them is the on-ramp, and a
 * beginner should feel the first one land without the sequence being where the
 * points are.
 */
export const AWARD_TUTORIAL_STEP = 5;

/**
 * A course lesson, awarded when EVERY exercise board in it is solved.
 *
 * ⚠️ PER LESSON, NOT PER BOARD. "Course lessons completed" is what the brief
 * asks for, and a lesson with three boards (Récapitulatif) is one unit of
 * teaching rather than three times the reward of a lesson with one.
 */
export const AWARD_LESSON = 10;

/**
 * A standalone exercise, by level. These are the site's real practice, so they
 * are worth more than a lesson's embedded board.
 */
export const AWARD_EXERCISE: Readonly<Record<Level, number>> = {
  debutant: 15,
  intermediaire: 25,
  avance: 40,
};

/**
 * Added when the position ends in checkmate.
 *
 * A mate is a verifiable, finite skill — the student either delivered it or did
 * not, and `scripts/check-content.mjs` already proves the line really mates. It
 * is the one difficulty signal on an exercise that is not a human judgement.
 */
export const AWARD_MATE_BONUS = 5;

/**
 * A hint keeps 60% of the award, rounded UP.
 *
 * ⚠️ NEVER ZERO. A student who takes a hint and then solves the position has
 * learned the position; a zero would teach them that asking for help erases the
 * work, which is the opposite of what a teaching site should say. Rounding up
 * means the smallest award (a tutorial step, 5) still pays 3 rather than 2.
 */
export const HINT_RETAINED = 0.6;

export function withHint(award: number): number {
  return Math.max(1, Math.ceil(award * HINT_RETAINED));
}

/**
 * A win against the engine, by level.
 *
 * ⚠️ THE SPREAD IS DELIBERATE AND STEEP. Débutant plays a 40% blunder rate
 * (CLAUDE.md → the level presets) and beating it is not evidence of much;
 * Avancé is skill 14 at depth 12 and beating it genuinely is. A flat award
 * would make the easiest opponent the most efficient one to farm, which is
 * exactly backwards.
 */
export const AWARD_WIN: Readonly<Record<Level, number>> = {
  debutant: 5,
  intermediaire: 15,
  avance: 40,
};

/**
 * How many wins per level are counted.
 *
 * ⚠️ A CAP, BECAUSE A GAME IS REPEATABLE AND AN EXERCISE IS NOT. The no-farming
 * rule is trivial for exercises — solving one twice awards nothing, because the
 * record is a boolean. Games are a counter, so the same rule has to be spelled:
 * the first two wins at a level show it was not luck, and the twentieth shows
 * nothing at all. Losses and draws are recorded but never counted, in either
 * direction — see `AWARD_WIN`'s neighbours in `progress.ts`.
 */
export const COUNTED_WINS_PER_LEVEL = 2;

/** Points from games, given a per-level win count. Losses cost nothing. */
export function gamePoints(wins: Readonly<Partial<Record<Level, number>>>): number {
  let total = 0;
  for (const level of ['debutant', 'intermediaire', 'avance'] as const) {
    const counted = Math.min(wins[level] ?? 0, COUNTED_WINS_PER_LEVEL);
    total += counted * AWARD_WIN[level];
  }
  return total;
}

/* ─────────────────────────── attendance (v0.39) ──────────────────────── */

/**
 * A session the learner was marked PRESENT at.
 *
 * ⚠️ FROM ROWS A LEARNER CANNOT WRITE. The `attendance` table has no INSERT,
 * UPDATE or DELETE policy for a family (0001, 0005): a prof marks the
 * register and nobody else can. The ledger counts PRESENT rows — `excuse` and
 * `absent` pay nothing and cost nothing — and the primary key
 * `(session_id, child_id)` is what makes it once per session.
 *
 * ⚠️ IT FOLLOWS THE REGISTER. A prof who corrects a mis-tap from `present` to
 * `absent` corrects the total with it; there is no "points already paid"
 * table that could disagree with the register (derived, never banked — CF33).
 * Sessions are never deleted by the admin UI (cancelled instead), so a marked
 * register is not lost by tidying up.
 */
export const AWARD_ATTENDANCE = 25;

/* ───────────────────────────── the ladder ────────────────────────────── */

export type RankId = 'pion' | 'cavalier' | 'fou' | 'tour' | 'dame';

/** The six grades, lowest first. Each is walked Pion → Dame. */
export type GradeId = 'fantassin' | 'ecuyer' | 'capitaine' | 'commandant' | 'stratege' | 'general';

export const GRADES: readonly GradeId[] = [
  'fantassin',
  'ecuyer',
  'capitaine',
  'commandant',
  'stratege',
  'general',
];

export const PIECES: readonly RankId[] = ['pion', 'cavalier', 'fou', 'tour', 'dame'];

/** One of the thirty steps: a grade and a piece, held at or above `min`. */
export interface Step {
  readonly grade: GradeId;
  readonly id: RankId;
  readonly min: number;
}

/** @deprecated name kept for the five-piece shape; a Step is a Rank plus its grade. */
export type Rank = Step;

/**
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️⚠️ THE THRESHOLDS ARE FIXED. ADDING CONTENT DOES NOT MOVE THEM (v0.39,
 * SEÀN'S DECISION). New content only lets a learner climb faster.
 *
 * Until v0.38 the five piece thresholds were re-spaced against `ceilingOf()`
 * every time content grew or shrank (three times in one year), and each
 * raise demoted somebody. That rule is GONE. These thirty numbers are part
 * of what a grade MEANS; a change to them is a decision about the ladder,
 * made by a person, with the CHANGELOG saying who moves — never a side
 * effect of publishing an exercise.
 * ═════════════════════════════════════════════════════════════════════════
 *
 * FANTASSIN IS TODAY'S LADDER, UNCHANGED — 0 / 75 / 200 / 790 / 1380 — so
 * nobody moves backwards on launch day. What each of those five is FOR is
 * unchanged too (docs/reference/progression.md → "What each rank is for").
 *
 * ÉCUYER STARTS AT 1600, which is the one number the launch forces: full
 * marks on today's site is 1575 (1455 to learn + 120 from games), so with no
 * attendance nobody can leave Fantassin on launch day, and a learner on
 * Fantassin, Dame keeps it. Fantassin therefore costs 1600.
 *
 * EVERY LATER GRADE COSTS 2000, in five equal pieces of 400. 400 is sixteen
 * sessions at 25: eight weeks for a learner at both weekly sessions, sixteen
 * for a learner at one.
 *
 * ⚠️ WHY 2000 AND NOT 1400. The first cut (1400 / 280) assumed ONE session a
 * week. The club meets TWICE — Wednesday and Saturday — and Seàn's rule was:
 * keep the table unless a learner at both sessions reaches Général in under
 * three years. At 1400 they did, in 2.7. At 2000 the fastest realistic case
 * is 3.9 years, and it stays above three even if new content doubles.
 *
 *   Grade        Pion  Cavalier   Fou  Tour  Dame
 *   Fantassin       0        75   200   790  1380
 *   Écuyer       1600      2000  2400  2800  3200
 *   Capitaine    3600      4000  4400  4800  5200
 *   Commandant   5600      6000  6400  6800  7200
 *   Stratège     7600      8000  8400  8800  9200
 *   Général      9600     10000 10400 10800 11200
 *
 * ⚠️ HOW LONG GÉNÉRAL TAKES, so the next person can argue with the inputs
 * rather than the outcome. A learner who does all of today's content (1575)
 * needs 8025 more. September–June is about 36 club weeks, two sessions each:
 *
 *   both sessions, all 72   1800/yr + ~250 new content  →  3.9 years
 *   both sessions, ~64      1600/yr + ~250              →  4.3 years
 *   both, no new content    1600–1800/yr                →  4.5–5.0 years
 *   one session, all 36      900/yr + ~250              →  7.0 years
 *   one session, ~32         800/yr + ~250              →  7.6 years
 *   one, no new content      800–900/yr                 →  8.9–10 years
 *
 * (Even at 500 new points a year, both sessions every time is 3.5 years.)
 *
 * ⚠️ ATTENDANCE WILL CARRY MOST OF IT, AND THAT IS WHAT THESE NUMBERS SAY.
 * Past Fantassin, about three points in four come from being there. Grades
 * measure perseverance at the club; the pieces of Fantassin still measure
 * the work on the site.
 *
 * ⚠️ TESTED AS DATA: the `ladder` scenario of `check-sync.mjs` asserts the
 * table above is exactly this array, ascending, and that the Fantassin row
 * is today's.
 */
export const LADDER: readonly Step[] = [
  { grade: 'fantassin', id: 'pion', min: 0 },
  { grade: 'fantassin', id: 'cavalier', min: 75 },
  { grade: 'fantassin', id: 'fou', min: 200 },
  { grade: 'fantassin', id: 'tour', min: 790 },
  { grade: 'fantassin', id: 'dame', min: 1380 },
  ...(['ecuyer', 'capitaine', 'commandant', 'stratege', 'general'] as const).flatMap((grade, g) =>
    PIECES.map((id, p) => ({ grade, id, min: 1600 + g * 2000 + p * 400 })),
  ),
];

/** Fantassin's five — today's ladder, kept addressable by name. */
export const RANKS: readonly Step[] = LADDER.slice(0, 5);

/** The step held at a given total, and how far the next one is. */
export function stepAt(points: number): {
  readonly step: Step;
  readonly index: number;
  readonly next: Step | null;
  /** 0–1 through the current band. 1 at Général, Dame. */
  readonly progress: number;
} {
  let index = 0;
  for (let i = 0; i < LADDER.length; i += 1) {
    if (points >= LADDER[i]!.min) index = i;
  }
  const step = LADDER[index]!;
  const next = LADDER[index + 1] ?? null;
  if (!next) return { step, index, next: null, progress: 1 };
  const span = next.min - step.min;
  return {
    step,
    index,
    next,
    progress: span > 0 ? Math.min(1, Math.max(0, (points - step.min) / span)) : 1,
  };
}

/** @deprecated — `stepAt`. Kept so a caller reading `.rank` still compiles. */
export function rankAt(points: number): {
  readonly rank: Step;
  readonly next: Step | null;
  readonly progress: number;
} {
  const { step, next, progress } = stepAt(points);
  return { rank: step, next, progress };
}


/* ────────────────────────── the achievements ─────────────────────────── */

/**
 * Achievements are COMPUTED FROM PROGRESS. There is no table of earned badges
 * and nothing to sync — the same decision the rest of the local progress makes.
 *
 * ⚠️ THE ONE THING THAT IS STORED IS WHICH ONES HAVE BEEN ANNOUNCED, and that
 * is a UI bookmark rather than the achievement itself. Without it the toast
 * fires again on every page load for ever. Deleting it re-announces; it can
 * never grant anything, because the earning is still derived.
 *
 * Five condition kinds, and that is the whole vocabulary — each is a shape the
 * inline resolver can evaluate against data it was handed, so no achievement
 * needs logic shipped for it.
 *
 * ⚠️ A CONDITION NAMES CATALOGUE ENTRIES BY INDEX, NEVER BY KEY OR BY ID. Both
 * of the alternatives were tried and both cost real bytes on the site's
 * most-visited page: repeating the progress keys inside conditions doubled the
 * payload, and giving each entry a string id repeated the very keys sitting
 * beside it. An index is a number and the array is already ordered.
 *
 *   solved  — at least `n` catalogue entries are complete — of source `s`
 *             only, when `s` is given
 *   mate    — any entry flagged as ending in checkmate is complete
 *   entries — every one of these entry indexes is complete
 *   streak  — the session streak reached `n`
 *   wins    — at least one win at `level`
 */
export type AchievementCondition =
  | { readonly kind: 'solved'; readonly n: number; readonly s?: PointSource }
  | { readonly kind: 'mate' }
  | { readonly kind: 'entries'; readonly ids: readonly number[] }
  | { readonly kind: 'streak'; readonly n: number }
  | { readonly kind: 'wins'; readonly level: Level };

export interface Achievement {
  readonly id: string;
  readonly condition: AchievementCondition;
}

/** The streak length that earns `streak-five`. */
export const STREAK_ACHIEVEMENT = 5;

/** Exercises solved that earns `ten-exercises`. */
export const TEN_EXERCISES = 10;

/**
 * ⚠️ "A TRAP MASTERED" IS DELIBERATELY NOT HERE. See CLAUDE.md → E3.
 *
 * A trap page is a REPLAYER. Nothing on it records anything, because stepping
 * through a game someone else played is reading, not competence — and the
 * resolver's own rule is that opening a page leaves no trace. The only way to
 * ship this achievement today would be to award it for scrubbing a replay to
 * the end, which is precisely the "rank earned by clicking" the direction
 * forbids. It lands when a trap carries an exercise; it is in BACKLOG.md.
 */
