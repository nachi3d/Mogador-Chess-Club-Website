import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { typeMove } from './helpers/board';

/**
 * E3 — ranks, points, session streaks and achievements.
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ NOTHING HERE HARDCODES A THRESHOLD, AN AWARD OR A KEY LIST.
 *
 * Every one of those is content-derived and will move as courses are written.
 * A spec that pinned "Tour = 150" would fail on the day someone adds an
 * exercise, for no reason a reader could perceive — and worse, a spec that
 * pinned the AWARD VALUES would just restate `points.ts` back to itself and
 * prove nothing about what the page does with them.
 *
 * So the catalogue is read off the page (it is already serialised there, for
 * the resolver) and the expectations are computed from it. What is asserted is
 * the BEHAVIOUR: that crossing a threshold changes the rank, that a re-solve
 * awards nothing, that a wrong move ends a run, that a loss costs nothing, and
 * that an achievement is announced exactly once.
 * ═════════════════════════════════════════════════════════════════════════
 */

const PROGRESS_KEY = 'mcc:progress:v1';
const STREAK_KEY = 'mcc:streak:v1';

interface Entry {
  k: string[];
  p: number;
  h: number;
  s: 'basics' | 'lessons' | 'exercises' | 'games';
  m?: 1;
}

interface Catalogue {
  entries: Entry[];
  wins: Record<string, number>;
  winCap: number;
  ranks: { id: string; g: string; min: number }[];
  attendance: number;
  achievements: { id: string; condition: Record<string, unknown> }[];
  rankLabels: Record<string, string>;
  gradeLabels: Record<string, string>;
  stepPattern: string;
  labels: Record<string, string>;
}

/** "Capitaine, Fou" — the step as the page must print it (v0.39). */
function stepText(catalogue: Catalogue, step: { id: string; g: string }): string {
  return catalogue.stepPattern
    .replace('%s', catalogue.gradeLabels[step.g]!)
    .replace('%s', catalogue.rankLabels[step.id]!);
}

/** `n` sessions marked present, as the sync layer mirrors them. */
function sessions(n: number) {
  return Array.from({ length: n }, (_, i) => ({ sessionId: `s-${i}`, at: '2026-10-01T15:00:00.000Z' }));
}

async function catalogueOf(page: Page, path = '/progres/'): Promise<Catalogue> {
  await page.goto(path);
  const raw = await page.locator('[data-score-catalogue]').textContent();
  return JSON.parse(raw ?? '{}') as Catalogue;
}

/** Seed a whole store — exercises, games and the announced list together. */
async function seed(
  page: Page,
  store: {
    exercises?: Record<string, unknown>;
    games?: unknown;
    announced?: string[];
    attendance?: { sessionId: string; at: string | null }[];
  },
) {
  await page.addInitScript(
    ([key, value]) => {
      try {
        window.localStorage.setItem(key as string, value as string);
      } catch {
        /* nothing to do; the page must work anyway, which other specs assert */
      }
    },
    [PROGRESS_KEY, JSON.stringify({ exercises: {}, games: {}, announced: [], ...store })],
  );
}

const SOLVED = { solved: true, attempts: 0, hintUsed: false, solvedAt: '2026-01-01T00:00:00.000Z' };

/**
 * `/exercices/mat-du-couloir/` — FEN `6k1/5ppp/8/8/8/8/6PP/R5K1 w`, solution
 * `a1a8`, and it ENDS IN CHECKMATE, which is why it is the fixture for both the
 * award tests and the `first-mate` announcement.
 */
const EXERCISE = '/exercices/mat-du-couloir/';
/** The solution, in French notation — T is the rook. */
const SOLUTION = 'Ta8';
/** Legal, and not the solution: the same rook, one rank short. */
const OFF_LINE = 'Ta7';

/**
 * ⚠️ THE READINESS GATE IS NOT OPTIONAL. The board is `client:visible` AND its
 * judge arrives on a lazily-imported chess.js chunk, so a move typed before
 * `data-ready` simply vanishes — the failure looks exactly like a broken
 * validator. Same helper shape as `openExercise` in exercise.spec.ts.
 */
async function openExercise(page: Page, path = EXERCISE) {
  await page.goto(path);
  await page.locator('[data-testid="chessboard"]').scrollIntoViewIfNeeded();
  await page.locator('[data-testid="chessboard"] cg-board').waitFor({ timeout: 15_000 });
  await expect(page.getByTestId('exercise')).toHaveAttribute('data-ready', 'true', {
    timeout: 15_000,
  });
}

/**
 * Solve catalogue entries, in order, until at least `target` points are earned.
 *
 * Returns the exercise records to seed AND the exact total they are worth — the
 * total is what the assertions compare against, so a rounding disagreement
 * between this helper and the page shows up as a failure rather than being
 * papered over by a tolerance.
 */
function solveUntil(catalogue: Catalogue, target: number) {
  const exercises: Record<string, unknown> = {};
  let points = 0;
  for (const entry of catalogue.entries) {
    if (points >= target) break;
    for (const key of entry.k) exercises[key] = SOLVED;
    points += entry.p;
  }
  return { exercises, points };
}

test.describe('E3 — points and rank', () => {
  test('a reader with nothing is Fantassin, Pion with zero points', async ({ page }) => {
    const catalogue = await catalogueOf(page);
    const bottom = catalogue.ranks[0]!;

    await expect(page.locator('[data-score-points]').first()).toHaveText('0');
    await expect(page.locator('[data-score-rank]').first()).toHaveText(stepText(catalogue, bottom));
    await expect(page.locator('[data-score-rank]').first()).toHaveText('Fantassin, Pion');
  });

  /**
   * ⚠️ v0.39 — THE LADDER IS FIXED, SO THE PAGE SHIPS THE DECIDED TABLE.
   * Thirty steps; Fantassin is the pre-v0.39 ladder unchanged (nobody moves
   * backwards); Écuyer started above everything the v0.39 content could award.
   *
   * ⚠️ That last fact was a LAUNCH-DAY property, not an invariant: the
   * thresholds are fixed and new content only lets a learner climb faster
   * (Seàn's v0.39 decision). Batch 7 took full marks to 2280, past Écuyer.
   * What must stay true is that content alone still reaches Fantassin, Dame.
   */
  test('the page ships the thirty-step ladder, Fantassin unchanged', async ({ page }) => {
    const catalogue = await catalogueOf(page);
    expect(catalogue.ranks).toHaveLength(30);
    expect(catalogue.ranks.slice(0, 5).map((r) => [r.g, r.id, r.min])).toEqual([
      ['fantassin', 'pion', 0],
      ['fantassin', 'cavalier', 75],
      ['fantassin', 'fou', 200],
      ['fantassin', 'tour', 790],
      ['fantassin', 'dame', 1380],
    ]);
    expect(catalogue.ranks[5]).toEqual({ id: 'pion', g: 'ecuyer', min: 1600 });
    expect(catalogue.ranks[29]).toEqual({ id: 'dame', g: 'general', min: 11200 });
    expect(catalogue.attendance).toBe(25);
    /* Content and games alone always reach the top of Fantassin. */
    const ceiling =
      catalogue.entries.reduce((sum, e) => sum + e.p, 0) +
      catalogue.winCap * Object.values(catalogue.wins).reduce((a, b) => a + b, 0);
    expect(ceiling, 'content alone no longer reaches Fantassin, Dame').toBeGreaterThanOrEqual(1380);
  });

  /**
   * ⚠️ EVERY THRESHOLD, COMPUTED FROM THE TABLE THE PAGE SHIPPED.
   *
   * The loop below is what makes this survive a re-tune: change a number in
   * `points.ts` and this still asserts the same thing — that at `min` points
   * the reader holds that rank and not the one below it.
   */
  /**
   * v0.39: past Fantassin a step is reached with ATTENDANCE once content runs
   * out (since batch 7, content alone reaches Écuyer, Cavalier). So each step is seeded with content up to
   * its threshold and, where content runs out, the sessions that cover the
   * gap. Every step is checked at its own minimum.
   */
  test('each step threshold is exactly where the table says', async ({ page }) => {
    test.setTimeout(180_000);
    const catalogue = await catalogueOf(page);

    for (const step of catalogue.ranks) {
      const { exercises, points: learned } = solveUntil(catalogue, step.min);
      const gap = Math.max(0, step.min - learned);
      const count = Math.ceil(gap / catalogue.attendance);
      const points = learned + count * catalogue.attendance;
      expect(points, `${step.g} ${step.id} unreachable`).toBeGreaterThanOrEqual(step.min);

      const fresh = await page.context().newPage();
      await seed(fresh, { exercises, attendance: sessions(count) });
      await fresh.goto('/progres/');

      await expect(fresh.locator('[data-score-points]').first()).toHaveText(String(points));
      await expect(
        fresh.locator('[data-score-rank]').first(),
        `${points} points should be ${step.g}, ${step.id}`,
      ).toHaveText(stepText(catalogue, step));
      await fresh.close();
    }
  });

  test('25 points short of Écuyer is still Fantassin, Dame, and the next step says so', async ({ page }) => {
    /* 63 sessions = 1575, 25 short of 1600. */
    await seed(page, { attendance: sessions(63) });
    await page.goto('/progres/');
    await expect(page.locator('[data-score-points]').first()).toHaveText('1575');
    await expect(page.locator('[data-score-rank]').first()).toHaveText('Fantassin, Dame');
    await expect(page.locator('[data-score-next-wrap]').first()).toHaveText(
      'encore 25 points avant Écuyer, Pion',
    );
  });

  test('three plain lines — learning, games, attendance — add up to the total', async ({ page }) => {
    const catalogue = await catalogueOf(page);
    const { exercises, points } = solveUntil(catalogue, Number.MAX_SAFE_INTEGER);
    const wins = catalogue.winCap * catalogue.wins.debutant!;

    await seed(page, {
      exercises,
      games: { debutant: { wins: catalogue.winCap, draws: 0, losses: 0 } },
      attendance: sessions(4),
    });
    await page.goto('/progres/');

    const line = async (id: string) =>
      Number(await page.locator(`[data-score-line="${id}"]`).first().textContent());
    expect(await line('learning')).toBe(points);
    expect(await line('games')).toBe(wins);
    expect(await line('attendance')).toBe(4 * catalogue.attendance);
    await expect(page.locator('[data-score-points]').first()).toHaveText(
      String(points + wins + 4 * catalogue.attendance),
    );
    /* Exactly three lines, labelled in words. */
    await expect(page.locator('[data-testid^="score-line-"]')).toHaveCount(3);
    await expect(page.getByTestId('score-line-attendance')).toContainText('Présence au club');
  });

  test('a session listed twice counts once, and a guest with no register has none', async ({ page, browser }) => {
    await seed(page, { attendance: [...sessions(2), ...sessions(2)] });
    await page.goto('/progres/');
    await expect(page.locator('[data-score-line="attendance"]').first()).toHaveText('50');

    /* A NEW CONTEXT: a page in the same context shares its localStorage. */
    const empty = await browser.newContext();
    const guest = await empty.newPage();
    await guest.goto('/progres/');
    await expect(guest.locator('[data-score-line="attendance"]').first()).toHaveText('0');
    await empty.close();
  });

  test('the English page reads "Squire, Pawn"', async ({ page }) => {
    await seed(page, { attendance: sessions(64) });
    await page.goto('/en/progres/');
    await expect(page.locator('[data-score-rank]').first()).toHaveText('Squire, Pawn');
    await expect(page.getByTestId('score-line-attendance')).toContainText('Club attendance');
  });
});

test.describe('E3 — games', () => {
  /**
   * ⚠️ THE ONE THAT MATTERS MOST. This is a teaching tool: losing to a
   * 2000-strength engine is the normal outcome and must never subtract from
   * anything, or the site punishes the students it is for.
   */
  test('losses and draws cost nothing', async ({ page }) => {
    await seed(page, {
      games: {
        debutant: { wins: 0, draws: 4, losses: 40 },
        intermediaire: { wins: 0, draws: 0, losses: 12 },
        avance: { wins: 0, draws: 1, losses: 9 },
      },
    });
    await page.goto('/progres/');

    await expect(page.locator('[data-score-line="games"]').first()).toHaveText('0');
    await expect(page.locator('[data-score-points]').first()).toHaveText('0');
  });

  test('a win is worth more at a harder level', async ({ page }) => {
    const catalogue = await catalogueOf(page);
    expect(catalogue.wins.avance).toBeGreaterThan(catalogue.wins.intermediaire!);
    expect(catalogue.wins.intermediaire).toBeGreaterThan(catalogue.wins.debutant!);

    for (const level of ['debutant', 'intermediaire', 'avance'] as const) {
      const fresh = await page.context().newPage();
      await seed(fresh, { games: { [level]: { wins: 1, draws: 0, losses: 0 } } });
      await fresh.goto('/progres/');
      await expect(fresh.locator('[data-score-line="games"]').first()).toHaveText(
        String(catalogue.wins[level]),
      );
      await fresh.close();
    }
  });

  /** Farming: a game is repeatable where an exercise is not, so wins are capped. */
  test('wins past the cap award nothing', async ({ page }) => {
    const catalogue = await catalogueOf(page);
    const capped = catalogue.winCap * catalogue.wins.debutant!;

    await seed(page, { games: { debutant: { wins: catalogue.winCap + 25, draws: 0, losses: 0 } } });
    await page.goto('/progres/');
    await expect(page.locator('[data-score-line="games"]').first()).toHaveText(String(capped));
  });
});

test.describe('E3 — the solve moment', () => {
  test('a first solve shows the points it earned', async ({ page }) => {
    await openExercise(page);
    await typeMove(page, SOLUTION);

    await expect(page.getByTestId('exercise-solved')).toBeVisible();
    const points = page.getByTestId('exercise-points');
    await expect(points).toBeVisible();
    /* A real award, not a zero dressed up as one. */
    await expect(points).toContainText(/[1-9]/);
  });

  /**
   * ⚠️ NO FARMING. The record is a boolean, so the ledger being DERIVED gives
   * this for free — there is no "have they done this before" branch anywhere.
   * The spec exists because that is an easy property to lose the day someone
   * adds a stored balance.
   */
  test('re-solving an already-solved exercise awards nothing', async ({ page }) => {
    await seed(page, { exercises: { 'mat-du-couloir': SOLVED } });
    await openExercise(page);

    const before = await page.evaluate(() => (window as never as { MCC_SCORE: { points: number } }).MCC_SCORE.points);
    await typeMove(page, SOLUTION);

    await expect(page.getByTestId('exercise-solved')).toBeVisible();
    await expect(page.getByTestId('exercise-points')).toHaveCount(0);

    const after = await page.evaluate(() => (window as never as { MCC_SCORE: { points: number } }).MCC_SCORE.points);
    expect(after).toBe(before);
  });
});

test.describe('E3 — the session streak', () => {
  test('a wrong move ends the run, and says nothing about it', async ({ page }) => {
    await page.addInitScript(
      ([key]) => {
        try {
          window.sessionStorage.setItem(key as string, '4');
        } catch {
          /* nothing to do */
        }
      },
      [STREAK_KEY],
    );
    await openExercise(page);

    /* A legal move that is not the solution. */
    await typeMove(page, OFF_LINE);
    await expect(page.getByTestId('exercise-status')).toContainText(/\S/);

    const streak = await page.evaluate(
      ([key]) => window.sessionStorage.getItem(key as string),
      [STREAK_KEY],
    );
    expect(streak).toBe('0');

    /* ⚠️ AND NOTHING TELLS THE READER THEY LOST IT. Being told twice about one
       mistake — once as a refused move, once as a forfeited streak — teaches a
       beginner that trying is expensive. */
    await expect(page.getByTestId('exercise-streak')).toHaveCount(0);
  });

  test('a solve extends the run and it shows from two upward', async ({ page }) => {
    await page.addInitScript(
      ([key]) => {
        try {
          window.sessionStorage.setItem(key as string, '3');
        } catch {
          /* nothing to do */
        }
      },
      [STREAK_KEY],
    );
    await openExercise(page);
    await typeMove(page, SOLUTION);

    await expect(page.getByTestId('exercise-streak')).toContainText('4');
  });

  test('/progres/ hides the run below two and shows it above', async ({ page }) => {
    await page.goto('/progres/');
    await expect(page.locator('[data-score-streak-wrap]')).toBeHidden();

    const withRun = await page.context().newPage();
    await withRun.addInitScript(
      ([key]) => {
        try {
          window.sessionStorage.setItem(key as string, '6');
        } catch {
          /* nothing to do */
        }
      },
      [STREAK_KEY],
    );
    await withRun.goto('/progres/');
    await expect(withRun.locator('[data-score-streak-wrap]')).toBeVisible();
    await expect(withRun.locator('[data-score-streak-wrap]')).toContainText('6');
    await withRun.close();
  });
});

test.describe('E3 — achievements', () => {
  test('every achievement is listed, earned or not', async ({ page }) => {
    const catalogue = await catalogueOf(page);
    for (const achievement of catalogue.achievements) {
      await expect(page.getByTestId(`achievement-${achievement.id}`)).toHaveCount(1);
    }
    /* Nothing earned yet, so nothing is marked. */
    await expect(page.locator('[data-score-achievement][data-earned]')).toHaveCount(0);
  });

  test('a first win marks its achievement and only its own', async ({ page }) => {
    await seed(page, { games: { avance: { wins: 1, draws: 0, losses: 3 } } });
    await page.goto('/progres/');

    await expect(page.getByTestId('achievement-first-win-avance')).toHaveAttribute(
      'data-earned',
      'true',
    );
    await expect(page.getByTestId('achievement-first-win-debutant')).not.toHaveAttribute(
      'data-earned',
      'true',
    );
  });

  /**
   * ⚠️ EXACTLY ONCE. The toast fires at the moment of earning and never again —
   * `announced` in the store is the bookmark that makes that true. Without it
   * every page load for the rest of the reader's life is a small celebration of
   * something they did in March.
   */
  test('an achievement is announced once, and not again on the next visit', async ({ page }) => {
    await openExercise(page);
    await typeMove(page, SOLUTION);

    /* mat-du-couloir ends in checkmate, so this earns `first-mate`. */
    const toast = page.locator('[data-score-toast]');
    await expect(toast).toBeVisible();
    await expect(page.locator('[data-score-toast-name]')).toHaveText(/\S/);

    const announced = await page.evaluate(
      ([key]) => JSON.parse(window.localStorage.getItem(key as string) ?? '{}').announced ?? [],
      [PROGRESS_KEY],
    );
    expect(announced).toContain('first-mate');

    /* Reload: still earned, and NOT announced a second time. */
    await page.reload();
    await expect(page.locator('[data-score-toast]')).toBeHidden();
  });

  test('a seeded-as-announced achievement never toasts', async ({ page }) => {
    await seed(page, {
      exercises: { 'mat-du-couloir': SOLVED },
      announced: ['first-mate'],
    });
    await page.goto('/progres/');
    await expect(page.locator('[data-score-toast]')).toBeHidden();
    await expect(page.getByTestId('achievement-first-mate')).toHaveAttribute('data-earned', 'true');
  });
});

test.describe('E3 — the home dashboard', () => {
  /**
   * ⚠️ NAMES ITS VIEWPORT. The dashboard is the MOBILE home page: at 768px and
   * above it is `display: none` and the E5 retro menu is on screen instead
   * (CLAUDE.md → the 768px rule). A spec that did not pin the width would pass
   * on the phone projects and fail on the desktop ones for a reason that has
   * nothing to do with what it is testing.
   */
  test.use({ viewport: { width: 390, height: 844 } });

  test('the stats line shows a real rank and total, not a placeholder', async ({ page }) => {
    const catalogue = await catalogueOf(page, '/');
    const { exercises, points } = solveUntil(catalogue, catalogue.ranks[2]!.min);

    await seed(page, { exercises });
    await page.goto('/');

    const stat = page.getByTestId('dash-rank');
    await expect(stat).toBeVisible();
    await expect(stat).toContainText(String(points));
    /* The word the placeholder used to be. If it comes back, so has the bug. */
    await expect(stat).not.toContainText(/bient[oô]t|soon/i);
  });
});

test.describe('E3 — accessibility', () => {
  const THEME_KEY = 'mcc:theme:v1';

  /**
   * ⚠️ FOUR THEMES × BOTH MODES × BOTH LOCALES, and with progress SEEDED.
   *
   * The never-seeded state and the seeded state render different things here —
   * earned achievements swap to primary text on the same surface, and the
   * streak pill only exists above a run of two. Auditing one branch is how the
   * M1 regression survived a whole suite (CLAUDE.md), so both are audited.
   */
  for (const theme of ['bois', 'marbre', 'souiri', 'terminal']) {
    for (const mode of ['light', 'dark']) {
      for (const [locale, path] of [
        ['fr', '/progres/'],
        ['en', '/en/progres/'],
      ] as const) {
        test(`/progres/ ${locale} — ${theme} ${mode} has no axe violations`, async ({ page }) => {
          await page.addInitScript(
            ([key, value]) => {
              try {
                window.localStorage.setItem(key as string, value as string);
              } catch {
                /* nothing to do */
              }
            },
            [THEME_KEY, JSON.stringify({ theme, mode })],
          );
          await seed(page, {
            exercises: { 'mat-du-couloir': SOLVED, 'tutorial:la-tour': SOLVED },
            games: { avance: { wins: 1, draws: 0, losses: 2 } },
          });
          await page.goto(path);
          await expect(page.locator('[data-score-achievement][data-earned]').first()).toBeVisible();

          const results = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .analyze();
          expect(results.violations).toEqual([]);
        });
      }
    }
  }
});

/* ═══ E3 on DESKTOP, in every theme ═════════════════════════════════════ */

/**
 * ⚠️ RANK, POINTS, STREAK AND ACHIEVEMENTS MUST ALL RENDER ON DESKTOP.
 *
 * `/progres/` was reachable only from the mobile bottom bar until the
 * desktop-progress-nav session, so every one of these four had been looked at
 * on a phone far more often than on a wide screen. The axe sweep above proves
 * the page is ACCESSIBLE in all four themes; it does not prove the resolver
 * actually filled anything in — a blank rank and a zero total are perfectly
 * accessible.
 *
 * So this asserts the numbers arrived, at a desktop viewport, in every theme
 * and both modes. Values come from the seeded store, never hardcoded: the
 * point is "the resolver ran and the page shows its result", not what the
 * result is (which the threshold tests above already own).
 */
test.describe('E3 renders on desktop in every theme', () => {
  const THEME_KEY = 'mcc:theme:v1';
  const DESKTOP = { width: 1280, height: 900 };

  for (const theme of ['bois', 'marbre', 'souiri', 'terminal']) {
    for (const mode of ['light', 'dark']) {
      test(`${theme} ${mode}: rank, points, streak and achievements all render`, async ({
        page,
      }) => {
        await page.setViewportSize(DESKTOP);
        await page.addInitScript(
          ([themeKey, themeValue, streakKey]) => {
            try {
              window.localStorage.setItem(themeKey as string, themeValue as string);
              /* A run of six: the pill only exists from two upward. */
              window.sessionStorage.setItem(streakKey as string, '6');
            } catch {
              /* nothing to do */
            }
          },
          [THEME_KEY, JSON.stringify({ theme, mode }), STREAK_KEY],
        );
        await seed(page, {
          exercises: { 'mat-du-couloir': SOLVED, 'tutorial:la-tour': SOLVED },
          games: { avance: { wins: 1, draws: 0, losses: 2 } },
        });
        await page.goto('/progres/');

        /* The theme really is the one under test — otherwise all eight runs
           would be the same test eight times. */
        /* Token match on the class LIST, not a regex against the whole
           attribute: `theme-bois` is a substring of nothing here today, but a
           later `theme-boisson` would make a substring test quietly wrong. */
        const classes = ((await page.locator('html').getAttribute('class')) ?? '').split(/\s+/);
        expect(classes).toContain(`theme-${theme}`);
        await expect(page.locator('html')).toHaveAttribute('data-theme', mode);

        /* 2. Points — a real total, and this store is not empty. Checked
           first because the rank assertion below is derived from it. */
        const points = page.locator('[data-score-points]').first();
        await expect(points).toBeVisible();
        const total = Number(await points.textContent());
        expect(total).toBeGreaterThan(0);

        /*
         * 1. Rank — the one the POINTS imply, read from the catalogue.
         *
         * ⚠️ "a non-empty label" would be a vacuous assertion here: the page
         * server-renders `score.rank.pion` into this element as a seed, so it
         * is never empty and the test would pass with the resolver dead. What
         * has teeth is that the label AGREES with the total beside it — which
         * only the resolver can make true. No threshold is hardcoded; the
         * table is read off the page, as everywhere else in this file.
         */
        const catalogue = JSON.parse(
          (await page.locator('[data-score-catalogue]').textContent()) ?? '{}',
        ) as Catalogue;
        const implied = [...catalogue.ranks].reverse().find((r) => total >= r.min)!;
        const rank = page.locator('[data-score-rank]').first();
        await expect(rank).toBeVisible();
        await expect(rank).toHaveText(stepText(catalogue, implied));

        /* 3. Streak — shown, and showing the run that was seeded. */
        const streak = page.locator('[data-score-streak-wrap]');
        await expect(streak).toBeVisible();
        await expect(streak).toContainText('6');

        /* 4. Achievements — the list renders and at least one is earned. */
        await expect(page.locator('[data-score-achievement]').first()).toBeVisible();
        await expect(page.locator('[data-score-achievement][data-earned]').first()).toBeVisible();
        expect(
          Number(await page.locator('[data-score-earned]').first().textContent()),
        ).toBeGreaterThan(0);

        /* And the whole block is on screen without hunting for it. */
        expect(await page.evaluate(() => window.scrollY)).toBe(0);
      });
    }
  }
});

/* ═══ The game history on /progres/ ═════════════════════════════════════ */

/**
 * ⚠️ GAMES WERE RECORDED AND NEVER SHOWN.
 *
 * `game_results` has carried a row per game since v2-S3 and the local record
 * has carried counters since E3 — and a student could see none of it. The
 * ledger knew they had won twice at Intermédiaire; the page never said when,
 * against which level, or that they had played at all.
 *
 * ⚠️ AND IT MUST NOT BECOME A REPORT CARD. Critical Feature 35: a loss costs
 * nothing and is read by no scoring rule. A history that hid losses, or shaded
 * them red, would make them cost something after all — so the spec asserts that
 * a loss is PRESENT and styled the same as a win, which is the half that would
 * quietly rot the first time somebody "improved" the list.
 */
test.describe('the game history', () => {
  const LOG_KEY = 'mcc:progress:v1';

  async function seedGames(page: Page, log: unknown[]) {
    await page.addInitScript(
      ([key, value]) => {
        try {
          window.localStorage.setItem(key as string, value as string);
        } catch {
          /* the page must work anyway; other specs assert that */
        }
      },
      [
        LOG_KEY,
        JSON.stringify({ exercises: {}, games: {}, announced: [], awards: [], log }),
      ],
    );
  }

  test('with no games it says so, and shows no empty heading', async ({ page }) => {
    await page.goto('/progres/');

    /* ⚠️ A HEADING OVER NOTHING IS THE FAILURE HERE. The block is hidden and a
       single line explains — rather than an empty list under "Tes parties",
       which reads as broken rather than as new. */
    await expect(page.locator('[data-games-block]')).toBeHidden();
    await expect(page.locator('[data-games-empty]')).toBeVisible();
  });

  test('it lists what was played, newest first, with the level named', async ({ page }) => {
    await seedGames(page, [
      { at: '2026-03-02T10:00:00.000Z', level: 'avance', outcome: 'win' },
      { at: '2026-03-01T10:00:00.000Z', level: 'debutant', outcome: 'loss' },
      { at: '2026-02-28T10:00:00.000Z', level: 'intermediaire', outcome: 'draw' },
    ]);
    await page.goto('/progres/');

    const block = page.locator('[data-games-block]');
    await expect(block).toBeVisible();
    await expect(page.locator('[data-games-empty]')).toBeHidden();

    const rows = page.locator('[data-game-log] .game-row');
    await expect(rows).toHaveCount(3);

    /* Insertion order is the order — see `gameLog()`. The newest seeded row is
       first, and the level is NAMED rather than printed as its id. */
    await expect(rows.nth(0)).toContainText(/Avanc|Advanced/i);
    await expect(rows.nth(0)).toContainText(/Gagn|Won/i);

    /* ⚠️ THE LOSS IS HERE. Not hidden, not last, not apologised for. */
    await expect(rows.nth(1)).toContainText(/Perdue|Lost/i);
    await expect(rows.nth(2)).toContainText(/Nulle|Drawn/i);

    await expect(page.locator('[data-games-count]')).toContainText('3');
  });

  /**
   * ⚠️ ALL THREE OUTCOMES LOOK THE SAME, AND THAT IS ASSERTED RATHER THAN
   * TRUSTED TO A COMMENT.
   *
   * The obvious "improvement" to this list is to tint a loss red. On a site
   * whose rules say a loss costs nothing, that is how it starts costing
   * something. Comparing the computed colour is what makes the rule survive
   * somebody's good intentions.
   */
  test('a loss is not styled differently from a win', async ({ page }) => {
    await seedGames(page, [
      { at: '2026-03-02T10:00:00.000Z', level: 'avance', outcome: 'win' },
      { at: '2026-03-01T10:00:00.000Z', level: 'avance', outcome: 'loss' },
    ]);
    await page.goto('/progres/');

    const colours = await page
      .locator('[data-game-log] .game-outcome')
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).color));

    expect(colours).toHaveLength(2);
    expect(colours[0], 'a loss must not be a different colour from a win').toBe(colours[1]);
  });

  test('a row with no timestamp still renders, without an invalid date', async ({ page }) => {
    /* A record written before timestamps existed, or by a device with no
       usable clock. The game happened; only the date is unknown. */
    await seedGames(page, [{ at: null, level: 'debutant', outcome: 'win' }]);
    await page.goto('/progres/');

    const row = page.locator('[data-game-log] .game-row').first();
    await expect(row).toBeVisible();
    await expect(row).not.toContainText(/Invalid Date/i);
    await expect(row.locator('.award-when')).toHaveCount(0);
  });

  test('a garbage row is dropped and the rest still render', async ({ page }) => {
    await seedGames(page, [
      { at: '2026-03-02T10:00:00.000Z', level: 'avance', outcome: 'win' },
      { outcome: 'not-an-outcome', level: 'avance' },
      'nonsense',
      { at: '2026-03-01T10:00:00.000Z', level: 'debutant', outcome: 'loss' },
    ]);
    await page.goto('/progres/');

    /* ⚠️ TWO, NOT FOUR AND NOT ZERO. `progress.ts` normalises field by field
       and never lets one bad row cost the reader the others — the same rule
       every other record on this page follows. */
    await expect(page.locator('[data-game-log] .game-row')).toHaveCount(2);
  });
});

/* ═══ The weekly habit mark ═════════════════════════════════════════════ */

/**
 * ⚠️ IT COUNTS PRESENCES AND MUST NEVER COUNT ABSENCES.
 *
 * Critical Feature 34 rules out a daily streak because the club meets weekly
 * and a daily counter punishes the normal rhythm. A consecutive-WEEK counter
 * would reintroduce exactly that one rhythm up — miss a holiday, lose a run —
 * so this counts weeks that HAPPENED and nothing else. The win-streak
 * alternative was rejected on the same grounds: a mechanic that breaks on a
 * loss is what Critical Feature 35 exists to prevent.
 *
 * ⚠️ DERIVED, NOT STORED. `activeWeeks()` reads the timestamps that already
 * exist — `solvedAt` and the game log — so these tests seed those and never a
 * "weeks" counter, because there is not one to seed.
 */
test.describe('the weekly habit mark', () => {
  const KEY = 'mcc:progress:v1';

  async function seed(page: Page, store: Record<string, unknown>) {
    await page.addInitScript(
      ([key, value]) => {
        try {
          window.localStorage.setItem(key as string, value as string);
        } catch {
          /* the page must work anyway */
        }
      },
      [KEY, JSON.stringify({ exercises: {}, games: {}, announced: [], awards: [], log: [], ...store })],
    );
  }

  test('with nothing done it invites rather than reporting a zero', async ({ page }) => {
    await page.goto('/progres/');

    await expect(page.locator('[data-habit-block]')).toBeHidden();
    const empty = page.locator('[data-habit-empty]');
    await expect(empty).toBeVisible();
    /* ⚠️ NOT "0 semaines". A zero is a score; this is a first step. */
    await expect(empty).not.toContainText('0');
  });

  test('a solved exercise and a game in the same week count as ONE week', async ({ page }) => {
    /* Saturday and the Sunday after it — a single club weekend. ⚠️ THIS IS THE
       CASE ISO WEEKS EXIST FOR HERE: a Sunday-start week would split one visit
       across two marks and flatter the count. */
    await seed(page, {
      exercises: {
        'mat-du-couloir': {
          solved: true,
          attempts: 0,
          hintUsed: false,
          solvedAt: '2026-08-22T10:00:00.000Z',
        },
      },
      log: [{ at: '2026-08-23T10:00:00.000Z', level: 'debutant', outcome: 'loss' }],
    });
    await page.goto('/progres/');

    await expect(page.locator('[data-habit-block]')).toBeVisible();
    await expect(page.locator('[data-habit-count]')).toContainText('1');
  });

  test('two different weeks count as two', async ({ page }) => {
    await seed(page, {
      log: [
        { at: '2026-08-24T10:00:00.000Z', level: 'debutant', outcome: 'win' },
        { at: '2026-08-23T10:00:00.000Z', level: 'debutant', outcome: 'win' },
      ],
    });
    await page.goto('/progres/');

    await expect(page.locator('[data-habit-count]')).toContainText('2');
  });

  /**
   * ⚠️ THE UNMARKED WEEK IS THE WHOLE RISK, AND IT IS ASSERTED BY MEANING
   * RATHER THAN BY WORDING.
   *
   * A student who has not played this week must be offered something to do,
   * never told what they failed to do. `data-marked` carries the state so this
   * can check it without pinning prose — and the text is checked for the words
   * a scold would use.
   */
  test('an unmarked week offers an action and never reports a loss', async ({ page }) => {
    /* Long ago, so "this week" is certainly not marked. */
    await seed(page, {
      log: [{ at: '2024-01-10T10:00:00.000Z', level: 'debutant', outcome: 'win' }],
    });
    await page.goto('/progres/');

    const line = page.locator('[data-habit-this]');
    await expect(line).toHaveAttribute('data-marked', 'false');
    await expect(line).not.toBeEmpty();
    /* No "perdu", no "série", no "raté" — nothing that frames an absence as a
       failure. If this ever fails, read the new wording before changing it. */
    await expect(line).not.toContainText(/perdu|série|raté|lost|streak|missed/i);
  });

  test('a marked week says so, and looks the same as an unmarked one', async ({ page }) => {
    const now = new Date().toISOString();
    await seed(page, { log: [{ at: now, level: 'avance', outcome: 'win' }] });
    await page.goto('/progres/');

    const line = page.locator('[data-habit-this]');
    await expect(line).toHaveAttribute('data-marked', 'true');

    /* ⚠️ NO COLOUR DIFFERENCE BETWEEN MARKED AND UNMARKED. An unmarked week has
       not happened YET; styling it as absent is how a count of presences turns
       into a record of failures. */
    const marked = await line.evaluate((el) => getComputedStyle(el).color);

    await page.addInitScript(() => {
      try {
        window.localStorage.removeItem('mcc:progress:v1');
      } catch {
        /* nothing to do */
      }
    });
    await seed(page, {
      log: [{ at: '2024-01-10T10:00:00.000Z', level: 'debutant', outcome: 'win' }],
    });
    await page.goto('/progres/');
    const unmarked = await page
      .locator('[data-habit-this]')
      .evaluate((el) => getComputedStyle(el).color);

    expect(marked, 'a marked and an unmarked week must not differ by colour').toBe(unmarked);
  });

  /**
   * ⚠️ THE MECHANIC MUST NOT HAVE SMUGGLED A STREAK IN. There is no
   * "consecutive weeks" anywhere, and a gap between two active weeks must cost
   * nothing — both still count.
   */
  test('a gap between two active weeks costs neither of them', async ({ page }) => {
    await seed(page, {
      log: [
        { at: '2026-08-24T10:00:00.000Z', level: 'debutant', outcome: 'win' },
        /* six weeks earlier — a holiday */
        { at: '2026-07-13T10:00:00.000Z', level: 'debutant', outcome: 'win' },
      ],
    });
    await page.goto('/progres/');

    await expect(page.locator('[data-habit-count]')).toContainText('2');
  });
});

/* ═══ v0.34.0 points audit — two rule changes (Seàn, 2026-12-07) ═══════════ */

test.describe('the points audit — rule changes', () => {
  /**
   * ⚠️ A HINT OPENED ON A BOARD ALREADY SOLVED COSTS NOTHING. The button stays
   * live after a solve, and opening it out of curiosity used to cut an award
   * already earned — silently, on the next page. Asserted on the record AND on
   * the total, after a reload, because the old cut only showed on the next page.
   */
  test('a hint opened after solving does not reduce the award', async ({ page }) => {
    await seed(page, { exercises: { 'mat-du-couloir': SOLVED } });
    await page.goto('/progres/');
    const before = await page.evaluate(() => (window as never as { MCC_SCORE: { points: number } }).MCC_SCORE.points);
    expect(before, 'the seeded solve scored nothing').toBeGreaterThan(0);

    await openExercise(page);
    await page.getByTestId('exercise-hint-button').click();
    await expect(page.getByTestId('exercise-hint'), 'the hint is still SHOWN').toBeVisible();

    const record = await page.evaluate(
      (k) => JSON.parse(window.localStorage.getItem(k) ?? '{}').exercises?.['mat-du-couloir'],
      PROGRESS_KEY,
    );
    expect(record.hintUsed, 'a post-solve hint was recorded').toBe(false);

    /* The init script re-seeds on every navigation, so read the total off the
       record that was just written rather than re-navigating over it. */
    await page.evaluate(() => (window as never as { MCC_SCORE: { refresh: () => void } }).MCC_SCORE.refresh());
    const after = await page.evaluate(() => (window as never as { MCC_SCORE: { points: number } }).MCC_SCORE.points);
    expect(after, 'the hint cut an award already earned').toBe(before);
  });

  /** The other half: before a solve, a hint still costs what the table says. */
  test('a hint opened BEFORE solving is still recorded', async ({ page }) => {
    await openExercise(page);
    await page.getByTestId('exercise-hint-button').click();
    const record = await page.evaluate(
      (k) => JSON.parse(window.localStorage.getItem(k) ?? '{}').exercises?.['mat-du-couloir'],
      PROGRESS_KEY,
    );
    expect(record?.hintUsed).toBe(true);
  });

  /**
   * ⚠️ "DIX EXERCICES RÉSOLUS" COUNTS CATALOGUE EXERCISES ONLY. Ten of the
   * thirteen tutorial steps used to earn it before a single exercise was
   * opened. Both directions are asserted: tutorial steps and lessons alone do
   * not earn it, and ten real exercises do.
   */
  test('ten tutorial steps and lessons do not earn "ten exercises"', async ({ page }) => {
    const catalogue = await catalogueOf(page);
    const exercises: Record<string, unknown> = {};
    const others = catalogue.entries.filter((e) => e.s !== 'exercises');
    expect(others.length, 'not enough non-exercise entries to test with').toBeGreaterThanOrEqual(10);
    for (const entry of others) for (const key of entry.k) exercises[key] = SOLVED;

    await seed(page, { exercises });
    await page.goto('/progres/');
    await expect(page.getByTestId('achievement-ten-exercises')).not.toHaveAttribute('data-earned', 'true');
  });

  test('ten catalogue exercises earn "ten exercises"', async ({ page }) => {
    const catalogue = await catalogueOf(page);
    const exercises: Record<string, unknown> = {};
    for (const entry of catalogue.entries.filter((e) => e.s === 'exercises').slice(0, 10)) {
      exercises[entry.k[0]!] = SOLVED;
    }
    await seed(page, { exercises });
    await page.goto('/progres/');
    await expect(page.getByTestId('achievement-ten-exercises')).toHaveAttribute('data-earned', 'true');
  });
});
