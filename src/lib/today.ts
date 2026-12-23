/**
 * "Séance du jour" — which session is TODAY's, and which one comes next.
 *
 * Pure and synchronous: sessions in, a choice out. No DOM, no Supabase, so the
 * rule can be read in one place and `/admin/` is only its caller.
 *
 * ⚠️ "TODAY" IS THE CLUB'S DAY, IN `site.timezone`, NEVER THE BROWSER'S. The
 * prof's phone is in Essaouira and agrees, but a laptop elsewhere (or a CI
 * runner in UTC) would otherwise open yesterday's session at 00:30. The zone
 * is passed in, as an IANA name, for the same reason `site.timezone` is one.
 *
 * ⚠️ A DRAFT COUNTS, A CANCELLED SESSION DOES NOT. A prof may run a session
 * they never published; the register on `/admin/seances/` offers drafts for
 * the same reason. A cancelled one has no register to take (CF46).
 */

export interface TodayCandidate {
  readonly id: string;
  readonly startsAt: string;
  readonly durationMinutes: number;
  readonly status: 'draft' | 'published' | 'cancelled';
}

/** `YYYY-MM-DD` of an instant, on the club's clock. */
export function clubDay(instant: Date | string, timeZone: string): string {
  const date = typeof instant === 'string' ? new Date(instant) : instant;
  /* `en-CA` formats as YYYY-MM-DD, which compares as a string. */
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export interface TodayChoice<S extends TodayCandidate> {
  /** Every live session on today's club date, earliest first. */
  readonly today: S[];
  /** The one the screen opens: see `pickToday()`. Null when `today` is empty. */
  readonly chosen: S | null;
  /** The first live session after now that is NOT today — for the empty day. */
  readonly next: S | null;
}

/**
 * The session the prof is most likely standing in.
 *
 *  1. one that is ON now (started, not yet over) — the latest to start;
 *  2. otherwise the next one still to start today;
 *  3. otherwise the last one that already ended today (marking after class).
 */
export function pickToday<S extends TodayCandidate>(
  sessions: readonly S[],
  now: Date,
  timeZone: string,
): TodayChoice<S> {
  const day = clubDay(now, timeZone);
  const t = now.getTime();
  const live = sessions
    .filter((s) => s.status !== 'cancelled')
    .slice()
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const today = live.filter((s) => clubDay(s.startsAt, timeZone) === day);

  const start = (s: S) => Date.parse(s.startsAt);
  const end = (s: S) => start(s) + Math.max(0, s.durationMinutes) * 60_000;
  const ongoing = today.filter((s) => start(s) <= t && t < end(s));
  const upcoming = today.filter((s) => start(s) > t);
  const chosen =
    ongoing[ongoing.length - 1] ?? upcoming[0] ?? today[today.length - 1] ?? null;

  const next = live.find((s) => start(s) > t && clubDay(s.startsAt, timeZone) !== day) ?? null;
  return { today, chosen, next };
}

/**
 * THE current session, for every admin page that has to name one: today's
 * choice, else the next one to come — exactly what « Séance du jour » opens or
 * offers. `/admin/seances/` preselects it and `/admin/jetons/` orders by its
 * register (today's only), so three pages give one answer to "which session
 * is this?". ⚠️ A second rule anywhere in `/admin*` is how they disagreed.
 */
export function currentSession<S extends TodayCandidate>(
  sessions: readonly S[],
  now: Date,
  timeZone: string,
): S | null {
  const { chosen, next } = pickToday(sessions, now, timeZone);
  return chosen ?? next;
}

/**
 * The instant a club day ENDS — midnight that follows `day` (`YYYY-MM-DD`), on
 * the club's clock. A homework is due "for" a day and stays up through it, so
 * this is what `homework.due_at` stores (0019).
 *
 * ⚠️ COMPUTED FROM THE ZONE, NEVER FROM A FIXED OFFSET. Morocco moves between
 * +01:00 and +00:00 around Ramadan; a hard-coded `+01:00` would end a homework
 * an hour early for a month a year. Two passes settle a day that crosses a
 * change.
 */
export function clubDayEnd(day: string, timeZone: string): Date {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const guess = Date.UTC(y, m - 1, d + 1);
  let t = guess - zoneOffsetMs(guess, timeZone);
  t = guess - zoneOffsetMs(t, timeZone);
  return new Date(t);
}

/** How far the zone's wall clock is ahead of UTC at `instant`, in ms. */
function zoneOffsetMs(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const wall = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return wall - Math.floor(instant / 1000) * 1000;
}
