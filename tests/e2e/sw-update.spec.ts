import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { scriptEngine } from './helpers/fake-engine';

/**
 * A RETURNING VISITOR GETS THE NEW RELEASE ON THEIR FIRST VISIT, OFFLINE STILL
 * WORKS, AND A NEW WORKER NEVER INTERRUPTS A GAME.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * Before `public/sw-navigation.js`, Workbox's precache route answered every
 * navigation from the cache. After a deploy a returning visitor got the
 * PREVIOUS release, while the new worker installed behind it, and the new one
 * only on the visit after (Seàn needed a hard reload to see v0.36.0's
 * full-screen button). Measured on the live v0.36.1 worker: second visit
 * `fromServiceWorker: true`, the network asked 0 times.
 *
 * ⚠️ A RELEASE IS SIMULATED, NOT DEPLOYED. After the worker controls the page,
 * the "network" answers `/jouer/` with the same page plus a marker. In
 * Chromium, `context.route()` sees the WORKER's fetches too (checked against
 * production: the fixed worker hit the route once, the old one never did), so
 * the marker reaches the reader only if the worker asked the network. With
 * the old cache-first worker this test fails at "network asked".
 *
 * ⚠️ CHROMIUM ONLY, by name. It is the engine Playwright drives service
 * workers in fully (routing worker fetches, offline for worker fetches). The
 * worker code is plain standards JS; the property is not engine-specific,
 * the instrument is.
 * ─────────────────────────────────────────────────────────────────────────
 */

test.skip(({ browserName }) => browserName !== 'chromium', 'service-worker routing is asserted on Chromium');

/** The page is controlled AND the precache holds a page this test never opened. */
async function controlledAndPrecached(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60_000 });
  await page.waitForFunction(
    async () => !!(await caches.match('/exercices/index.html', { ignoreSearch: true })),
    null,
    { timeout: 60_000 },
  );
}

/** From now on the network serves `path` with a marker: "the new release". */
async function newRelease(context: BrowserContext, baseURL: string, path: string) {
  const seen = { count: 0 };
  await context.route(new URL(path, baseURL).href, async (route) => {
    seen.count++;
    const response = await route.fetch();
    const html = await response.text();
    /* `</head><body`, never the first "<body": the head script's own comment
       says "before <body> exists", and a marker there is invisible. */
    const marked = html.replace(/<\/head>\s*<body/, '</head><body data-new-release="yes"');
    expect(marked, 'the marker found no </head><body to attach to').not.toBe(html);
    await route.fulfill({ response, body: marked });
  });
  return seen;
}

test.describe('the service worker after a release', () => {
  /* Installing precaches the whole site, twice in the last test. */
  test.setTimeout(120_000);

  test('a returning visitor gets the new page on the FIRST visit, not the one after', async ({
    page,
    context,
    baseURL,
  }) => {
    await page.goto('/jouer/');
    await controlledAndPrecached(page);

    const network = await newRelease(context, baseURL!, '/jouer/');
    const response = await page.goto('/jouer/');

    expect(response?.fromServiceWorker(), 'the page did not come through the worker').toBe(true);
    expect(network.count, 'the worker answered from its cache without asking the network').toBe(1);
    await expect(page.locator('body')).toHaveAttribute('data-new-release', 'yes');
  });

  test('offline, pages still come from the precache — visited or not', async ({ page, context }) => {
    await page.goto('/jouer/');
    await controlledAndPrecached(page);

    await context.setOffline(true);
    for (const [path, heading] of [
      ['/jouer/', /Jouer contre l’ordinateur|Jouer contre l'ordinateur/],
      ['/exercices/', /Exercices/], // never opened in this test: precached, not visited
      ['/', /Mogador Chess Club/],
    ] as const) {
      await page.goto(path);
      await expect(page.locator('h1').first(), `${path} offline`).toHaveText(heading);
    }
    await context.setOffline(false);
  });

  test('a new worker taking control does NOT reload the page or touch a game', async ({ page }) => {
    await scriptEngine(page, ['e7e5', 'b8c6', 'g8f6']);
    await page.goto('/jouer/');
    await controlledAndPrecached(page);

    const play = page.getByTestId('play');
    await play.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await expect(play).toHaveAttribute('data-ready', 'true', { timeout: 15_000 });
    await page.getByTestId('play-start').click();
    await expect(play).toHaveAttribute('data-phase', 'playing', { timeout: 30_000 });

    /* A mark only this document has: a reload would lose it. */
    await page.evaluate(() => ((window as unknown as { __sameDocument: boolean }).__sameDocument = true));

    /* "A release": a new script URL makes the browser install a new worker,
       which skips waiting and claims this page, which is exactly what a
       deploy's new sw.js does. (Checked against production: controllerchange
       in 1.7 s, same document.) */
    const { before, after } = await page.evaluate(async () => {
      const before = navigator.serviceWorker.controller?.scriptURL ?? '';
      const changed = new Promise<string>((resolve) =>
        navigator.serviceWorker.addEventListener(
          'controllerchange',
          () => resolve(navigator.serviceWorker.controller?.scriptURL ?? ''),
          { once: true },
        ),
      );
      await navigator.serviceWorker.register('/sw.js?release=2');
      return { before, after: await changed };
    });
    expect(before, 'there was no worker in control before the update').not.toBe('');
    expect(after, 'the new worker did not take control').toContain('release=2');

    // Let any reload a listener might have queued actually happen.
    await page.waitForTimeout(1_000);
    expect(
      await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument === true),
      'the page reloaded when the new worker took control',
    ).toBe(true);
    await expect(play).toHaveAttribute('data-phase', 'playing');
  });
});
