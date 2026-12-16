import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { typeMove } from './helpers/board';
import { scriptEngine } from './helpers/fake-engine';

/**
 * THE CAPTURED ROWS on `/jouer/` — two rows beside the board, one per side.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * The opponent here is SCRIPTED (`helpers/fake-engine.ts`): a capture, and
 * above all a promotion followed by the capture of the promoted piece, cannot
 * be played against a random Débutant. The real engine is `play.spec.ts`'s
 * business.
 *
 * ⚠️ THE RULE THIS FILE EXISTS FOR: A PROMOTED PAWN THAT IS CAPTURED IS A PAWN
 * LOST. The line below promotes on a8 by taking the rook and has Black take
 * the new queen at once. Black's row must show ONE WHITE PAWN — a queen there
 * would mean the row reads chess.js's `captured: 'q'` instead of the history.
 * `scripts/check-captures.mjs` proves the rule over thousands of random games;
 * this proves the page shows what the rule says.
 *
 * ⚠️ THE ROWS ARE DERIVED, NEVER STORED. Nothing under `localStorage` may
 * mention them, and a new game starts with none.
 * ─────────────────────────────────────────────────────────────────────────
 */

const FR = '/jouer/';
const EN = '/en/jouer/';

/** Black's replies to 1.e4 2.exd5 3.dxc6 4.cxb7 5.bxa8=D — ending 5…Qxa8. */
const PROMOTION_LINE = ['d7d5', 'c7c6', 'b8a6', 'c8d7', 'd8a8'];

async function openGame(page: Page, path: string) {
  await page.goto(path);
  const play = page.getByTestId('play');
  await play.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await expect(play).toHaveAttribute('data-ready', 'true', { timeout: 15_000 });
  await page.getByTestId('play-start').click();
  await expect(play).toHaveAttribute('data-phase', 'playing', { timeout: 30_000 });
}

/** Play a move and wait until the scripted reply has landed. */
async function moveAndWait(page: Page, text: string, reply: RegExp) {
  await typeMove(page, text, 30_000);
  await expect(page.getByTestId('play-move-list')).toContainText(reply, { timeout: 30_000 });
  await expect(page.getByTestId('play')).toHaveAttribute('data-thinking', 'false', { timeout: 30_000 });
}

/** The classes of the pieces drawn in one row, in order. */
const drawn = (page: Page, side: 'white' | 'black') =>
  page
    .getByTestId(`captured-${side}`)
    .locator('.mcc-captured-piece')
    .evaluateAll((els) => els.map((el) => el.className.replace('mcc-captured-piece ', '')));

test.describe('captured pieces — derived from the moves', () => {
  test('a capture appears in the taker\'s row, with the lead beside it', async ({ page }) => {
    await scriptEngine(page, PROMOTION_LINE);
    await openGame(page, FR);

    // Nothing taken yet: the rows are there, empty, and say so.
    await expect(page.getByTestId('captured-white-text')).toHaveText('Les blancs n’ont rien pris.');
    await expect(page.getByTestId('captured-black-text')).toHaveText('Les noirs n’ont rien pris.');

    await moveAndWait(page, 'e4', /d5/);
    await moveAndWait(page, 'exd5', /c6/);

    expect(await drawn(page, 'white')).toEqual(['pawn black']);
    await expect(page.getByTestId('captured-white-lead')).toHaveText('+1');
    await expect(page.getByTestId('captured-black-lead')).toHaveCount(0);
    await expect(page.getByTestId('captured-white-text')).toHaveText(
      'Les blancs ont pris : pion. Avance matérielle : 1.',
    );
  });

  test('a promoted pawn that is captured counts as a PAWN lost, not a queen', async ({ page }) => {
    await scriptEngine(page, PROMOTION_LINE);
    await openGame(page, FR);

    await moveAndWait(page, 'e4', /d5/);
    await moveAndWait(page, 'exd5', /c6/);
    await moveAndWait(page, 'dxc6', /Na6|Ca6/);
    await moveAndWait(page, 'cxb7', /Bd7|Fd7/);
    // The pawn takes the rook and becomes a queen; Black takes the queen.
    await moveAndWait(page, 'bxa8=D', /Qxa8|Dxa8/);

    expect(await drawn(page, 'white'), 'White took the rook and three pawns, highest value first').toEqual([
      'rook black',
      'pawn black',
      'pawn black',
      'pawn black',
    ]);
    expect(
      await drawn(page, 'black'),
      'Black took the promoted queen — it must be counted as the PAWN it started as',
    ).toEqual(['pawn white']);

    /* +7: White is up a rook and three pawns (8) and has lost one pawn — the
       one that became the queen. The board says the same. */
    await expect(page.getByTestId('captured-white-lead')).toHaveText('+7');
    await expect(page.getByTestId('captured-white-text')).toHaveText(
      'Les blancs ont pris : tour, trois pions. Avance matérielle : 7.',
    );
    await expect(page.getByTestId('captured-black-text')).toHaveText('Les noirs ont pris : pion.');
  });

  test('the rows are not stored, and a new game starts without them', async ({ page }) => {
    await scriptEngine(page, PROMOTION_LINE);
    await openGame(page, FR);
    await moveAndWait(page, 'e4', /d5/);
    await moveAndWait(page, 'exd5', /c6/);
    await expect(page.getByTestId('captured-white-lead')).toHaveText('+1');

    const keys = await page.evaluate(() =>
      Object.keys(localStorage).filter((k) => /captur|material/i.test(k + localStorage.getItem(k))),
    );
    expect(keys, 'something about captures was written to localStorage').toEqual([]);

    await page.getByTestId('play-resign').click();
    await page.getByTestId('play-new').click();
    await expect(page.getByTestId('play')).toHaveAttribute('data-phase', 'setup');
    await expect(page.getByTestId('captured-white')).toHaveCount(0);
  });

  test('the opponent\'s row is above the board and the reader\'s below', async ({ page }) => {
    await scriptEngine(page, PROMOTION_LINE);
    await openGame(page, FR);
    const top = (await page.getByTestId('captured-black').boundingBox())!;
    const board = (await page.locator('.mcc-board').boundingBox())!;
    const bottom = (await page.getByTestId('captured-white').boundingBox())!;
    expect(top.y + top.height, 'the opponent row is not above the board').toBeLessThanOrEqual(board.y + 1);
    expect(bottom.y, 'the reader row is not below the board').toBeGreaterThanOrEqual(board.y + board.height - 1);
  });

  test('reads in English', async ({ page }) => {
    await scriptEngine(page, PROMOTION_LINE);
    await openGame(page, EN);
    await expect(page.getByTestId('captured-black-text')).toHaveText('Black has taken nothing.');
    await moveAndWait(page, 'e4', /d5/);
    await moveAndWait(page, 'exd5', /c6/);
    await expect(page.getByTestId('captured-white-text')).toHaveText(
      'White has taken: pawn. Material lead: 1.',
    );
  });
});

/* ═══ Four themes, two modes: the current set, on an audited colour ═════ */

const THEMES = [
  { id: 'bois', pieces: 'merida' },
  { id: 'marbre', pieces: 'kiwen-suwi' },
  { id: 'souiri', pieces: 'chessnut' },
  { id: 'terminal', pieces: 'cburnett' },
] as const;

test.describe('captured pieces — every theme', () => {
  for (const theme of THEMES) {
    for (const mode of ['light', 'dark'] as const) {
      test(`${theme.id} ${mode}: the theme's own pieces, on the board's light square, AA`, async ({
        page,
      }) => {
        await page.addInitScript(
          ([id, m]) => localStorage.setItem('mcc:theme:v1', JSON.stringify({ mode: m, theme: id })),
          [theme.id, mode] as const,
        );
        await scriptEngine(page, PROMOTION_LINE);
        await openGame(page, FR);
        await moveAndWait(page, 'e4', /d5/);
        await moveAndWait(page, 'exd5', /c6/);

        await expect(page.locator('html')).toHaveClass(new RegExp(`\\bpieces-${theme.pieces}\\b`));

        const piece = page.getByTestId('captured-white').locator('.mcc-captured-piece').first();
        /* ⚠️ THE RESOLVED IMAGE, NOT THE RULE. A selector the set's stylesheet
           does not carry leaves an empty box and no error anywhere. */
        const image = await piece.evaluate((el) => getComputedStyle(el).backgroundImage);
        expect(image, `no ${theme.pieces} artwork reached the captured piece`).toMatch(/^url\(/);

        /* The tray is painted with the board's light square — the colour
           check-contrast.mjs proves this set against. Compared RESOLVED, so an
           unknown custom property (which fails silently) cannot pass. */
        const [tray, square] = await Promise.all([
          page
            .getByTestId('captured-white')
            .locator('.mcc-captured-tray')
            .evaluate((el) => getComputedStyle(el).backgroundColor),
          page.locator('cg-board').evaluate((el) => getComputedStyle(el).backgroundColor),
        ]);
        expect(tray, 'the tray is not the board’s light square').toBe(square);

        const results = await new AxeBuilder({ page })
          .include('[data-testid="play-shell"]')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze();
        const summary = results.violations.map((v) => `${v.id} (${v.nodes.length}×): ${v.help}`);
        expect(summary, summary.join('\n')).toEqual([]);
      });
    }
  }
});
