/**
 * "Promus cette semaine" — who moved up the ladder since a date (v0.39).
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ DERIVED FROM THE SAME ROWS AND THE SAME FUNCTION AS EVERY TOTAL. A
 * promotion is not an event anybody stored: it is \`computeLedger()\` over a
 * child's rows NOW, against \`computeLedger()\` over the rows that existed
 * before \`since\`. Nothing here sums anything itself.
 *
 * ⚠️ A ROW WITH NO DATE COUNTS AS OLD. Exercise rows from before \`solved_at\`
 * was kept, and counter-derived games, cannot have happened "this week" as
 * far as anybody can prove — counting them as new would announce a whole
 * history as one week's promotion.
 *
 * ⚠️ READ-ONLY, AND NOT A LEADERBOARD. The list is in name order, never by
 * points, and it shows the step reached — not totals side by side.
 *
 * PURE: no DOM, no Supabase. \`check-sync.mjs\` runs it in Node.
 * ═════════════════════════════════════════════════════════════════════════
 */
import { computeLedger, type LedgerCatalogue } from '@lib/ledger';

export interface DatedExercise {
  readonly childId: string;
  readonly slug: string;
  readonly solved: boolean;
  readonly hintUsed: boolean;
  readonly solvedAt: string | null;
}
export interface DatedGame {
  readonly childId: string;
  readonly level: string;
  readonly outcome: string;
  readonly at: string | null;
}
export interface DatedPresence {
  readonly childId: string;
  readonly sessionId: string;
  readonly at: string | null;
}

export interface Promotion {
  readonly childId: string;
  readonly from: { readonly grade: string; readonly rank: string };
  readonly to: { readonly grade: string; readonly rank: string };
  /** True when the GRADE changed, not only the piece. */
  readonly newGrade: boolean;
}

/** Before \`since\`, or undated — see the header. */
function old(at: string | null, since: number): boolean {
  if (!at) return true;
  const t = Date.parse(at);
  return !Number.isFinite(t) || t < since;
}

function ledgerOf(
  catalogue: LedgerCatalogue,
  exercises: readonly DatedExercise[],
  games: readonly DatedGame[],
  presence: readonly DatedPresence[],
) {
  const ex: Record<string, { solved: boolean; hintUsed: boolean }> = {};
  for (const row of exercises) ex[row.slug] = { solved: row.solved, hintUsed: row.hintUsed };
  const wins: Record<string, { wins: number }> = {};
  for (const game of games) {
    const bucket = (wins[game.level] ??= { wins: 0 });
    if (game.outcome === 'win') bucket.wins += 1;
  }
  return computeLedger(catalogue, {
    exercises: ex,
    games: wins,
    attendance: new Set(presence.map((p) => p.sessionId)).size,
  });
}

export function promotionsSince(
  catalogue: LedgerCatalogue,
  childIds: readonly string[],
  rows: {
    readonly exercises: readonly DatedExercise[];
    readonly games: readonly DatedGame[];
    readonly presence: readonly DatedPresence[];
  },
  since: number,
): Promotion[] {
  const out: Promotion[] = [];
  for (const id of childIds) {
    const ex = rows.exercises.filter((r) => r.childId === id);
    const games = rows.games.filter((r) => r.childId === id);
    const presence = rows.presence.filter((r) => r.childId === id);
    const now = ledgerOf(catalogue, ex, games, presence);
    /* An exercise that was solved before \`since\` stays solved; one solved
       after it was not solved then. A hint flag has no date, so the earlier
       ledger takes today's — at worst a promotion reads one hint cheaper. */
    const before = ledgerOf(
      catalogue,
      ex.filter((r) => r.solved && old(r.solvedAt, since)),
      games.filter((r) => old(r.at, since)),
      presence.filter((r) => old(r.at, since)),
    );
    if (now.step > before.step) {
      out.push({
        childId: id,
        from: { grade: before.grade, rank: before.rank },
        to: { grade: now.grade, rank: now.rank },
        newGrade: now.grade !== before.grade,
      });
    }
  }
  return out;
}

/** Monday 00:00 of the week containing \`now\`, in the club's local clock. */
export function startOfWeek(now: Date): number {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - day);
  return d.getTime();
}
