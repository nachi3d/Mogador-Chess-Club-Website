import { test, expect, type Page } from '@playwright/test';
import { typeMove } from './helpers/board';
import { scriptEngine } from './helpers/fake-engine';

/**
 * THE MOVE LIST ON `/jouer/` PRINTS THE PAGE'S LANGUAGE.
 *
 * The French page writes moves with French piece letters — R roi, D dame,
 * T tour, F fou, C cavalier — as the lessons do and as the move field takes
 * them. The list used to print standard SAN (`Nc6`) beside a field that had
 * just accepted `Cc6`. The rule is `@lib/chess/san-display`; its round trip
 * (printed text → move field → the same move) is proved by check-captures.
 *
 * The line touches all five piece letters and castling, and both sides of the
 * one letter that collides: R is the king in French and the rook in English,
 * so `Te1` (the rook) and `Re7` (the king) both appear.
 *
 * What a screen reader hears is the printed text: nothing in the list may
 * carry an aria-label or a hidden English twin.
 */

const FR = '/jouer/';
const EN = '/en/jouer/';

/* 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.O-O Qf6 5.Re1 Ke7 — Black's half. */
const REPLIES = ['e7e5', 'b8c6', 'f8c5', 'd8f6', 'e8e7'];

async function openGame(page: Page, path: string) {
  await page.goto(path);
  const play = page.getByTestId('play');
  await play.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await expect(play).toHaveAttribute('data-ready', 'true', { timeout: 15_000 });
  await page.getByTestId('play-start').click();
  await expect(play).toHaveAttribute('data-phase', 'playing', { timeout: 30_000 });
}

async function playLine(page: Page, typed: readonly string[], replies: readonly string[]) {
  const list = page.getByTestId('play-move-list');
  for (const [i, move] of typed.entries()) {
    await typeMove(page, move, 30_000);
    await expect(list).toContainText(replies[i]!, { timeout: 30_000 });
    await expect(page.getByTestId('play')).toHaveAttribute('data-thinking', 'false', { timeout: 30_000 });
  }
}

const printed = (page: Page) =>
  page.getByTestId('play-move-list').locator('.mcc-move').allTextContents();

test.describe('the /jouer/ move list speaks the page’s language', () => {
  test('French page: French piece letters, in the list and to a screen reader', async ({ page }) => {
    await scriptEngine(page, REPLIES);
    await openGame(page, FR);
    /* Typed in French, as a French reader would. */
    await playLine(page, ['e4', 'Cf3', 'Fc4', 'O-O', 'Te1'], ['e5', 'Cc6', 'Fc5', 'Df6', 'Re7']);

    expect(await printed(page)).toEqual(['e4', 'e5', 'Cf3', 'Cc6', 'Fc4', 'Fc5', 'O-O', 'Df6', 'Te1', 'Re7']);

    const list = page.getByTestId('play-move-list');
    await expect(list.locator('[aria-label], [aria-hidden="true"]')).toHaveCount(0);
    const spoken = await list.ariaSnapshot();
    for (const san of ['Cf3', 'Cc6', 'Fc4', 'Df6', 'Te1', 'Re7']) expect(spoken).toContain(san);
    for (const san of ['Nf3', 'Nc6', 'Bc4', 'Qf6', 'Re1', 'Ke7']) expect(spoken).not.toContain(san);
  });

  test('English page: standard letters', async ({ page }) => {
    await scriptEngine(page, REPLIES);
    await openGame(page, EN);
    await playLine(page, ['e4', 'Nf3', 'Bc4', 'O-O', 'Re1'], ['e5', 'Nc6', 'Bc5', 'Qf6', 'Ke7']);

    expect(await printed(page)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O', 'Qf6', 'Re1', 'Ke7']);
    const spoken = await page.getByTestId('play-move-list').ariaSnapshot();
    expect(spoken).toContain('Ke7');
    expect(spoken).not.toContain('Cf3');
  });

  test('a resumed game comes back in the page’s language', async ({ page }) => {
    await scriptEngine(page, REPLIES);
    await openGame(page, FR);
    await playLine(page, ['e4', 'Cf3'], ['e5', 'Cc6']);
    await page.reload();
    const play = page.getByTestId('play');
    await play.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.getByTestId('play-resume-continue').click();
    await expect(play).toHaveAttribute('data-phase', 'playing', { timeout: 30_000 });
    expect(await printed(page)).toEqual(['e4', 'e5', 'Cf3', 'Cc6']);
  });
});
