import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { movePiece, typeMove } from './helpers/board';
import { engineWaiting, holdEngine, releaseEngine, scriptEngine } from './helpers/fake-engine';

/**
 * FULL-SCREEN PLAY on `/jouer/` — the board and its controls, and a way out.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * TWO PATHS, CHOSEN BY FEATURE (`src/components/board/useFullscreen.ts`):
 *
 *   'native'  the element Fullscreen API — desktop browsers, Android, iPad.
 *   'focus'   a CSS focus mode for a browser WITHOUT it — the iPhone, where
 *             Safari (and every iOS browser, all WebKit) offers fullscreen to
 *             `<video>` alone. Header, footer and bottom bar are hidden and
 *             the shell is fixed over the viewport.
 *
 * ⚠️ THE FOCUS MODE IS TESTED BY TAKING THE API AWAY, ON EVERY PROJECT.
 * Playwright's WebKit is desktop WebKit under phone emulation, not iPhone
 * Safari, and it is not known to lack the API — so waiting for the fallback
 * to "happen" on the iphone-13 project would test nothing. `withoutNativeApi`
 * removes it the way an iPhone lacks it, and the iphone-13 lane then proves
 * WebKit lays the fallback out at phone size.
 *
 * ⚠️ THE NATIVE PATH IS ASSERTED ON CHROMIUM ONLY, by name. Headless Chromium
 * grants element fullscreen to a trusted click; the other engines' headless
 * builds are not something this file should depend on. Where the native path
 * is refused the hook falls back to the focus mode by design — which is
 * exactly why only one engine is allowed to assert "native".
 *
 * ⚠️ THE GAME MUST SURVIVE BOTH. The opponent is SCRIPTED
 * (`helpers/fake-engine.ts`) so the test can hold its reply and enter and
 * leave full screen while it is "thinking" — a race against a real search
 * could not be relied on to be inside that window.
 * ─────────────────────────────────────────────────────────────────────────
 */

const FR = '/jouer/';
const EN = '/en/jouer/';

/** 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 — Black's half, for the scripted engine. */
const ITALIAN = ['e7e5', 'b8c6', 'f8c5', 'g8f6'];

/** Make this page behave like an iPhone: no element Fullscreen API at all. */
async function withoutNativeApi(page: Page) {
  await page.addInitScript(() => {
    for (const name of ['requestFullscreen', 'webkitRequestFullscreen']) {
      try {
        delete (Element.prototype as unknown as Record<string, unknown>)[name];
        delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
      } catch {
        /* non-configurable somewhere — the enabled flags below still say no */
      }
    }
    for (const name of ['fullscreenEnabled', 'webkitFullscreenEnabled']) {
      Object.defineProperty(Document.prototype, name, { configurable: true, get: () => false });
    }
  });
}

async function openPlay(page: Page, path = FR) {
  await page.goto(path);
  const play = page.getByTestId('play');
  await play.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await expect(play).toHaveAttribute('data-ready', 'true', { timeout: 15_000 });
}

async function startGame(page: Page) {
  await page.getByTestId('play-start').click();
  await expect(page.getByTestId('play')).toHaveAttribute('data-phase', 'playing', { timeout: 30_000 });
}

const shell = (page: Page) => page.getByTestId('play-shell');
const toggle = (page: Page) => page.getByTestId('play-screen');

/* ═══ Critical Feature 76 — not pressable before it works ════════════════ */

test.describe('full screen — the toggle is honest about being ready', () => {
  test('ships disabled, and is enabled once the island has hydrated', async ({ page }) => {
    /* Hold every island chunk back so the server-rendered markup is what the
       reader has — the same window `play.spec.ts` opens for the start button. */
    await page.route('**/_astro/*.js', async (route) => {
      await new Promise((r) => setTimeout(r, 3000));
      await route.continue();
    });
    await page.goto(FR, { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('play')).toHaveAttribute('data-ready', 'false');
    await expect(toggle(page)).toBeDisabled();

    await page.getByTestId('play').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await expect(page.getByTestId('play')).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
    await expect(toggle(page)).toBeEnabled();
  });
});

/* ═══ The native path ═════════════════════════════════════════════════════ */

test.describe('full screen — the native API, where it exists', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(
      testInfo.project.name !== 'chromium',
      'native element fullscreen is asserted on headless Chromium only; the focus mode runs everywhere',
    );
  });

  test('enters with the button, and leaves with the button or when the browser leaves', async ({ page }) => {
    await openPlay(page);
    await toggle(page).click();
    await expect(shell(page)).toHaveAttribute('data-screen', 'native');
    expect(
      await page.evaluate(() => document.fullscreenElement?.getAttribute('data-testid')),
      'the element in full screen is not the play shell',
    ).toBe('play-shell');
    await expect(toggle(page)).toHaveText('Quitter le plein écran');
    await expect(toggle(page)).toHaveAttribute('aria-keyshortcuts', 'Escape');

    await toggle(page).click();
    await expect(shell(page)).toHaveAttribute('data-screen', 'off');
    /* POLLED: the button flips the mode at once, and `exitFullscreen()` lands
       a moment later. Read once, it raced — flaky in gate 49829571566. */
    await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);

    /* ⚠️ ESCAPE IN NATIVE FULL SCREEN BELONGS TO THE BROWSER, and headless
       Chromium consumes the key WITHOUT leaving full screen — the first gate
       (run 49824880399) saw `data-screen` stay "native" with the press
       delivered. A real browser leaves, fires `fullscreenchange`, and the hook
       follows. That following is the page's half, so the spec makes the
       browser leave the way Escape does and checks the page notices. The
       hook's OWN Escape handler is proved by the focus-mode test below. */
    await toggle(page).click();
    await expect(shell(page)).toHaveAttribute('data-screen', 'native');
    await page.evaluate(() => document.exitFullscreen());
    await expect(shell(page)).toHaveAttribute('data-screen', 'off');
    await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
    await expect(toggle(page)).toHaveText('Plein écran');
  });

  test('the board sizes to the smaller viewport dimension', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await scriptEngine(page, ITALIAN);
    await openPlay(page);
    await startGame(page);
    await toggle(page).click();
    await expect(shell(page)).toHaveAttribute('data-screen', 'native');

    const board = (await page.locator('.mcc-board').boundingBox())!;
    /* 800 high: the board takes the height, less the two rows and the
       padding — far past the 34rem it is capped at on the page. */
    expect(board.height, `the board is ${board.height}px in an 800px-high screen`).toBeGreaterThan(800 * 0.8);
    expect(board.y + board.height).toBeLessThanOrEqual(800);
  });

  /* Native full screen paints the shell and nothing else. The toast is moved
     into it while native is on (useFullscreen.ts), and back out on exit. */
  test('a win in full screen shows the achievement toast INSIDE full screen', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    // 1.e4 e5 2.Bc4 Nc6 3.Qh5 Nf6 4.Qxf7# — a first win at the default level.
    await scriptEngine(page, ['e7e5', 'b8c6', 'g8f6']);
    await openPlay(page);
    await startGame(page);
    await toggle(page).click();
    await expect(shell(page)).toHaveAttribute('data-screen', 'native');

    for (const [move, reply] of [
      ['e4', /e5/],
      ['Bc4', /Cc6/],
      ['Qh5', /Cf6/],
    ] as const) {
      await typeMove(page, move, 30_000);
      await expect(page.getByTestId('play-move-list')).toContainText(reply, { timeout: 30_000 });
      await expect(page.getByTestId('play')).toHaveAttribute('data-thinking', 'false', { timeout: 30_000 });
    }
    await typeMove(page, 'Qxf7', 30_000);
    await expect(page.getByTestId('play')).toHaveAttribute('data-phase', 'over', { timeout: 30_000 });

    const toast = page.locator('[data-score-toast]');
    await expect(toast).toHaveAttribute('data-shown', 'true');
    await expect(page.locator('[data-score-toast-name]')).toHaveText(/\S/);
    expect(
      await toast.evaluate((el) => !!document.fullscreenElement?.contains(el)),
      'the toast is outside the full-screen element, so nobody sees it',
    ).toBe(true);
    const box = (await toast.boundingBox())!;
    expect(box.y + box.height, 'the toast is below the screen').toBeLessThanOrEqual(800);
    expect(box.y).toBeGreaterThanOrEqual(0);

    // Leaving hands it back to the page, where the resolver put it.
    await toggle(page).click();
    await expect(shell(page)).toHaveAttribute('data-screen', 'off');
    /* Polled: the move back happens in an effect, a moment after the attribute. */
    await expect
      .poll(() => toast.evaluate((el) => el.isConnected && !el.closest('[data-testid="play-shell"]')))
      .toBe(true);
  });
});

/* ═══ The focus mode — the iPhone's full screen ══════════════════════════ */

test.describe('full screen — the focus mode, where the API is missing', () => {
  test('hides the header, the footer and the bottom bar, and gives them back', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await withoutNativeApi(page);
    await openPlay(page);

    await expect(page.locator('.site-header')).toBeVisible();
    await expect(page.locator('[data-mobile-nav]')).toBeVisible();

    await toggle(page).click();
    await expect(shell(page)).toHaveAttribute('data-screen', 'focus');
    await expect(page.locator('html')).toHaveAttribute('data-play-focus', '');
    await expect(page.locator('.site-header')).toBeHidden();
    await expect(page.locator('.site-footer')).toBeHidden();
    await expect(page.locator('[data-mobile-nav]')).toBeHidden();

    // The shell covers the viewport.
    const box = (await shell(page).boundingBox())!;
    expect(box.x).toBe(0);
    expect(box.y).toBe(0);
    expect(Math.round(box.width)).toBe(390);
    expect(Math.round(box.height)).toBe(844);

    await page.keyboard.press('Escape');
    await expect(shell(page)).toHaveAttribute('data-screen', 'off');
    await expect(page.locator('html')).not.toHaveAttribute('data-play-focus');
    await expect(page.locator('.site-header')).toBeVisible();
    await expect(page.locator('[data-mobile-nav]')).toBeVisible();

    // And the button is the other way out.
    await toggle(page).click();
    await expect(shell(page)).toHaveAttribute('data-screen', 'focus');
    await toggle(page).click();
    await expect(shell(page)).toHaveAttribute('data-screen', 'off');
  });

  /**
   * ⚠️ NOTHING OVERFLOWS AT 360px, PORTRAIT OR LANDSCAPE — and the board, both
   * captured rows and the way out are all on screen.
   */
  for (const size of [
    { width: 360, height: 640 },
    { width: 640, height: 360 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    test(`fits ${size.width}x${size.height}: board, both rows and the way out on screen`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await withoutNativeApi(page);
      await scriptEngine(page, ITALIAN);
      await openPlay(page);
      await startGame(page);
      await toggle(page).click();
      await expect(shell(page)).toHaveAttribute('data-screen', 'focus');

      const inside = async (selector: string) => {
        const b = (await page.locator(selector).first().boundingBox())!;
        expect(b, `${selector} has no box`).not.toBeNull();
        expect(b.x, `${selector} starts left of the screen`).toBeGreaterThanOrEqual(0);
        expect(b.y, `${selector} starts above the screen`).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width, `${selector} runs off the right at ${size.width}px`).toBeLessThanOrEqual(size.width + 0.5);
        expect(b.y + b.height, `${selector} runs off the bottom at ${size.height}px`).toBeLessThanOrEqual(size.height + 0.5);
        return b;
      };
      const board = await inside('.mcc-board');
      await inside('[data-testid="captured-black"]');
      await inside('[data-testid="captured-white"]');
      await inside('[data-testid="play-screen"]');

      /* The board takes the SMALLER dimension: within a few rows of it, not
         the 34rem cap and not a thumbnail. */
      const smaller = Math.min(size.width, size.height);
      expect(board.width, `the board is ${board.width}px on a ${smaller}px side`).toBeGreaterThan(smaller * 0.7);

      const sideways = await shell(page).evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(sideways, 'the full-screen shell scrolls sideways').toBe(0);
      const pageSideways = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(pageSideways, 'the page scrolls sideways').toBe(0);
    });
  }

  test('reads in English', async ({ page }) => {
    await withoutNativeApi(page);
    await openPlay(page, EN);
    await expect(toggle(page)).toHaveText('Full screen');
    await toggle(page).click();
    await expect(toggle(page)).toHaveText('Exit full screen');
  });

  test('has no axe violations in full screen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await withoutNativeApi(page);
    await scriptEngine(page, ITALIAN);
    await openPlay(page);
    await startGame(page);
    await toggle(page).click();
    await expect(shell(page)).toHaveAttribute('data-screen', 'focus');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const summary = results.violations.map((v) => `${v.id} (${v.nodes.length}×): ${v.help}`);
    expect(summary, summary.join('\n')).toEqual([]);
  });
});

/* ═══ The game survives — both paths ═════════════════════════════════════ */

for (const path of ['native', 'focus'] as const) {
  test.describe(`full screen (${path}) — the game survives entering and leaving`, () => {
    test('no reset, no lost move, and the engine keeps thinking', async ({ page }, testInfo) => {
      test.skip(
        path === 'native' && testInfo.project.name !== 'chromium',
        'native element fullscreen is asserted on headless Chromium only',
      );
      if (path === 'focus') await withoutNativeApi(page);
      await scriptEngine(page, ITALIAN);
      await openPlay(page);
      await startGame(page);

      const list = page.getByTestId('play-move-list');
      const play = page.getByTestId('play');
      await typeMove(page, 'e4', 30_000);
      await expect(list).toContainText('e5', { timeout: 30_000 });

      /* Mark the board element. A remount would build a new one, and the
         mark would be gone — a reset the move list alone could hide. */
      await page.locator('cg-board').evaluate((el) => {
        (el as HTMLElement).dataset.survivor = 'yes';
      });

      /* Hold the engine's NEXT reply, play into it: it is now thinking. */
      await holdEngine(page);
      await typeMove(page, 'Nf3', 30_000);
      await expect(play).toHaveAttribute('data-thinking', 'true');
      await expect.poll(() => engineWaiting(page), { timeout: 10_000 }).toBe(true);

      await toggle(page).click();
      await expect(shell(page)).toHaveAttribute('data-screen', path);
      await expect(play).toHaveAttribute('data-phase', 'playing');
      await expect(play).toHaveAttribute('data-thinking', 'true');
      await expect(list).toContainText('Cf3');
      await expect(page.locator('cg-board[data-survivor="yes"]')).toHaveCount(1);

      // The reply lands IN full screen…
      await releaseEngine(page);
      await expect(list).toContainText('Cc6', { timeout: 30_000 });
      await expect(play).toHaveAttribute('data-turn', 'white', { timeout: 30_000 });

      /* …and the board still takes a TAP where it now is. Chessground caches
         its bounds; a stale cache would put this tap on the wrong square. */
      await page.locator('cg-board').evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await movePiece(page, 'f1', 'c4');
      await expect(list).toContainText('Fc4', { timeout: 30_000 });
      await expect(list).toContainText('Fc5', { timeout: 30_000 });

      // The captured rows are there in full screen too.
      await expect(page.getByTestId('captured-white')).toBeVisible();
      await expect(page.getByTestId('captured-black')).toBeVisible();

      // Leave: nothing is lost on the way out either.
      await toggle(page).click();
      await expect(shell(page)).toHaveAttribute('data-screen', 'off');
      await expect(page.locator('cg-board[data-survivor="yes"]')).toHaveCount(1);
      const moves = ((await list.textContent()) ?? '').replace(/\s+/g, ' ');
      // The French page prints French piece letters (C cavalier, F fou).
      for (const san of ['e4', 'e5', 'Cf3', 'Cc6', 'Fc4', 'Fc5']) {
        expect(moves, `${san} was lost across full screen`).toContain(san);
      }
      await expect(play).toHaveAttribute('data-phase', 'playing');
    });
  });
}

/* ═══ Motion — the board stays sober, reduced motion is respected ═══════ */

test.describe('full screen — motion', () => {
  test('nothing on or around the board animates, and the press is instant under reduced motion', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await withoutNativeApi(page);
    await scriptEngine(page, ITALIAN);
    await openPlay(page);
    await startGame(page);
    await toggle(page).click();
    await expect(shell(page)).toHaveAttribute('data-screen', 'focus');

    for (const selector of ['[data-testid="play-shell"]', '.mcc-board', 'cg-board', '.mcc-captured']) {
      const motion = await page
        .locator(selector)
        .first()
        .evaluate((el) => {
          const cs = getComputedStyle(el);
          return { transition: cs.transitionDuration, animation: cs.animationName };
        });
      expect(
        motion.transition.split(',').every((d) => parseFloat(d) === 0),
        `${selector} transitions (${motion.transition}) — the board stays sober`,
      ).toBe(true);
      expect(motion.animation, `${selector} animates`).toBe('none');
    }

    /* The toggle's press is the shared vocabulary; under reduced motion its
       tokens are 1ms — feedback INSTANT, never removed. */
    const press = await toggle(page).evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(
      press.split(',').every((d) => parseFloat(d) <= 0.001),
      `the toggle still transitions for ${press} under reduced motion`,
    ).toBe(true);
  });
});
