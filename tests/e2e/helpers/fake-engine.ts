import type { Page } from '@playwright/test';

/**
 * A SCRIPTED opponent for `/jouer/` — replaces the Stockfish Worker with an
 * object that speaks just enough UCI and plays the moves it is given.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ USE IT ONLY WHERE THE ENGINE IS NOT THE THING UNDER TEST. `play.spec.ts`
 * boots the real engine on purpose — "does the worker actually answer" is
 * that file's whole risk. The captured rows and full screen are about what
 * happens AROUND a game, and two things make the real engine wrong for them:
 *
 *   - its replies are random at Débutant, so no capture, let alone a
 *     promotion, can be scripted;
 *   - "the engine is still thinking" is a race against a real search, and the
 *     spec has to enter full screen INSIDE that window. `hold()` opens the
 *     window and keeps it open until `release()`.
 *
 * It also costs no 3.6 MB download and no 64 MiB heap, so the files using it
 * need none of `play.spec.ts`'s one-at-a-time configuration.
 *
 * The wrapper in `src/lib/engine/stockfish.ts` is exercised for real: the
 * handshake, the blunder sweep (`info … multipv 1 pv <move>` is the only line
 * it reports, so the "random" pick is the scripted move) and `bestmove`.
 * ─────────────────────────────────────────────────────────────────────────
 */
export async function scriptEngine(page: Page, replies: readonly string[]): Promise<void> {
  await page.addInitScript((script: readonly string[]) => {
    const queue = [...script];
    let held = false;
    let pending: (() => void) | null = null;
    let asked = 0;
    let stopped = 0;

    class FakeEngine {
      onmessage: ((event: { data: string }) => void) | null = null;
      postMessage(command: unknown) {
        const say = (line: string) => setTimeout(() => this.onmessage?.({ data: line }), 0);
        const text = String(command);
        if (text === 'uci') say('uciok');
        else if (text === 'isready') say('readyok');
        else if (text === 'stop') {
          /* Stockfish answers `stop` with a bestmove at once. A held search
             is abandoned WITHOUT consuming a scripted reply: the caller that
             stopped it drops the answer, and the script stays in step. */
          if (pending) {
            pending = null;
            stopped += 1;
            say('bestmove (none)');
          }
        }
        else if (text.startsWith('go')) {
          asked += 1;
          const answer = () => {
            const move = queue.shift();
            if (move) say(`info depth 1 multipv 1 pv ${move}`);
            say(`bestmove ${move ?? '(none)'}`);
          };
          if (held) pending = answer;
          else answer();
        }
      }
      terminate() {}
      addEventListener() {}
      removeEventListener() {}
    }

    const RealWorker = window.Worker;
    const Patched = function (this: unknown, url: string | URL, options?: WorkerOptions) {
      if (String(url).includes('stockfish')) return new FakeEngine();
      return new RealWorker(url, options);
    } as unknown as typeof Worker;
    window.Worker = Patched;

    (window as unknown as { __fakeEngine: unknown }).__fakeEngine = {
      hold() {
        held = true;
      },
      release() {
        held = false;
        const answer = pending;
        pending = null;
        answer?.();
      },
      get asked() {
        return asked;
      },
      get waiting() {
        return pending !== null;
      },
      get stopped() {
        return stopped;
      },
    };
  }, replies);
}

type FakeControl = { hold(): void; release(): void; asked: number; waiting: boolean; stopped: number };

/** How many held searches were abandoned with `stop` — a take-back mid-search. */
export const engineStopped = (page: Page) =>
  page.evaluate(() => (window as unknown as { __fakeEngine: FakeControl }).__fakeEngine.stopped);

/** How many searches have been asked for. */
export const engineAsked = (page: Page) =>
  page.evaluate(() => (window as unknown as { __fakeEngine: FakeControl }).__fakeEngine.asked);

/** Hold the next reply until `releaseEngine` — the engine stays "thinking". */
export const holdEngine = (page: Page) =>
  page.evaluate(() => (window as unknown as { __fakeEngine: FakeControl }).__fakeEngine.hold());

export const releaseEngine = (page: Page) =>
  page.evaluate(() => (window as unknown as { __fakeEngine: FakeControl }).__fakeEngine.release());

/** True while a search has been asked for and its answer is being held. */
export const engineWaiting = (page: Page) =>
  page.evaluate(() => (window as unknown as { __fakeEngine: FakeControl }).__fakeEngine.waiting);
