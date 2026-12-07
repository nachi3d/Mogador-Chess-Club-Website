/**
 * v2-S3 — the durable copy of progress.
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ `progress.ts` STAYS THE SINGLE READER. Its public API does not change
 * shape, and no component gains a Supabase call. This file is a BACKEND that
 * progress.ts writes through to; nothing else may import it except the two
 * surfaces that display the sync state.
 *
 * ⚠️ `localStorage` REMAINS THE SOURCE OF TRUTH FOR THE UI. The cloud is the
 * durable copy, not the live one. Every read in the app is synchronous and
 * local, exactly as it was for a guest — so a slow network, a dead Supabase or
 * a captive-portal wifi can never make the site feel broken or block a board.
 *
 * ⚠️ NO STATIC `@lib/supabase` IMPORT ANYWHERE IN THIS FILE. Every touch is
 * `await import()` inside a function. A single static import would pull 207 KB
 * of client into every page that renders a board, and `auth.spec.ts` asserts
 * against the network log that a guest fetches none of it. `hasAuthFlag()` is
 * the cheap gate that keeps a guest from even reaching that import.
 * ═════════════════════════════════════════════════════════════════════════
 */

import { hasAuthFlag } from '@lib/auth-flag';
import { CHILD_EVENT, activeChild, resolveChild } from '@lib/child';
import type { ExerciseProgress, GameOutcome, GameRecord, Progress } from '@lib/progress';

/**
 * ⚠️ THE STORE IS REACHED THROUGH THESE, NEVER BY KEY. `progress.ts` binds
 * them at load: it stays the single writer of `mcc:progress:v1`, and this file
 * cannot import it back without a cycle.
 */
interface StoreAccess {
  readonly read: () => Progress;
  readonly write: (next: Progress) => void;
  readonly hold: (key: string, progress: Progress) => void;
  readonly takeHeld: (owner: string) => Progress | null;
}

let store: StoreAccess | null = null;

export function bindStore(access: StoreAccess): void {
  store = access;
}

/**
 * The queue and the import bookmark. Its own key, versioned like every other:
 * this is machinery, not the reader's work, and a shape change here must not
 * touch `mcc:progress:v1`.
 */
const SYNC_KEY = 'mcc:sync:v1';

/**
 * ⚠️ BOUNDED. An offline student in a classroom with no wifi generates one
 * entry per judged board; a queue that grows without limit eventually throws on
 * `setItem` and takes the whole write path down with it. At the cap the OLDEST
 * entries are dropped, because the newest state of a row is the one worth
 * keeping — every entry is a full upsert of one row, not a delta, so a dropped
 * entry is superseded rather than lost as long as a later one for the same row
 * survives. The next full sync repairs anything that did fall off.
 */
const QUEUE_CAP = 500;

export type SyncState = 'off' | 'synced' | 'pending' | 'offline';

/** Fired whenever the state changes, so a surface can render without polling. */
export const SYNC_EVENT = 'mcc:sync-state';

/**
 * ⚠️ `c` IS THE CHILD THE WORK BELONGS TO — the store's owner when it was
 * written, or null for a store nobody owns yet (signed in, first resolution
 * still to come), which the flush gives to the child it resolves. An entry is
 * pushed ONLY to its own child: a queue left by one learner must never drain
 * into the next one to sign in on this device. Absent on entries written
 * before the tag, and read as null — the old behaviour.
 */
type QueueEntry =
  | { readonly t: 'exercise'; readonly slug: string; readonly p: ExerciseProgress; readonly c?: string | null }
  | { readonly t: 'game'; readonly id: string; readonly level: string; readonly o: GameOutcome; readonly c?: string | null };

interface SyncRecord {
  readonly queue: readonly QueueEntry[];
  /** Child ids whose guest import has already run. Makes the report once. */
  readonly imported: readonly string[];
}

const EMPTY: SyncRecord = { queue: [], imported: [] };

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readSync(): SyncRecord {
  const store = storage();
  if (!store) return EMPTY;
  try {
    const raw = store.getItem(SYNC_KEY);
    if (!raw) return EMPTY;
    const value = JSON.parse(raw) as Record<string, unknown>;
    return {
      queue: Array.isArray(value['queue']) ? (value['queue'] as QueueEntry[]) : [],
      imported: Array.isArray(value['imported']) ? (value['imported'] as string[]) : [],
    };
  } catch {
    return EMPTY;
  }
}

function writeSync(next: SyncRecord): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(SYNC_KEY, JSON.stringify(next));
  } catch {
    /* Full or unavailable. The local progress record is already written and is
       what the reader sees; only the durable copy is at risk, and the next
       full sync repairs it. Never throw from a write path. */
  }
}

/* ── State, for the surfaces ─────────────────────────────────────────────── */

let state: SyncState = 'off';

export function syncState(): SyncState {
  if (!hasAuthFlag()) return 'off';
  if (state === 'off') state = readSync().queue.length > 0 ? 'pending' : 'synced';
  return state;
}

function setState(next: SyncState): void {
  if (state === next) return;
  state = next;
  try {
    window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { state: next } }));
  } catch {
    /* No CustomEvent: the state is still readable by `syncState()`. */
  }
}

/* ── Classification ──────────────────────────────────────────────────────── */

/**
 * ⚠️ THE CLIENT CLASSIFIES, BECAUSE THE CLIENT OWNS THE CONVENTION.
 *
 * `kind` exists so a future teacher dashboard can count tutorial steps without
 * the database parsing slug prefixes. Keeping the rule here means renaming a
 * namespace is a change in one file rather than a migration.
 */
export type ProgressKind = 'exercise' | 'tutorial' | 'lesson';

export function kindOf(slug: string): ProgressKind {
  if (slug.startsWith('tutorial:')) return 'tutorial';
  if (slug.startsWith('lesson:')) return 'lesson';
  return 'exercise';
}

/* ── The queue ───────────────────────────────────────────────────────────── */

/**
 * Record that a row needs pushing. Called by `progress.ts` AFTER the local
 * write has already happened.
 *
 * ⚠️ A GUEST NEVER ENQUEUES. `hasAuthFlag()` is a hint, not authorisation —
 * a hand-edited `true` buys a wasted module fetch and a 401, nothing more —
 * but it is what keeps a guest's write path free of any Supabase code at all.
 */
export function queueExercise(slug: string, progress: ExerciseProgress, owner: string | null = null): void {
  if (!hasAuthFlag()) return;
  enqueue({ t: 'exercise', slug, p: progress, c: owner });
}

export function queueGame(id: string, level: string, outcome: GameOutcome, owner: string | null = null): void {
  if (!hasAuthFlag()) return;
  enqueue({ t: 'game', id, level, o: outcome, c: owner });
}

/** One row's identity in the queue — the child is part of it. */
function queueKey(q: QueueEntry): string {
  return `${q.c ?? ''}|${q.t === 'exercise' ? `e:${q.slug}` : `g:${q.id}`}`;
}

/** Entries still waiting that belong to `owner` (null: the unowned ones). */
export function pendingFor(owner: string | null): number {
  return readSync().queue.filter((q) => (q.c ?? null) === owner || (q.c ?? null) === null).length;
}

/** Give every unowned queued entry an owner tag — see `keepTagged()` in progress.ts. */
export function claimUnowned(tag: string): void {
  const current = readSync();
  writeSync({ ...current, queue: current.queue.map((q) => ((q.c ?? null) === null ? { ...q, c: tag } : q)) });
}

function enqueue(entry: QueueEntry): void {
  const current = readSync();
  /* One entry per row: a later write of the same row supersedes the earlier,
     so the queue holds STATE rather than a history to replay. That is what
     makes a dropped entry survivable and the flush idempotent. */
  const key = queueKey(entry);
  const kept = current.queue.filter((q) => queueKey(q) !== key);
  kept.push(entry);
  const queue = kept.length > QUEUE_CAP ? kept.slice(kept.length - QUEUE_CAP) : kept;
  writeSync({ ...current, queue });
  setState('pending');
  void flush();
}

/* ── The flush ───────────────────────────────────────────────────────────── */

let flushing: Promise<void> | null = null;

/**
 * Push whatever is queued. Safe to call at any time and from anywhere; calls
 * while one is in flight join it rather than starting a second.
 *
 * ⚠️ NEVER THROWS AND NEVER BLOCKS THE UI. Everything that can fail here —
 * offline, a dead session, a 500 — leaves the queue where it is and returns.
 * The local record is already correct; only the durable copy is behind.
 */
export function flush(): Promise<void> {
  if (flushing) return flushing;
  flushing = (async () => {
    try {
      if (!hasAuthFlag()) return;
      const current = readSync();
      if (current.queue.length === 0) {
        /* Nothing to push — but a child chosen on "Qui joue ?" since the store
           was last adopted still has to take over the device. `activeChild()`
           is synchronous and costs no request: an unresolved page waits for
           the next write, or for `/compte/`'s import. */
        const active = activeChild();
        if (active && store && store.read().owner !== active.id) await importGuestProgress();
        setState('synced');
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setState('offline');
        return;
      }

      const { getSupabase, getUser } = await import('@lib/supabase');
      const user = await getUser();
      if (!user) {
        /* Signed out, or the session expired. The queue is kept: signing back
           in on this device must not lose the work done since. */
        setState('pending');
        return;
      }
      /* ⚠️ THE CHILD, NOT THE ACCOUNT. Resolution can legitimately answer null
         — a parent whose device has not yet been told which of three children
         is playing. Nothing is pushed until it has: writing a sibling's row is
         worse than a queue that waits, and the queue is durable. */
      const child = await resolveChild();
      if (!child) {
        setState('pending');
        return;
      }

      /* ⚠️ A STORE THAT IS NOT THIS CHILD'S IS ADOPTED FIRST — held for its
         owner, and this child's own copy loaded — so nothing written from here
         on is recorded against somebody else. See `importGuestProgress`. */
      const owner = store?.read().owner;
      if (owner !== child.id) await importGuestProgress();

      const supabase = await getSupabase();

      /* Only this child's entries, and the unowned ones it inherits. */
      const mine = (q: QueueEntry) => (q.c ?? null) === null || q.c === child.id;
      const exercises = current.queue.filter(
        (q): q is Extract<QueueEntry, { t: 'exercise' }> => q.t === 'exercise' && mine(q),
      );
      const games = current.queue.filter(
        (q): q is Extract<QueueEntry, { t: 'game' }> => q.t === 'game' && mine(q),
      );

      if (exercises.length > 0) {
        const rows = exercises.map((q) => ({
          child_id: child.id,
          exercise_slug: q.slug,
          kind: kindOf(q.slug),
          solved: q.p.solved,
          attempts: q.p.attempts,
          hint_used: q.p.hintUsed,
          solved_at: q.p.solvedAt,
          updated_at: new Date().toISOString(),
        }));
        const { error } = await supabase
          .from('exercise_progress')
          .upsert(rows, { onConflict: 'child_id,exercise_slug' });
        if (error) {
          setState(navigator?.onLine === false ? 'offline' : 'pending');
          return;
        }
      }

      if (games.length > 0) {
        const rows = games.map((q) => ({
          child_id: child.id,
          id: q.id,
          level: q.level,
          outcome: q.o,
        }));
        /* `ignoreDuplicates` because a game is immutable: the same id arriving
           twice is a retry, not a correction. */
        const { error } = await supabase
          .from('game_results')
          .upsert(rows, { onConflict: 'child_id,id', ignoreDuplicates: true });
        if (error) {
          setState(navigator?.onLine === false ? 'offline' : 'pending');
          return;
        }
      }

      /* ⚠️ RE-READ before clearing. A write that happened WHILE this flush was
         in flight is in the queue now and must not be dropped — clearing the
         whole thing here is how an offline session loses its last few moves. */
      const after = readSync();
      const pushed = new Set([...exercises, ...games].map(queueKey));
      const remaining = after.queue.filter((q) => !pushed.has(queueKey(q)));
      writeSync({ ...after, queue: remaining });
      /* Another learner's entries may legitimately wait here for their owner;
         they do not make THIS reader's state "pending". */
      setState(remaining.some(mine) ? 'pending' : 'synced');
    } catch {
      setState('pending');
    } finally {
      flushing = null;
    }
  })();
  return flushing;
}

/* ── The first sign-in merge ─────────────────────────────────────────────── */

export interface ImportReport {
  /** Exercises and tutorial steps recovered from this device. */
  readonly exercises: number;
  /** Distinct lessons recovered. */
  readonly lessons: number;
  /** Games recovered. */
  readonly games: number;
  /** False when the import had already run for this profile. */
  readonly ran: boolean;
  /** True only when the merge reached the cloud — what sign-out waits on. */
  readonly ok: boolean;
}

const EMPTY_REPORT: ImportReport = { exercises: 0, lessons: 0, games: 0, ran: false, ok: false };

/**
 * Whose work a store holds, relative to the child now playing.
 *
 *   own     — tagged with this child: merge.
 *   guest   — tagged null (nobody signed in wrote it): merge into this child.
 *   foreign — anybody else's: HOLD it, load this child's own copy instead.
 *
 * ⚠️ AN UNTAGGED STORE (written before the tag) IS JUDGED BY THE IMPORT
 * BOOKMARK: never imported on this device → a guest's; imported for this
 * child → its own; imported only for others → foreign, held under "unknown"
 * and never merged anywhere, because we cannot say whose it is.
 */
type StoreClass = 'own' | 'guest' | 'foreign';

function classifyStore(local: Progress, childId: string, imported: readonly string[]): StoreClass {
  if (local.owner === childId) return 'own';
  if (local.owner === null) return 'guest';
  if (typeof local.owner === 'string') return 'foreign';
  if (imported.length === 0) return 'guest';
  return imported.includes(childId) ? 'own' : 'foreign';
}

/** The guest games as rows with ids. Deterministic per batch, so a re-run is a no-op. */
function guestEntries(
  local: Progress,
  firstImportHere: boolean,
): readonly { id: string; level: string; outcome: GameOutcome }[] {
  const guest = local.guest;
  if (!guest) return [];
  /* ⚠️ A LEGACY STORE'S COUNTERS COUNT ONLY ON A CHILD'S FIRST IMPORT HERE.
     After that they were rebuilt from the cloud and every game in them already
     has a row; converting them again is exactly the phantom-row bug. */
  if (guest.legacy && !firstImportHere) return [];
  return entriesFrom(guest.games, guest.legacy ? 'legacy' : `guest:${guest.batch}`);
}

let importing: Promise<ImportReport> | null = null;

/**
 * Merge whatever this device knows with whatever the cloud knows.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ THIS IS THE MOMENT THAT MATTERS. A student who worked as a guest for a
 * month and then signs in must lose NOTHING. There is no undo: it runs once,
 * on real work.
 *
 * The rules, each chosen so that the merge is COMMUTATIVE and IDEMPOTENT —
 * running it twice, or in either direction, gives the same answer:
 *
 *   solved     OR      — solved anywhere is solved
 *   attempts   MAX     — the count is "how many times did this cost them"
 *   hintUsed   OR      — having seen the hint is a fact, not a state
 *   solvedAt   EARLIEST — the first time they did it is the true date
 *   games      UNION by id
 *
 * ⚠️ `solvedAt` TAKES THE EARLIEST AND NOT THE LATEST, and it is the one rule
 * that is easy to get backwards. It is the date they first solved it; a later
 * re-solve does not move it, or a student's history would drift forward every
 * time they revisited an exercise.
 * ─────────────────────────────────────────────────────────────────────────
 */
export function importGuestProgress(): Promise<ImportReport> {
  if (importing) return importing;
  importing = runImport().finally(() => {
    importing = null;
  });
  return importing;
}

async function runImport(): Promise<ImportReport> {
  if (!hasAuthFlag() || !store) return EMPTY_REPORT;
  const access = store;
  try {
    const { getSupabase, getUser } = await import('@lib/supabase');
    const user = await getUser();
    if (!user) return EMPTY_REPORT;
    /* The merge is the child's, not the account's. */
    const child = await resolveChild();
    if (!child) return EMPTY_REPORT;
    const supabase = await getSupabase();

    const record = readSync();
    const firstImportHere = !record.imported.includes(child.id);
    const current = access.read();
    const kind = classifyStore(current, child.id, record.imported);

    /* ⚠️ FOREIGN: set it aside for its owner and start from THIS child's own
       held copy, if this device has one, or from nothing. Not one record of
       the foreign store reaches this child. */
    let local: Progress = current;
    if (kind === 'foreign') {
      access.hold(typeof current.owner === 'string' ? current.owner : 'unknown', current);
      local = { ...(access.takeHeld(child.id) ?? emptyStore()), owner: child.id };
    } else {
      /* An own store may still have a held copy from an earlier failed hand-off. */
      const held = access.takeHeld(child.id);
      if (held) local = mergeStores(local, held);
    }

    const [cloudProgress, cloudGamesRes, cloudAwardsRes] = await Promise.all([
      supabase.from('exercise_progress').select('*').eq('child_id', child.id),
      supabase.from('game_results').select('*').eq('child_id', child.id),
      /* ⚠️ AWARDS ARE PULLED, NEVER PUSHED (v2-S4). A prof is the only author,
         so this is a one-way mirror. See `AwardRecord`. */
      supabase
        .from('point_awards')
        .select('points,reason,awarded_at')
        .eq('child_id', child.id)
        .order('awarded_at', { ascending: false }),
    ]);
    /* ⚠️ A FAILED READ IS NOT AN EMPTY CLOUD. Merging against "nothing" would
       still be safe for exercises, but would rebuild the game counters from
       the device alone and report success to a sign-out that then clears. */
    if (cloudProgress.error || cloudGamesRes.error) return EMPTY_REPORT;
    const cloudRows = cloudProgress.data ?? [];
    const cloudGames = cloudGamesRes.data ?? [];

    /* ── Exercises ── */
    const merged: Record<string, ExerciseProgress> = { ...local.exercises };
    const recovered = new Set<string>();

    for (const row of cloudRows) {
      const slug = String(row['exercise_slug']);
      const cloud: ExerciseProgress = {
        solved: row['solved'] === true,
        attempts: Number(row['attempts'] ?? 0) || 0,
        hintUsed: row['hint_used'] === true,
        solvedAt: canonicalTime(typeof row['solved_at'] === 'string' ? row['solved_at'] : null),
      };
      const mine = merged[slug];
      /* ⚠️ Even with no local row the cloud value is canonicalised — otherwise
         a device that only RECEIVES would store the Postgres format and the
         next merge would see two formats again. */
      merged[slug] = mine
        ? mergeExercise(mine, cloud)
        : { ...cloud, solvedAt: canonicalTime(cloud.solvedAt) };
    }

    /* What this DEVICE contributed — the number the reader is shown. It is the
       local rows the cloud did not already have, because "recovered" means
       "would have been lost", not "now exists". */
    const cloudSlugs = new Set(cloudRows.map((r) => String(r['exercise_slug'])));
    for (const slug of Object.keys(local.exercises)) {
      if (!cloudSlugs.has(slug)) recovered.add(slug);
    }

    /* ── Games ──
       ⚠️ ROWS ARE THE TRUTH; THE COUNTERS ARE REBUILT FROM THEM. New rows come
       ONLY from guest play (see `Progress.guest`). Signed-in games already
       have their own rows, or are still in the queue and counted from there. */
    const cloudIds = new Set(cloudGames.map((g) => String(g['id'])));
    const newGames = guestEntries(local, firstImportHere).filter((g) => !cloudIds.has(g.id));
    const queuedGames = readSync()
      .queue.filter(
        (q): q is Extract<QueueEntry, { t: 'game' }> =>
          q.t === 'game' && ((q.c ?? null) === null || q.c === child.id),
      )
      .filter((q) => !cloudIds.has(q.id))
      .map((q) => ({ id: q.id, level: q.level, outcome: q.o }));

    /* ── Push FIRST, apply after ──
       ⚠️ The guest games are cleared from the device only once they are in the
       cloud. A failure here leaves the device exactly as it was. */
    const rows = Object.entries(merged).map(([slug, p]) => ({
      child_id: child.id,
      exercise_slug: slug,
      kind: kindOf(slug),
      solved: p.solved,
      attempts: p.attempts,
      hint_used: p.hintUsed,
      solved_at: p.solvedAt,
      updated_at: new Date().toISOString(),
    }));
    if (rows.length > 0) {
      const { error } = await supabase
        .from('exercise_progress')
        .upsert(rows, { onConflict: 'child_id,exercise_slug' });
      if (error) return EMPTY_REPORT;
    }
    if (newGames.length > 0) {
      const { error } = await supabase.from('game_results').upsert(
        newGames.map((g) => ({ child_id: child.id, id: g.id, level: g.level, outcome: g.outcome })),
        { onConflict: 'child_id,id', ignoreDuplicates: true },
      );
      if (error) return EMPTY_REPORT;
    }

    const games: Record<string, { wins: number; draws: number; losses: number }> = {};
    const all = [
      ...cloudGames.map((g) => ({
        level: String(g['level']),
        outcome: String(g['outcome']) as GameOutcome,
      })),
      ...newGames,
      ...queuedGames,
    ];
    for (const g of all) {
      const bucket = (games[g.level] ??= { wins: 0, draws: 0, losses: 0 });
      if (g.outcome === 'win') bucket.wins += 1;
      else if (g.outcome === 'draw') bucket.draws += 1;
      else bucket.losses += 1;
    }

    /* ⚠️ AWARDS ARE REPLACED, NOT MERGED — the server is the only author, so
       its list IS the list. See `mirrorAwards()`. */
    const mirrored = (cloudAwardsRes.data ?? []).map((a) => ({
      points: Number(a['points']),
      reason: String(a['reason'] ?? ''),
      awardedAt: canonicalTime(typeof a['awarded_at'] === 'string' ? a['awarded_at'] : null),
    }));

    access.write({
      ...local,
      exercises: merged,
      games,
      awards: mirrored,
      owner: child.id,
      guest: { batch: '', games: {} },
    });

    /* ⚠️ THE BOOKMARK KEYS ON THE CHILD. */
    const after = readSync();
    const already = after.imported.includes(child.id);
    if (!already) writeSync({ ...after, imported: [...after.imported, child.id] });
    setState('synced');

    let lessons = 0;
    let exercises = 0;
    const seenLessons = new Set<string>();
    for (const slug of recovered) {
      if (kindOf(slug) === 'lesson') {
        /* `lesson:<course>:<lesson>:<index>` — count the LESSON, not its
           boards, or a three-board lesson reads as three lessons. */
        const lesson = slug.split(':').slice(0, 3).join(':');
        if (!seenLessons.has(lesson)) {
          seenLessons.add(lesson);
          lessons += 1;
        }
      } else exercises += 1;
    }

    return { exercises, lessons, games: newGames.length, ran: !already, ok: true };
  } catch {
    /* A failed import must never look like a successful empty one. Nothing is
       written, nothing is marked, and the next sign-in tries again. */
    return EMPTY_REPORT;
  }
}

function emptyStore(): Progress {
  return { exercises: {}, games: {}, announced: [], awards: [], log: [], owner: null, guest: { batch: '', games: {} } };
}

/** Two stores of the SAME learner — the exercise rules, games and logs summed. */
function mergeStores(a: Progress, b: Progress): Progress {
  const exercises: Record<string, ExerciseProgress> = { ...a.exercises };
  for (const [slug, p] of Object.entries(b.exercises)) {
    exercises[slug] = exercises[slug] ? mergeExercise(exercises[slug]!, p) : p;
  }
  const guestGames: Record<string, GameRecord> = { ...(a.guest?.games ?? {}) };
  for (const [level, r] of Object.entries(b.guest?.games ?? {})) {
    const x = guestGames[level] ?? { wins: 0, draws: 0, losses: 0 };
    guestGames[level] = { wins: x.wins + r.wins, draws: x.draws + r.draws, losses: x.losses + r.losses };
  }
  return {
    ...a,
    exercises,
    announced: [...new Set([...a.announced, ...b.announced])],
    log: [...a.log, ...b.log].slice(0, 50),
    guest: { batch: a.guest?.batch || b.guest?.batch || '', games: guestGames },
  };
}

/**
 * ⚠️ TIMESTAMPS ARE COMPARED AS INSTANTS AND STORED IN ONE FORMAT.
 *
 * Postgres returns `timestamptz` as `2026-01-01T10:00:00+00:00`; JavaScript
 * writes `2026-01-01T10:00:00.000Z`. Same instant, different STRING — and
 * comparing them lexicographically is not merely untidy, it is WRONG: `+`
 * (0x2B) sorts before `.` (0x2E), so a cloud value would always win an
 * "earliest" test whatever date it actually held. A student's first-solved
 * date would drift to whatever the cloud last returned.
 *
 * Found by the idempotency test, which is exactly what that test is for: the
 * round trip changed the stored string, so a second run was not a no-op.
 */
function canonicalTime(value: string | null): string | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

function earliest(a: string | null, b: string | null): string | null {
  const x = canonicalTime(a);
  const y = canonicalTime(b);
  if (!x) return y;
  if (!y) return x;
  return Date.parse(x) <= Date.parse(y) ? x : y;
}

function mergeExercise(a: ExerciseProgress, b: ExerciseProgress): ExerciseProgress {
  return {
    solved: a.solved || b.solved,
    attempts: Math.max(a.attempts, b.attempts),
    hintUsed: a.hintUsed || b.hintUsed,
    solvedAt: earliest(a.solvedAt, b.solvedAt),
  };
}

/**
 * Counters as individual games with stable ids — GUEST counters only.
 *
 * ⚠️ COUNTERS CANNOT BE MERGED, AND THIS IS THE COMPROMISE. Two counters are
 * genuinely ambiguous: a guest with 3 wins and a cloud with 2 might mean 5
 * games or 3, and neither `sum` nor `max` is right in both cases.
 *
 * So guest counters become DETERMINISTIC ids — `guest:<batch>:<level>:<outcome>:<n>`,
 * or `legacy:…` for a store from before the batch existed — which makes the
 * union idempotent: importing the same batch twice adds nothing.
 *
 * ⚠️⚠️ ONLY GUEST COUNTERS, NEVER THE WHOLE `games` RECORD. Until v0.34.0 this
 * converted every counter at every import, and a signed-in game — which already
 * has a row under its own random id — came back as a `legacy:` duplicate on
 * each `/compte/` visit, without end. See `Progress.guest`.
 *
 * ⚠️ That direction is chosen deliberately. Under-counting games costs a
 * student at most a few points, and wins are capped per level anyway;
 * over-counting would INFLATE a total, which is the failure mode the whole
 * derived-not-banked rule exists to prevent. Games recorded from now on carry a
 * random id and union exactly.
 */
function entriesFrom(
  counters: Readonly<Record<string, GameRecord>>,
  prefix: string,
): readonly { id: string; level: string; outcome: GameOutcome }[] {
  const out: { id: string; level: string; outcome: GameOutcome }[] = [];
  for (const [level, record] of Object.entries(counters)) {
    const counts: readonly [GameOutcome, number][] = [
      ['win', record.wins],
      ['draw', record.draws],
      ['loss', record.losses],
    ];
    for (const [outcome, n] of counts) {
      for (let i = 0; i < n; i++) out.push({ id: `${prefix}:${level}:${outcome}:${i}`, level, outcome });
    }
  }
  return out;
}

/* ── Wake-ups ────────────────────────────────────────────────────────────── */

let listening = false;

/**
 * Retry on reconnect and when the tab comes back.
 *
 * ⚠️ NO POLLING AND NO SPINNER. The reader is never waiting on this: the board
 * they are looking at is driven entirely by `localStorage`. A timer would burn
 * a phone battery to hurry something nobody is watching.
 */
export function startSync(): void {
  if (typeof window === 'undefined' || listening) return;
  listening = true;
  window.addEventListener('online', () => void flush());
  /* A different child chosen on "Qui joue ?" adopts its own store at once —
     the flush checks the owner before it pushes anything. */
  window.addEventListener(CHILD_EVENT, () => void flush());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void flush();
  });
  if (hasAuthFlag()) void flush();
}
