import { test, expect, type Page } from '@playwright/test';
import { createConfirmedUser, deleteUser, e2eEmail } from './helpers/supabase-admin';
import { AUTH_ENABLED, AUTH_OFF_REASON } from './helpers/auth-mode';
import { followMagicLink, reachAccountPage } from './helpers/auth';

/**
 * The staff door — « Séance du jour » one tap from home and from /moi/ (v0.42).
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ "STAFF ONLY" MEANS ABSENT, NOT HIDDEN. For a guest and for a learner the
 * pages must hold NO element pointing at /admin/ — counted in the DOM, where a
 * `hidden` link would still be found. `<html data-staff-entry>` says when the
 * decision has been made, so "none" is asserted after it, never before.
 *
 * ⚠️ A GUEST MAKES NO REQUEST to Supabase to find that out (the guest
 * zero-request rule) — asserted on the network log.
 *
 * The accounts-OFF half (nothing built at all) is in `auth-disabled.spec.ts`,
 * which is what the OFF sliver runs.
 * ═════════════════════════════════════════════════════════════════════════
 */

const PAGES = ['/', '/moi/', '/en/', '/en/moi/'] as const;

test.describe('staff entry', () => {
  test.skip(!AUTH_ENABLED, AUTH_OFF_REASON);
  test.describe.configure({ mode: 'default' });

  const created: string[] = [];
  const email = { prof: '', admin: '', learner: '' };

  test.beforeAll(async () => {
    email.prof = e2eEmail('staffdoor-prof');
    email.admin = e2eEmail('staffdoor-admin');
    email.learner = e2eEmail('staffdoor-learner');
    for (const [role, address] of [
      ['prof', email.prof],
      ['admin', email.admin],
      ['eleve', email.learner],
    ] as const) {
      const user = await createConfirmedUser({ email: address, displayName: 'Porte', locale: 'fr', role });
      created.push(user.id);
    }
  });

  test.afterAll(async () => {
    for (const id of created) await deleteUser(id);
  });

  async function signIn(page: Page, address: string) {
    await followMagicLink(page, address);
    await reachAccountPage(page);
  }

  async function decided(page: Page, path: string, expected: 'shown' | 'absent') {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('data-staff-entry', expected, { timeout: 20_000 });
  }

  test('a guest has no staff door anywhere, and asks Supabase nothing', async ({ page }) => {
    const calls: string[] = [];
    page.on('request', (req) => {
      if (/\/(rest|auth)\/v1\//.test(req.url())) calls.push(req.url());
    });
    for (const path of PAGES) {
      await decided(page, path, 'absent');
      await expect(page.locator('a[href="/admin/"]'), `${path} links to /admin/ for a guest`).toHaveCount(0);
      await expect(page.locator('[data-testid="home-staff"], [data-testid="hub-staff"]')).toHaveCount(0);
    }
    expect(calls, 'a guest contacted Supabase').toEqual([]);
  });

  test('a signed-in learner has no staff door either', async ({ page }) => {
    await signIn(page, email.learner);
    for (const path of PAGES) {
      await decided(page, path, 'absent');
      await expect(page.locator('a[href="/admin/"]'), `${path} links to /admin/ for a learner`).toHaveCount(0);
    }
  });

  test('a prof on a phone: one tap from home opens « Séance du jour »', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, email.prof);
    await decided(page, '/', 'shown');
    const door = page.getByTestId('home-staff');
    await expect(door).toBeVisible();
    await expect(door).toHaveAttribute('href', '/admin/');
    const box = await door.boundingBox();
    expect(box && box.height >= 48 && box.width >= 48, 'the staff door is under 48px').toBe(true);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, 'the home page scrolls sideways').toBeLessThanOrEqual(0);

    await door.click();
    await page.waitForURL(/\/admin\/$/);
    await expect(page.getByTestId('admin')).toHaveAttribute('data-state', 'staff', { timeout: 20_000 });
    await expect(page.getByTestId('today')).toBeVisible();

    await decided(page, '/moi/', 'shown');
    await expect(page.getByTestId('hub-staff').locator('a')).toHaveAttribute('href', '/admin/');
  });

  test('an admin gets it too, on a desktop home and on /en/moi/', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await signIn(page, email.admin);
    await decided(page, '/', 'shown');
    await expect(page.getByTestId('home-staff')).toBeVisible();
    await decided(page, '/en/moi/', 'shown');
    await expect(page.getByTestId('hub-staff')).toBeVisible();
  });
});
