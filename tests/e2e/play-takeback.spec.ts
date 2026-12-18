import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { typeMove } from './helpers/board';
import { engineStopped, engineWaiting, holdEngine, releaseEngine, scriptEngine } from './helpers/fake-engine';

/**
 * "ANNULER LE COUP" — TAKE BACK A MOVE, DÉBUTANT ONLY (v0.38).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * What the student sees and what it costs them:
 *
 *   - offered at Débutant only, disabled while there is nothing to take back;
 *   - the FIRST press of a game says, in one sentence, that the game will earn
 *     no points — and changes nothing until "Annuler quand même";
 *   - it takes back the student's move and the engine's reply; pressed while
 *     the engine is thinking it takes back the student's move and STOPS the
 *     search, and the next search is answered for its own position;
 *   - it works in full screen;
 *   - the game is marked: on the board, after a reload, in /progres/, and in
 *     the counters, where it is absent — so it scores nothing.
 *
 * The rule (how many plies, from any position) is proved over random games by
 * `scripts/check-captures.mjs`; that a marked game never reaches a counter, a
 * queue or a cloud row, by `scripts/check-sync.mjs`. The engine here is
 * SCRIPTED (`helpers/fake-engine.ts`), and answers `stop` the way Stockfish
 * does — with a bestmove, at once — without consuming a scripted reply.
 * ─────────────────────────────────────────────────────────────────────────
 */

const FR = '/jouer/';
const EN = '/en/jouer/';
const PROGRESS = 'mcc:progress:v1';

async function openGame(page: Page, opts: { path?: string; level?: string; colour?: 'black' } = {}) {
  await page.goto(opts.path ?? FR);
  const play = page.getByTestId('play');
  await play.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await expect(play).toHaveAttribute('data-ready', 'true', { timeout: 15_000 });
  if (opts.colour === 'black') await page.getByRole('radio', { name: /noirs|Black/i }).check();
  if (opts.level) await page.getByRole('radio', { name: opts.level }).check();
  await page.getByTestId('play-start').click();
  await expect(play).toHaveAttribute('data-phase', 'playing', { timeout: 30_000 });
}

async function moveAndWait(page: Page, text: string, reply: RegExp) {
  await typeMove(page, text, 30_000);
  await expect(page.getByTestId('play-move-list')).toContainText(reply, { timeout: 30_000 });
  await expect(page.getByTestId('play')).toHaveAttribute('data-thinking', 'false', { timeout: 30_000 });
}

const plies = (page: Page) =>
  page
    .getByTestId('play-move-list')
    .locator('.mcc-move')
    .evaluateAll((els) => els.map((el) => el.textContent?.trim() ?? '').filter(Boolean));

const progressOf = (page: Page) =>
  page.evaluate(
    (k) =>
      JSON.parse(localStorage.getItem(k) ?? '{}') as {
        games?: Record<string, { wins: number; losses: number }>;
        log?: { outcome: string; takenBack?: boolean }[];
      },
    PROGRESS,
  );

const WARNING_FR = 'Une partie où l’on annule un coup ne rapporte pas de points.';

test.describe('take back — where it is offered', () => {
  for (const level of ['Intermédiaire', 'Avancé']) {
    test(`not offered at ${level}`, async ({ page }) => {
      await scriptEngine(page, ['e7e5']);
      await openGame(page, { level });
      await moveAndWait(page, 'e4', /e5/);
      await expect(page.getByTestId('play-resign')).toBeVisible();
      await expect(page.getByTestId('play-takeback')).toHaveCount(0);
    });
  }

  test('at Débutant, disabled until the student has a move to take back', async ({ page }) => {
    await scriptEngine(page, ['e7e5']);
    await openGame(page);
    await expect(page.getByTestId('play-takeback')).toHaveText('Annuler le coup');
    await expect(page.getByTestId('play-takeback')).toBeDisabled();
    await moveAndWait(page, 'e4', /e5/);
    await expect(page.getByTestId('play-takeback')).toBeEnabled();
  });

  test("playing black, the engine's opening move is not the student's to take back", async ({ page }) => {
    await scriptEngine(page, ['e2e4']);
    await openGame(page, { colour: 'black' });
    await expect(page.getByTestId('play-move-list')).toContainText('e4', { timeout: 30_000 });
    await expect(page.getByTestId('play')).toHaveAttribute('data-thinking', 'false');
    await expect(page.getByTestId('play-takeback')).toBeDisabled();
  });
});

test.describe('take back — told first, then applied', () => {
  test('the first press warns and changes nothing; the move and the reply go only on confirm', async ({ page }) => {
    await scriptEngine(page, ['e7e5', 'd7d5', 'g8f6']);
    await openGame(page);
    await moveAndWait(page, 'e4', /e5/);

    await page.getByTestId('play-takeback').click();
    const confirm = page.getByTestId('play-takeback-confirm');
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText(WARNING_FR);
    /* BEFORE it applies: the moves are still there, nothing is marked. */
    expect(await plies(page)).toEqual(['e4', 'e5']);
    await expect(page.getByTestId('play-unscored')).toHaveCount(0);
    await expect(page.getByTestId('play-takeback-apply')).toBeFocused();

    /* "Garder le coup": nothing happens, focus goes back where it was. */
    await page.getByTestId('play-takeback-keep').click();
    await expect(confirm).toHaveCount(0);
    expect(await plies(page)).toEqual(['e4', 'e5']);
    await expect(page.getByTestId('play-takeback')).toBeFocused();

    await page.getByTestId('play-takeback').click();
    await page.getByTestId('play-takeback-apply').click();
    expect(await plies(page)).toEqual([]);
    await expect(page.getByTestId('play-unscored')).toHaveText(
      'Coup annulé : cette partie ne rapportera pas de points.',
    );
    await expect(page.getByTestId('play')).toHaveAttribute('data-turn', 'white');
    await expect(page.getByTestId('play-takeback')).toBeDisabled();
    /* Focus does not fall to <body> when the button it was on goes disabled. */
    await expect(page.getByTestId('play-status')).toBeFocused();

    /* The game goes on; the next take-back of THIS game applies at once. */
    await moveAndWait(page, 'd4', /d5/);
    await page.getByTestId('play-takeback').click();
    await expect(page.getByTestId('play-takeback-confirm')).toHaveCount(0);
    expect(await plies(page)).toEqual([]);
  });

  test('pressed while the engine thinks: the search stops, and the next one answers its own position', async ({ page }) => {
    await scriptEngine(page, ['e7e5']);
    await openGame(page);
    await holdEngine(page);
    await typeMove(page, 'e4', 30_000);
    await expect.poll(() => engineWaiting(page)).toBe(true);
    await expect(page.getByTestId('play')).toHaveAttribute('data-thinking', 'true');

    await page.getByTestId('play-takeback').click();
    await page.getByTestId('play-takeback-apply').click();
    expect(await plies(page)).toEqual([]);
    await expect(page.getByTestId('play')).toHaveAttribute('data-thinking', 'false');
    await expect.poll(() => engineStopped(page)).toBe(1);

    /* Nothing from the abandoned search lands later. */
    await releaseEngine(page);
    await page.waitForTimeout(1200);
    expect(await plies(page)).toEqual([]);

    /* The scripted e5 was not consumed by the stopped search: the next one
       answers 1.d4 — and a stale reply would have frozen the game instead. */
    await moveAndWait(page, 'd4', /e5/);
    expect(await plies(page)).toEqual(['d4', 'e5']);
  });

  test('works in full screen', async ({ page }) => {
    await scriptEngine(page, ['e7e5']);
    await openGame(page);
    await moveAndWait(page, 'e4', /e5/);
    await page.getByTestId('play-screen').click();
    await expect(page.getByTestId('play-shell')).not.toHaveAttribute('data-screen', 'off');

    await page.getByTestId('play-takeback').click();
    await expect(page.getByTestId('play-takeback-confirm')).toBeInViewport();
    await page.getByTestId('play-takeback-apply').click();
    expect(await plies(page)).toEqual([]);
    await expect(page.getByTestId('play-shell')).not.toHaveAttribute('data-screen', 'off');
  });

  test('reads in English', async ({ page }) => {
    await scriptEngine(page, ['e7e5']);
    await openGame(page, { path: EN });
    await moveAndWait(page, 'e4', /e5/);
    await expect(page.getByTestId('play-takeback')).toHaveText('Take back the move');
    await page.getByTestId('play-takeback').click();
    await expect(page.getByTestId('play-takeback-confirm')).toContainText(
      'A game in which a move is taken back earns no points.',
    );
    await expect(page.getByTestId('play-takeback-apply')).toHaveText('Take it back anyway');
    await expect(page.getByTestId('play-takeback-keep')).toHaveText('Keep the move');
    await page.getByTestId('play-takeback-apply').click();
    await expect(page.getByTestId('play-unscored')).toHaveText('Move taken back: this game will earn no points.');
  });
});

test.describe('take back — the game earns nothing, and says so', () => {
  test('the mark survives a reload', async ({ page }) => {
    await scriptEngine(page, ['e7e5', 'e7e5']);
    await openGame(page);
    await moveAndWait(page, 'e4', /e5/);
    await page.getByTestId('play-takeback').click();
    await page.getByTestId('play-takeback-apply').click();
    await moveAndWait(page, 'e4', /e5/);

    await page.reload();
    await page.getByTestId('play').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await expect(page.getByTestId('play-resume')).toContainText('cette partie ne rapportera pas de points');
    await page.getByTestId('play-resume-continue').click();
    await expect(page.getByTestId('play-unscored')).toBeVisible({ timeout: 30_000 });
    /* Already marked: no second warning. */
    await page.getByTestId('play-takeback').click();
    await expect(page.getByTestId('play-takeback-confirm')).toHaveCount(0);
    expect(await plies(page)).toEqual([]);
  });

  test('a WON game with a move taken back: in the history, marked, and in no counter', async ({ page }) => {
    /* Scholar's mate as White, with a take-back on the way. */
    await scriptEngine(page, ['e7e5', 'e7e5', 'b8c6', 'g8f6']);
    await openGame(page);
    await moveAndWait(page, 'e4', /e5/);
    await page.getByTestId('play-takeback').click();
    await page.getByTestId('play-takeback-apply').click();
    await moveAndWait(page, 'e4', /e5/);
    /* Typed in French; the move list prints SAN, as on every /jouer/ page. */
    await moveAndWait(page, 'Dh5', /Nc6/);
    await moveAndWait(page, 'Fc4', /Nf6/);
    await typeMove(page, 'Dxf7', 30_000);
    await expect(page.getByTestId('play-result')).toHaveText('Échec et mat. Vous gagnez.');
    await expect(page.getByTestId('play-unscored')).toBeVisible();

    const progress = await progressOf(page);
    expect(progress.log).toEqual([expect.objectContaining({ outcome: 'win', takenBack: true })]);
    expect(progress.games?.['debutant'], 'a taken-back win reached the counter points are read from').toBeUndefined();

    await page.goto('/progres/');
    const row = page.locator('[data-game-log] li').first();
    await expect(row).toHaveAttribute('data-taken-back', 'true');
    await expect(row).toContainText('Débutant');
    await expect(row).toContainText('Gagnée');
    await expect(row).toContainText('coup annulé, sans points');
  });

  test('a resigned game with a move taken back is a marked loss', async ({ page }) => {
    await scriptEngine(page, ['e7e5', 'e7e5']);
    await openGame(page);
    await moveAndWait(page, 'e4', /e5/);
    await page.getByTestId('play-takeback').click();
    await page.getByTestId('play-takeback-apply').click();
    await page.getByTestId('play-resign').click();
    const progress = await progressOf(page);
    expect(progress.log).toEqual([expect.objectContaining({ outcome: 'loss', takenBack: true })]);
    expect(progress.games?.['debutant']).toBeUndefined();
  });

  test('an ordinary game beside it still counts', async ({ page }) => {
    await scriptEngine(page, ['e7e5']);
    await openGame(page);
    await moveAndWait(page, 'e4', /e5/);
    await page.getByTestId('play-resign').click();
    const progress = await progressOf(page);
    expect(progress.log).toEqual([expect.not.objectContaining({ takenBack: true })]);
    expect(progress.games?.['debutant']?.losses).toBe(1);
  });
});

/* ═══ Four themes, two modes: the warning and the mark are AA ════════════ */

const THEMES = ['bois', 'marbre', 'souiri', 'terminal'] as const;

test.describe('take back — every theme', () => {
  for (const theme of THEMES) {
    for (const mode of ['light', 'dark'] as const) {
      test(`${theme} ${mode}: the warning and the mark pass axe`, async ({ page }) => {
        await page.addInitScript(
          ([id, m]) => localStorage.setItem('mcc:theme:v1', JSON.stringify({ mode: m, theme: id })),
          [theme, mode] as const,
        );
        await scriptEngine(page, ['e7e5']);
        await openGame(page);
        await moveAndWait(page, 'e4', /e5/);
        const scan = async (label: string) => {
          const results = await new AxeBuilder({ page })
            .include('[data-testid="play-shell"]')
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .analyze();
          const summary = results.violations.map((v) => `${v.id} (${v.nodes.length}×): ${v.help}`);
          expect(summary, `${label}\n${summary.join('\n')}`).toEqual([]);
        };
        await page.getByTestId('play-takeback').click();
        await expect(page.getByTestId('play-takeback-confirm')).toBeVisible();
        await scan('with the warning open');
        await page.getByTestId('play-takeback-apply').click();
        /* The mark on screen, the button disabled (nothing left to take back). */
        await expect(page.getByTestId('play-unscored')).toBeVisible();
        await expect(page.getByTestId('play-takeback')).toBeDisabled();
        await scan('with the mark');
      });
    }
  }
});
