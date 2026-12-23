/**
 * « Devoirs de la semaine » — the pure half (0019).
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ DONE IS DERIVED, NEVER STORED. An item is done when every progress key
 * it stands for is SOLVED in the learner's own records — the same records
 * points come from. There is no tick table, so nothing can disagree with the
 * progress page, and an item solved before the homework was set is done.
 *
 * ⚠️ AN ITEM THE CATALOGUE NO LONGER HAS IS SKIPPED, SILENTLY, ON BOTH SIDES.
 * Slugs are free text (content lives in git); a renamed exercise must cost
 * the reader a shorter list, never a link to a 404.
 *
 * ⚠️ A LESSON WITH NO EXERCISE BOARD CANNOT BE HOMEWORK — nothing records that
 * it was read, so it could never be "done". The catalogue leaves those out
 * (the journey's own rule: a step with no keys is not a step).
 *
 * Pure and synchronous: no DOM, no Supabase, no `astro:content`. The
 * catalogue is built at build time by `homeworkCatalogue()` in `journey.ts`
 * and arrives here as data. `check-sync` and the specs import this file.
 * ═════════════════════════════════════════════════════════════════════════
 */

export type HomeworkLocale = 'fr' | 'en';

/** One row of `public.homework`, as the client holds it. */
export interface Homework {
  readonly id: string;
  /** `<course>/<lesson>`, or null. */
  readonly lesson: string | null;
  readonly exercises: readonly string[];
  readonly note: string | null;
  readonly dueAt: string;
  readonly setAt: string;
  readonly updatedAt: string;
  readonly withdrawnAt: string | null;
  readonly replacedAt: string | null;
}

/** The columns every reader selects. One list, so the two sides agree. */
export const HOMEWORK_COLUMNS =
  'id,lesson,exercises,note,due_at,set_at,updated_at,withdrawn_at,replaced_at';

const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

export function asHomework(row: Record<string, unknown>): Homework | null {
  const id = str(row['id']);
  const dueAt = str(row['due_at']);
  if (!id || !dueAt) return null;
  return {
    id,
    lesson: str(row['lesson']),
    exercises: Array.isArray(row['exercises'])
      ? (row['exercises'] as unknown[]).filter((s): s is string => typeof s === 'string')
      : [],
    note: str(row['note']),
    dueAt,
    setAt: str(row['set_at']) ?? dueAt,
    updatedAt: str(row['updated_at']) ?? str(row['set_at']) ?? dueAt,
    withdrawnAt: str(row['withdrawn_at']),
    replacedAt: str(row['replaced_at']),
  };
}

/** Neither withdrawn nor replaced. The database allows one such row. */
export function isOpen(hw: Homework): boolean {
  return hw.withdrawnAt === null && hw.replacedAt === null;
}

/** Open and not yet due: what a learner sees, and what a prof may edit. */
export function isCurrent(hw: Homework, now: Date): boolean {
  return isOpen(hw) && now.getTime() < Date.parse(hw.dueAt);
}

/**
 * THE current homework, or null. The newest open one that is not yet due.
 * ⚠️ Newest by `set_at` even though the database allows one open row: the
 * answer must not depend on the order PostgREST returns rows in.
 */
export function currentHomework(rows: readonly Homework[], now: Date): Homework | null {
  return (
    rows
      .filter((hw) => isCurrent(hw, now))
      .sort((a, b) => Date.parse(b.setAt) - Date.parse(a.setAt))[0] ?? null
  );
}

/** What a past homework became — for the prof's history. */
export function pastState(hw: Homework): 'withdrawn' | 'replaced' | 'due' {
  if (hw.withdrawnAt) return 'withdrawn';
  if (hw.replacedAt && Date.parse(hw.replacedAt) < Date.parse(hw.dueAt)) return 'replaced';
  return 'due';
}

/* ── The catalogue ─────────────────────────────────────────────────────── */

export interface CatalogueExercise {
  /** Title, [fr, en]. */
  readonly t: readonly [string, string];
  /** `debutant | intermediaire | avance`. */
  readonly l: string;
}

export interface CatalogueLesson {
  readonly t: readonly [string, string];
  /** The course's level. */
  readonly l: string;
  /** The course's title, [fr, en] — for the prof's grouping. */
  readonly c: readonly [string, string];
  /** Every exercise-board key of the lesson (the journey's scheme). */
  readonly k: readonly string[];
}

/** Built at build time (`homeworkCatalogue()`), served as `/devoirs.json`. */
export interface HomeworkCatalogue {
  /** Exercises by slug. */
  readonly e: Readonly<Record<string, CatalogueExercise>>;
  /** Lessons by `<course>/<lesson>`. */
  readonly l: Readonly<Record<string, CatalogueLesson>>;
}

export interface HomeworkItem {
  readonly kind: 'lesson' | 'exercise';
  readonly id: string;
  readonly title: string;
  readonly href: string;
  readonly keys: readonly string[];
}

const prefix = (locale: HomeworkLocale) => (locale === 'en' ? '/en' : '');

/**
 * The items of a homework, lesson first, in the order the prof chose.
 * ⚠️ UNKNOWN SLUGS ARE DROPPED HERE — the one place both sides go through.
 */
export function homeworkItems(
  hw: Pick<Homework, 'lesson' | 'exercises'>,
  catalogue: HomeworkCatalogue,
  locale: HomeworkLocale,
): HomeworkItem[] {
  const i = locale === 'en' ? 1 : 0;
  const out: HomeworkItem[] = [];
  if (hw.lesson) {
    const lesson = catalogue.l[hw.lesson];
    if (lesson && lesson.k.length > 0) {
      out.push({
        kind: 'lesson',
        id: hw.lesson,
        title: lesson.t[i],
        href: `${prefix(locale)}/cours/${hw.lesson}/`,
        keys: lesson.k,
      });
    }
  }
  const seen = new Set<string>();
  for (const slug of hw.exercises) {
    if (seen.has(slug)) continue;
    seen.add(slug);
    const exercise = catalogue.e[slug];
    if (!exercise) continue;
    out.push({
      kind: 'exercise',
      id: slug,
      title: exercise.t[i],
      href: `${prefix(locale)}/exercices/${slug}/`,
      keys: [slug],
    });
  }
  return out;
}

/** Every progress key the items stand for — what a reader asks the cloud about. */
export function homeworkKeys(items: readonly HomeworkItem[]): string[] {
  return [...new Set(items.flatMap((item) => item.keys))];
}

/** Done = every key solved. An item with no key is never done (and never listed). */
export function itemDone(item: HomeworkItem, solved: ReadonlySet<string>): boolean {
  return item.keys.length > 0 && item.keys.every((k) => solved.has(k));
}

/* ── What the prof may send ───────────────────────────────────────────── */

export const MAX_EXERCISES = 5;
export const NOTE_MAX = 140;

export interface HomeworkInput {
  readonly lesson: string | null;
  readonly exercises: readonly string[];
  readonly note: string;
  readonly dueAt: string;
}

/**
 * The form's "no" before a round trip. ⚠️ A MIRROR OF 0019's CHECKS, NOT THE
 * RULE — the database refuses the same things when this is bypassed.
 */
export function validateHomework(input: HomeworkInput, now: Date): string | null {
  if (!input.lesson && input.exercises.length === 0) return 'Choisissez une leçon ou au moins un exercice.';
  if (input.exercises.length > MAX_EXERCISES) return `Cinq exercices au plus.`;
  if (/[\r\n]/.test(input.note)) return 'La note tient sur une ligne.';
  if (input.note.trim().length > NOTE_MAX) return `La note fait ${NOTE_MAX} caractères au plus.`;
  const due = Date.parse(input.dueAt);
  if (!Number.isFinite(due)) return 'Choisissez une date.';
  if (due <= now.getTime()) return 'La date est déjà passée.';
  return null;
}
