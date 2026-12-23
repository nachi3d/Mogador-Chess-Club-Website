import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { adminClient, createConfirmedUser, deleteUser, e2eEmail } from './helpers/supabase-admin';
import { AUTH_ENABLED, AUTH_OFF_REASON } from './helpers/auth-mode';
import { followMagicLink, reachAccountPage } from './helpers/auth';
import { scopePrefix } from './helpers/scope';
import { SITE_THEMES } from '../../src/config/site-themes';

/**
 * « Séance du jour » — the prof's one screen during a session (/admin/).
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ THE CLAIM IS "ONE SCREEN", SO THE PAGE LOADS ARE COUNTED, NOT ASSUMED.
 * Twenty marks and five awards happen with ZERO navigations after the first
 * load: a main-frame `framenavigated` counter, and a marker on `window` that
 * any reload would erase.
 *
 * ⚠️ AND THE HEADER IS ASKED OF THE DATABASE. "12 marqués" is a number the
 * prof acts on; it is compared to the attendance and booking rows of this
 * run's own session, read with the service role.
 *
 * ⚠️ THE TEST PROJECT IS SHARED (two gates at once, six jobs each), so this
 * file addresses its own session by `?id=` and its own children by id. Which
 * session the screen opens BY DEFAULT is asserted against the rule, on
 * whatever today holds, not against "ours" — another run may be on now too.
 * ═════════════════════════════════════════════════════════════════════════
 */

const CLASS_SIZE = 20;
const BOOKED = 5;
const AWARDED = 5;
const TZ = 'Africa/Casablanca';

test.describe('Séance du jour', () => {
  test.skip(!AUTH_ENABLED, AUTH_OFF_REASON);
  test.describe.configure({ mode: 'default' });

  const createdUsers: string[] = [];
  const children: string[] = [];
  let sessionId = '';
  let raceSessionId = '';
  let profEmail = '';

  test.beforeAll(async () => {
    profEmail = e2eEmail('sdj-prof');
    const prof = await createConfirmedUser({ email: profEmail, displayName: 'Prof', locale: 'fr' });
    createdUsers.push(prof.id);
    const { error } = await adminClient().rpc('admin_set_role', { target_id: prof.id, new_role: 'prof' });
    expect(error, `admin_set_role failed: ${error?.message}`).toBeNull();

    const rows = Array.from({ length: CLASS_SIZE }, (_, i) => ({
      account_id: null,
      display_name: `Élève ${String(i + 1).padStart(2, '0')}`,
    }));
    const { data: kids, error: kidError } = await adminClient()
      .from('child_profiles')
      .insert(rows)
      .select('id,display_name');
    expect(kidError, `could not create the class: ${kidError?.message}`).toBeNull();
    /* ⚠️ Sorted by NAME — the returning order is PostgREST's business, and
       `children[i]` must be « Élève i+1 » for the undo label below. */
    const sorted = [...(kids ?? [])].sort((a, b) => String(a['display_name']).localeCompare(String(b['display_name'])));
    for (const kid of sorted) children.push(String(kid['id']));

    /* ⚠️ BOTH SESSIONS IN ONE STATEMENT (Critical Feature 67), titled with
       this run's scope so a concurrent purge cannot take them. "Now" for the
       first, so it is today on the club's clock whenever this runs. */
    const prefix = scopePrefix();
    const { data: made, error: sessionError } = await adminClient()
      .from('sessions')
      .insert([
        { starts_at: new Date().toISOString(), duration_minutes: 120, title_fr: `${prefix}sdj`, status: 'published' },
        {
          starts_at: new Date(Date.now() + 30 * 60_000).toISOString(),
          duration_minutes: 90,
          title_fr: `${prefix}sdj-race`,
          status: 'published',
        },
      ])
      .select('id,title_fr');
    expect(sessionError, `could not create the sessions: ${sessionError?.message}`).toBeNull();
    const byTitle = (t: string) => String((made ?? []).find((r) => r['title_fr'] === t)?.['id'] ?? '');
    sessionId = byTitle(`${prefix}sdj`);
    raceSessionId = byTitle(`${prefix}sdj-race`);
    expect(sessionId && raceSessionId).toBeTruthy();

    /* Five of the twenty booked — the LAST five by name, so "booked first"
       is a reorder the screen has to do, not the order they were created. */
    const { error: bookError } = await adminClient()
      .from('bookings')
      .insert(children.slice(-BOOKED).map((child_id) => ({ session_id: sessionId, child_id, status: 'confirmed' })));
    expect(bookError, `could not book: ${bookError?.message}`).toBeNull();
  });

  test.afterAll(async () => {
    for (const id of [sessionId, raceSessionId]) {
      if (!id) continue;
      await adminClient().from('attendance').delete().eq('session_id', id);
      await adminClient().from('bookings').delete().eq('session_id', id);
    }
    const ids = [sessionId, raceSessionId].filter(Boolean);
    if (ids.length) await adminClient().from('sessions').delete().in('id', ids);
    if (children.length) {
      await adminClient().from('point_awards').delete().in('child_id', children);
      await adminClient().from('child_profiles').delete().in('id', children);
    }
    for (const id of createdUsers) await deleteUser(id);
  });

  async function signIn(page: Page) {
    await followMagicLink(page, profEmail);
    await reachAccountPage(page);
  }

  async function openToday(page: Page, id?: string) {
    await page.goto(id ? `/admin/?id=${id}` : '/admin/');
    await expect(page.getByTestId('admin')).toHaveAttribute('data-state', 'staff', { timeout: 20_000 });
    await expect(page.getByTestId('today')).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
  }

  const row = (page: Page, childId: string) => page.locator(`.today-row[data-child="${childId}"]`);

  async function dbCounts(id: string) {
    const [{ data: att }, { count: booked }] = await Promise.all([
      adminClient().from('attendance').select('child_id,status').eq('session_id', id),
      adminClient()
        .from('bookings')
        .select('id', { count: 'exact', head: true })
        .eq('session_id', id)
        .eq('status', 'confirmed'),
    ]);
    return {
      booked: booked ?? -1,
      marked: att?.length ?? -1,
      present: (att ?? []).filter((r) => r['status'] === 'present').length,
    };
  }

  test('/admin/ opens today’s session directly, from the account page', async ({ page }) => {
    await signIn(page);
    await expect(page.getByTestId('account-staff')).toBeVisible({ timeout: 20_000 });
    /* The real entry point: one link, one page load, and the session is there. */
    await page.getByTestId('account-admin-link').click();
    await page.waitForURL(/\/admin\/$/);
    await expect(page.getByTestId('today')).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });

    const opened = await page.getByTestId('today').getAttribute('data-session-id');
    expect(opened, 'no session opened although this run created one today').toBeTruthy();

    /* ⚠️ AGAINST THE RULE, NOT AGAINST "OURS": read today's live sessions and
       check the one opened is one of them — another run may also be on now. */
    const { data } = await adminClient()
      .from('sessions')
      .select('id,starts_at,status')
      .neq('status', 'cancelled')
      .gte('starts_at', new Date(Date.now() - 36 * 3_600_000).toISOString())
      .lte('starts_at', new Date(Date.now() + 36 * 3_600_000).toISOString());
    const day = (iso: string | Date) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
        new Date(iso),
      );
    const today = (data ?? []).filter((s) => day(String(s['starts_at'])) === day(new Date())).map((s) => String(s['id']));
    expect(today, 'the screen opened a session that is not today’s').toContain(opened);
    await expect(page.getByTestId('today-session')).toContainText('Aujourd’hui');
    await expect(page.getByTestId('today-bar')).toBeVisible();
  });

  test('twenty marked and five awarded on one screen, no page load; the counts agree with the database', async ({
    page,
  }) => {
    const engine = test.info().project.name;
    if (engine === 'webkit' || engine === 'iphone-13') test.setTimeout(240_000);
    else test.setTimeout(120_000);

    await signIn(page);
    await openToday(page, sessionId);
    await expect(page.getByTestId('today')).toHaveAttribute('data-session-id', sessionId);

    /* ── Booked first ── */
    const booked = children.slice(-BOOKED);
    const order = await page.locator('.today-row[data-child]').evaluateAll((els) =>
      els.map((el) => ({ id: (el as HTMLElement).dataset.child ?? '', booked: (el as HTMLElement).dataset.booked === 'true' })),
    );
    const firstUnbooked = order.findIndex((r) => !r.booked);
    const lastBooked = order.map((r) => r.booked).lastIndexOf(true);
    expect(lastBooked, 'a booked child is listed after one who did not book').toBeLessThan(firstUnbooked);
    for (const id of booked) {
      expect(order.find((r) => r.id === id)?.booked, `booked child ${id} is not in the booked group`).toBe(true);
    }
    await expect(page.locator('[data-count="booked"]')).toHaveText(String(BOOKED));

    /* ── One screen: from here on, nothing may navigate ── */
    let navigations = 0;
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) navigations += 1;
    });
    await page.evaluate(() => {
      (window as unknown as { __sdj: string }).__sdj = 'still here';
    });

    /* ── Twenty marks, one tap each ── */
    for (const id of children) {
      const p = row(page, id).locator('.mark-button[data-status="present"]');
      await p.click();
      await expect(p).toHaveAttribute('aria-pressed', 'true');
      await expect(row(page, id).locator('[data-meta]')).toContainText('+25 pts');
    }

    /* ── Five awards of 2, one tap each, after setting the amount once ── */
    await page.locator('[data-today-amount="2"]').click();
    await expect(page.locator('[data-today-reason]')).toHaveValue(/^Séance du \d{1,2} \S+$/);
    const reason = await page.locator('[data-today-reason]').inputValue();
    const awarded = children.slice(0, AWARDED);
    /* ⚠️ THE FIRST SAVE ANSWERS LAST, on purpose. Saves in flight land in any
       order, and « Annuler » must name the last TAP, not the last answer —
       it once said « Élève 03 » after 05 was tapped last. */
    let held = false;
    await page.route('**/rest/v1/point_awards*', async (route) => {
      if (route.request().method() === 'POST' && !held) {
        held = true;
        await new Promise((resolve) => setTimeout(resolve, 2_000));
      }
      return route.continue();
    });
    for (const id of awarded) {
      const give = row(page, id).locator('[data-give]');
      await expect(give).toHaveText('+2');
      await give.click();
    }

    await expect
      .poll(
        async () => {
          const { data } = await adminClient()
            .from('point_awards')
            .select('child_id,points,reason')
            .in('child_id', awarded);
          return (data ?? []).filter((r) => r['points'] === 2 && r['reason'] === reason).length;
        },
        { timeout: 30_000, message: 'the five awards never reached the database' },
      )
      .toBe(AWARDED);
    await expect
      .poll(async () => (await dbCounts(sessionId)).marked, { timeout: 30_000, message: 'the twenty marks never landed' })
      .toBe(CLASS_SIZE);

    /* ── The header against the database ── */
    const db = await dbCounts(sessionId);
    expect(db).toEqual({ booked: BOOKED, marked: CLASS_SIZE, present: CLASS_SIZE });
    /* The register lists the WHOLE class (other runs' children too), and this
       session's rows are all ours — so marked/present equal the database. */
    await expect(page.locator('[data-count="marked"]')).toHaveText(String(db.marked));
    await expect(page.locator('[data-count="present"]')).toHaveText(String(db.present));
    await expect(page.locator('[data-count="booked"]')).toHaveText(String(db.booked));

    /* ── Undo takes back the LAST award only ── */
    const undo = page.locator('[data-today-undo]');
    await expect(undo).toBeEnabled();
    await expect(undo).toContainText('+2 à Élève 05');
    await undo.click();
    await expect
      .poll(
        async () => {
          const { data } = await adminClient().from('point_awards').select('child_id').in('child_id', awarded);
          return (data ?? []).map((r) => String(r['child_id'])).sort();
        },
        { timeout: 20_000, message: 'undo did not remove exactly the last award' },
      )
      .toEqual(awarded.slice(0, AWARDED - 1).sort());
    await expect(row(page, awarded[AWARDED - 1]!).locator('[data-meta]')).not.toContainText('jeton');

    /* ── A correction replaces the mark, and the counts follow ── */
    await row(page, children[0]!).locator('.mark-button[data-status="absent"]').click();
    await expect
      .poll(async () => dbCounts(sessionId), { timeout: 20_000, message: 'the correction did not replace the mark' })
      .toEqual({ booked: BOOKED, marked: CLASS_SIZE, present: CLASS_SIZE - 1 });
    await expect(page.locator('[data-count="present"]')).toHaveText(String(CLASS_SIZE - 1));
    await expect(row(page, children[0]!).locator('[data-meta]')).not.toContainText('+25');

    /* ── And all of it on one screen ── */
    expect(navigations, 'the screen navigated during the pass').toBe(0);
    expect(await page.evaluate(() => (window as unknown as { __sdj?: string }).__sdj)).toBe('still here');
    expect(await page.locator('dialog[open], [role="dialog"]').count()).toBe(0);
  });

  test('a failed save says « Non enregistré » on its row, keeps the intent, and moves nothing', async ({ page }) => {
    await signIn(page);
    await openToday(page, raceSessionId);
    const target = children[2]!;
    const before = await page.locator('.today-row[data-child]').evaluateAll((els) =>
      els.map((el) => (el as HTMLElement).dataset.child),
    );
    /* ⚠️ PAGE coordinates, not `boundingBox()`: the click scrolls the page,
       and a viewport-relative box moves with it while the row does not. */
    const place = (id: string) =>
      row(page, id).evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { top: Math.round(r.top + window.scrollY), height: Math.round(r.height) };
      });
    const box = await place(children[3]!);

    await page.route('**/rest/v1/attendance*', (route) =>
      route.request().method() === 'GET' ? route.continue() : route.fulfill({ status: 500, body: '{}' }),
    );
    const p = row(page, target).locator('.mark-button[data-status="present"]');
    await p.click();
    await expect(row(page, target).locator('[data-meta]')).toHaveText('Non enregistré', { timeout: 15_000 });
    await expect(p, 'a failed mark silently reverted').toHaveAttribute('aria-pressed', 'true');
    /* Nothing moved: same order, and the next row is where it was. */
    const after = await page.locator('.today-row[data-child]').evaluateAll((els) =>
      els.map((el) => (el as HTMLElement).dataset.child),
    );
    expect(after).toEqual(before);
    expect(await place(children[3]!), 'a row moved or changed height when a save failed').toEqual(box);

    /* Retouching retries; with the network back it saves and the note goes. */
    await page.unroute('**/rest/v1/attendance*');
    await p.click();
    await expect(row(page, target).locator('[data-meta]')).toHaveText('+25 pts', { timeout: 15_000 });
    await expect
      .poll(async () => {
        const { data } = await adminClient()
          .from('attendance')
          .select('status')
          .eq('session_id', raceSessionId)
          .eq('child_id', target);
        return data?.[0]?.['status'] ?? null;
      })
      .toBe('present');
  });

  test('a read issued before the taps cannot wipe them when it lands, and nothing re-sorts', async ({ page }) => {
    const DELAY_MS = 2_500;
    let delayedReads = 0;
    await signIn(page);
    await openToday(page, raceSessionId);
    const before = await page.locator('.today-row[data-child]').evaluateAll((els) =>
      els.map((el) => (el as HTMLElement).dataset.child),
    );

    /* ⚠️ THE ANSWER IS DELAYED, NOT THE REQUEST — see attendance-timing.spec. */
    await page.route('**/rest/v1/attendance*', async (route) => {
      if (route.request().method() !== 'GET') return route.continue();
      const response = await route.fetch();
      delayedReads += 1;
      await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
      return route.fulfill({ response });
    });
    /* The page re-reads marks when it becomes visible again (a phone unlocked). */
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect.poll(() => delayedReads, { timeout: 15_000, message: 'the re-read never left' }).toBeGreaterThan(0);

    const three = children.slice(5, 8);
    for (const id of three) {
      const p = row(page, id).locator('.mark-button[data-status="excuse"]');
      await p.click();
      await expect(p).toHaveAttribute('aria-pressed', 'true');
    }
    await page.waitForTimeout(DELAY_MS + 1_500);
    for (const id of three) {
      await expect(
        row(page, id).locator('.mark-button[data-status="excuse"]'),
        'a read landing mid-pass unpressed a mark the prof had made',
      ).toHaveAttribute('aria-pressed', 'true');
    }
    const after = await page.locator('.today-row[data-child]').evaluateAll((els) =>
      els.map((el) => (el as HTMLElement).dataset.child),
    );
    expect(after, 'the list re-sorted or changed rows under the prof').toEqual(before);
  });

  test('with no session today it shows the next one, who booked, and a way to create one', async ({ page }) => {
    await signIn(page);
    /* Today is never empty on a shared test project, so the client is shown a
       list with today's sessions taken out — the branch under test is the
       page's, not the database's. */
    const day = (iso: string | Date) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
        new Date(iso),
      );
    await page.route('**/rest/v1/sessions*', async (route) => {
      if (route.request().method() !== 'GET') return route.continue();
      const response = await route.fetch();
      const rows = (await response.json()) as { starts_at: string }[];
      const kept = Array.isArray(rows) ? rows.filter((r) => day(r.starts_at) !== day(new Date())) : rows;
      return route.fulfill({ response, json: kept });
    });
    await openToday(page);
    await expect(page.locator('[data-today-none]')).toBeVisible();
    await expect(page.locator('[data-today-create]')).toBeVisible();
    await expect(page.locator('[data-today-create]')).toHaveAttribute('href', '/admin/seances/#nouvelle');
    await expect(page.getByTestId('today-bar')).toBeHidden();
    await expect(page.getByTestId('today-class')).toBeHidden();
    /* The create link opens the form, not a closed disclosure. */
    await page.locator('[data-today-create]').click();
    await page.waitForURL(/\/admin\/seances\/#nouvelle$/);
    await expect(page.locator('[data-new-session]')).toHaveAttribute('open', '');
  });

  test('the register and the jetons page name the same session as « Séance du jour »', async ({ page }) => {
    await signIn(page);
    /* ⚠️ THE CASE WHERE THE OLD RULES DISAGREED: a class twenty minutes in,
       and the next starting in ten. "Nearest by absolute time" (the register)
       picked the second; the rule picks the one under way. The client sees
       only this run's two sessions, moved to those times, and its clock is
       set to match — so the answer is the pages', not the shared database's.
       The clock stays at or before real time, so no token looks expired. */
    const day = (instant: number) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
        new Date(instant),
      );
    let t0 = Date.now() - 20 * 60_000;
    if (day(t0) !== day(t0 + 30 * 60_000)) t0 = Date.now() - 60 * 60_000;
    const moved: Record<string, { starts_at: string; duration_minutes: number }> = {
      [sessionId]: { starts_at: new Date(t0).toISOString(), duration_minutes: 120 },
      [raceSessionId]: { starts_at: new Date(t0 + 30 * 60_000).toISOString(), duration_minutes: 90 },
    };
    await page.clock.setFixedTime(new Date(t0 + 20 * 60_000));
    await page.route('**/rest/v1/sessions*', async (route) => {
      if (route.request().method() !== 'GET') return route.continue();
      const response = await route.fetch();
      const rows = (await response.json()) as { id: string }[];
      const kept = Array.isArray(rows)
        ? rows.filter((r) => r.id in moved).map((r) => ({ ...r, ...moved[r.id] }))
        : rows;
      return route.fulfill({ response, json: kept });
    });

    await openToday(page);
    await expect(page.getByTestId('today')).toHaveAttribute('data-session-id', sessionId);

    await page.goto('/admin/seances/');
    await expect(page.locator('[data-mark-session]'), 'the register preselected another session').toHaveValue(
      sessionId,
      { timeout: 30_000 },
    );

    await page.goto('/admin/jetons/');
    await expect(
      page.locator('[data-jetons-setup]'),
      'the jetons page ordered by another session',
    ).toHaveAttribute('data-session-id', sessionId, { timeout: 30_000 });
  });

  test('every control ships disabled until the page is ready', async ({ page, request }) => {
    const html = await (await request.get('/admin/')).text();
    const start = html.indexOf('data-today ');
    const end = html.indexOf('<template data-today-row');
    expect(start, 'no [data-today] block in the HTML').toBeGreaterThan(-1);
    const block = html.slice(start, end > start ? end : undefined);
    const controls = block.match(/<(button|input|select|textarea)\b[^>]*>/g) ?? [];
    expect(controls.length, 'the block holds no controls — the check would prove nothing').toBeGreaterThan(5);
    for (const tag of controls) expect(tag, `a control is live before hydration: ${tag}`).toMatch(/\sdisabled(\s|=|>)/);

    await signIn(page);
    await openToday(page, sessionId);
    await expect(page.locator('[data-today-amount="1"]')).toBeEnabled();
    await expect(page.locator('[data-today-reason]')).toBeEnabled();
  });

  for (const width of [360, 390]) {
    test(`phone ${width}px: nothing sideways, every target 48px, one row per child`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await signIn(page);
      await openToday(page, sessionId);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `the page scrolls sideways at ${width}px`).toBeLessThanOrEqual(0);

      const sizes = await page
        .locator('[data-today] button:visible')
        .evaluateAll((els) => els.map((el) => {
          const r = el.getBoundingClientRect();
          return { w: r.width, h: r.height, text: el.textContent?.trim() ?? '' };
        }));
      expect(sizes.length).toBeGreaterThan(CLASS_SIZE * 4);
      for (const s of sizes) {
        expect(s.h, `"${s.text}" is ${s.h}px tall`).toBeGreaterThanOrEqual(48);
        expect(s.w, `"${s.text}" is ${s.w}px wide`).toBeGreaterThanOrEqual(48);
      }
      /* P, A, E and the jeton button are all inside the child's own row, and
         the row fits the screen. */
      const r = row(page, children[0]!);
      await expect(r.locator('.mark-button[data-status]')).toHaveCount(3);
      await expect(r.locator('[data-give]')).toHaveCount(1);
      const box = await r.boundingBox();
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);

      /* Undo and the counts stay in reach from the last row. */
      await row(page, children[CLASS_SIZE - 1]!).scrollIntoViewIfNeeded();
      await expect(page.locator('[data-today-undo]')).toBeInViewport();
    });
  }

  test('AA in all four themes, both modes, on a populated screen', async ({ page }) => {
    test.setTimeout(180_000);
    await signIn(page);
    for (const theme of SITE_THEMES) {
      for (const mode of ['light', 'dark'] as const) {
        await page.evaluate(
          ([id, m]) => localStorage.setItem('mcc:theme:v1', JSON.stringify({ mode: m, theme: id })),
          [theme.id, mode] as const,
        );
        await openToday(page, sessionId);
        const results = await new AxeBuilder({ page }).include('[data-today]').withRules(['color-contrast']).analyze();
        expect(
          results.violations.flatMap((v) => v.nodes.map((n) => n.target.join(' '))),
          `contrast fails in ${theme.id}/${mode}`,
        ).toEqual([]);
      }
    }
  });
});
