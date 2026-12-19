# Reference — Stockfish and play mode

**Read when:** touching `/jouer/`, `src/lib/engine/`, the level presets, or anything that could pull the engine into a page load.

> Part of the Mogador Chess Club reference set. The binding rules live in
> [CLAUDE.md](../../CLAUDE.md); this file holds the detail behind them.
>
> ⚠️ This text was split out of CLAUDE.md verbatim, so a phrase like "the rule
> above" or "see the section below" may point at a neighbouring section **here**
> or at the rule it belongs to **in CLAUDE.md**. Nothing was cut; if a reference
> does not resolve on this page, it resolves there.

---

## Play mode — Stockfish in a Worker

`/jouer/` (+ `/en/jouer/`). A full game against the engine, entirely in the browser. Nothing is sent anywhere.

### Why Stockfish 11, and why that is not a compromise to "fix" later

The modern NNUE builds ship their neural network inside the package:

| | unpacked |
|---|---|
| `stockfish@16` | 91 MB |
| `stockfish@17` | 183 MB |
| `stockfish@18` | 251 MB |
| **`stockfish@11`** | **8.8 MB** (of which we ship 3.6 MB) |

Stockfish 11 is the last hand-crafted-evaluation release. Its WASM binary is 1.38 MB. This site teaches beginners on Essaouira mobile data; an engine nobody can afford to download is worth exactly nothing, and nothing in a teaching context needs a 3000-Elo opponent. Revisit only if a ceiling above ~2000 is genuinely wanted.

We ship `stockfish.js` (2.28 MB glue) + `stockfish.wasm` (1.38 MB) and **not** `stockfish.asm.js` (another 4.8 MB), which exists for browsers without WASM — none of which this site supports.

### The engine loads on a CLICK, and the whole design serves that

- `PlayView` hydrates and renders **a form**. It fetches nothing.
- `@lib/engine/stockfish` is reached by `await import()` **inside the start handler**. Never hoist it, and never let `PlayBoard.astro` reference it — Vite would follow the import and pull 3.6 MB into the page's module graph.
- `globIgnores` in `scripts/build-sw.mjs` keeps it out of the precache; a runtime `CacheFirst` rule (`mcc-engine`) caches it after the first game, so game two is instant and first-visit cost is unchanged.
- `tests/e2e/play.spec.ts` asserts against the **network log** that opening `/jouer/` requests neither the worker nor the wasm, and that pressing start requests both.

### ⚠️ The level presets are MEASURED — and `Skill Level` alone does not work

**The vendored build exposes no `UCI_LimitStrength` and no `UCI_Elo`** — verified by reading the `uci` option list out of the running worker. The only strength dials are `Skill Level` (0–20), `Skill Level Maximum Error` and `Skill Level Probability`.

#### The bug this section exists to prevent coming back

Up to v0.5.0 the presets were **hand-set and never measured**, and they were not a ladder at all. Measured over 16 games per pairing against two reference opponents:

```
debutant      vs greedy   97%      vs novice   100%
intermediaire vs greedy  100%      vs novice    97%
avance        vs greedy  100%      vs novice   100%
```

Three names, one opponent. Seàn, who plays chess, had not won a single game against **Débutant**.

#### ⚠️ WHY `Skill Level` CANNOT FIX IT — the load-bearing finding

Two facts, both measured with `scripts/engine-lab`:

1. **`Skill Level` only ever chooses among the engine's OWN top candidates**, and every Stockfish search — at *any* depth — ends in a **quiescence search that resolves all captures**. So no `(skill, depth)` pair will ever hang a piece or miss a free one. **"depth 2" is not "sees one move ahead".**
2. At the old `skill 0, depth 2`, the engine played its top choice in **23 of 24** searches of one position — **more deterministic than either higher level**. Débutant was the *least* random preset on the ladder.

`Skill Level Maximum Error 5000` + `Probability 1000` — both extremes — made it **more** deterministic, not less. Not a usable dial here.

**So weakness has to come from somewhere Stockfish does not provide: a deliberate blunder rate.** `blunderChance` on `EngineLevel` is the probability of playing a **uniformly random legal move** instead of the searched one. A beginner needs an opponent that sometimes gives material away, and that cannot come from a dial that only ever chooses between good moves.

#### ⚠️ The random move comes from the ENGINE, not from chess.js

`#randomLegalMove()` sets `MultiPV 500`, searches `depth 1`, reads every `info … multipv N … pv <move>` line, then **restores `MultiPV 1` in a `finally`**. Stockfish clamps MultiPV to the number of legal moves, so the reported set *is* the legal move list — verified against chess.js: 20 from the start position, 31 in the test position.

Done this way because **importing chess.js here would land it in the engine chunk**, and that chunk exists precisely so a reader who never presses "start" never downloads it. The engine already knows the legal moves; asking costs one shallow search and no bytes.

⚠️ Leaving `MultiPV` at 500 would make every later search report 500 lines and run measurably slower — hence the `finally`.

#### The shipped presets, and what they measured

| Preset | Skill | depth | movetime | blunder | vs `greedy` | vs `novice` |
|---|---|---|---|---|---|---|
| Débutant | 0 | 1 | 50 ms | **40%** | 66% | **18%** |
| Intermédiaire | 3 | 4 | 500 ms | **20%** | 97% | **66%** |
| Avancé | **20** | 12 | 1500 ms | 0% | 100% | **100%** |

60 games per pairing, colours alternating. Head-to-head, which is what proves
the **order** (both bots saturate at the top):

```
avance        vs intermediaire   100%
intermediaire vs debutant         95%
avance        vs debutant        100%
```

##### ⚠️ THE RETUNE THAT PRODUCED THOSE NUMBERS (2026-08-21), AND THE TWO THINGS IT GOT WRONG FIRST

Seàn reported Intermédiaire and Avancé making mistakes that should not happen
at those levels. **The two levels turned out to have different faults, and the
first instinct — turn `blunderChance` down on both — was right for one of them
and looking in entirely the wrong place for the other.**

**Intermédiaire: `blunderChance` 0.25 → 0.20.** 0.25 measured **48%** against
`novice`; it was losing more than half its games to an opponent whose only
virtue is not hanging pieces, which is exactly what the complaint looks like as
a number. The curve, `novice` at 120 games per point: `0.25`→48%, `0.20`→66%,
`0.15`→80%, `0.10`→90%, `0.05`→96%.

⚠️ **0.15 WAS MEASURED, LOOKED BETTER, AND WAS REJECTED — ON THE TARGET, NOT ON
THE WIN RATE.** The level exists to be winnable by a student who has finished
course 3 and plays accurately, about **one game in three**. `novice` is the
stand-in for that student, so ~33% for the bot is the goal. 0.20 gives it 34%;
0.15 gives it 20%, one game in five. Seàn's call, and it is the reason the
number is not simply "as low as it can go".

**Avancé: `Skill Level` 14 → 20, and `blunderChance` never moved.** It was
already 0, and `engine-levels.spec.ts` pins it there — so the retune brief
("blunder too often") could not have been describing `blunderChance` at all.
The fault was `Skill Level 14`: Stockfish deliberately picks a worse root move
bounded by `Skill Level Maximum Error`, **default 200 centipawns in this
build**. Measured as best-move agreement against a depth-**matched** reference
(skill 20, depth 12, 4000 ms) over six positions:

| under test | agreed with reference | distinct moves returned |
|---|---|---|
| skill 14, d12 | **46%** | 3 in nearly every position |
| skill 17, d12 | still spread | |
| skill 19, d12 | still spread | |
| **skill 20, d12** | effectively deterministic | `1 3 1 1 1 1` |

⚠️ **THE FIRST RUN OF THAT MEASUREMENT WAS CONFOUNDED AND HAD TO BE THROWN
AWAY** — it used a reference at depth 16 against candidates at depth 12, so
"disagreement" mixed the depth difference into the skill error and could not
attribute either. Match the reference depth to the candidate's.

⚠️ **AND 40 GAMES CANNOT SEPARATE NEIGHBOURING RATES.** Two 40-game samples of
the *same* configuration (skill 3, d4, 0.15, vs `novice`) came out **76% and
86%**. The engine keeps its hash between games and every search is
movetime-bounded, so runs are not reproducible. The shipped figures above are
60 games; the tuning curve was 120. Re-tune at 120 or do not believe the
difference — the 66% in the table replicated at both 60 and 120 games, which is
why it is trusted.

The reference opponents are in `scripts/engine-lab/bots.mjs`:

- **`greedy`** — grabs the biggest capture available, otherwise plays a *random* move. Below a real club beginner: it does not develop, it wanders.
- **`novice`** — 2-ply material minimax. Takes what is free and will not leave a piece hanging to one capture. **This is the yardstick that matters**; it is roughly "a club beginner who plays accurately".

`--bots` validates the yardstick before it is used to judge anything (`random` scores 28% vs `greedy`, `greedy` 1% vs `novice`).

#### ⚠️ 0.4 IS A CEILING, NOT A DIAL TO TURN UP

At `blunderChance 0.5` Débutant fell to **13%** against `novice` — but half its moves were noise and the games stopped resembling chess. **Beatable is the goal; incoherent is not.** `tests/e2e/engine-levels.spec.ts` caps it at 0.5 for that reason.

#### ⚠️ RE-MEASURE, DO NOT RE-REASON

```sh
node scripts/engine-lab/run.mjs --probe        # what the build exposes; is skill applied
node scripts/engine-lab/run.mjs --bots         # validate the yardstick first
node scripts/engine-lab/run.mjs --verify       # play the SHIPPED presets
node scripts/engine-lab/run.mjs --ladder --shipped
```

`--verify` **parses `LEVELS` out of `src/lib/engine/stockfish.ts`** rather than keeping its own copy: a lab that measures its own private numbers proves nothing about what the reader plays against. Budget ~30 minutes for a full pass; it is not part of `npm run build` and nothing calls it automatically.

`tests/e2e/engine-levels.spec.ts` guards the **order and shape** (skill/depth/movetime increasing, blunder rate decreasing, Débutant > 0, Avancé = 0) and deliberately **does not pin the measured values** — those belong to the measurement, and pinning them would make every re-tune a two-file change with a test that only restates the source.

Three environment quirks bit while building the lab, all documented in `scripts/engine-lab/engine.mjs`: Node's global `fetch` makes the Emscripten glue abort (it must stay removed for the *whole* run, not just the constructor); `public/engine/stockfish.js` is CommonJS inside a `"type": "module"` package, so it needs a `.cjs` alias **in the OS temp dir, never in the repo** — a copy under `scripts/` would walk straight into the `astro check` heap death that `public/engine` is excluded to avoid; and `postMessage(cmd, true)` is **synchronous**, so a listener registered after `send()` misses the reply and looks like a hang.

**The UI still names the levels and prints no rating.** These are win rates against two crude bots — evidence of *order* and of *beatability*, not a rating. Claiming an Elo would still be inventing a fact.

The movetime cap is what bounds latency on a slow phone — depth alone would let Avancé think for a long time on a complicated middlegame.

### Memory: a fixed 64 MiB

The build declares `INITIAL_MEMORY = 67108864` and creates its `WebAssembly.Memory` with `initial === maximum`, so the linear memory is **64 MiB, fixed, non-growing** — allocated once the engine starts, not before. `Hash` is pinned at 16 MB (`min = max = 16`) inside it, and `Threads` at 1.

That is the number that matters on a low-end Android, and it is why `PlayView` disposes the worker on unmount: a 64 MiB heap and a possibly-still-searching engine must not survive the reader navigating away. (Note that `performance.memory` will NOT show you this — it is quantised in modern Chromium and does not count WASM linear memory. Read the binary, not the API.)

### Stockfish is just a `MoveProvider` — this is the v2 seam

`src/lib/chess/opponent.ts` defines the interface; `PlayView` talks to that and nothing else:

```ts
interface MoveProvider {
  nextMove(fen: string): Promise<Uci | null>;
  dispose(): void;
}
```

A position goes in, a move comes out, eventually. The view does not know whether it is talking to an engine in a Worker, a scripted list, or — in v2 — another human over a Durable Object socket. **When online play lands it is a new implementation of this interface plus a lobby, not a rewrite of the board.** `scriptedProvider()` exists in that file to keep the interface honest: a second, trivially-correct implementation means `PlayView` depends on the contract rather than on Stockfish's timing.

A search cannot be un-asked, so `PlayView` holds a `generation` counter and drops answers that arrive after a new game, a resign or an unmount. Without it, "New game" mid-think drops the previous game's move onto the new board.

### No third-party requests without an explicit click — a tested rule

The site makes **zero** requests to any third-party origin on load. Fonts are self-hosted, there are no CDN scripts, and Umami is omitted entirely when unconfigured. `tests/e2e/pwa.spec.ts` and `tests/e2e/legal.spec.ts` both assert it — on the home page and on a board page.

This is now a **standing rule, not an accident of not having added anything yet**: any embed that talks to another origin must be a click-to-load facade, and must make no request at all until the reader clicks.

The concrete case is the `youtube` field on `traps` and `cours` (Session 3 decision): when it lands it renders a **facade on `youtube-nocookie.com`** — a static poster plus a play button, with the iframe injected only on click. A plain iframe sets third-party cookies at page load, which would break both the privacy posture stated on `/mentions-legales/` and the specs above.

---

## Play mode — Stockfish in a Worker

**Read when:** touching /jouer/, the Stockfish worker, or ANY level preset — and before re-tuning a level, always.


`/jouer/`. A full game against the engine, entirely in the browser. Nothing is
sent anywhere. The rules that bind other work:

- ⚠️ **The engine loads on a CLICK.** `@lib/engine/stockfish` is reached by
  `await import()` **inside the start handler**. Never hoist it, and never let
  `PlayBoard.astro` reference it — Vite would pull 3.6 MB into the page's module
  graph. `tests/e2e/play.spec.ts` asserts it against the network log.
- ⚠️ **Stockfish is NEVER precached** (Critical Feature 6). `globIgnores` keeps it
  out; a runtime `CacheFirst` rule caches it after the first game.
- ⚠️ **The level presets are MEASURED, not reasoned.** Current, and every number
  here is an output of `scripts/engine-lab`, **60 games per pairing**, colours
  alternating:

  | | skill | depth | movetime | blunder | vs `greedy` | vs `novice` |
  |---|---|---|---|---|---|---|
  | Débutant | 0 | 1 | 50ms | **0.4** | 66% | **18%** |
  | Intermédiaire | 3 | 4 | 500ms | **0.20** | 97% | **66%** |
  | Avancé | **20** | 12 | 1500ms | **0** | 100% | **100%** |

  Ladder, head to head, 60 games: **Avancé 100% over Intermédiaire, Intermédiaire
  95% over Débutant, Avancé 100% over Débutant.** Strictly ordered is the
  property that matters — the bots saturate at the top, so this is what proves it.

- ⚠️⚠️ **WHAT EACH LEVEL IS FOR, WHICH A WIN RATE CANNOT TELL YOU — READ THIS
  BEFORE RE-TUNING ONE.** A number with no target behind it gets moved by
  whoever last found the engine annoying.
  - **Intermédiaire is the level with a stated target: a student who has
    finished course 3 and plays accurately should win about ONE GAME IN THREE.**
    Not one in ten — a wall teaches nothing. Not one in two — that is not a step
    up from Débutant. `novice` (a 2-ply material bot that takes what is free and
    will not hang a piece to a single capture) is the stand-in for that student,
    so the target is **`novice` scoring ~33%**, and 0.20 hits it at **34%**.
    ⚠️ **0.15 was measured and rejected at the target, not at the win rate** —
    it scores 80%, leaving the student one game in five.
  - **Avancé's job is to PUNISH REAL MISTAKES, not to make its own.** It is not
    meant to be beatable by an accurate club player, and 100% against both bots
    is the intended reading, not a tuning failure.
  - **Débutant is the one that may look absurd, and it is correct.** It loses to
    `novice` — it plays a random legal move 40% of the time, which is what a
    beginner needs to be able to win against.

- ⚠️ **THE TWO LEVERS ARE DIFFERENT AND ARE NOT INTERCHANGEABLE. Getting this
  wrong is what sent a retune looking in the wrong place.**
  - **`blunderChance` makes a level WEAK.** It plays a random legal move that
    often. `Skill Level` alone cannot: every Stockfish search ends in a
    quiescence search, so no `(skill, depth)` pair will ever hang a piece.
    **0.4 is a ceiling, not a dial to turn up** — at 0.5 the games stop
    resembling chess.
  - ⚠️ **`skill` below 20 makes a level INACCURATE, and that is a separate
    fault.** Stockfish deliberately picks a worse root move, bounded by
    `Skill Level Maximum Error` — **default 200 centipawns in this build**.
    Measured as best-move agreement at matched depth; the table is in
    [`docs/reference/engine.md`](./docs/reference/engine.md).
  - **So a level that blunders wants `blunderChance` changed, and a level that
    plays second-best moves wants `skill` changed.** Avancé's `blunderChance`
    has always been 0 and a spec pins it there; its old mistakes were skill 14.

  Re-measure with `scripts/engine-lab` — `--verify`, `--ladder --shipped`,
  `--sweep` for a blunder rate and `--accuracy` for move quality. Do not
  re-reason.
- ⚠️ **The engine is just a `MoveProvider`** (`src/lib/chess/opponent.ts`) — a
  position goes in, a move comes out. That interface is the v2 online-play seam,
  and `PlayView` must talk to nothing else.
- `stockfish` is **not** a project dependency; the engine is vendored under
  `public/engine`, which must stay **out of the TypeScript project** (it kills
  `astro check` with a V8 heap OOM naming no file).

**➡️ [`docs/reference/engine.md`](./docs/reference/engine.md)** — why Stockfish 11,
the measured preset table and the reference bots, the fixed 64 MiB memory, and
the random-move implementation. **Read it before re-tuning a level.**

---

## Play mode — Stockfish in a Worker

**Read when:** touching `/jouer/`, `PlayView`, the engine loader, or any level preset.

*Moved verbatim from CLAUDE.md in v0.35.0; the rule and a pointer stay there.*

`/jouer/`. A full game against the engine, entirely in the browser. Nothing is
sent anywhere. The rules that bind other work:

- ⚠️ **The engine loads on a CLICK.** `@lib/engine/stockfish` is reached by
  `await import()` **inside the start handler**. Never hoist it, and never let
  `PlayBoard.astro` reference it — Vite would pull 3.6 MB into the page's module
  graph. `tests/e2e/play.spec.ts` asserts it against the network log.
- ⚠️ **Stockfish is NEVER precached** (Critical Feature 6). `globIgnores` keeps it
  out; a runtime `CacheFirst` rule caches it after the first game.
- ⚠️ **The level presets are MEASURED, not reasoned** — every number is an output
  of `scripts/engine-lab`, **60 games per pairing**, colours alternating:

  | | skill | depth | movetime | blunder | vs `greedy` | vs `novice` |
  |---|---|---|---|---|---|---|
  | Débutant | 0 | 1 | 50ms | **0.4** | 66% | **18%** |
  | Intermédiaire | 3 | 4 | 500ms | **0.20** | 97% | **66%** |
  | Avancé | **20** | 12 | 1500ms | **0** | 100% | **100%** |

  Ladder, head to head, 60 games: **Avancé 100% over Intermédiaire, Intermédiaire
  95% over Débutant, Avancé 100% over Débutant.** Strictly ordered is the
  property that matters.

- ⚠️⚠️ **EACH LEVEL HAS A TARGET A WIN RATE CANNOT TELL YOU — READ THE REFERENCE
  BEFORE RE-TUNING ONE.** A number with no target behind it gets moved by
  whoever last found the engine annoying. **Intermédiaire is the one with a
  stated target**: a student who has finished course 3 and plays accurately wins
  about **one game in three**. **Avancé's job is to punish real mistakes, not to
  make its own.** **Débutant looks absurd and is correct** — it must be beatable
  by a beginner.
- ⚠️ **THE TWO LEVERS ARE NOT INTERCHANGEABLE.** `blunderChance` makes a level
  **WEAK** (a random legal move that often); `skill` below 20 makes it
  **INACCURATE** (a deliberately worse root move). **A level that blunders wants
  `blunderChance`; a level that plays second-best moves wants `skill`.**
  Getting this backwards sent a whole retune looking in the wrong place.
  Re-measure with `scripts/engine-lab`; do not re-reason.
- ⚠️ **The engine is just a `MoveProvider`** (`src/lib/chess/opponent.ts`) — the
  v2 online-play seam, and `PlayView` must talk to nothing else.
- `stockfish` is **not** a project dependency; it is vendored under
  `public/engine`, which must stay **out of the TypeScript project**.

**➡️ [`docs/reference/engine.md`](./docs/reference/engine.md)** — why Stockfish 11,
what each level is FOR in full, the accuracy table, the fixed 64 MiB memory and
the random-move implementation. **Read it before re-tuning a level.**

---

## Full screen and captured pieces on `/jouer/` (v0.36)

**Read when:** touching `PlayView`, `useFullscreen.ts`, `CapturedRow.tsx`,
`captured.css`, `src/lib/chess/captures.ts`, `play.css`, the piece-set
generator, or the replayer's rows (`ReplayView`, below).

### Full screen — two paths, chosen by feature

| Path | When | Who gets it |
|---|---|---|
| `native` | `requestFullscreen` (or `webkitRequestFullscreen`) exists, `fullscreenEnabled` is true, and the request resolves | desktop Chrome, Edge, Firefox, Safari; Android Chrome, Firefox and Samsung Internet; iPad |
| `focus` | the API is missing or disabled, or the request is refused | **every browser on an iPhone** (Safari offers fullscreen to `<video>` only, and every iOS browser is WebKit), an iframe without `allowfullscreen`, a refused request |

- ⚠️ **No user-agent sniff.** If Apple ships element fullscreen on iPhone, the
  iPhone takes the native path with no change to the code.
- **The focus mode** sets `<html data-play-focus>`. `play.css` hides
  `.site-header`, `.site-footer`, `[data-mobile-nav]` and the skip link
  (`display: none`, so they leave the tab order and the accessibility tree
  too). The shell becomes `position: fixed; inset: 0` at `z-index: 50`: above
  the bar (40), below the achievement toast (60).
- **The way out is the same button and Escape, in both modes.** The browser
  handles Escape in native full screen and usually swallows the key; the hook
  handles it for the focus mode and, harmlessly, for native as well.
  ⚠️ **Headless Chromium consumes Escape in native full screen WITHOUT
  leaving** (gate run 49824880399: `data-screen` stayed `native`). So the spec
  makes the browser leave (`document.exitFullscreen()`) and checks the page
  follows `fullscreenchange`. A real Escape on a real browser is in
  MANUAL-TESTS.
- ⚠️ **Nothing remounts.** The shell (`data-testid="play-shell"`) wraps both
  the setup form and the game, and only its `data-screen` attribute changes.
  `play-screen.spec.ts` marks the `cg-board` element, holds the engine's reply,
  enters and leaves, and checks that the same element, every move and the
  pending reply survive. It also plays a move by TAP while in full screen.
- ⚠️ **Chessground caches its bounds** and refreshes them only on scroll,
  window resize or a change of its own size. The focus mode can move the board
  without any of those, so the hook dispatches a synthetic `resize` after
  every switch.
- **Sizing.** `--mcc-play-board-cap` is the viewport height (`100dvh` where
  supported, so Safari's toolbars are excluded) minus what has to fit beside
  the board in that orientation. In portrait the column width is the other
  cap. In landscape the turn line is hidden (the status region says the same
  thing) and the toolbar moves into the side column's corner, so the height
  goes to the board. At 360×640: 336px. At 640×360: 268px, with the
  board and both rows ending exactly at the bottom padding.
- **Motion.** Nothing animates. The board changes size in one step, since a
  board growing in front of the reader would be motion on the board (CF16).
  The toggle uses the shared press tokens, which become 1ms under reduced
  motion.
- **The achievement toast follows the shell into native full screen (v0.36).**
  Native full screen paints the shell and nothing else, and the toast lives at
  the end of `<body>` (ScoreResolver), so a first win in full screen was shown
  to nobody. While native is on, `useFullscreen` MOVES the toast element into
  the shell and puts it back on exit: the same element, so the live region, the
  resolver's timers and its `querySelector` all keep working, and a toast
  still showing at exit goes on showing on the page. The shell sets
  `--mcc-bottom-nav: 0px`, which the toast inherits there. Preact never owns
  that node, and its diff ignores a trailing foreign child. The focus mode
  needs none of this, because the toast (60) already sits above the fixed
  shell (50). Proved by `play-screen.spec.ts` → "a win in full screen".

### Captured pieces — derived, and a promoted pawn stays a pawn

- `deriveMaterial(moves)` reads chess.js's verbose history (`captured`,
  `promotion`, `flags`), which `PlayView` keeps in its snapshot, and runs on
  every render. **No tally exists anywhere.**
- ⚠️ chess.js reports `captured` as the piece **standing** on the square: a
  queen that was a pawn reads `'q'`. The squares holding promoted pieces are
  tracked through the history, and a capture there is counted as `'p'`.
- **The number is the material on the board**: the full value of what left the
  board plus `value − 1` for each promotion. Over a promoted pawn's life that
  nets to the pawn. With no captures at all, a promotion alone shows "+8".
- **`scripts/check-captures.mjs`** (a build step, about 10 s) bundles
  `tests/captures/check.ts` with Astro's esbuild. It checks named lines
  (promotion captured, under-promotion captured, a promoted queen that moves
  first, en passant, castling, promoted takes promoted) and 100 seeded random
  games against two independent oracles: an origin-tracking replay, and the
  final FEN's material. It fails if the run saw too few promotions to mean
  anything. **It was watched failing against three broken versions of the
  rule** (count `captured` as reported; drop the promotion value; forget to
  move the mark with the piece) before the correct one passed.
- **The pieces are the theme's set.** `build-pieces.mjs` emits
  `.pieces-<set> .mcc-captured-piece.<role>.<colour>` grouped with every board
  rule, which costs the selector text and not a second copy of the artwork.
  ⚠️ A `cg-wrap` class on the rows would have pulled in Chessground's absolute
  positioning and every `.cg-wrap` rule in board.css.
- ⚠️ **AA by inheritance.** The tray is `--mcc-board-light`, the colour
  `check-contrast.mjs` proves each theme's piece set against. On the bare page
  a black merida piece disappears into dark mode. `play-captures.spec.ts`
  compares the tray's RESOLVED colour with `cg-board`'s, in all four themes ×
  both modes, and runs axe on each.
- **Screen readers** get one sentence per row, from words resolved on the
  server: "Les blancs ont pris : dame, deux pions. Avance matérielle : 3." The
  glyphs and the "+3" are `aria-hidden`. It is not a live region, because the
  status region already announces the move and a second announcement would
  talk over it.
- **Phone fit.** Each row reserves 1.75rem, so the first capture does not move
  the board under the reader's finger. Same pieces overlap, which keeps eight
  pawns plus every other piece narrower than the 268px landscape board.
  `mobile-fit.spec.ts` checks that row + board + row fit between the header
  and the bar at 360×640 and 390×844, that nothing scrolls sideways at 360 and
  390 in both orientations, and that the board did not shrink (CF28).
  ⚠️ **In landscape, outside full screen, the board alone was already taller
  than the screen** (it fills its column up to 34rem). That predates the rows;
  full screen is the answer, and `play-screen.spec.ts` asserts the board and
  both rows on screen at 640×360 and 844×390.

### Captured pieces in the replayer — lessons and traps (v0.37)

- **The same component and the same rule.** `ReplayView` renders
  `CapturedRow` with `materialAt(plies, cursor, showLead)`, which is
  `deriveMaterial` over the plies the cursor stands on (cursor -1 = before any
  move, as in `replay.ts`). Stepping back removes a capture and a jump lands
  on the right rows because nothing is tallied. The rows' CSS moved from
  `play.css` to `captured.css`, imported by `CapturedRow` itself; the words
  come from `src/i18n/capture-words.ts`, shared with `PlayBoard.astro`.
- **The plies carry the facts.** `SerializedPly` gained `flags`, plus
  `captured` / `promotion` only when true of the move, so chess.js still never
  reaches the replay bundle. `@lib/chess/captures` is pure and imports nothing.
- ⚠️ **"+N" only from the initial position** (`startsFromInitialPosition`,
  on the FEN's placement). A line set up from a diagram shows only what is
  taken during the line and no number: a difference counting the line alone
  would contradict the board (L'attraction: the line says White +4, the board
  shows Black a rook and a pawn against a knight). The sentence drops its lead
  clause too.
- ⚠️ **A row exists for the whole line or not at all** (`rowsInLine`): a
  side gets one if, at some cursor, it would show something. So stepping
  never adds a row and the board never moves under the finger pressing
  "next"; a side that never takes has no row; a line with no capture has
  none, and nothing is reserved. The server renders the same rows, so
  hydration moves nothing.
- ⚠️ **Never on exercises.** A row appearing after the right move would
  confirm the answer before the student commits to it.
- ⚠️ **The move list scrolls its own box, never the page.** It used
  `scrollIntoView`, which also scrolls the page: at 360×640 (touch) the
  board's top was 88–127px above the screen by the end of a trap, measured
  live on v0.36.2, and the rows would have added 68px to that. Trade-off, at
  360×640 only the first few entries of the list are on screen; later ones
  are under the bar until the reader scrolls. The board stays put.
- **Checks.** `check-captures.mjs` walks `materialAt` forward, back and by
  jumps over ~12,000 cursor positions (random lines from the initial position
  and from four set-up positions) against the oracles on the prefix; it was
  watched failing (2,011 checks) against an off-by-one cursor before the
  correct version passed. `replayer-captures.spec.ts` (behaviour, EN, four
  themes × two modes with axe) and `mobile-fit.spec.ts` → "the replayer"
  (360×640 and 390×844 with touch, a trap and a lesson: rows, board,
  controls and the list's first entry between header and bar at every
  cursor, the page never scrolling; no sideways scroll in either orientation).

### The scripted opponent — `tests/e2e/helpers/fake-engine.ts`

Replaces the Stockfish `Worker` with an object that speaks just enough UCI
(`uciok`, `readyok`, one `info … multipv 1 pv` line and `bestmove`) to play a
given list of moves. The real wrapper is still exercised: the handshake and
both the search and the blunder-sweep paths, each of which then returns the
scripted move. `hold()` / `release()` keep a reply pending, which is the only
reliable way to enter full screen *while* the engine is thinking. ⚠️ **Never
use it where the engine is the thing under test** — that is `play.spec.ts`.

### Resume and take-back on `/jouer/` (v0.38)

**Saved as moves.** `src/lib/chess/saved-game.ts` stores, per owner, the move
list in UCI plus colour, level, id and `takenBack` (`mcc:play:v1`). Nothing
derived is stored: position, captured rows, turn and "the engine owes a reply"
all come back by replaying the moves with chess.js. A record that does not
parse, does not replay legally, or replays to a finished position is dropped
without a word. It is written after every move — before the engine is asked,
so a reload mid-search resumes on the engine's turn and asks again.

**Whose.** The owner is the progress store's owner when the game started
(Critical Feature 88): a child id, an `account:` tag, or null for a guest. A
game is offered only to that owner; a sibling's new game does not overwrite
it. `releaseDevice()` clears every saved game at sign-out, confirmed or not.

**chess.js at hydration — only when there is something to offer.** Shape and
owner are read from storage first; only a reader with a saved game of their
own fetches chess.js, to prove it replays before offering it. The engine still
waits for the click ("Reprendre la partie").

**Recorded once.** Every result — mate, draw, resignation — goes through
`claimFinish(owner, id)`, which clears the saved game and remembers the id
(last 20) in one write. A second tab finishing the same game, or a stale tab
re-saving it, records nothing and is never offered again.

**Abandoning records nothing.** "Nouvelle partie" mid-game, or on the offer,
drops the saved game — as before saving existed, when the game was forgotten.

**Take-back, Débutant only.** `takebackPlies(plies, colour)`: the student
to move → 2 (their move and the reply); the engine to move → 1 (their move;
the search is cancelled); nothing of the student's yet → 0, button disabled.
Playing black, the engine's opening move is not the student's to take back.
The first press of a game opens one sentence ("Une partie où l'on annule un
coup ne rapporte pas de points.") and changes nothing until "Annuler quand
même"; later presses in the same game apply at once.

**What a taken-back game is worth: nothing, and it says so.** `recordGame(level,
outcome, { takenBack: true })` writes a marked row to the log and nothing else
— not `games` (the only thing the ledger reads), not `guest` (which the
import uploads), not the queue (which IS a cloud row). It therefore cannot
score on this device or on a prof's screen. `/progres/` lists it with
"coup annulé, sans points"; a signed-in list, read from the cloud's rows, adds
the device's marked rows back (`takenBackGames()`) in date order. The mark is
saved with the game, so a reload does not clear it.

**Cancelling a search.** `MoveProvider.cancel?()`. The Stockfish wrapper now
runs ONE search at a time: two in flight both take the first `bestmove`, so
a search asked while an abandoned one ran got the OLD position's move —
illegal on the new board, and the game froze. (Reachable before v0.38 with
"Nouvelle partie" mid-search as black.) `cancel()` sends `stop`; a search
cancelled during the blunder sweep does not start its real search. The
scripted engine answers `stop` with `bestmove (none)` without consuming a
reply, as Stockfish answers at once.

**Proved where.** `check-captures.mjs` (`tests/captures/saved-game.ts`):
~1,000 take-backs over random games (~430 while the engine was to move)
against FENs recorded when played and the origin oracle; ~340 resumes through
JSON (same FEN, SAN, rows, turn, mark); illegal and finished records refused;
owner, once-only and sign-out rules. `check-sync.mjs`: `takeback-unscored`
(no counter, queue, guest batch or cloud row; the mark survives a merge) and
`signout-clears-game`. E2E: `play-resume.spec.ts`, `play-takeback.spec.ts`.

### The lesson replayer could show the same rows — cheaply, but not trivially

Not built. `ReplayPly` already comes from chess.js's verbose history at build
time, so adding `captured` / `promotion` / `flags` to `SerializedPly` and
mounting `CapturedRow` with `deriveMaterial(plies.slice(0, cursor + 1))` is a
small change. **The catch is a lesson that starts from a FEN.** The rows would
then mean "taken during this line", and a "+N" taken from captures alone would
ignore an imbalance already present at the start. The number would have to
come from the position instead. That is a content decision, not a code one.
