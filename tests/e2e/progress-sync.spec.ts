import { test, expect, type Page } from '@playwright/test';
import { createConfirmedUser, deleteUser, e2eEmail, adminClient } from './helpers/supabase-admin';
import { AUTH_ENABLED, AUTH_OFF_REASON } from './helpers/auth-mode';
import { atSignedOutLanding, followMagicLink, reachAccountPage } from './helpers/auth';

/**
 * v2-S3 — progress sync, the first-sign-in merge and the offline queue.
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ THE MERGE IS THE PART THAT CANNOT BE GOT WRONG. It runs ONCE, on a real
 * student's real work, and there is no undo. So it is tested with CONFLICTING
 * state seeded on BOTH sides — not just empty-into-full, which is the case that
 * passes even when the rules are backwards.
 *
 * Everything here needs a live TEST Supabase project and `PUBLIC_AUTH_ENABLED`.
 * When either is missing the tests SKIP VISIBLY, naming the reason: a suite
 * that appears to cover the merge and does not is worse than one that admits
 * it.
 * ═════════════════════════════════════════════════════════════════════════
 */

const PROGRESS_KEY = 'mcc:progress:v1';
const SYNC_KEY = 'mcc:sync:v1';
const AUTH_FLAG = 'mcc:auth:v1';

test.describe('v2-S3 — progress sync', () => {
  test.skip(!AUTH_ENABLED, AUTH_OFF_REASON);

  const created: string[] = [];
  test.afterAll(async () => {
    for (const id of created) await deleteUser(id);
  });

  /** Seed the local store before any page script runs. */
  async function seedLocal(page: Page, progress: unknown) {
    await page.addInitScript(
      ([key, flag, value]) => {
        try {
          window.localStorage.setItem(key as string, value as string);
          window.localStorage.setItem(flag as string, '1');
        } catch {
          /* nothing to do */
        }
      },
      [PROGRESS_KEY, AUTH_FLAG, JSON.stringify(progress)],
    );
  }

  const readLocal = (page: Page) =>
    page.evaluate((k) => JSON.parse(window.localStorage.getItem(k) ?? '{}'), PROGRESS_KEY);

  async function signIn(page: Page, email: string) {
    await followMagicLink(page, email);
    await reachAccountPage(page);
  }

  const solved = (at: string) => ({ solved: true, attempts: 0, hintUsed: false, solvedAt: at });

  /* ═══ Merge case 1 — empty cloud, full device ═════════════════════════ */

  /**
   * ⚠️ SINCE 0005 THE ROWS BELONG TO A CHILD, NOT TO THE ACCOUNT.
   *
   * A fresh account holds none until the client's `resolveChild()` mints one on
   * first sync — which is exactly the path under test, so a spec that SEEDS the
   * cloud has to create the child first, and one that READS it has to wait for
   * the client to have created it. `childOf` does both: it returns the existing
   * child, or makes the one the client would have made.
   *
   * It is deliberately not a fixture. Making it eager would create the child
   * before sign-in in every test, and the "a new account gets one" behaviour
   * would then never be exercised by anything.
   */
  async function childOf(accountId: string, create = true): Promise<string> {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const { data } = await adminClient()
        .from('child_profiles')
        .select('id')
        .eq('account_id', accountId);
      if (data?.[0]) return String(data[0]['id']);
      if (create) {
        const { data: made } = await adminClient()
          .from('child_profiles')
          .insert([{ account_id: accountId, display_name: 'Élève' }])
          .select('id');
        if (made?.[0]) return String(made[0]['id']);
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error(`no child profile ever appeared for ${accountId}`);
  }

  test('empty → full: a guest month is carried up, and reported', async ({ page }) => {
    const email = e2eEmail('merge-empty');
    const user = await createConfirmedUser({ email, displayName: 'Sara' });
    created.push(user.id);

    await seedLocal(page, {
      exercises: {
        'mat-du-couloir': solved('2026-01-01T10:00:00.000Z'),
        'tutorial:la-tour': solved('2026-01-02T10:00:00.000Z'),
        'lesson:bien-ouvrir-une-partie:occuper-le-centre:0': solved('2026-01-03T10:00:00.000Z'),
        'lesson:bien-ouvrir-une-partie:occuper-le-centre:1': solved('2026-01-03T10:05:00.000Z'),
      },
      games: { avance: { wins: 2, draws: 0, losses: 1 } },
      announced: [],
    });
    await signIn(page, email);

    /* The account page runs the import itself; wait for it to settle. */
    await expect(page.getByTestId('sync-import')).toBeVisible({ timeout: 30_000 });

    const { data: rows } = await adminClient()
      .from('exercise_progress')
      .select('exercise_slug, kind, solved')
      .eq('child_id', await childOf(user.id, false));
    expect(rows?.length, 'all four boards reached the cloud').toBe(4);
    expect(new Set(rows?.map((r) => r['kind']))).toEqual(new Set(['exercise', 'tutorial', 'lesson']));

    const { data: games } = await adminClient()
      .from('game_results')
      .select('id, outcome')
      .eq('child_id', await childOf(user.id, false));
    expect(games?.length, 'three games (2 wins + 1 loss) became three rows').toBe(3);

    /* ⚠️ The reader is TOLD. Silent success is indistinguishable from silent
       loss, which is the whole reason this message exists. */
    await expect(page.getByTestId('sync-import')).toContainText(/\d/);
  });

  /* ═══ Merge case 2 — full cloud, empty device ═════════════════════════ */

  test('full → empty: a new device receives everything', async ({ page }) => {
    const email = e2eEmail('merge-newdevice');
    const user = await createConfirmedUser({ email, displayName: 'Omar' });
    created.push(user.id);
    const childId = await childOf(user.id);

    await adminClient()
      .from('exercise_progress')
      .insert([
        { child_id: childId, exercise_slug: 'mat-du-couloir', kind: 'exercise', solved: true, attempts: 4, hint_used: true, solved_at: '2025-12-01T09:00:00.000Z' },
        { child_id: childId, exercise_slug: 'tutorial:le-fou', kind: 'tutorial', solved: true, attempts: 1, hint_used: false, solved_at: '2025-12-02T09:00:00.000Z' },
      ]);

    await seedLocal(page, { exercises: {}, games: {}, announced: [] });
    await signIn(page, email);
    await expect(page.getByTestId('sync-import')).toBeVisible({ timeout: 30_000 });

    const local = await readLocal(page);
    expect(Object.keys(local.exercises ?? {}).sort()).toEqual([
      'mat-du-couloir',
      'tutorial:le-fou',
    ]);
    expect(local.exercises['mat-du-couloir'].attempts).toBe(4);
    expect(local.exercises['mat-du-couloir'].hintUsed).toBe(true);
  });

  /* ═══ Merge case 3 — CONFLICT on the same exercise ════════════════════ */

  /**
   * ⚠️ THE CASE THAT CATCHES A BACKWARDS RULE. Both sides know the same
   * exercise and disagree about every field. Empty-into-full passes even when
   * `solvedAt` takes the latest and `attempts` takes the minimum; this does not.
   */
  test('conflict: solved wins, attempts max, hint OR, solvedAt EARLIEST', async ({ page }) => {
    const email = e2eEmail('merge-conflict');
    const user = await createConfirmedUser({ email, displayName: 'Yasmine' });
    created.push(user.id);

    const childId = await childOf(user.id);

    /* Cloud: solved LATER, fewer attempts, hint not used. */
    await adminClient().from('exercise_progress').insert([
      {
        child_id: childId,
        exercise_slug: 'mat-du-couloir',
        kind: 'exercise',
        solved: true,
        attempts: 2,
        hint_used: false,
        solved_at: '2026-03-01T00:00:00.000Z',
      },
      /* Cloud has it UNSOLVED; the device solved it. */
      {
        child_id: childId,
        exercise_slug: 'tutorial:la-dame',
        kind: 'tutorial',
        solved: false,
        attempts: 9,
        hint_used: true,
        solved_at: null,
      },
    ]);

    /* Device: solved EARLIER, more attempts, hint used. */
    await seedLocal(page, {
      exercises: {
        'mat-du-couloir': {
          solved: true,
          attempts: 7,
          hintUsed: true,
          solvedAt: '2026-01-15T00:00:00.000Z',
        },
        'tutorial:la-dame': {
          solved: true,
          attempts: 1,
          hintUsed: false,
          solvedAt: '2026-02-01T00:00:00.000Z',
        },
      },
      games: {},
      announced: [],
    });
    await signIn(page, email);
    await expect(page.getByTestId('sync-import')).toBeVisible({ timeout: 30_000 });

    const local = await readLocal(page);
    const a = local.exercises['mat-du-couloir'];
    expect(a.solved, 'solved anywhere is solved').toBe(true);
    expect(a.attempts, 'attempts takes the MAX').toBe(7);
    expect(a.hintUsed, 'hintUsed is an OR').toBe(true);
    expect(a.solvedAt, 'solvedAt takes the EARLIEST').toBe('2026-01-15T00:00:00.000Z');

    const b = local.exercises['tutorial:la-dame'];
    expect(b.solved, 'solved on the device wins over unsolved in the cloud').toBe(true);
    expect(b.attempts).toBe(9);
    expect(b.hintUsed).toBe(true);
    expect(b.solvedAt).toBe('2026-02-01T00:00:00.000Z');

    /* And the cloud now agrees with the union. */
    const { data: rows } = await adminClient()
      .from('exercise_progress')
      .select('exercise_slug, solved, attempts, hint_used, solved_at')
      .eq('child_id', await childOf(user.id, false))
      .eq('exercise_slug', 'mat-du-couloir');
    expect(rows?.[0]?.['attempts']).toBe(7);
    expect(rows?.[0]?.['solved_at']).toBe('2026-01-15T00:00:00+00:00');
  });

  /* ═══ Merge case 4 — idempotency ══════════════════════════════════════ */

  test('running the merge twice changes nothing', async ({ page }) => {
    const email = e2eEmail('merge-twice');
    const user = await createConfirmedUser({ email, displayName: 'Nadia' });
    created.push(user.id);

    await seedLocal(page, {
      exercises: { 'mat-du-couloir': solved('2026-01-01T10:00:00.000Z') },
      games: { debutant: { wins: 1, draws: 0, losses: 2 } },
      announced: [],
    });
    await signIn(page, email);
    await expect(page.getByTestId('sync-import')).toBeVisible({ timeout: 30_000 });

    const first = await readLocal(page);
    const { data: g1 } = await adminClient().from('game_results').select('id').eq('child_id', await childOf(user.id, false));

    /* Run it again — a reload re-enters the account page and re-imports. */
    await page.reload();
    await page.waitForLoadState('load');
    await page.waitForTimeout(3000);

    const second = await readLocal(page);
    const { data: g2 } = await adminClient().from('game_results').select('id').eq('child_id', await childOf(user.id, false));

    expect(second, 'the local store is byte-identical after a second run').toEqual(first);
    expect(g2?.length, 'no duplicate games — the union is by id').toBe(g1?.length);
    expect(g2?.length).toBe(3);
  });

  /* ═══ The offline queue ═══════════════════════════════════════════════ */

  /**
   * ⚠️ THE CLASSROOM CASE. A student works a whole session on bad wifi and
   * reconnects later; everything must arrive. This is the reason the PWA
   * exists, and the reason the queue survives a reload.
   */
  test('a whole session offline survives a reload and arrives on reconnect', async ({ page, context }) => {
    const email = e2eEmail('offline');
    const user = await createConfirmedUser({ email, displayName: 'Karim' });
    created.push(user.id);

    await seedLocal(page, { exercises: {}, games: {}, announced: [] });
    await signIn(page, email);
    await expect(page.getByTestId('sync-import')).toBeVisible({ timeout: 30_000 });

    /* ⚠️ LOAD THE PAGE FIRST, THEN GO OFFLINE. Navigating while offline fails
       with ERR_INTERNET_DISCONNECTED and tests nothing about the queue — the
       student in the classroom already has the page open. */
    await page.goto('/exercices/mat-du-couloir/');
    await page.locator('cg-board').waitFor({ timeout: 20_000 });
    await context.setOffline(true);

    await page.evaluate(
      ([syncKey]) => {
        /* The built site has no module URL to import, so the queue is written
           in exactly the shape `queueExercise` produces. The SHAPE is the
           contract under test here; the write path itself is covered by the
           merge tests, which go through `progress.ts` end to end. */
        const rec = JSON.parse(
          window.localStorage.getItem(syncKey as string) ?? '{"queue":[],"imported":[]}',
        );
        for (const slug of ['offline-a', 'offline-b', 'tutorial:offline-c']) {
          rec.queue.push({
            t: 'exercise',
            slug,
            p: { solved: true, attempts: 1, hintUsed: false, solvedAt: '2026-04-01T00:00:00.000Z' },
          });
        }
        window.localStorage.setItem(syncKey as string, JSON.stringify(rec));
      },
      [SYNC_KEY],
    );

    const queuedOffline = await page.evaluate(
      (k) => JSON.parse(window.localStorage.getItem(k) ?? '{}').queue?.length ?? 0,
      SYNC_KEY,
    );
    expect(queuedOffline, 'the session was queued while offline').toBe(3);

    /**
     * ⚠️ RELOAD WHILE STILL OFFLINE — a phone that sleeps, a tab the OS
     * discards. The navigation itself fails and tears down the context, which
     * is exactly what a student's device does; what matters is that nothing was
     * being held in memory.
     *
     * Survival is then proved by ARRIVAL rather than by reading the queue back:
     * after the reload the only copy of that session is in `localStorage`, so
     * if the rows reach the cloud after reconnecting, the queue survived. That
     * is also the assertion that matters to the student.
     */
    await page.reload().catch(() => {});
    await context.setOffline(false);
    await page.goto('/progres/');
    await expect
      .poll(
        async () => {
          const { data } = await adminClient()
            .from('exercise_progress')
            .select('exercise_slug')
            .eq('child_id', await childOf(user.id, false));
          return data?.length ?? 0;
        },
        { timeout: 30_000, message: 'the offline session never arrived after reconnect' },
      )
      .toBe(3);

    const empty = await page.evaluate(
      (k) => JSON.parse(window.localStorage.getItem(k) ?? '{}').queue?.length ?? 0,
      SYNC_KEY,
    );
    expect(empty, 'the queue drained once it had been pushed').toBe(0);
  });

  /**
   * Seed the store ONCE, on the first document of the test only.
   *
   * ⚠️ `seedLocal` re-seeds on EVERY navigation (it is an init script), which
   * is right for a merge read once and wrong for anything asserted across a
   * reload or a second visit — the second import would run against the seed
   * again rather than against what the first one wrote. A sessionStorage mark
   * survives navigations within the tab and stops the second write.
   */
  async function seedOnce(page: Page, entries: Record<string, unknown>) {
    await page.addInitScript((pairs) => {
      try {
        if (window.sessionStorage.getItem('e2e:seeded')) return;
        window.sessionStorage.setItem('e2e:seeded', '1');
        for (const [key, value] of Object.entries(pairs as Record<string, unknown>)) {
          window.localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
        }
      } catch {
        /* nothing to do */
      }
    }, entries);
  }

  const gameRows = async (childId: string) => {
    const { data } = await adminClient().from('game_results').select('id, level, outcome').eq('child_id', childId);
    return data ?? [];
  };
  const progressRows = async (childId: string) => {
    const { data } = await adminClient().from('exercise_progress').select('exercise_slug').eq('child_id', childId);
    return (data ?? []).map((r) => String(r['exercise_slug'])).sort();
  };

  /** Re-enter /compte/ and wait for its import to have run again. */
  async function reimport(page: Page) {
    await page.goto('/compte/');
    await expect(page.getByTestId('sync-import')).not.toBeEmpty({ timeout: 30_000 });
  }

  /* ═══ The audit, bug 2 — games already in the cloud ═══════════════════ */

  /**
   * ⚠️ A GAME PLAYED SIGNED IN ALREADY HAS ITS ROW, AND THE IMPORT MUST NOT
   * MAKE A SECOND ONE. Until v0.34.0 every import turned the device's game
   * counters wholesale into `legacy:` ids, so a signed-in win came back as a
   * duplicate on each `/compte/` visit, without end — one win at Avancé read
   * 80 points after the first visit. The idempotency test above never saw it
   * because its seed had no game that already had a row.
   *
   * The device state is exactly what `recordGame()` writes for a signed-in
   * game: the counter moves, the guest record does not.
   */
  test('a game played signed in is never re-created by the import', async ({ page }) => {
    const email = e2eEmail('phantom-games');
    const user = await createConfirmedUser({ email, displayName: 'Ilyas' });
    created.push(user.id);
    const childId = await childOf(user.id);

    await adminClient().from('game_results').insert([
      { child_id: childId, id: 'e2e-signed-in-1', level: 'avance', outcome: 'win' },
    ]);
    await seedOnce(page, {
      [AUTH_FLAG]: '1',
      [PROGRESS_KEY]: {
        exercises: {},
        games: { avance: { wins: 1, draws: 0, losses: 0 } },
        guest: { batch: '', games: {} },
        owner: null,
        announced: [],
        log: [],
      },
    });
    await signIn(page, email);
    await expect(page.getByTestId('sync-import')).not.toBeEmpty({ timeout: 30_000 });

    expect((await gameRows(childId)).length, 'the import duplicated a game the cloud already had').toBe(1);
    expect((await readLocal(page)).games.avance.wins).toBe(1);

    /* A second signed-in game, then two more visits: still one row per game. */
    await adminClient().from('game_results').insert([
      { child_id: childId, id: 'e2e-signed-in-2', level: 'avance', outcome: 'loss' },
    ]);
    await page.evaluate((key) => {
      const s = JSON.parse(window.localStorage.getItem(key) ?? '{}');
      s.games.avance.losses = (s.games.avance.losses ?? 0) + 1;
      window.localStorage.setItem(key, JSON.stringify(s));
    }, PROGRESS_KEY);
    await reimport(page);
    await reimport(page);

    expect((await gameRows(childId)).length, 'each /compte/ visit added phantom rows').toBe(2);
    const local = await readLocal(page);
    expect(local.games.avance, 'the counters drifted from the rows').toEqual({ wins: 1, draws: 0, losses: 1 });
  });

  /** And a GUEST game is carried up exactly once, however often /compte/ is opened. */
  test('a guest game is carried up once, and only once', async ({ page }) => {
    const email = e2eEmail('guest-games');
    const user = await createConfirmedUser({ email, displayName: 'Rim' });
    created.push(user.id);

    await seedOnce(page, {
      [AUTH_FLAG]: '1',
      [PROGRESS_KEY]: {
        exercises: {},
        games: { intermediaire: { wins: 1, draws: 1, losses: 0 } },
        guest: { batch: 'e2ebatch', games: { intermediaire: { wins: 1, draws: 1, losses: 0 } } },
        owner: null,
        announced: [],
        log: [],
      },
    });
    await signIn(page, email);
    await expect(page.getByTestId('sync-import')).not.toBeEmpty({ timeout: 30_000 });
    const childId = await childOf(user.id, false);
    await reimport(page);

    expect((await gameRows(childId)).length).toBe(2);
    const local = await readLocal(page);
    expect(local.games.intermediaire).toEqual({ wins: 1, draws: 1, losses: 0 });
    expect(local.guest.games, 'the guest games were not cleared once uploaded').toEqual({});
  });

  /* ═══ The audit, bug 1 — one device, several learners ════════════════════ */

  /**
   * ⚠️ A SIBLING NEVER INHERITS THE OTHER'S WORK. The store on a family tablet
   * belongs to whoever played last; until v0.34.0 the import merged it into
   * whoever was chosen next, in the cloud too. Now it is HELD for its owner,
   * the chosen child's own copy is loaded, and the held store comes back —
   * with work the cloud never saw — when its owner is chosen again.
   */
  test('choosing a sibling holds the other one\'s work and never merges it', async ({ page }) => {
    const email = e2eEmail('siblings');
    const user = await createConfirmedUser({ email, displayName: 'Parent' });
    created.push(user.id);
    const { data: kids } = await adminClient()
      .from('child_profiles')
      .insert([
        { account_id: user.id, display_name: 'Aya' },
        { account_id: user.id, display_name: 'Badr' },
      ])
      .select('id, display_name');
    const aya = String(kids!.find((k) => k['display_name'] === 'Aya')!['id']);
    const badr = String(kids!.find((k) => k['display_name'] === 'Badr')!['id']);

    await adminClient().from('exercise_progress').insert([
      { child_id: aya, exercise_slug: 'mat-du-couloir', kind: 'exercise', solved: true, attempts: 0, hint_used: false, solved_at: '2026-01-01T00:00:00Z' },
    ]);

    /* The tablet holds Aya's store — including a step the cloud never got —
       and this device now has Badr chosen. */
    await seedOnce(page, {
      [AUTH_FLAG]: '1',
      'mcc:child:v1': { chosen: { [user.id]: { id: badr, name: 'Badr', isSelf: false } } },
      [PROGRESS_KEY]: {
        exercises: {
          'mat-du-couloir': solved('2026-01-01T00:00:00.000Z'),
          'tutorial:la-tour': solved('2026-01-02T00:00:00.000Z'),
        },
        games: {},
        guest: { batch: '', games: {} },
        owner: aya,
        announced: [],
        log: [],
      },
    });
    await signIn(page, email);
    await expect(page.getByTestId('sync-import')).not.toBeEmpty({ timeout: 30_000 });

    expect(await progressRows(badr), 'Aya\'s work reached Badr in the cloud').toEqual([]);
    const local = await readLocal(page);
    expect(local.owner).toBe(badr);
    expect(Object.keys(local.exercises), 'Aya\'s work is on Badr\'s screen').toEqual([]);
    const held = await page.evaluate(() => Object.keys(JSON.parse(window.localStorage.getItem('mcc:progress-held:v1') ?? '{}')));
    expect(held, 'Aya\'s store was not held for her').toContain(aya);

    /* Back to Aya on "Qui joue ?": her held work returns, and reaches HER rows. */
    await page.locator(`.child-choice[data-child-id="${aya}"]`).click();
    await expect
      .poll(async () => (await readLocal(page)).owner, { timeout: 20_000 })
      .toBe(aya);
    await expect
      .poll(async () => progressRows(aya), { timeout: 20_000 })
      .toEqual(['mat-du-couloir', 'tutorial:la-tour']);
    expect(await progressRows(badr)).toEqual([]);
  });

  /* ═══ Signing out — the device goes back to a guest, once the work is safe ═══ */

  /**
   * ⚠️ REWRITTEN IN v0.34.0 — the rule moved (Seàn, 2026-12-07). This test
   * used to assert that signing out KEPT the local progress, and that is
   * exactly what let the next student on a club tablet inherit it. Sign-out
   * now hands back an EMPTY guest store — but only once the upload is
   * confirmed. The work is in the cloud before the device forgets it.
   */
  test('signing out empties the device once the work is confirmed in the cloud', async ({ page }) => {
    const email = e2eEmail('signout');
    const user = await createConfirmedUser({ email, displayName: 'Leïla' });
    created.push(user.id);

    await seedOnce(page, {
      [AUTH_FLAG]: '1',
      [PROGRESS_KEY]: { exercises: { 'mat-du-couloir': solved('2026-01-01T10:00:00.000Z') }, games: {}, announced: [] },
    });
    await signIn(page, email);
    await expect(page.getByTestId('sync-import')).not.toBeEmpty({ timeout: 30_000 });

    await page.getByTestId('account-signout').click();
    await page.waitForURL(atSignedOutLanding, { timeout: 20_000 });
    /* Settle the sign-out's own full-document navigation first — see the
       WebKit/Firefox note in git history for this test. */
    await page.waitForLoadState('load');

    expect(await progressRows(await childOf(user.id, false)), 'the work never reached the cloud').toEqual([
      'mat-du-couloir',
    ]);
    const local = await readLocal(page);
    expect(Object.keys(local.exercises ?? {}), 'the device kept the last student\'s work').toEqual([]);
    expect(local.owner ?? null).toBeNull();

    await page.goto('/progres/');
    await expect(page.locator('[data-score-points]').first()).toHaveText('0');
  });

  /**
   * ⚠️ AND WHEN THE UPLOAD CANNOT BE CONFIRMED, NOTHING IS LOST AND NOTHING
   * LEAKS. The store is kept, tagged with its owner; the next account to sign
   * in on the device does not receive one record of it.
   */
  test('a sign-out that cannot upload keeps the store, and the next account never gets it', async ({ page }) => {
    const first = await createConfirmedUser({ email: e2eEmail('signout-offline-a'), displayName: 'Hamza' });
    const second = await createConfirmedUser({ email: e2eEmail('signout-offline-b'), displayName: 'Salma' });
    created.push(first.id, second.id);

    await seedOnce(page, {
      [AUTH_FLAG]: '1',
      [PROGRESS_KEY]: { exercises: { 'mat-du-couloir': solved('2026-01-01T10:00:00.000Z') }, games: {}, announced: [] },
    });
    await signIn(page, first.email);
    await expect(page.getByTestId('sync-import')).not.toBeEmpty({ timeout: 30_000 });
    const firstChild = await childOf(first.id, false);

    /* Work the cloud has not seen, then the database becomes unreachable. */
    await page.evaluate((key) => {
      const s = JSON.parse(window.localStorage.getItem(key) ?? '{}');
      s.exercises['tutorial:la-dame'] = { solved: true, attempts: 0, hintUsed: false, solvedAt: '2026-01-03T00:00:00.000Z' };
      window.localStorage.setItem(key, JSON.stringify(s));
    }, PROGRESS_KEY);
    await page.route('**/rest/v1/**', (route) => route.abort());
    await page.getByTestId('account-signout').click();
    await page.waitForURL(atSignedOutLanding, { timeout: 30_000 });
    await page.waitForLoadState('load');
    await page.unroute('**/rest/v1/**');

    const kept = await readLocal(page);
    expect(Object.keys(kept.exercises).sort(), 'unconfirmed work was thrown away').toEqual([
      'mat-du-couloir',
      'tutorial:la-dame',
    ]);
    expect(kept.owner, 'the kept store lost its owner tag').toBe(firstChild);

    /* Somebody else signs in on the same device. */
    await signIn(page, second.email);
    await expect(page.getByTestId('sync-import')).not.toBeEmpty({ timeout: 30_000 });
    const secondChild = await childOf(second.id, false);

    expect(await progressRows(secondChild), 'the last student\'s work leaked into the next account').toEqual([]);
    const local = await readLocal(page);
    expect(local.owner).toBe(secondChild);
    expect(Object.keys(local.exercises)).toEqual([]);
  });

  /* ═══ The jetons on /progres/ are refreshed there (v0.34.0) ═══════════ */

  /**
   * ⚠️ THE AWARD LANDS AFTER THE STUDENT'S LAST /compte/ VISIT, which is the
   * whole point: before v0.34.0 the mirror moved only on the account page's
   * full merge, so this read 0 — and the block stayed hidden — until the
   * student happened to open /compte/ again. Watched to fail on that code.
   */
  test('jetons given in class show on /progres/ without a visit to /compte/', async ({ page }) => {
    const email = e2eEmail('jetons-refresh');
    const user = await createConfirmedUser({ email, displayName: 'Nour' });
    created.push(user.id);
    await signIn(page, email);
    /* The merge on /compte/ has FINISHED — this is the "last visit". (Leaving
       before it finishes is a different path, covered by tests/sync/ →
       'awards-refresh-unadopted'.) */
    await expect(page.getByTestId('sync-import')).not.toBeEmpty({ timeout: 30_000 });
    const child = await childOf(user.id, false);

    const { error } = await adminClient()
      .from('point_awards')
      .insert([{ child_id: child, points: 7, reason: 'Belle partie en séance' }]);
    expect(error, error?.message).toBeNull();

    await page.goto('/progres/');
    const block = page.getByTestId('progress-teacher');
    await expect(block).toBeVisible();
    await expect(block.locator('[data-score-jetons]')).toHaveText('7');
    await expect(block.locator('[data-award-list]')).toContainText('Belle partie en séance');
  });

  /* ═══ v0.35.0 — the game history is the child's rows ══════════════════════ */

  /**
   * ⚠️ THE LIST AND THE COUNTERS ARE THE SAME ROWS OF THE SAME CHILD. The
   * device log said one game while the cloud held three: the list now shows
   * the three, the counters are rebuilt from those three, a loss looks exactly
   * like a win (Critical Feature 35), the counter-derived row sits under its
   * own "Sans date" heading — and choosing Badr switches all of it.
   */
  test('/progres/ lists the chosen child\'s game rows, counted alike, and switches with "Qui joue ?"', async ({ page }) => {
    const email = e2eEmail('game-history');
    const user = await createConfirmedUser({ email, displayName: 'Parent' });
    created.push(user.id);
    const { data: kids } = await adminClient()
      .from('child_profiles')
      .insert([
        { account_id: user.id, display_name: 'Aya' },
        { account_id: user.id, display_name: 'Badr' },
      ])
      .select('id, display_name');
    const aya = String(kids!.find((k) => k['display_name'] === 'Aya')!['id']);
    const badr = String(kids!.find((k) => k['display_name'] === 'Badr')!['id']);

    const { error } = await adminClient().from('game_results').insert([
      { child_id: aya, id: 'hist-win', level: 'debutant', outcome: 'win', played_at: '2026-11-03T17:00:00Z' },
      { child_id: aya, id: 'hist-loss', level: 'intermediaire', outcome: 'loss', played_at: '2026-11-10T17:00:00Z' },
      { child_id: aya, id: 'legacy:avance:draw:0', level: 'avance', outcome: 'draw', played_at: '2026-12-01T09:00:00Z' },
      { child_id: badr, id: 'hist-badr', level: 'avance', outcome: 'draw', played_at: '2026-11-20T17:00:00Z' },
    ]);
    expect(error, error?.message).toBeNull();

    /* The device knows ONE of Aya's games — the old list's whole world. */
    await seedOnce(page, {
      [AUTH_FLAG]: '1',
      'mcc:child:v1': { chosen: { [user.id]: { id: aya, name: 'Aya', isSelf: false } } },
      [PROGRESS_KEY]: {
        exercises: {},
        games: { debutant: { wins: 1, draws: 0, losses: 0 } },
        guest: { batch: '', games: {} },
        owner: aya,
        announced: [],
        log: [{ at: '2026-11-03T17:00:00.000Z', level: 'debutant', outcome: 'win' }],
      },
    });
    await signIn(page, email);
    await expect(page.getByTestId('sync-import')).not.toBeEmpty({ timeout: 30_000 });

    await page.goto('/progres/');
    const block = page.locator('[data-games-block]');
    const dated = block.locator('[data-game-log] > li');
    const undated = block.locator('[data-game-log-undated] > li');
    await expect(dated).toHaveCount(2);
    await expect(undated).toHaveCount(1);
    await expect(block.locator('[data-games-count]')).toHaveText('3 parties');
    /* Newest first; the undated row under its own heading, with no date. */
    await expect(dated.nth(0)).toHaveAttribute('data-outcome', 'loss');
    await expect(dated.nth(1)).toHaveAttribute('data-outcome', 'win');
    await expect(block.locator('[data-games-undated]')).toBeVisible();
    await expect(undated.first().locator('.award-when')).toHaveCount(0);
    await expect(block.locator('[data-games-trimmed]')).toBeHidden();

    /* Critical Feature 35 — measured, not assumed. */
    const look = (row: typeof dated) =>
      row.evaluate((el) => {
        const cs = getComputedStyle(el);
        const out = getComputedStyle(el.querySelector('.game-outcome')!);
        return [cs.backgroundColor, cs.color, out.color, out.fontWeight, out.fontFamily].join('|');
      });
    expect(await look(dated.nth(0)), 'a loss looks different from a win').toBe(await look(dated.nth(1)));
    /* Styled from the shared sheet: a scoped rule would miss these rows. */
    expect(await dated.nth(0).evaluate((el) => getComputedStyle(el).display)).toBe('flex');

    /* The counters were rebuilt from the same three rows. */
    expect((await readLocal(page)).games).toEqual({
      debutant: { wins: 1, draws: 0, losses: 0 },
      intermediaire: { wins: 0, draws: 0, losses: 1 },
      avance: { wins: 0, draws: 1, losses: 0 },
    });

    /* "Qui joue ?" → Badr: his one game, and his counters. */
    await page.goto('/compte/');
    await page.locator(`.child-choice[data-child-id="${badr}"]`).click();
    await expect.poll(async () => (await readLocal(page)).owner, { timeout: 20_000 }).toBe(badr);
    await page.goto('/progres/');
    await expect(dated).toHaveCount(1);
    await expect(undated).toHaveCount(0);
    await expect(block.locator('[data-games-undated]')).toBeHidden();
    await expect(dated.first()).toHaveAttribute('data-outcome', 'draw');
    expect((await readLocal(page)).games).toEqual({ avance: { wins: 0, draws: 1, losses: 0 } });
  });
});
