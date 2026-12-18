import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { typeMove } from './helpers/board';
import { holdEngine, engineWaiting, scriptEngine } from './helpers/fake-engine';

/**
 * A GAME IN PROGRESS SURVIVES A RELOAD (v0.38).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * The saved game is its MOVE LIST, tagged with the progress store's owner
 * (`@lib/chess/saved-game`). These specs check what the reader sees:
 *
 *   - after a reload the game is offered back with its level, colour and move
 *     count, and resuming rebuilds the board, the captured rows and the turn
 *     from the moves alone — including "the engine owes a reply";
 *   - another owner's game is never offered; one that does not replay, or
 *     replays to a finished position, is dropped without a word;
 *   - a result is recorded ONCE, even with the game open in two tabs;
 *   - abandoning (Nouvelle partie) and resigning leave nothing to resume.
 *
 * The rule itself — every resume against real chess.js, take-backs, the
 * owner and once-only rules — is `scripts/check-captures.mjs`'s business.
 * The engine is SCRIPTED (`helpers/fake-engine.ts`): nothing here is about
 * its strength, and a reply has to be predictable to be asserted.
 *
 * ⚠️ THE SCRIPT RESTARTS ON EVERY NAVIGATION (it is an init script), so a
 * test that reloads mid-game plays no engine move after the reload unless
 * the script's FIRST reply is the one that position needs.
 * ─────────────────────────────────────────────────────────────────────────
 */

const FR = '/jouer/';
const EN = '/en/jouer/';
const KEY = 'mcc:play:v1';
const PROGRESS = 'mcc:progress:v1';

/** White to play Qxf7# — one move from the end. */
const SCHOLAR = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6'];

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

async function moveAndWait(page: Page, text: string, reply: RegExp) {
  await typeMove(page, text, 30_000);
  await expect(page.getByTestId('play-move-list')).toContainText(reply, { timeout: 30_000 });
  await expect(page.getByTestId('play')).toHaveAttribute('data-thinking', 'false', { timeout: 30_000 });
}

/** A saved game, as the device stores it — written before the page loads. */
function seedGame(page: Page, game: Record<string, unknown>, progress?: Record<string, unknown>) {
  return page.addInitScript(
    ([key, value, progressKey, store]) => {
      /* Once per test, not on every reload: a seed that re-wrote itself would
         hide exactly the "cleared after" behaviour under test. */
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem(key, value);
      if (store) localStorage.setItem(progressKey, store);
    },
    [
      KEY,
      JSON.stringify({ games: { [game['owner'] ? `o:${game['owner']}` : 'guest']: game }, finished: [] }),
      PROGRESS,
      progress ? JSON.stringify(progress) : '',
    ] as const,
  );
}

const guestGame = (moves: string[], extra: Record<string, unknown> = {}) => ({
  id: 'seeded-1',
  owner: null,
  colour: 'white',
  level: 'debutant',
  moves,
  takenBack: false,
  ...extra,
});

const stored = (page: Page) => page.evaluate((k) => localStorage.getItem(k), KEY);
const progressOf = (page: Page) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}') as { games?: Record<string, { wins: number }>; log?: { outcome: string }[] }, PROGRESS);

test.describe('resume — a game survives a reload', () => {
  test('offered back with level, colour and move count; the board comes back from the moves', async ({ page }) => {
    /* 1.e4 d5 2.exd5 Qxd5 — a capture each, so the rows have something to show. */
    await scriptEngine(page, ['d7d5', 'd8d5']);
    await openPlay(page);
    await startGame(page);
    await moveAndWait(page, 'e4', /d5/);
    await moveAndWait(page, 'exd5', /Dxd5|Qxd5/);

    const raw = await stored(page);
    expect(raw, 'the game was not saved').toContain('"moves":["e2e4","d7d5","e4d5","d8d5"]');
    expect(raw, 'only the moves are stored — nothing derived').not.toMatch(/fen|captur|material/i);

    await page.reload();
    await openPlay(page);
    await expect(page.getByTestId('play-resume')).toBeVisible();
    await expect(page.getByTestId('play-resume-summary')).toHaveText('Débutant · Les blancs · 2 coups');
    /* The offer replaces the form: one choice on screen. */
    await expect(page.getByTestId('play-start')).toHaveCount(0);

    await page.getByTestId('play-resume-continue').click();
    await expect(page.getByTestId('play')).toHaveAttribute('data-phase', 'playing', { timeout: 30_000 });
    await expect(page.getByTestId('play-move-list')).toContainText(/e4\s*d5/);
    await expect(page.getByTestId('play-move-list')).toContainText(/exd5\s*(Dxd5|Qxd5)/);
    await expect(page.getByTestId('play')).toHaveAttribute('data-turn', 'white');
    await expect(page.getByTestId('captured-white-text')).toHaveText('Les blancs ont pris : pion.');
    await expect(page.getByTestId('captured-black-text')).toHaveText('Les noirs ont pris : pion.');
    await expect(page.getByTestId('move-input-field')).toBeEnabled();
  });

  test('saved while the engine was thinking: the resumed game asks it again', async ({ page }) => {
    await scriptEngine(page, ['e7e5']);
    await openPlay(page);
    await startGame(page);
    await holdEngine(page);
    await typeMove(page, 'e4', 30_000);
    await expect.poll(() => engineWaiting(page)).toBe(true);
    expect(await stored(page)).toContain('"moves":["e2e4"]');

    await page.reload();
    await openPlay(page);
    await expect(page.getByTestId('play-resume-summary')).toHaveText('Débutant · Les blancs · 1 coup');
    await page.getByTestId('play-resume-continue').click();
    await expect(page.getByTestId('play-move-list')).toContainText(/e4\s*e5/, { timeout: 30_000 });
    await expect(page.getByTestId('play')).toHaveAttribute('data-turn', 'white');
  });

  test('reads in English', async ({ page }) => {
    await seedGame(page, guestGame(['e2e4', 'e7e5', 'g1f3']));
    await openPlay(page, EN);
    await expect(page.getByTestId('play-resume')).toContainText('Game in progress');
    await expect(page.getByTestId('play-resume-summary')).toHaveText('Beginner · White · 2 moves');
    await expect(page.getByTestId('play-resume-continue')).toHaveText('Resume the game');
    await expect(page.getByTestId('play-resume-discard')).toHaveText('New game');
  });

  test('the offer fetches no engine; resuming is the click that does', async ({ page }) => {
    const engine: string[] = [];
    page.on('request', (r) => {
      if (/stockfish|\.wasm/i.test(r.url())) engine.push(r.url());
    });
    await seedGame(page, guestGame(['e2e4', 'e7e5']));
    await openPlay(page);
    await expect(page.getByTestId('play-resume')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(engine, 'the engine was fetched before any click').toEqual([]);
  });
});

test.describe('resume — whose game, and which games', () => {
  test("another child's game is never offered, and is left for them", async ({ page }) => {
    await seedGame(page, guestGame(['e2e4', 'e7e5'], { owner: 'kid-a' }), {
      exercises: {}, games: {}, announced: [], awards: [], log: [], owner: 'kid-b',
    });
    await openPlay(page);
    await expect(page.getByTestId('play-start')).toBeVisible();
    await expect(page.getByTestId('play-resume')).toHaveCount(0);
    expect(await stored(page), "kid-a's game must still be there for kid-a").toContain('"owner":"kid-a"');
  });

  test("a guest is not offered a child's game", async ({ page }) => {
    await seedGame(page, guestGame(['e2e4'], { owner: 'kid-a' }));
    await openPlay(page);
    await expect(page.getByTestId('play-start')).toBeVisible();
    await expect(page.getByTestId('play-resume')).toHaveCount(0);
  });

  test('the owner is offered their own game', async ({ page }) => {
    await seedGame(page, guestGame(['e2e4', 'e7e5'], { owner: 'kid-a' }), {
      exercises: {}, games: {}, announced: [], awards: [], log: [], owner: 'kid-a',
    });
    await openPlay(page);
    await expect(page.getByTestId('play-resume')).toBeVisible();
  });

  test('a game that does not replay legally is dropped, silently', async ({ page }) => {
    /* e2e5 is not a move. */
    await seedGame(page, guestGame(['e2e4', 'e7e5', 'e2e5']));
    await openPlay(page);
    await expect(page.getByTestId('play-start')).toBeVisible();
    await expect(page.getByTestId('play-resume')).toHaveCount(0);
    await expect(page.getByTestId('play-error')).toHaveText('');
    await expect.poll(() => stored(page)).toBeNull();
  });

  test('a game that replays to a finished position is dropped, never recorded', async ({ page }) => {
    await seedGame(page, guestGame(['f2f3', 'e7e5', 'g2g4', 'd8h4']));
    await openPlay(page);
    await expect(page.getByTestId('play-start')).toBeVisible();
    await expect(page.getByTestId('play-resume')).toHaveCount(0);
    expect((await progressOf(page)).log ?? []).toEqual([]);
  });
});

test.describe('resume — recorded once, and nothing left behind', () => {
  test('the same game finished in two tabs is recorded once', async ({ page, context }) => {
    await seedGame(page, guestGame(SCHOLAR));
    await openPlay(page);
    const second = await context.newPage();
    await openPlay(second);

    for (const p of [page, second]) {
      await expect(p.getByTestId('play-resume-summary')).toHaveText('Débutant · Les blancs · 3 coups');
      await p.getByTestId('play-resume-continue').click();
      await expect(p.getByTestId('play')).toHaveAttribute('data-phase', 'playing', { timeout: 30_000 });
    }
    for (const p of [page, second]) {
      await typeMove(p, 'Dxf7', 30_000);
      await expect(p.getByTestId('play-result')).toHaveText('Échec et mat. Vous gagnez.');
    }

    const progress = await progressOf(page);
    expect(progress.log?.length, 'the game was recorded more than once').toBe(1);
    expect(progress.games?.['debutant']?.wins).toBe(1);

    /* A stale copy written back — the second tab saving late — is not offered. */
    await page.evaluate(
      ([key, game]) => {
        const store = JSON.parse(localStorage.getItem(key) ?? '{"games":{},"finished":[]}');
        store.games.guest = game;
        localStorage.setItem(key, JSON.stringify(store));
      },
      [KEY, guestGame(SCHOLAR)] as const,
    );
    await page.reload();
    await openPlay(page);
    await expect(page.getByTestId('play-start')).toBeVisible();
    await expect(page.getByTestId('play-resume')).toHaveCount(0);
    expect((await progressOf(page)).log?.length).toBe(1);
  });

  test('"Nouvelle partie" on the offer abandons the game: nothing recorded, nothing offered', async ({ page }) => {
    await seedGame(page, guestGame(['e2e4', 'e7e5']));
    await openPlay(page);
    await page.getByTestId('play-resume-discard').click();
    await expect(page.getByTestId('play-start')).toBeVisible();
    await expect(page.getByTestId('play-start')).toBeFocused();
    await page.reload();
    await openPlay(page);
    await expect(page.getByTestId('play-resume')).toHaveCount(0);
    expect((await progressOf(page)).log ?? []).toEqual([]);
  });

  test('a resigned game is recorded and not offered again', async ({ page }) => {
    await scriptEngine(page, ['e7e5']);
    await openPlay(page);
    await startGame(page);
    await moveAndWait(page, 'e4', /e5/);
    await page.getByTestId('play-resign').click();
    await page.reload();
    await openPlay(page);
    await expect(page.getByTestId('play-resume')).toHaveCount(0);
    expect((await progressOf(page)).log?.map((e) => e.outcome)).toEqual(['loss']);
  });

  test('"Nouvelle partie" mid-game abandons it', async ({ page }) => {
    await scriptEngine(page, ['e7e5']);
    await openPlay(page);
    await startGame(page);
    await moveAndWait(page, 'e4', /e5/);
    await page.getByTestId('play-new').click();
    await page.reload();
    await openPlay(page);
    await expect(page.getByTestId('play-resume')).toHaveCount(0);
    expect((await progressOf(page)).log ?? []).toEqual([]);
  });
});

/* ═══ Four themes, two modes: the offer is AA everywhere ═════════════════ */

const THEMES = ['bois', 'marbre', 'souiri', 'terminal'] as const;

test.describe('resume — every theme', () => {
  for (const theme of THEMES) {
    for (const mode of ['light', 'dark'] as const) {
      test(`${theme} ${mode}: the offer passes axe`, async ({ page }) => {
        await page.addInitScript(
          ([id, m]) => localStorage.setItem('mcc:theme:v1', JSON.stringify({ mode: m, theme: id })),
          [theme, mode] as const,
        );
        await seedGame(page, guestGame(['e2e4', 'e7e5'], { takenBack: true }));
        await openPlay(page);
        await expect(page.getByTestId('play-resume')).toBeVisible();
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
