import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { decodeMatrix, decodePng, sampleModules } from './helpers/qr';

/**
 * The share sheet (`src/components/share/`).
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ THE QR CODE IS DECODED FROM A SCREENSHOT, NOT READ FROM THE SVG. What a
 * phone camera sees is the element as PAINTED, after every theme, mode and
 * stylesheet — so the decode runs in all four themes × both modes, and a theme
 * that dimmed, inverted or re-backgrounded the code would fail here.
 *
 * ⚠️ THE EXPECTED URL COMES FROM `src/config/site.ts`, read as text — never
 * from `src/data/share-qr.json`, which is the generator's own output and would
 * agree with any bug in it.
 * ═════════════════════════════════════════════════════════════════════════
 */

const siteSource = readFileSync(join(process.cwd(), 'src/config/site.ts'), 'utf8');
const configured = /^\s{2}url: '(https:\/\/[^']+)',$/m.exec(siteSource)?.[1]?.replace(/\/$/, '');
if (!configured) throw new Error('could not read site.url from src/config/site.ts');
const HOME = { fr: `${configured}/`, en: `${configured}/en/` } as const;

const KEY = 'mcc:theme:v1';
const THEMES = ['bois', 'marbre', 'souiri', 'terminal'] as const;
const MODES = ['light', 'dark'] as const;

async function seedTheme(page: Page, theme: string, mode: string) {
  await page.addInitScript(
    ([key, raw]) => {
      try {
        window.localStorage.setItem(key as string, raw as string);
      } catch {
        /* broken storage has its own spec */
      }
    },
    [KEY, JSON.stringify({ theme, mode })] as const,
  );
}

async function openSheet(page: Page, testid = 'share-open-footer') {
  const trigger = page.getByTestId(testid);
  await trigger.scrollIntoViewIfNeeded();
  await expect(trigger).toHaveAttribute('data-ready', 'true');
  await trigger.click();
  const dialog = page.locator('[data-share-dialog]');
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Screenshot the painted code and decode it. */
async function readQr(page: Page): Promise<{ text: string; quietLight: boolean }> {
  const img = page.locator('[data-share-qr]');
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  const size = await img.evaluate(async (el: HTMLImageElement) => {
    const svg = await (await fetch(el.src)).text();
    return Number(/viewBox="0 0 (\d+)/.exec(svg)?.[1] ?? 0);
  });
  const raster = decodePng(await img.screenshot({ animations: 'disabled' }));
  const { matrix, quietLight } = sampleModules(raster, size, 4);
  return { text: decodeMatrix(matrix), quietLight };
}

test.describe('the share sheet', () => {
  test('every trigger ships disabled, and is enabled only by its script', async ({ page, request }) => {
    for (const path of ['/', '/club/', '/en/']) {
      const html = await (await request.get(path)).text();
      const triggers = html.match(/<button[^>]*data-share-open[^>]*>/g) ?? [];
      expect(triggers.length, `${path} renders a share trigger`).toBeGreaterThan(0);
      for (const tag of triggers) expect(tag, `${path}: ${tag}`).toMatch(/\sdisabled(\s|>|=)/);
    }
    await page.goto('/');
    await expect(page.getByTestId('share-open-footer')).toBeEnabled();
  });

  for (const theme of THEMES) {
    for (const mode of MODES) {
      test(`the code scans to the configured home page — ${theme}/${mode}`, async ({ page }) => {
        await seedTheme(page, theme, mode);
        await page.goto('/');
        await openSheet(page);
        const { text, quietLight } = await readQr(page);
        expect(text).toBe(HOME.fr);
        expect(quietLight, 'the quiet zone is light, whatever the theme').toBe(true);
      });
    }
  }

  test('English readers get the English home page — in the code AND in the text', async ({ page }) => {
    await page.goto('/en/');
    const dialog = await openSheet(page);
    expect((await readQr(page)).text).toBe(HOME.en);
    await expect(dialog.locator('[data-share-url]')).toHaveText(HOME.en);
  });

  test('it shares the HOME page, never the page it was opened on', async ({ page }) => {
    await page.goto('/pieges/');
    const first = page.locator('a[href^="/pieges/"]:not([href="/pieges/"])').first();
    await page.goto((await first.getAttribute('href'))!);
    const dialog = await openSheet(page);
    expect((await readQr(page)).text).toBe(HOME.fr);
    await expect(dialog.locator('[data-share-url]')).toHaveText(HOME.fr);
    const wa = await dialog.locator('[data-share-whatsapp]').getAttribute('href');
    expect(decodeURIComponent(wa!.split('?text=')[1]!)).toContain(HOME.fr);
    expect(decodeURIComponent(wa!)).not.toContain('/pieges/');
  });

  test('WhatsApp is outbound: no recipient number', async ({ page }) => {
    await page.goto('/');
    const dialog = await openSheet(page);
    const href = await dialog.locator('[data-share-whatsapp]').getAttribute('href');
    expect(href).toMatch(/^https:\/\/wa\.me\/\?text=/);
  });

  test('copy puts the home address on the clipboard', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'clipboard permissions are a Chromium API in Playwright');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/');
    const dialog = await openSheet(page);
    await dialog.locator('[data-share-copy]').click();
    await expect(dialog.locator('[data-share-status]')).not.toBeEmpty();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(HOME.fr);
  });

  test('the native share button appears only where navigator.share exists', async ({ page }) => {
    await page.goto('/');
    const dialog = await openSheet(page);
    const has = await page.evaluate(() => typeof navigator.share === 'function');
    if (has) await expect(dialog.locator('[data-share-native]')).toBeVisible();
    else await expect(dialog.locator('[data-share-native]')).toBeHidden();
  });

  test('opening it requests nothing from anybody else', async ({ page }) => {
    const foreign: string[] = [];
    page.on('request', (r) => {
      if (new URL(r.url()).hostname !== 'localhost') foreign.push(r.url());
    });
    await page.goto('/');
    await openSheet(page);
    await readQr(page);
    expect(foreign).toEqual([]);
  });

  for (const width of [390, 1280]) {
    test(`reachable at ${width}px — footer and Club`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/club/');
      for (const id of ['share-open-club', 'share-open-footer']) {
        const dialog = await openSheet(page, id);
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
      }
    });
  }

  test('the close button closes it and gives focus back', async ({ page }) => {
    await page.goto('/club/');
    const dialog = await openSheet(page, 'share-open-club');
    await dialog.locator('[data-share-close]').click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId('share-open-club')).toBeFocused();
  });

  for (const mode of MODES) {
    test(`the open sheet passes axe — ${mode}`, async ({ page }) => {
      await seedTheme(page, 'bois', mode);
      await page.goto('/');
      await openSheet(page);
      const results = await new AxeBuilder({ page })
        .include('[data-share-dialog]')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
});
