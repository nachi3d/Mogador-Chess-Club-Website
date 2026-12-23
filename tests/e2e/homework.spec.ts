import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isSupabaseConfigured, loadE2EEnv } from './env';
import { adminClient, createConfirmedUser, deleteUser, e2eEmail } from './helpers/supabase-admin';
import { AUTH_ENABLED, AUTH_OFF_REASON } from './helpers/auth-mode';
import { anonClientAsUser, followMagicLink, reachAccountPage } from './helpers/auth';
import { E2E_PREFIX, scopePrefix } from './helpers/scope';
import { settleReveals } from './helpers/reveal';
import { clubDay } from '../../src/lib/today';
import type { HomeworkCatalogue } from '../../src/lib/homework';

/**
 * « Devoirs de la semaine » (0019) — the live RLS audit, and both screens.
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ THE AUDIT EXERCISES THE TABLE WITH REAL TOKENS — anon, a learner, a prof,
 * and the service role — never by re-reading the migration (the checklist's
 * rule: reading the file is what shipped 0003's missing grant).
 *
 * ⚠️⚠️ ONE OPEN HOMEWORK FOR THE WHOLE DATABASE, AND THE TEST PROJECT IS
 * SHARED BY EVERY JOB OF TWO GATES. Any run's insert replaces any other run's
 * homework. So the whole file runs under a LEASE: before it inserts, a run
 * waits while another run's e2e homework is open and young; after inserting,
 * it checks its row survived, and backs off if a concurrent insert replaced
 * it. Its own homework is told apart by a note that starts with this run's
 * `scopePrefix()` — never by shape (CLAUDE.md → "identifiable as that run's").
 *
 * ⚠️ "NO REBUILD" IS ASSERTED BY TRANSACTION, NOT BY COUNTING THE LOG. The log
 * is global and other runs fire it legitimately (booking.spec learned that at
 * a gate). A firing caused by a homework write would carry the SAME `now()`
 * as the row — `requested_at` equal to the row's stamp — which no other run
 * can produce. A positive control (a draft session) proves the probe sees a
 * same-transaction firing when there is one.
 * ═════════════════════════════════════════════════════════════════════════
 */

const P = scopePrefix();
const LEASE_MS = 4 * 60_000;
const DAY = 86_400_000;
const TZ = 'Africa/Casablanca';

type Row = Record<string, unknown>;
const code = (error: { code?: string } | null) => error?.code ?? null;

test.describe('homework (0019)', () => {
  test.skip(!AUTH_ENABLED, AUTH_OFF_REASON);
  test.skip(!isSupabaseConfigured(), 'no .env.test — visible skip, never a silent pass');
  test.describe.configure({ mode: 'serial' });

  const admin = () => adminClient();
  const users: string[] = [];
  const homeworkIds: string[] = [];
  const sessionIds: string[] = [];
  const who = {
    prof: { id: '', email: '', client: null as unknown as SupabaseClient },
    learner: { id: '', email: '', client: null as unknown as SupabaseClient, child: '' },
    family: { id: '', email: '', aya: '', badr: '' },
  };

  async function account(tag: string, role?: 'prof') {
    const email = e2eEmail(`hw-${tag}`);
    const user = await createConfirmedUser({ email, displayName: `Devoirs ${tag}`, locale: 'fr', ...(role ? { role } : {}) });
    users.push(user.id);
    return { id: user.id, email };
  }

  async function child(accountId: string, name: string): Promise<string> {
    const { data, error } = await admin()
      .from('child_profiles')
      .insert({ account_id: accountId, display_name: name })
      .select('id')
      .single();
    if (error) throw new Error(`child: ${error.message}`);
    return String(data!['id']);
  }

  async function solve(childId: string, slugs: string[], at = new Date(Date.now() - 40 * DAY).toISOString()) {
    const { error } = await admin()
      .from('exercise_progress')
      .upsert(
        slugs.map((s) => ({
          child_id: childId,
          exercise_slug: s,
          kind: s.startsWith('lesson:') ? 'lesson' : 'exercise',
          solved: true,
          attempts: 1,
          hint_used: false,
          solved_at: at,
        })),
        { onConflict: 'child_id,exercise_slug' },
      );
    if (error) throw new Error(`solve: ${error.message}`);
  }

  /* ── The lease ───────────────────────────────────────────────────────── */

  async function foreignOpen(): Promise<boolean> {
    const { data } = await admin()
      .from('homework')
      .select('note,set_at')
      .is('withdrawn_at', null)
      .is('replaced_at', null);
    return (data ?? []).some((r: Row) => {
      const note = String(r['note'] ?? '');
      return note.startsWith(E2E_PREFIX) && !note.startsWith(P) && Date.parse(String(r['set_at'])) > Date.now() - LEASE_MS;
    });
  }

  /** Insert as the prof, holding the lease. Returns the row. */
  async function claim(fields: Row): Promise<Row> {
    const deadline = Date.now() + 150_000;
    while (Date.now() < deadline) {
      while ((await foreignOpen()) && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 2_000 + Math.random() * 2_000));
      }
      const { data, error } = await who.prof.client
        .from('homework')
        .insert([{ due_at: new Date(Date.now() + 2 * DAY).toISOString(), ...fields, note: `${P}${fields['note'] ?? 'hw'}` }])
        .select('*')
        .single();
      expect(error, `a prof could not set homework: ${error?.message}`).toBeNull();
      homeworkIds.push(String(data!['id']));
      await new Promise((r) => setTimeout(r, 400));
      const { data: now } = await admin().from('homework').select('replaced_at').eq('id', data!['id']).single();
      if (now && now['replaced_at'] === null) return data as Row;
    }
    throw new Error('could not hold the homework lease for 150 s — another run kept replacing it');
  }

  async function adminRow(id: string): Promise<Row> {
    const { data } = await admin().from('homework').select('*').eq('id', id).single();
    return data as Row;
  }

  test.beforeAll(async () => {
    test.setTimeout(120_000);
    const prof = await account('prof', 'prof');
    const learner = await account('learner');
    const family = await account('family');
    who.prof = { ...prof, client: await anonClientAsUser(prof.email) };
    who.learner = { ...learner, client: await anonClientAsUser(learner.email), child: await child(learner.id, `${P}Kenza`) };
    who.family = { ...family, aya: await child(family.id, `${P}Aya`), badr: await child(family.id, `${P}Badr`) };
  });

  test.afterAll(async () => {
    if (homeworkIds.length > 0) await admin().from('homework').delete().in('id', homeworkIds);
    /* Rows the prof screen created are ours by their note. */
    await admin().from('homework').delete().like('note', `${P}%`);
    if (sessionIds.length > 0) await admin().from('sessions').delete().in('id', sessionIds);
    for (const id of users) await deleteUser(id);
  });

  /* ── The live RLS audit ──────────────────────────────────────────────── */

  test('anon: no grant at all — 42501 on the table and on learner_activity()', async () => {
    const env = loadE2EEnv()!;
    const anon = createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false } });
    const read = await anon.from('homework').select('id').limit(1);
    expect(code(read.error), 'anon read homework').toBe('42501');
    const write = await anon.from('homework').insert([{ exercises: ['x'], due_at: new Date(Date.now() + DAY).toISOString() }]);
    expect(code(write.error), 'anon wrote homework').toBe('42501');
    const activity = await anon.rpc('learner_activity');
    expect(code(activity.error), 'anon called learner_activity()').toBe('42501');
  });

  test('a learner reads the current homework only, and can write nothing', async () => {
    const h1 = await claim({ exercises: ['mat-du-couloir'], note: 'rls-1' });
    const l = who.learner.client;

    const seen = await l.from('homework').select('id,replaced_at,withdrawn_at').eq('id', h1['id']);
    expect(seen.error).toBeNull();
    expect(seen.data?.length, 'a learner cannot see the current homework').toBe(1);
    const all = await l.from('homework').select('id,replaced_at,withdrawn_at,due_at');
    for (const r of (all.data ?? []) as Row[]) {
      expect(r['replaced_at'] === null && r['withdrawn_at'] === null && Date.parse(String(r['due_at'])) > Date.now(), 'a learner sees a past homework').toBe(true);
    }

    const insert = await l.from('homework').insert([{ exercises: ['x'], due_at: new Date(Date.now() + DAY).toISOString() }]);
    expect(code(insert.error), 'a learner set homework').toBe('42501');
    const update = await l.from('homework').update({ note: 'pirate' }).eq('id', h1['id']).select('id');
    expect(update.data ?? [], 'a learner edited homework').toEqual([]);
    expect((await adminRow(String(h1['id'])))['note']).toBe(`${P}rls-1`);
    const del = await l.from('homework').delete().eq('id', h1['id']);
    expect(code(del.error), 'a learner deleted homework').toBe('42501');

    /* learner_activity() through the learner's own RLS: their child only. */
    const mine = await l.rpc('learner_activity');
    expect(mine.error).toBeNull();
    expect(((mine.data ?? []) as Row[]).map((r) => r['child_id'])).toEqual([who.learner.child]);
  });

  test('staff: set replaces, edit until due, withdraw is a state, one open row is the database’s rule', async () => {
    test.setTimeout(180_000);
    const p = who.prof.client;
    const h1 = String(homeworkIds[homeworkIds.length - 1]);
    const h2 = await claim({ exercises: ['mat-du-couloir', 'fourchette-royale'], note: 'rls-2' });

    const old = await adminRow(h1);
    expect(old['replaced_at'], 'setting a new homework did not replace the open one').not.toBeNull();
    expect((await who.learner.client.from('homework').select('id').eq('id', h1)).data, 'a learner still sees a replaced homework').toEqual([]);
    expect((await p.from('homework').select('id').eq('id', h1)).data?.length, 'staff lost the history').toBe(1);
    expect((await p.from('homework').update({ note: `${P}late` }).eq('id', h1).select('id')).data, 'a replaced homework was edited').toEqual([]);

    const edit = await p.from('homework').update({ note: `${P}rls-2b` }).eq('id', h2['id']).select('note,updated_at');
    expect(edit.error).toBeNull();
    expect((edit.data as Row[])[0]?.['note']).toBe(`${P}rls-2b`);

    const column = await p.from('homework').update({ replaced_at: new Date().toISOString() }).eq('id', h2['id']);
    expect(code(column.error), 'a prof wrote replaced_at').toBe('42501');
    const forged = await p.from('homework').insert([{ exercises: ['x'], due_at: new Date(Date.now() + DAY).toISOString(), set_by: who.learner.id, note: `${P}forged` }]);
    expect(code(forged.error), 'a prof set homework in somebody else’s name').toBe('42501');
    for (const [why, row] of [
      ['six exercises', { exercises: ['a', 'b', 'c', 'd', 'e', 'f'] }],
      ['a two-line note', { exercises: ['a'], note: `${P}one\ntwo` }],
      ['no item at all', { exercises: [] }],
      ['a lesson that is not <course>/<lesson>', { lesson: 'nope', exercises: [] }],
      ['a due date before it was set', { exercises: ['a'], due_at: new Date(Date.now() - DAY).toISOString() }],
    ] as const) {
      const r = await p.from('homework').insert([{ due_at: new Date(Date.now() + DAY).toISOString(), note: `${P}bad`, ...row }]);
      expect(code(r.error), `the database accepted ${why}`).toBe('23514');
    }
    expect((await adminRow(String(h2['id'])))['replaced_at'], 'a refused insert still replaced the open homework').toBeNull();
    const del = await p.from('homework').delete().eq('id', h2['id']);
    expect(code(del.error), 'a prof deleted homework — withdrawing is a state').toBe('42501');

    /* The unique index, under the trigger: two open rows are impossible. */
    const twin = await admin().from('homework').update({ replaced_at: null }).eq('id', h1);
    expect(code(twin.error), 'two open homeworks were allowed').toBe('23505');

    /* Until its due date — and not a second after. */
    const h3 = await claim({ exercises: ['mat-du-couloir'], note: 'rls-3', due_at: new Date(Date.now() + 5_000).toISOString() });
    await new Promise((r) => setTimeout(r, 6_500));
    expect((await p.from('homework').update({ note: `${P}after` }).eq('id', h3['id']).select('id')).data, 'a past-due homework was edited').toEqual([]);
    expect((await who.learner.client.from('homework').select('id').eq('id', h3['id'])).data, 'a learner sees a past-due homework').toEqual([]);

    const h4 = await claim({ exercises: ['mat-du-couloir'], note: 'rls-4' });
    const before = Date.now();
    const gone = await p.from('homework').update({ withdrawn_at: '2000-01-01T00:00:00Z' }).eq('id', h4['id']).select('withdrawn_at');
    expect(gone.error).toBeNull();
    const stamped = Date.parse(String((gone.data as Row[])[0]?.['withdrawn_at']));
    expect(Math.abs(stamped - before), 'a withdrawal kept the browser’s clock').toBeLessThan(60_000);
    expect((await who.learner.client.from('homework').select('id').eq('id', h4['id'])).data, 'a learner sees a withdrawn homework').toEqual([]);
    expect((await p.from('homework').update({ note: `${P}again` }).eq('id', h4['id']).select('id')).data, 'a withdrawn homework was edited').toEqual([]);

    /* service_role: the checklist's step 4 — DML through the grant. */
    const sr = await admin().from('homework').update({ note: `${P}sr` }).eq('id', h1).select('id');
    expect(sr.error, `service_role could not update: ${sr.error?.message}`).toBeNull();
    expect(sr.data?.length).toBe(1);

    /* learner_activity() as staff: every child, null for one never synced. */
    await solve(who.family.aya, ['mat-du-couloir']);
    const act = await p.rpc('learner_activity');
    expect(act.error).toBeNull();
    const byChild = new Map(((act.data ?? []) as Row[]).map((r) => [String(r['child_id']), r['last_activity']]));
    expect(byChild.has(who.learner.child) && byChild.has(who.family.badr), 'staff do not see every child').toBe(true);
    expect(byChild.get(who.family.badr), 'a child with nothing synced has an activity date').toBeNull();
    expect(byChild.get(who.family.aya), 'a child with progress has no activity date').not.toBeNull();
  });

  test('a homework write fires no agenda rebuild (0011) — matched by transaction', async () => {
    const p = who.prof.client;
    const stamps: string[] = [];
    const set = await claim({ exercises: ['mat-du-couloir'], note: 'rebuild' });
    stamps.push(String(set['set_at']));
    const edit = await p.from('homework').update({ note: `${P}rebuild-2` }).eq('id', set['id']).select('updated_at');
    stamps.push(String((edit.data as Row[])[0]?.['updated_at']));
    const off = await p.from('homework').update({ withdrawn_at: new Date().toISOString() }).eq('id', set['id']).select('updated_at');
    stamps.push(String((off.data as Row[])[0]?.['updated_at']));

    for (const at of stamps) {
      const { data, error } = await admin().from('rebuild_requests').select('id,source').eq('requested_at', at);
      expect(error).toBeNull();
      expect(data, `a homework write at ${at} fired the rebuild trigger`).toEqual([]);
    }

    /* The control: a session write in one transaction IS seen by this probe. */
    const { data: s, error } = await admin()
      .from('sessions')
      .insert({ starts_at: new Date(Date.now() + 30 * DAY).toISOString(), title_fr: `${P}hw-control`, status: 'draft' })
      .select('id,created_at')
      .single();
    expect(error).toBeNull();
    sessionIds.push(String(s!['id']));
    const control = await admin().from('rebuild_requests').select('source').eq('requested_at', s!['created_at']);
    expect(control.data?.map((r) => r['source']), 'the probe cannot see a same-transaction firing').toContain('sessions.insert');
  });

  /* ── The learner's card ──────────────────────────────────────────────── */

  async function catalogue(page: Page): Promise<HomeworkCatalogue> {
    const r = await page.request.get('/devoirs.json');
    expect(r.ok(), '/devoirs.json is not served').toBe(true);
    return (await r.json()) as HomeworkCatalogue;
  }

  async function signIn(page: Page, email: string) {
    await followMagicLink(page, email);
    await reachAccountPage(page);
  }

  async function card(page: Page, path: string, state: 'shown' | 'complete' | 'absent') {
    await page.goto(path);
    await expect(page.getByTestId('homework')).toHaveAttribute('data-state', state, { timeout: 20_000 });
    return page.getByTestId('homework');
  }

  test('a guest sees no card, and asks neither Supabase nor the catalogue', async ({ page }) => {
    const calls: string[] = [];
    page.on('request', (req) => {
      if (/\/(rest|auth)\/v1\/|devoirs\.json/.test(req.url())) calls.push(req.url());
    });
    for (const path of ['/', '/moi/', '/en/', '/en/moi/']) {
      const section = await card(page, path, 'absent');
      await expect(section).toBeHidden();
    }
    expect(calls, 'a guest made a request for the homework card').toEqual([]);
  });

  test('a learner on a phone: the note, each item, ticks from progress, FR and EN', async ({ page }) => {
    test.setTimeout(180_000);
    const book = await catalogue(page);
    const lesson = Object.keys(book.l)[0]!;
    const second = Object.keys(book.e).find((s) => s !== 'mat-du-couloir')!;
    expect(book.e['mat-du-couloir'], 'the catalogue lost mat-du-couloir').toBeTruthy();
    /* Solved forty days ago — before the homework existed — and it counts. */
    await solve(who.learner.child, ['mat-du-couloir']);
    await claim({ lesson, exercises: ['mat-du-couloir', 'plus-au-catalogue', second], note: 'Pour samedi' });

    await signIn(page, who.learner.email);
    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 800 });
      const section = await card(page, '/', 'shown');
      await expect(section.locator('[data-homework-note]')).toHaveText(`${P}Pour samedi`);
      const items = section.getByTestId('homework-item');
      await expect(items, 'an unknown slug was not skipped').toHaveCount(3);
      await expect(items.nth(0)).toHaveAttribute('data-kind', 'lesson');
      await expect(section.locator('[data-id="mat-du-couloir"]')).toHaveAttribute('data-done', 'true');
      await expect(section.locator(`[data-id="${second}"]`)).not.toHaveAttribute('data-done', 'true');
      await expect(section.getByTestId('homework-status')).toHaveText('1 sur 3 faits');
      await expect(section.locator('[data-id="mat-du-couloir"] a')).toHaveAttribute('href', '/exercices/mat-du-couloir/');
      for (const box of await section.locator('.homework-link').all()) {
        expect((await box.boundingBox())!.height, 'an item is under 48px').toBeGreaterThanOrEqual(48);
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `home scrolls sideways at ${width}px`).toBeLessThanOrEqual(0);
    }

    await settleReveals(page);
    const axe = await new AxeBuilder({ page }).include('[data-testid="homework"]').analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);

    const en = await card(page, '/en/moi/', 'shown');
    await expect(en.locator('h2')).toHaveText('This week’s homework');
    await expect(en.locator('[data-id="mat-du-couloir"] a')).toHaveAttribute('href', '/en/exercices/mat-du-couloir/');
    await expect(en.getByTestId('homework-status')).toHaveText('1 of 3 done');

    /* Every link lands — the item rows are a way in, never a 404. */
    for (const href of await en.locator('.homework-link').evaluateAll((as) => as.map((a) => a.getAttribute('href')))) {
      expect((await page.request.get(String(href))).status(), `${href} does not resolve`).toBe(200);
    }

    /* Everything done: the card says so and steps back. */
    await solve(who.learner.child, [second, ...book.l[lesson]!.k], new Date().toISOString());
    const done = await card(page, '/', 'complete');
    await expect(done.getByTestId('homework-status')).toHaveText('Tout est fait. Bravo !');
    await expect(done.locator('[data-homework-review]')).toBeVisible();
    await expect(done.getByTestId('homework-list')).toBeHidden();
    await done.locator('[data-homework-review] summary').click();
    await expect(done.getByTestId('homework-item')).toHaveCount(3);
  });

  test('per child: « Qui joue ? » switches the ticks; the due date takes the card away', async ({ page }) => {
    test.setTimeout(180_000);
    await claim({ exercises: ['mat-du-couloir', 'fourchette-royale'], note: 'famille' });
    await signIn(page, who.family.email);
    await page.goto('/compte/');
    await page.locator(`.child-choice[data-child-id="${who.family.aya}"]`).click();
    const aya = await card(page, '/', 'shown');
    await expect(aya.locator('[data-id="mat-du-couloir"]'), 'Aya’s solve is not ticked').toHaveAttribute('data-done', 'true');

    await page.goto('/compte/');
    await page.locator(`.child-choice[data-child-id="${who.family.badr}"]`).click();
    const badr = await card(page, '/', 'shown');
    await expect(badr.locator('[data-done="true"]'), 'Badr got his sister’s tick').toHaveCount(0);
    await expect(badr.getByTestId('homework-status')).toHaveText('0 sur 2 faits');

    /* Due in a few seconds: then gone, and nothing else changes. */
    await claim({ exercises: ['mat-du-couloir'], note: 'bientot', due_at: new Date(Date.now() + 8_000).toISOString() });
    await card(page, '/', 'shown');
    await page.waitForTimeout(9_000);
    await card(page, '/', 'absent');
    await card(page, '/moi/', 'absent');
  });

  /* ── The prof's screen ───────────────────────────────────────────────── */

  test('the prof screen on a phone: 48px targets, next session by default, pick, give, edit, withdraw', async ({ page }) => {
    test.setTimeout(240_000);
    /* "The next session" — our own draft, three days out; the sessions read
       is narrowed to it so another run's sessions cannot move the default. */
    const startsAt = new Date(Date.now() + 3 * DAY).toISOString();
    const { data: s } = await admin()
      .from('sessions')
      .insert({ starts_at: startsAt, title_fr: `${P}hw-next`, status: 'draft' })
      .select('id')
      .single();
    sessionIds.push(String(s!['id']));
    await page.route(/\/rest\/v1\/sessions\?/, async (route) => {
      if (route.request().method() !== 'GET') return route.continue();
      const response = await route.fetch();
      const rows = ((await response.json()) as Row[]).filter((r) => String(r['title_fr'] ?? '').startsWith(`${P}hw-next`));
      await route.fulfill({ response, json: rows });
    });
    /* Hold the lease while the screen works (its own insert replaces this). */
    await claim({ exercises: ['mat-du-couloir'], note: 'lease' });
    await solve(who.learner.child, ['mat-du-couloir']);

    /* Critical Feature 76: nothing usable before the page has its data. */
    const raw = await (await page.request.get('/admin/devoirs/')).text();
    expect(raw).toMatch(/data-hw-fieldset[^>]*disabled/);
    expect(raw).toMatch(/data-hw-edit[^>]*disabled/);
    expect(raw).toMatch(/data-hw-withdraw[^>]*disabled/);

    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, who.prof.email);
    await page.goto('/admin/');
    await expect(page.getByTestId('today-homework')).toHaveAttribute('href', '/admin/devoirs/#donner', { timeout: 20_000 });
    await page.getByTestId('today-homework').click();
    await page.waitForURL(/\/admin\/devoirs\//);
    const root = page.getByTestId('hw-admin');
    await expect(root).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
    await expect(page.locator('#hw-due')).toHaveValue(clubDay(startsAt, TZ));

    /* Search and level filter the catalogue. */
    /* A search opens both lists itself — so open, never toggle. */
    const openPick = (which: string) =>
      page.locator(`[data-hw-pick="${which}"]`).evaluate((d) => ((d as HTMLDetailsElement).open = true));
    await openPick('exercise');
    await page.locator('#hw-search').fill('couloir');
    await expect(page.locator('input[value="mat-du-couloir"]')).toBeVisible();
    await expect(page.locator('input[name="hw-exercise"][value="fourchette-royale"]')).toBeHidden();
    await page.locator('#hw-search').fill('');
    await page.locator('[data-hw-level="avance"]').click();
    await expect(page.locator('input[value="mat-du-couloir"]').locator('xpath=..')).toBeHidden();
    await page.locator('[data-hw-level=""]').click();

    await page.locator('label:has(input[value="mat-du-couloir"])').click();
    await page.locator('label:has(input[value="fourchette-royale"])').click();
    await openPick('lesson');
    /* The LAST lesson: the learner test solved the first one's boards. */
    const lastLesson = page.locator('input[name="hw-lesson"]:not([value=""])').last();
    const lessonId = await lastLesson.getAttribute('value');
    await page.locator(`label:has(input[name="hw-lesson"][value="${lessonId}"])`).click();
    await page.locator('#hw-note').fill(`${P}depuis l’écran`);
    await expect(page.getByTestId('hw-chosen')).toContainText('2 exercices sur 5');

    /* Every control on this screen: 48px, and no sideways scroll at 360 or 390. */
    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 800 });
      const small = await root.evaluate((el) =>
        [...el.querySelectorAll<HTMLElement>('button, summary, .hw-option, input[type="text"], input[type="search"], input[type="date"]')]
          .filter((n) => n.offsetParent !== null)
          .map((n) => ({ what: n.textContent?.trim().slice(0, 30) || n.id || n.className, h: n.getBoundingClientRect().height }))
          .filter((x) => x.h < 47.5),
      );
      expect(small, `controls under 48px at ${width}px`).toEqual([]);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `/admin/devoirs/ scrolls sideways at ${width}px`).toBeLessThanOrEqual(0);
    }

    await page.getByTestId('hw-submit').click();
    const current = page.getByTestId('hw-current');
    await expect(current).toContainText(`${P}depuis l’écran`, { timeout: 20_000 });
    await expect(current.locator('.hw-item')).toHaveCount(3);

    /* Who has done what — indicative, and honest about a child never synced. */
    await expect(page.getByTestId('hw-indicative')).toContainText('Indicatif');
    const kenza = page.locator(`[data-testid="hw-who-row"][data-child-id="${who.learner.child}"]`);
    await expect(kenza).toContainText('1 sur 3', { timeout: 20_000 });
    const badr = page.locator(`[data-testid="hw-who-row"][data-child-id="${who.family.badr}"]`);
    await expect(badr).toHaveAttribute('data-state', 'nothing');
    await expect(badr).toContainText('Rien d’enregistré pour l’instant');
    await expect(badr).not.toContainText('0 sur');

    /* Edit until the due date. */
    await page.getByTestId('hw-edit').click();
    await expect(page.locator('[data-hw-form-title]')).toHaveText('Modifier les devoirs');
    await expect(page.locator('#hw-note')).toHaveValue(`${P}depuis l’écran`);
    await page.locator('#hw-note').fill(`${P}modifiés`);
    await page.getByTestId('hw-submit').click();
    await expect(current).toContainText(`${P}modifiés`, { timeout: 20_000 });

    /* Withdraw: two taps, then history. */
    await page.getByTestId('hw-withdraw').click();
    await expect(page.getByTestId('hw-withdraw')).toHaveText('Confirmer le retrait');
    await page.getByTestId('hw-withdraw').click();
    await expect(page.getByTestId('hw-current-empty')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('hw-past')).toContainText('Retirés');
  });
});
