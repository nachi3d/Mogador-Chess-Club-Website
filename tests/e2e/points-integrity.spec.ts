import { test, expect } from '@playwright/test';
import { adminClient, createConfirmedUser, deleteUser, e2eEmail } from './helpers/supabase-admin';
import { AUTH_ENABLED, AUTH_OFF_REASON } from './helpers/auth-mode';
import { followMagicLink, reachAccountPage } from './helpers/auth';
import { computeLedger, type LedgerCatalogue } from '../../src/lib/ledger';

/**
 * The v0.34.0 points audit — what a PROF and a PARENT read.
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ ONE STUDENT, ONE NUMBER, EVERYWHERE (Critical Feature 47). Two defects
 * broke that on the staff and family side without any summation being wrong:
 *
 *  1. THE ROW CAP. `listProgress()`, `listGames()` and the family cards read
 *     whole tables with a bare select. PostgREST answers at most `max_rows`
 *     (1000 on a hosted project) in no stated order, with no error — so past
 *     about a dozen active students a total was computed from whichever rows
 *     happened to arrive. This seeds MORE than the cap ahead of the student's
 *     own rows, so an unpaged read misses them.
 *
 *  2. "N exercices résolus" COUNTED ROWS — tutorial steps, every lesson board,
 *     and slugs since cut from the site. It now counts catalogue exercises.
 *
 * The expected numbers are computed by `computeLedger()` over the catalogue
 * read off the page, never typed in, so content growth cannot break this.
 * ═════════════════════════════════════════════════════════════════════════
 */

test.describe('the points audit — what staff and parents read', () => {
  test.skip(!AUTH_ENABLED, AUTH_OFF_REASON);
  /* ~1000 rows to write and two sign-ins: give it room. */
  test.setTimeout(180_000);

  const created: string[] = [];
  test.afterAll(async () => {
    for (const id of created) await deleteUser(id);
  });

  test('a prof reads the student\'s true total past the row cap, and counts exercises only', async ({ page }) => {
    /* Bulk: a learner with more rows than the cap, written FIRST. */
    const bulk = await createConfirmedUser({ email: e2eEmail('rowcap-bulk'), displayName: 'Bulk' });
    created.push(bulk.id);
    const { data: bulkKid } = await adminClient()
      .from('child_profiles')
      .insert([{ account_id: bulk.id, display_name: 'Bulk' }])
      .select('id');
    const bulkChild = String(bulkKid![0]!['id']);
    const filler = Array.from({ length: 1001 }, (_, i) => ({
      child_id: bulkChild,
      exercise_slug: `e2e-filler-${String(i).padStart(4, '0')}`,
      kind: 'exercise',
      solved: true,
      attempts: 0,
      hint_used: false,
      solved_at: '2026-01-01T00:00:00Z',
    }));
    for (let i = 0; i < filler.length; i += 500) {
      const { error } = await adminClient().from('exercise_progress').insert(filler.slice(i, i + 500));
      expect(error, `filler insert failed: ${error?.message}`).toBeNull();
    }

    /* The student: one real exercise, a tutorial step, a lesson board, a slug
       cut from the site, and a win — written AFTER the filler. */
    const parent = await createConfirmedUser({ email: e2eEmail('rowcap-parent'), displayName: 'Parent' });
    created.push(parent.id);
    const { data: kid } = await adminClient()
      .from('child_profiles')
      .insert([{ account_id: parent.id, display_name: 'Zineb' }])
      .select('id');
    const childId = String(kid![0]!['id']);
    const rows = [
      ['mat-du-couloir', 'exercise'],
      ['tutorial:la-tour', 'tutorial'],
      ['lesson:bien-ouvrir-une-partie:occuper-le-centre:0', 'lesson'],
      ['mat-etouffe-cavalier', 'exercise'], // cut in the duplicate audit
    ].map(([slug, kind]) => ({
      child_id: childId,
      exercise_slug: slug,
      kind,
      solved: true,
      attempts: 0,
      hint_used: false,
      solved_at: '2026-02-01T00:00:00Z',
    }));
    await adminClient().from('exercise_progress').insert(rows);
    await adminClient().from('game_results').insert([
      { child_id: childId, id: 'e2e-rowcap-win', level: 'intermediaire', outcome: 'win' },
    ]);

    const prof = await createConfirmedUser({ email: e2eEmail('rowcap-prof'), displayName: 'Prof' });
    created.push(prof.id);
    const { error: roleError } = await adminClient().rpc('admin_set_role', { target_id: prof.id, new_role: 'prof' });
    expect(roleError, `admin_set_role failed: ${roleError?.message}`).toBeNull();
    await followMagicLink(page, prof.email);
    await reachAccountPage(page);

    await page.goto(`/admin/eleve/?id=${childId}`);
    await expect(page.getByTestId('admin')).toHaveAttribute('data-state', 'staff', { timeout: 20_000 });

    const catalogue = JSON.parse(
      (await page.locator('[data-ledger-catalogue]').textContent()) ?? '{}',
    ) as LedgerCatalogue;
    const exercises = Object.fromEntries(rows.map((r) => [r.exercise_slug, { solved: true, hintUsed: false }]));
    const expected = computeLedger(catalogue, { exercises, games: { intermediaire: { wins: 1 } } });
    expect(expected.points, 'the fixture scores nothing — it proves nothing').toBeGreaterThan(0);
    expect(expected.solvedExercises).toBe(1);

    await expect(page.locator('[data-stat="points"]'), 'the prof read a truncated total').toHaveText(
      String(expected.points),
      { timeout: 20_000 },
    );
    await expect(
      page.locator('[data-stat="solved"]'),
      'tutorial steps, lesson boards or a cut slug were counted as exercises',
    ).toHaveText('1');

    /* The class list: the same two numbers on the student's row. */
    await page.goto('/admin/eleves/');
    const link = page.locator(`a[href="/admin/eleve/?id=${childId}"]`);
    await expect(link).toBeVisible({ timeout: 20_000 });
    const cells = page.locator('tr').filter({ has: link }).locator('td.num');
    /* solved · lessons · points — in that column order. */
    await expect(cells.nth(0), 'the class list counted rows as exercises').toHaveText('1');
    await expect(cells.nth(2), 'the class list read a truncated total').toHaveText(String(expected.points));
  });
});
