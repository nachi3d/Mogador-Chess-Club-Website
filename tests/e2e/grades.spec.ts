import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isSupabaseConfigured } from './env';
import { adminClient, createConfirmedUser, deleteUser, e2eEmail } from './helpers/supabase-admin';
import { AUTH_ENABLED, AUTH_OFF_REASON } from './helpers/auth-mode';
import { followMagicLink, reachAccountPage } from './helpers/auth';
import { settleReveals } from './helpers/reveal';

/**
 * v0.39 — grades above the pieces, and attendance points.
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ FOUR CLAIMS:
 *  1. A learner reads "Grade, Pièce", the next step, and three plain lines
 *     (learning, games, attendance) — FR and EN, four themes × two modes, AA.
 *  2. ATTENDANCE COMES FROM THE REGISTER, which a family cannot write: a prof
 *     marks "présent" and the learner, the parent card and the prof's page
 *     read the same 25 points. "Excusé" and "absent" earn nothing.
 *  3. A NEW GRADE IS ANNOUNCED ONCE — per child, on the server cursor
 *     (0018), so "Compris" on one device clears it on another.
 *  4. The prof dashboard lists "Promus cette semaine", read-only.
 *
 * The thresholds themselves are pinned by progression.spec.ts and by the
 * `ladder` scenario of check-sync; the parity with computeLedger() by
 * admin.spec.ts.
 * ═════════════════════════════════════════════════════════════════════════
 */

const PROGRESS_KEY = 'mcc:progress:v1';
const THEME_KEY = 'mcc:theme:v1';

function sessions(n: number) {
  return Array.from({ length: n }, (_, i) => ({ sessionId: `s-${i}`, at: '2026-10-01T15:00:00.000Z' }));
}

async function seed(page: Page, store: Record<string, unknown>) {
  await page.addInitScript(
    ([key, value]) => window.localStorage.setItem(key as string, value as string),
    [PROGRESS_KEY, JSON.stringify({ exercises: {}, games: {}, announced: [], ...store })],
  );
}

/* ── A guest: the local half ─────────────────────────────────────────────── */

test.describe('grades for a guest', () => {
  test('the dashboard shows grade and piece, the next step and the three lines', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await seed(page, { attendance: sessions(3) });
    await page.goto('/');
    await expect(page.getByTestId('dash-rank')).toContainText('Fantassin, Cavalier');
    await expect(page.getByTestId('dash-next-step')).toContainText('Fantassin, Fou');
    const lines = page.getByTestId('dash-lines');
    await expect(lines.locator('[data-score-line="attendance"]')).toHaveText('75');
    await expect(lines.locator('[data-score-line="learning"]')).toHaveText('0');
    await expect(lines.locator('[data-score-line="games"]')).toHaveText('0');
  });

  test('a new grade is announced once, and never again after "Compris"', async ({ page }) => {
    await seed(page, { attendance: sessions(64) });
    await page.goto('/progres/');
    const notice = page.getByTestId('grade-notice');
    await expect(notice).toBeVisible();
    await expect(notice.getByTestId('grade-notice-body')).toHaveText('Nouveau grade atteint : Écuyer.');
    await notice.getByTestId('grade-notice-read').click();
    await expect(notice).toBeHidden();

    /* The seed runs again on reload — so read the bookmark the click wrote
       and reload WITH it, as a real store would be. */
    const stored = await page.evaluate((k) => window.localStorage.getItem(k), PROGRESS_KEY);
    expect(JSON.parse(stored!).announced).toContain('grade:ecuyer');
    const again = await page.context().newPage();
    await again.addInitScript(
      ([key, value]) => window.localStorage.setItem(key as string, value as string),
      [PROGRESS_KEY, stored!],
    );
    await again.goto('/');
    await expect(again.locator('[data-score-points]').first()).toHaveText('1600');
    await expect(again.getByTestId('grade-notice')).toBeHidden();
  });

  test('Fantassin is never announced — it is where everybody starts', async ({ page }) => {
    await seed(page, { attendance: sessions(60) });
    await page.goto('/progres/');
    await expect(page.locator('[data-score-points]').first()).toHaveText('1500');
    await expect(page.getByTestId('grade-notice')).toBeHidden();
  });

  test('EN: "Squire" and "Got it"', async ({ page }) => {
    await seed(page, { attendance: sessions(64) });
    await page.goto('/en/progres/');
    const notice = page.getByTestId('grade-notice');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('New grade');
    await expect(notice.getByTestId('grade-notice-body')).toContainText('Squire');
    await expect(notice.getByTestId('grade-notice-read')).toHaveText('Got it');
  });

  for (const theme of ['bois', 'marbre', 'souiri', 'terminal']) {
    for (const mode of ['light', 'dark']) {
      test(`the notice and the three lines pass axe — ${theme} ${mode}`, async ({ page }) => {
        await page.addInitScript(
          ([key, value]) => window.localStorage.setItem(key as string, value as string),
          [THEME_KEY, JSON.stringify({ theme, mode })],
        );
        await seed(page, { attendance: sessions(64) });
        for (const path of ['/progres/', '/en/progres/']) {
          await page.goto(path);
          await expect(page.getByTestId('grade-notice')).toBeVisible();
          await settleReveals(page);
          const results = await new AxeBuilder({ page })
            .include('[data-grade-notice]')
            .include('[data-testid="score-line-attendance"]')
            .analyze();
          const summary = results.violations.map((v) => `${v.id} (${v.nodes.length}×): ${v.help}`);
          expect(summary, `${path} ${theme} ${mode}\n${summary.join('\n')}`).toEqual([]);
        }
      });
    }
  }
});

/* ── The register and the cursor, with each account's own token ──────────── */

test.describe('attendance points and the grade cursor against the real database', () => {
  test.skip(!isSupabaseConfigured(), 'no .env.test — visible skip, never a silent pass');
  test.describe.configure({ mode: 'serial' });

  const users: string[] = [];
  const sessionIds: string[] = [];
  let family: { id: string; client: SupabaseClient; child: string };
  let other: { id: string; client: SupabaseClient; child: string };
  let prof: { id: string; client: SupabaseClient };

  async function tokenClient(email: string): Promise<SupabaseClient> {
    const { createClient } = await import('@supabase/supabase-js');
    const { loadE2EEnv } = await import('./env');
    const env = loadE2EEnv()!;
    const { data: link } = await adminClient().auth.admin.generateLink({
      type: 'magiclink',
      email,
      options: { redirectTo: 'http://localhost:4321/auth/callback' },
    });
    const fresh = createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false } });
    const { data: sess } = await fresh.auth.verifyOtp({
      token_hash: link!.properties!.hashed_token,
      type: 'magiclink',
    });
    return createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false },
      global: { headers: { Authorization: `Bearer ${sess!.session!.access_token}` } },
    });
  }

  async function account(tag: string, role?: 'prof') {
    const email = e2eEmail(`grade-${tag}`);
    const user = await createConfirmedUser({ email, displayName: tag });
    users.push(user.id);
    if (role) {
      const { error } = await adminClient().rpc('admin_set_role', { target_id: user.id, new_role: role });
      if (error) throw new Error(`role: ${error.message}`);
    }
    return { id: user.id, client: await tokenClient(email) };
  }

  async function child(accountId: string, name: string): Promise<string> {
    const { data, error } = await adminClient()
      .from('child_profiles')
      .insert({ account_id: accountId, display_name: name })
      .select('id')
      .single();
    if (error) throw new Error(`child: ${error.message}`);
    return String(data!['id']);
  }

  async function session(): Promise<string> {
    const { data, error } = await adminClient()
      .from('sessions')
      .insert([{ starts_at: new Date(Date.now() - 86_400_000).toISOString(), status: 'published' }])
      .select('id');
    if (error) throw new Error(`session: ${error.message}`);
    const id = String(data![0]!['id']);
    sessionIds.push(id);
    return id;
  }

  async function markSeen(client: SupabaseClient, childId: string, grade: number) {
    const { data, error } = await client.rpc('mark_grade_seen', { child: childId, grade });
    if (error) return { ok: false, code: `error:${error.code ?? error.message}` };
    return (Array.isArray(data) ? data[0] : data) as { ok: boolean; code: string };
  }

  async function seenOf(childId: string): Promise<number> {
    const { data } = await adminClient().from('child_profiles').select('grade_seen').eq('id', childId).single();
    return Number(data!['grade_seen']);
  }

  test.beforeAll(async () => {
    const f = await account('family');
    family = { ...f, child: await child(f.id, 'grade-élève') };
    const o = await account('other');
    other = { ...o, child: await child(o.id, 'grade-autre') };
    prof = await account('prof', 'prof');
  });

  test.afterAll(async () => {
    for (const id of sessionIds) await adminClient().from('sessions').delete().eq('id', id);
    for (const id of users) await deleteUser(id);
  });

  test('a family cannot write its own register — not insert, not upgrade to "présent"', async () => {
    const s = await session();
    const { error: insertError } = await family.client
      .from('attendance')
      .insert([{ session_id: s, child_id: family.child, status: 'present' }]);
    expect(insertError, 'a family wrote a "présent" row').not.toBeNull();

    const { error: profError } = await prof.client
      .from('attendance')
      .insert([{ session_id: s, child_id: family.child, status: 'excuse', marked_by: prof.id }]);
    expect(profError, `the prof could not mark: ${profError?.message}`).toBeNull();

    await family.client.from('attendance').update({ status: 'present' }).eq('session_id', s);
    const { data } = await adminClient().from('attendance').select('status').eq('session_id', s).single();
    expect(data!['status'], 'a family upgraded its own mark').toBe('excuse');
  });

  test('each family reads its own register and nobody else\'s; staff read all', async () => {
    const s = await session();
    await prof.client.from('attendance').insert([
      { session_id: s, child_id: family.child, status: 'present', marked_by: prof.id },
      { session_id: s, child_id: other.child, status: 'present', marked_by: prof.id },
    ]);
    const mine = await family.client.from('attendance').select('child_id').eq('session_id', s);
    expect(mine.data!.map((r) => r['child_id'])).toEqual([family.child]);
    const theirs = await other.client.from('attendance').select('child_id').eq('session_id', s);
    expect(theirs.data!.map((r) => r['child_id'])).toEqual([other.child]);
    const staff = await prof.client.from('attendance').select('child_id').eq('session_id', s);
    expect(staff.data!.map((r) => r['child_id']).sort()).toEqual([family.child, other.child].sort());

    /* A signed-out caller reads none of it. */
    const { createClient } = await import('@supabase/supabase-js');
    const { loadE2EEnv } = await import('./env');
    const env = loadE2EEnv()!;
    const anon = createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false } });
    const { data: anonRows } = await anon.from('attendance').select('child_id').eq('session_id', s);
    expect(anonRows ?? [], 'anon read the register').toEqual([]);
  });

  test('the grade cursor: the owner moves it forward only; nobody else at all', async () => {
    const { createClient } = await import('@supabase/supabase-js');
    const { loadE2EEnv } = await import('./env');
    const env = loadE2EEnv()!;
    const anon = createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false } });
    const { error: anonError } = await anon.rpc('mark_grade_seen', { child: family.child, grade: 2 });
    expect(anonError, 'anon was allowed to call mark_grade_seen()').not.toBeNull();

    expect((await markSeen(other.client, family.child, 2)).code).toBe('forbidden');
    expect((await markSeen(prof.client, family.child, 2)).code).toBe('forbidden');
    expect((await markSeen(family.client, family.child, 9)).code).toBe('bad_grade');
    /* The service role may CALL it (granted) but owns no child: the cursor is
       a family's acknowledgement, never set on a family's behalf. */
    expect((await markSeen(adminClient(), family.child, 2)).code).toBe('forbidden');
    expect(await seenOf(family.child)).toBe(0);

    expect(await markSeen(family.client, family.child, 2)).toEqual({ ok: true, code: 'ok' });
    expect(await seenOf(family.child)).toBe(2);
    /* A stale tab acknowledging Écuyer must not re-open Capitaine. */
    expect((await markSeen(family.client, family.child, 1)).ok).toBe(true);
    expect(await seenOf(family.child)).toBe(2);
  });

  test('an impossible grade is refused by the range check, even written directly', async () => {
    await family.client.from('child_profiles').update({ grade_seen: 7 }).eq('id', family.child);
    expect(await seenOf(family.child), 'the range check let 7 through').toBe(2);
  });
});

/* ── The page, signed in ─────────────────────────────────────────────────── */

test.describe('attendance and the grade notice, on the page', () => {
  test.skip(!AUTH_ENABLED, AUTH_OFF_REASON);
  test.skip(!isSupabaseConfigured(), 'no .env.test — see .env.test.example (visible skip)');
  test.describe.configure({ mode: 'serial' });

  const created: string[] = [];
  const sessionIds: string[] = [];

  test.afterAll(async () => {
    for (const id of sessionIds) await adminClient().from('sessions').delete().eq('id', id);
    for (const id of created) await deleteUser(id);
  });

  async function firstChild(accountId: string): Promise<{ id: string; name: string }> {
    for (let i = 0; i < 20; i += 1) {
      const { data } = await adminClient()
        .from('child_profiles')
        .select('id,display_name')
        .eq('account_id', accountId)
        .order('created_at')
        .limit(1);
      if (data?.[0]) return { id: String(data[0]['id']), name: String(data[0]['display_name']) };
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error('no child profile was ever created');
  }

  /** `n` past sessions, each marked for the child with `status`. */
  async function mark(childId: string, n: number, status: 'present' | 'absent' | 'excuse') {
    const rows = Array.from({ length: n }, (_, i) => ({
      starts_at: new Date(Date.now() - (i + 1) * 7 * 86_400_000).toISOString(),
      status: 'published',
    }));
    const { data, error } = await adminClient().from('sessions').insert(rows).select('id');
    if (error) throw new Error(`sessions: ${error.message}`);
    const ids = data!.map((r) => String(r['id']));
    sessionIds.push(...ids);
    const { error: markError } = await adminClient()
      .from('attendance')
      .insert(ids.map((id) => ({ session_id: id, child_id: childId, status })));
    if (markError) throw new Error(`attendance: ${markError.message}`);
  }

  test('présent earns 25 a session, excusé and absent nothing, on the learner\'s page and the parent\'s card', async ({ page }) => {
    const email = e2eEmail('grade-ui-member');
    const user = await createConfirmedUser({ email, displayName: 'Yanis' });
    created.push(user.id);
    await followMagicLink(page, email);
    await reachAccountPage(page);
    const child = await firstChild(user.id);
    await mark(child.id, 2, 'present');
    await mark(child.id, 1, 'excuse');
    await mark(child.id, 1, 'absent');

    await page.goto('/progres/');
    await expect(page.locator('[data-score-line="attendance"]').first()).toHaveText('50', { timeout: 20_000 });
    await expect(page.locator('[data-score-points]').first()).toHaveText('50');
    await expect(page.locator('[data-score-rank]').first()).toHaveText('Fantassin, Pion');

    await page.goto('/compte/');
    await expect(page.getByTestId('child-points').first()).toContainText('50', { timeout: 20_000 });
  });

  test('a promotion by attendance is announced once, and "Compris" clears it on every device', async ({ page, browser }) => {
    const email = e2eEmail('grade-ui-promoted');
    const user = await createConfirmedUser({ email, displayName: 'Rim' });
    created.push(user.id);
    await followMagicLink(page, email);
    await reachAccountPage(page);
    const child = await firstChild(user.id);
    await mark(child.id, 64, 'present');

    await page.goto('/');
    const notice = page.getByTestId('grade-notice');
    await expect(notice).toBeVisible({ timeout: 20_000 });
    await expect(notice.getByTestId('grade-notice-body')).toHaveText(`${child.name} passe au grade de Écuyer.`);
    await notice.getByTestId('grade-notice-read').click();
    await expect(notice).toBeHidden();
    const { data } = await adminClient().from('child_profiles').select('grade_seen').eq('id', child.id).single();
    expect(data!['grade_seen']).toBe(1);

    /* A second device: a fresh browser context, the same account. */
    const second = await browser.newContext();
    const other = await second.newPage();
    await followMagicLink(other, email);
    await reachAccountPage(other);
    await other.goto('/progres/');
    await expect(other.locator('[data-score-rank]').first()).toHaveText('Écuyer, Pion', { timeout: 20_000 });
    await expect(other.getByTestId('grade-notice')).toBeHidden();
    await second.close();
  });

  test('the prof dashboard lists the promotion, read-only', async ({ page }) => {
    const email = e2eEmail('grade-ui-prof');
    const user = await createConfirmedUser({ email, displayName: 'Prof Amal' });
    created.push(user.id);
    const { error } = await adminClient().rpc('admin_set_role', { target_id: user.id, new_role: 'prof' });
    expect(error).toBeNull();
    await followMagicLink(page, email);
    await reachAccountPage(page);
    await page.goto('/admin/');
    const list = page.getByTestId('admin-promoted');
    await expect(list).toBeVisible();
    await expect(list).toContainText('Promus cette semaine');
    /* Rim reached Écuyer in the test above with sessions marked just now. */
    await expect(list.getByTestId('admin-promoted-row').filter({ hasText: 'Écuyer, Pion' }).first()).toBeVisible({ timeout: 20_000 });
    await expect(list.locator('button, input, select, textarea')).toHaveCount(0);
  });
});
