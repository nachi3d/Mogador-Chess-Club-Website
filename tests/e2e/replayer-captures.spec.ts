import { test, expect, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { settleReveals } from './helpers/reveal';

/**
 * THE CAPTURED ROWS IN THE REPLAYER — lessons and traps.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * The same two rows as `/jouer/` (`CapturedRow`), from the same rule
 * (`@lib/chess/captures`), at the replayer's CURSOR: stepping forward adds a
 * capture, stepping back removes it, a jump lands on the right rows.
 * `scripts/check-captures.mjs` walks the cursor over thousands of positions
 * with no browser; this proves the page draws what the rule says.
 *
 * ⚠️ THE "+N" ONLY FROM THE INITIAL POSITION. Légal starts from move one, so
 * its difference is true of the whole game. L'attraction is set up from a
 * diagram with pieces already gone, and a number counting only the line's
 * captures would contradict the board — so none is shown.
 *
 * ⚠️ NO CAPTURE, NO ROWS. A line that takes nothing draws neither row and
 * reserves no gap; a side that never takes draws no row of its own.
 *
 * ⚠️ NOT ON EXERCISES. A row appearing after the right move would confirm the
 * answer before the student commits to it.
 *
 * The phone fit is `mobile-fit.spec.ts`'s business.
 * ─────────────────────────────────────────────────────────────────────────
 */

const TRAP_FR = '/pieges/legal/';
const TRAP_EN = '/en/pieges/legal/';
/** Set up from a diagram: 1. Rh8+ Kxh8 2. Ng6+ Kg8 3. Nxe7+ */
const SETUP_LESSON = '/cours/les-motifs-tactiques/lattraction/';
/** Set up, and only Black ever takes (4… Rxg8). */
const ONE_SIDE_LESSON = '/cours/les-mats-elementaires/le-mat-etouffe/';
/** 1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. O-O — nothing is taken. */
const QUIET_LESSON = '/cours/bien-ouvrir-une-partie/roquer-tot/';

async function open(page: Page, path: string): Promise<Locator> {
  await page.goto(path);
  const replayer = page.getByTestId('replayer').first();
  await replayer.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  /* The island's own signals — `<cg-board>` does not imply either. */
  await expect(replayer).toHaveAttribute('data-ready', 'true', { timeout: 15_000 });
  await expect(replayer).toHaveAttribute('data-keys', 'bound', { timeout: 15_000 });
  return replayer;
}

/** The classes of the pieces drawn in one row, in order. */
const drawn = (replayer: Locator, side: 'white' | 'black') =>
  replayer
    .getByTestId(`captured-${side}`)
    .locator('.mcc-captured-piece')
    .evaluateAll((els) => els.map((el) => el.className.replace('mcc-captured-piece ', '')));

const current = (replayer: Locator) => replayer.locator('[data-testid="move-list"] [data-current="true"]');

async function next(replayer: Locator, times = 1) {
  for (let i = 0; i < times; i += 1) await replayer.getByTestId('replay-next').click();
}

/** Légal from the start up to 5. Nxe5 — the first capture, ply 8 — printed `Cxe5` on this French page. */
async function toFirstCapture(replayer: Locator) {
  await replayer.getByTestId('replay-launch').click();
  await next(replayer, 8);
  await expect(current(replayer)).toHaveText('Cxe5');
}

test.describe('replayer captures — they follow the cursor', () => {
  test('forward adds a capture, back removes it, a jump lands on the right rows', async ({ page }) => {
    const replayer = await open(page, TRAP_FR);
    const whiteLead = replayer.getByTestId('captured-white-lead');
    const blackLead = replayer.getByTestId('captured-black-lead');

    // Before any move: both rows are there (both sides take in this line),
    // empty, and say so.
    expect(await drawn(replayer, 'white')).toEqual([]);
    expect(await drawn(replayer, 'black')).toEqual([]);
    await expect(replayer.getByTestId('captured-white-text')).toHaveText('Les blancs n’ont rien pris.');
    await expect(replayer.getByTestId('captured-black-text')).toHaveText('Les noirs n’ont rien pris.');

    await toFirstCapture(replayer);
    expect(await drawn(replayer, 'white')).toEqual(['pawn black']);
    await expect(whiteLead).toHaveText('+1');

    // Forward: 5… Bxd1 takes the queen.
    await next(replayer);
    await expect(current(replayer)).toHaveText('Fxd1');
    expect(await drawn(replayer, 'black')).toEqual(['queen white']);
    await expect(blackLead).toHaveText('+8');
    await expect(whiteLead).toHaveCount(0);
    await expect(replayer.getByTestId('captured-black-text')).toHaveText(
      'Les noirs ont pris : dame. Avance matérielle : 8.',
    );

    // Back: the queen is on the board again.
    await replayer.getByTestId('replay-prev').click();
    await expect(current(replayer)).toHaveText('Cxe5');
    expect(await drawn(replayer, 'black')).toEqual([]);
    await expect(blackLead).toHaveCount(0);
    await expect(whiteLead).toHaveText('+1');

    // Back again: before the first capture, nothing.
    await replayer.getByTestId('replay-prev').click();
    await expect(current(replayer)).toHaveText('g6');
    expect(await drawn(replayer, 'white')).toEqual([]);
    await expect(whiteLead).toHaveCount(0);

    // Jump to the end.
    await replayer.getByTestId('replay-end').click();
    await expect(current(replayer)).toHaveText('Cd5#');
    expect(await drawn(replayer, 'white')).toEqual(['pawn black', 'pawn black']);
    expect(await drawn(replayer, 'black')).toEqual(['queen white']);
    await expect(blackLead).toHaveText('+7');
    await expect(replayer.getByTestId('captured-white-text')).toHaveText('Les blancs ont pris : deux pions.');
    await expect(replayer.getByTestId('captured-black-text')).toHaveText(
      'Les noirs ont pris : dame. Avance matérielle : 7.',
    );

    // Jump to the start.
    await replayer.getByTestId('replay-start').click();
    await expect(current(replayer)).toHaveCount(0);
    expect(await drawn(replayer, 'white')).toEqual([]);
    expect(await drawn(replayer, 'black')).toEqual([]);
    await expect(whiteLead).toHaveCount(0);
    await expect(blackLead).toHaveCount(0);

    // Jump from the move list, into the middle.
    await replayer.locator('[data-testid="move-list"] button.mcc-move', { hasText: 'Fxd1' }).click();
    await expect(current(replayer)).toHaveText('Fxd1');
    expect(await drawn(replayer, 'white')).toEqual(['pawn black']);
    expect(await drawn(replayer, 'black')).toEqual(['queen white']);
    await expect(blackLead).toHaveText('+8');

    // And from the keyboard.
    await page.keyboard.press('End');
    await expect(current(replayer)).toHaveText('Cd5#');
    await expect(blackLead).toHaveText('+7');
    await page.keyboard.press('Home');
    await expect(current(replayer)).toHaveCount(0);
    expect(await drawn(replayer, 'black')).toEqual([]);
  });

  test('the opponent’s row is above the board, the reader’s below, and stepping moves neither', async ({
    page,
  }) => {
    const replayer = await open(page, TRAP_FR);
    // The board is oriented for White, so Black's row is on top.
    const geometry = async () => ({
      top: (await replayer.getByTestId('captured-black').boundingBox())!,
      board: (await replayer.locator('.mcc-board').boundingBox())!,
      bottom: (await replayer.getByTestId('captured-white').boundingBox())!,
      controls: (await replayer.locator('.mcc-controls').boundingBox())!,
    });
    const before = await geometry();
    expect(before.top.y + before.top.height).toBeLessThanOrEqual(before.board.y + 1);
    expect(before.bottom.y).toBeGreaterThanOrEqual(before.board.y + before.board.height - 1);

    await toFirstCapture(replayer);
    const stepped = await geometry();
    await replayer.getByTestId('replay-end').click();
    await expect(replayer.getByTestId('captured-black-lead')).toHaveText('+7');
    const ended = await geometry();
    await replayer.getByTestId('replay-start').click();
    const back = await geometry();

    /* ⚠️ THE ROWS' HEIGHT IS FIXED FOR THE LINE. The first capture must not
       push the board, or the controls under the reader's finger, down. The
       launch button leaving is the only change, and it is below the board. */
    for (const [name, g] of [
      ['after the first capture', stepped],
      ['at the end', ended],
      ['back at the start', back],
    ] as const) {
      expect(Math.abs(g.board.y - before.board.y), `the board moved ${name}`).toBeLessThan(0.5);
      expect(Math.abs(g.bottom.y - before.bottom.y), `the reader’s row moved ${name}`).toBeLessThan(0.5);
    }
    expect(Math.abs(ended.controls.y - stepped.controls.y), 'the controls moved between two captures').toBeLessThan(0.5);
  });

  test('reads in English', async ({ page }) => {
    const replayer = await open(page, TRAP_EN);
    await expect(replayer.getByTestId('captured-white-text')).toHaveText('White has taken nothing.');
    await replayer.getByTestId('replay-end').click();
    await expect(replayer.getByTestId('captured-white-text')).toHaveText('White has taken: two pawns.');
    await expect(replayer.getByTestId('captured-black-text')).toHaveText('Black has taken: queen. Material lead: 7.');
  });
});

test.describe('replayer captures — what a line shows', () => {
  test('from a set-up position: the pieces taken during the line, and no “+N”', async ({ page }) => {
    const replayer = await open(page, SETUP_LESSON);
    await replayer.getByTestId('replay-launch').click();
    await next(replayer);
    await expect(current(replayer)).toHaveText('Rxh8');
    expect(await drawn(replayer, 'black')).toEqual(['rook white']);

    await replayer.getByTestId('replay-end').click();
    await expect(current(replayer)).toHaveText('Cxe7+');
    expect(await drawn(replayer, 'white')).toEqual(['queen black']);
    expect(await drawn(replayer, 'black')).toEqual(['rook white']);
    /* Counting the line alone, White is "up" 4 (a queen for a rook) — while
       the board shows Black a rook and a pawn against a knight. No number
       computed from the line is honest here. */
    await expect(replayer.locator('.mcc-captured-lead')).toHaveCount(0);
    await expect(replayer.getByTestId('captured-white')).toHaveAttribute('data-lead', '0');
    await expect(replayer.getByTestId('captured-white-text')).toHaveText('Les blancs ont pris : dame.');
    await expect(replayer.getByTestId('captured-black-text')).toHaveText('Les noirs ont pris : tour.');
  });

  test('a side that never takes has no row', async ({ page }) => {
    const replayer = await open(page, ONE_SIDE_LESSON);
    await expect(replayer.getByTestId('captured-white')).toHaveCount(0);
    await expect(replayer.getByTestId('captured-black')).toHaveCount(1);
    await replayer.getByTestId('replay-end').click();
    expect(await drawn(replayer, 'black')).toEqual(['queen white']);
    await expect(replayer.getByTestId('captured-white')).toHaveCount(0);
  });

  test('a line with no capture shows nothing: no empty row, no reserved gap', async ({ page, request }) => {
    /* The server's HTML first — what a reader sees before hydration. */
    const html = await (await request.get(QUIET_LESSON)).text();
    expect(html, 'the server rendered a captured row for a line with no capture').not.toContain('mcc-captured');

    const replayer = await open(page, QUIET_LESSON);
    await expect(replayer.locator('.mcc-captured')).toHaveCount(0);
    await replayer.getByTestId('replay-end').click();
    await expect(current(replayer)).toHaveText('O-O');
    await expect(replayer.locator('.mcc-captured')).toHaveCount(0);

    /* Nothing above the board: it is the column's first box. */
    const column = (await replayer.locator('.mcc-replayer-board').boundingBox())!;
    const board = (await replayer.locator('.mcc-board').boundingBox())!;
    expect(Math.abs(board.y - column.y), 'something is reserved above the board').toBeLessThan(0.5);
  });

  test('the server renders the rows the island hydrates into', async ({ request }) => {
    /* A row that appeared only on hydration would shift the board down as
       the reader arrives (and as the island is `client:visible`, that is
       exactly when they are looking at it). */
    const html = await (await request.get(TRAP_FR)).text();
    expect(html).toContain('data-testid="captured-white"');
    expect(html).toContain('data-testid="captured-black"');
  });

  test('exercises do not get them', async ({ page }) => {
    await page.goto('/exercices/mat-du-couloir/');
    const exercise = page.getByTestId('exercise').first();
    await exercise.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await expect(exercise).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
    await expect(page.locator('.mcc-captured')).toHaveCount(0);
  });
});

/* ═══ Four themes, two modes: the current set, on an audited colour ═════ */

const THEMES = [
  { id: 'bois', pieces: 'merida' },
  { id: 'marbre', pieces: 'kiwen-suwi' },
  { id: 'souiri', pieces: 'chessnut' },
  { id: 'terminal', pieces: 'cburnett' },
] as const;

test.describe('replayer captures — every theme', () => {
  for (const theme of THEMES) {
    for (const mode of ['light', 'dark'] as const) {
      test(`${theme.id} ${mode}: the theme's own pieces, on the board's light square, AA`, async ({ page }) => {
        await page.addInitScript(
          ([id, m]) => localStorage.setItem('mcc:theme:v1', JSON.stringify({ mode: m, theme: id })),
          [theme.id, mode] as const,
        );
        const replayer = await open(page, TRAP_FR);
        await replayer.getByTestId('replay-end').click();
        await expect(replayer.getByTestId('captured-black-lead')).toHaveText('+7');
        await expect(page.locator('html')).toHaveClass(new RegExp(`\\bpieces-${theme.pieces}\\b`));

        for (const side of ['white', 'black'] as const) {
          const row = replayer.getByTestId(`captured-${side}`);
          /* ⚠️ THE RESOLVED IMAGE, NOT THE RULE. */
          const image = await row
            .locator('.mcc-captured-piece')
            .first()
            .evaluate((el) => getComputedStyle(el).backgroundImage);
          expect(image, `no ${theme.pieces} artwork reached ${side}'s row`).toMatch(/^url\(/);
          const [tray, square] = await Promise.all([
            row.locator('.mcc-captured-tray').evaluate((el) => getComputedStyle(el).backgroundColor),
            replayer.locator('cg-board').evaluate((el) => getComputedStyle(el).backgroundColor),
          ]);
          expect(tray, `${side}'s tray is not the board’s light square`).toBe(square);
        }

        await settleReveals(page);
        const results = await new AxeBuilder({ page })
          .include('[data-testid="replayer"]')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze();
        const summary = results.violations.map((v) => `${v.id} (${v.nodes.length}×): ${v.help}`);
        expect(summary, summary.join('\n')).toEqual([]);
      });
    }
  }
});
