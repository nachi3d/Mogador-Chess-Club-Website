# Reference — progression, points and index cards

**Read when:** touching points, ranks, achievements, the session streak, or a card on an index page.

> Part of the Mogador Chess Club reference set. The binding rules live in
> [CLAUDE.md](../../CLAUDE.md); this file holds the detail behind them.
>
> ⚠️ This text was split out of CLAUDE.md verbatim, so a phrase like "the rule
> above" or "see the section below" may point at a neighbouring section **here**
> or at the rule it belongs to **in CLAUDE.md**. Nothing was cut; if a reference
> does not resolve on this page, it resolves there.

---

## Progression — ranks, points, streaks, achievements (E3)

Direction: `docs/direction/mcc-direction-esthetique.md` §§ B1–B3, and the
addendum § E8 for the anti-cheat note. Everything is LOCAL: `localStorage`,
guest-first, no account anywhere in it.

| File | What it owns |
|---|---|
| `src/lib/points.ts` | **Policy.** Award values, rank thresholds, achievement shapes. Pure — an island may import it |
| `src/lib/scoreboard.ts` | **Build time.** Content → a catalogue with every award already computed. Imports `astro:content` + chess.js, so no island may touch it |
| `src/components/progress/ScoreResolver.astro` | The one computation, inline, in the first paint. Publishes `window.MCC_SCORE` and owns the toast |
| `src/lib/score.ts` | The islands' typed accessor. **It computes nothing** |
| `src/styles/score.css` | The toast, in the shared sheet rather than scoped — see the size note below |

### ⚠️ POINTS ARE DERIVED, NEVER BANKED — the rule of the whole feature

There is no `points` number in `localStorage` and there must never be one. A
total is recomputed from the work behind it every time it is read.

A stored balance is a number a student types into a console in three clicks, and
once stored the site cannot tell an earned 400 from a typed one. A derived total
is exactly as good as the records behind it: to fake it you have to fake the
solves.

Two consequences that fall out for free, and are worth knowing before anyone
"optimises" this into a cached balance:

- **No farming, with no anti-farming code.** Re-solving awards nothing because
  `solved` is a boolean. There is no "have they done this before" branch
  anywhere — `ExerciseView` shows the *delta in the total*, which is 0.
- **A multi-board lesson awards on its LAST board**, for the same reason: a
  lesson is one catalogue entry, and the delta is 0 until every key is solved.

### ⚠️ NO POLICY LIVES IN THE INLINE SCRIPT

`ScoreResolver`'s script sums numbers and compares them. Every award value,
threshold and achievement condition arrives as **data**, computed at build time
by `scoreboard.ts` from `points.ts`. The script contains no award rule and no
notion of what a mate is worth — so the policy cannot drift from what a reader
is shown, because there is no second copy of it. Same trick as `MCC_THEMES`.

What IS duplicated is the two storage keys (`mcc:progress:v1`,
`mcc:streak:v1`), because an inline script cannot import a bare specifier —
the fourth such duplication, same trade, and `progression.spec.ts` seeds both
keys directly so a divergence fails there.

### The thresholds, and why these numbers

Content today, at full marks and no hints: 13 tutorial steps × 5 = 65, 11
lessons × 10 = 110, 3 standalone exercises = 55. **230 of learning**, plus 120
from games (two counted wins at each of 5/15/40) = a 350 ceiling.

| Rank | Points | What it takes |
|---|---|---|
| Pion | 0 | arriving |
| Cavalier | 20 | four tutorial steps — ten minutes, inside the first sitting |
| Fou | 70 | the whole tutorial (65) **plus one lesson** |
| Tour | 150 | the tutorial and most of a course |
| Dame | 220 | essentially all the teaching content |

- **Cavalier at 20** is the brief's "achievable in one session" taken literally.
  It has to land in the first sitting or the ladder is invisible to the reader
  it is for.
- **Fou at 70 sits deliberately just ABOVE the finished tutorial (65).**
  Finishing the basics is the prerequisite, not a destination; one lesson
  completes the step, which says "now start learning" at the moment it is true.
- **Dame at 220 against a 230 learning ceiling** is the direction's
  non-negotiable — *un rang gagné en cliquant ne dure pas deux minutes face à un
  ado*. The 10-point gap is slack for a couple of hints, and games can cover it.
- **Dame does not require games** (230 > 220). A student who only wants to study
  can still reach the top rank.

⚠️ **These are absolute numbers and the content will grow**, so every threshold
silently gets easier. Re-tuning is expected — but it may only move in the
direction that does **not demote** anyone who already holds a rank. A rank taken
back is worse than a rank that was slightly cheap.

⚠️ **The table above is the E3 ORIGINAL and is kept as history.** The "never
demote" rule under it is superseded (CLAUDE.md → Progression: demotion is the
accepted cost, a `v2` key that deletes records is not). The live numbers are
`RANKS` in `src/lib/points.ts`, and their arithmetic is in the comment above it.

### The ceiling, every time it moved

| When | Learning | Full marks | Pion / Cavalier / Fou / Tour / Dame |
|---|---|---|---|
| E3 | 230 | 350 | 0 / 20 / 70 / 150 / 220 |
| v0.23.0 | 845 | 965 | 0 / 75 / 220 / 480 / 800 |
| v0.23.0, three duplicates cut | 780 | 900 | 0 / 75 / 200 / 450 / 740 |
| **content batch 6** | **1455** | **1575** | **0 / 75 / 200 / 790 / 1380** |

They had been set at E3 against a ceiling of 350, so by v0.23.0 Dame sat at
**23% of the site**: the top rank was reachable without two thirds of the
teaching. That is the failure this table exists to keep visible.

### Batch 6 — the advanced tier

Measured off the built catalogue (`dist/progres/`), not counted:

    13 tutorial steps × 5            =   65
    18 lessons with boards × 10      =  180
    24 débutant/intermédiaire        =  535   (incl. +5 mate bonuses)
    16 avancé (16 × 40 + 7 × 5)      =  675
    ─────────────────────────────────────────
    learning                           1455
    games (2 × (5 + 15 + 40))           120
    full marks                         1575

⚠️ **The old comment's parts were wrong and its total right**: it said 19
lessons = 190 and 24 exercises = 525. The catalogue says 180 and 535. Read it
off the build.

- **Dame 740 → 1380.** 1380/1455 is the same 95% of the learning ceiling that
  740/780 was. Left alone, 740 would have been 51% of the teaching — the top
  rank without touching the advanced tier. **Dame still does not need games**
  (1455 > 1380); the 75-point slack is four or five hinted advanced exercises.
- **Tour 450 → 790.** Half of full marks; in practice the whole débutant and
  intermédiaire teaching (780) plus a little, or less of it plus play.
- **Cavalier 75 and Fou 200 did NOT move.** Each is defined by a specific body
  of work — the tutorial; the tutorial plus a course plus a few exercises — and
  none of that work changed, so neither got cheaper in the sense that matters.
  Their PERCENTAGE fell. If Seàn prefers proportional ranks, a proportional Fou
  is 22% of 1575 = 350 — a one-line change, deliberately not taken here.
- ⚠️ **Demotion.** A reader between 450 and 789 drops from Tour to Fou; one
  between 740 and 1379 from Dame to Tour or Fou. Every record is intact.

### The points audit (v0.34.0, 2026-12-07)

**Read when:** changing an award, a hint rule, an achievement condition, or any
surface that prints a total or an "exercices résolus" count.

**Measured off the build, not the docs:** learning ceiling **1455**
(65 basics + 180 lessons + 1210 exercises), **1575** with games. That is the
figure in `points.ts`; Dame (1380) is still below the learning ceiling. The FR
and EN catalogues hold the same 73 progress keys.

**What agreed:** `/progres/`, `/moi/` and the home dashboard read one resolver;
admin and family read `computeLedger()`; the spec pins the two equal. Re-solves
and retries score once. Jetons stay out of points. The three cut exercises
score nothing.

**Two rule changes, both Seàn's call:**

- ⚠️ **A hint opened on a board ALREADY SOLVED costs nothing.** The hint button
  stays live after a solve, and opening it, out of curiosity on a revisit, used
  to cut an award already earned (p − h: 2 on a tutorial step, 4 on a lesson,
  6–18 on an exercise), silently, on the next page. `recordHintUsed()` now
  records nothing for a solved key. Per KEY: on a lesson, a hint on a board
  still open costs as before. **It can only raise totals, and it raises
  nobody's today**: a `hintUsed` already stored carries no timestamp, so a
  post-solve hint cannot be told from a pre-solve one and none is reversed. The
  most it protects from now on is the whole hint discount, **582 points**
  (1455 at full marks − 873 with every hint).
- ⚠️ **"Dix exercices résolus" counts catalogue EXERCISES only** (condition
  `{ kind: 'solved', n: 10, s: 'exercises' }`). Counting every entry let ten of
  the thirteen tutorial steps earn it before an exercise was opened. **It can
  remove the badge** from a reader with fewer than ten real exercises. Being
  derived, it is simply no longer earned, and nothing announces the loss.

**And one display fix that moves no total:** "N exercices résolus" on the prof
pages, the class dashboard and the family cards counted solved ROWS: tutorial
steps, every lesson board, cut slugs. A student who had done everything read
73–76 against 40 exercises. All of them now read
`computeLedger().solvedExercises`.

### ⚠️ NO DAILY STREAK. NOT NOW, NOT LATER.

**The club meets weekly.** A consecutive-day streak would break every week by
design, for every student, through no fault of theirs — it would punish exactly
the rhythm of the people it is meant to motivate. The direction doc raises the
same worry (§ B2) and this is the answer to it.

The session streak is the honest version: consecutive exercises solved with no
wrong move, in `sessionStorage` under `mcc:streak:v1`, gone when the tab closes.

- **It is never presented as a loss.** There is no "streak lost" message and
  there must not be — a reader whose move was refused is already being told;
  charging twice for one mistake teaches a beginner that trying is expensive.
  Below two it is simply not shown.
- **A re-solve extends it.** It measures this session's accuracy, not new
  ground. With sixteen solvable things on the site a streak that counted only
  firsts would be unreachable for a returning student.
- **It is never synced.** A session streak is meaningless on another device,
  which is why it lives in a store that does not outlive the tab.

### Achievements — computed, with one stored bookmark

Earned is **derived** from progress; **announced** is stored (`announced` in
`mcc:progress:v1`). Without the bookmark the toast fires again on every page
load for ever. Clearing it re-announces, which is harmless; it can never grant
anything, because it is not consulted when deciding what is earned.

The toast is `role="status"` / `aria-live="polite"` — never `alert`. Good news
arriving while a reader is mid-thought about a position must not interrupt.

⚠️ **"A trap mastered" is DELIBERATELY NOT SHIPPED.** A trap page is a
*replayer*: nothing on it records anything, because stepping through a game
someone else played is reading, not competence — and the resolver's own rule is
that opening a page leaves no trace. The only way to ship it today would be to
award it for scrubbing a replay to the end, which is precisely the "rank earned
by clicking" the direction forbids. It lands when a trap carries an exercise.
In BACKLOG.md.

### ⚠️ ANTI-CHEAT — what changes when accounts land

`localStorage` is editable in three clicks. **While points are local they are
declarative**, and the site says so on `/progres/` rather than pretending
otherwise.

> **Once accounts land (v2-S3), the balance must be computed SERVER-SIDE from
> actually-solved exercises, and never accepted from the client.** No endpoint
> may take a total, a rank or an achievement list as input. The client may send
> *what it solved*; the server decides what that is worth.

Nothing in `points.ts` may become a wire format for a client-supplied total.
This matters more than it looks: E8's shop turns points into real objects
produced by Nachi3D, and a declarative balance that buys a physical keyring is
a different problem from one that colours a badge.

The ledger already carries `origin` and `source` per entry so **teacher-awarded
points (v2-S4) are a new producer rather than a migration.** They are NOT built.

⚠️⚠️ **SUPERSEDED FOR THE SHOP (0016): TEACHER AWARDS ARE JETONS, NOT POINTS.**
They were built (0004) and summed into the total as a `teacher` source; since
0016 they are the shop's currency and are in neither `computeLedger()` nor the
inline resolver, so the rank and the spending power never read as one number.
`/progres/` still lists them, with their reasons, in their own block — as
jetons, with a link to `/boutique/`. A reader with teacher awards saw their
points drop by that amount; the rows are untouched. See
[`supabase.md`](./supabase.md) → "The shop".

### ⚠️ An inline script on 62 pages is a size decision, not a detail

The resolver is mounted on the home page, `/progres/`, and every page with a
judged board or the engine — ~62 of 86 documents. Written in this codebase's
usual commented style the script measured **9.5 KB per page** and the catalogue
5.2 KB, for +1033 KiB of precache. That is the trap CLAUDE.md already records
for the theme head script (8.4 KB → 5.7 KB), walked into a second time.

Three things brought it to +744 KiB, and each is worth keeping:

- **the script is terse** — rationale in frontmatter, which compiles away;
- **catalogue entries carry no `i` field** and achievement conditions reference
  entries **by index**. Both alternatives (repeating progress keys inside
  conditions; giving each entry a string id) duplicated the very keys sitting
  beside them;
- **the toast CSS is in `src/styles/score.css`, not a scoped `<style>`**. Astro
  inlines a small scoped block into every document that uses it — measured at
  1.4–4.5 KB per page.

Still on the table if it needs to shrink further: serve the catalogue as one
same-origin JSON file and inline it only on the two pages that need it in the
first paint. It costs a request on board pages and was judged not worth the
complexity yet. In BACKLOG.md.

---

## ⚠️ A CARD THAT RENDERS HAS A DESTINATION — an index entry with no href is a bug

`CardItem.href` on `src/components/CardGrid.astro` is **required**. There is no
unlinked card state on `/cours/`, `/pieges/` or `/exercices/`, and there is not
going to be one.

`/cours/` shipped one. "Les bases : le plateau et les pièces" rendered the full
card — surface, title, summary, level badge — and did nothing when clicked,
because the course had no lesson pages and `href` was optional. **That is worse
than the card being absent.** An absent card tells a reader nothing is there; a
present, inert one tells them the site is broken. It is also close to invisible
to testing: nothing is *missing* from the page, so only an absence of behaviour
gives it away.

Two halves hold it now, and both are needed:

- **The type** — `href: string`, not `string | undefined`. `CardGrid`'s three
  callers cannot construct the state.
- **`tests/e2e/index-cards.spec.ts`** — every card on all three indexes, both
  locales, has a `.card-link` whose href **resolves 200**. The type binds this
  file's callers; the spec binds what a reader can click, and would catch an
  index that drew its own markup. It asserts the link resolves rather than
  merely exists, because pointing a dead card at a 404 satisfies the letter and
  nothing else. It also asserts the index is non-empty first — every assertion
  below that passes vacuously on a list with no cards, which is how this class
  of bug survives.

### A course with no lessons FAILS THE BUILD

`CoursPage.astro` throws, naming the slug and both ways out. The three options
were "render it unlinked" (the bug), "drop it silently" (content that vanishes
with no signal — the next session writes a course, sees no card, and debugs the
index) and "say so at build time". Only the last one tells the person who can
fix it, before a reader sees it.

`draft: true` is the way to park a course that is genuinely being written. It is
filtered out before the check, so the states are **openable** and **deliberately
parked**, with nothing in between.

### The `les-bases` record was removed, not linked

Deleted (`src/content/cours/les-bases.json`), and the reasoning matters because
the obvious fix was to point it at `/apprendre-les-bases/`:

- **That content IS the tutorial.** The summary named the board, how each piece
  moves, castling, en passant and promotion — which is exactly the thirteen
  steps of `/apprendre-les-bases/`, verified step by step. There was never a
  course to write; there was a duplicate index record for content that ships.
- **Linking it would put one destination on one page under two names.**
  `/cours/` already links the tutorial at the TOP, deliberately, as the named
  prerequisite (`tutorial.prerequisite`). A card titled "Les bases : le plateau
  et les pièces" pointing at the same place is the exact thing Critical Feature
  20 forbids — two names for one destination reads as two different sites.
- **Writing real lessons for it** would have meant a second, parallel copy of
  thirteen steps of shipped teaching in both locales, free to drift from the
  original, for readers who already have a better route to it.

Corroborating detail, in case anyone is tempted to restore it: it carried
`order: 1`, the same as `bien-ouvrir-une-partie`, so the course list's sort was
already ambiguous. It was a record nobody had maintained.

The tutorial keeps its own entry points — the prerequisite line here, the home
CTA and the dashboard tile — and gains nothing from a course card.

---

---

## `src/lib/progress.ts` — the single migration point

**Read when:** touching stored progress, the exercise ticks, or anything that
reads or writes `localStorage`. Moved out of CLAUDE.md at v0.17.1; the rule and
the pointer stay there.

⚠️ **The block below is a VERBATIM move** — `check-split.mjs` compares normalised
lines, so nothing inside it may be reworded, including its relative links. Paths
like `./docs/reference/…` are written from the repository root (CLAUDE.md's
position), and a `➡️` pointer back to this same file is the move showing its
seam, not a mistake.

#### `src/lib/progress.ts` — the single migration point

All of it lives behind that one module. **Nothing else in the codebase may touch `localStorage` or know the key.** If accounts ever arrive, swapping the backing store is a rewrite of that file and nothing else — the same containment trick as `BoardSurface.tsx`.

- Key: `mcc:progress:v1`. The **version is in the key**. A future shape change writes `v2` and may migrate `v1` across; it never reinterprets `v1` bytes under new rules, because a half-migrated record is worse than a lost one.
- Shape: `{ exercises: { [slug]: { solved, attempts, hintUsed, solvedAt } } }`.
- **Every access is guarded and fails silent.** Safari private mode throws on `setItem`, a full quota throws, an embedded context can throw on `localStorage` itself, and a hand-edited value can be any garbage at all. A reader whose storage is unavailable still gets a fully working exercise — just no tick on the index. There is nothing they could do about it, so we do not tell them. A bad stored value is **not deleted**: destroying a reader's data to tidy up is the wrong trade.
- Records are normalised **field by field** on read, never cast. The value came off disk and may have been written by an older build or a person with devtools open.
- `resetAttempts()` ("Recommencer") clears the counter and **never the solve**. Having solved something once is a fact about the reader; a retry button that silently takes back a tick would punish curiosity.

The solved ticks on `/exercices/` are drawn by a plain `<script>`, **not an island** — ~1 KB of vanilla JS that reads the module and removes a `hidden` attribute. The one-board-island rule is about hydrated framework components, and this must stay on the right side of that line. The card reserves the marker's height (`.card-status`), so revealing it cannot reflow the grid.

---

## Progression — ranks, points, streaks, achievements (E3) — the rules in full

**Read when:** touching `points.ts`, `scoreboard.ts`, `progress.ts`, a threshold, an achievement, a hint cost, or an index card.

*Moved verbatim from CLAUDE.md in v0.38.0; the rule and a pointer stay there.*

## Progression — ranks, points, streaks, achievements (E3)

Everything is LOCAL: `localStorage`, guest-first, no account anywhere in it.
Ranks are **Pion → Cavalier → Fou → Tour → Dame**.

- ⚠️ **POINTS ARE DERIVED, NEVER BANKED** (Critical Feature 33). There is no
  `points` number in `localStorage` and there must never be one. A stored balance
  is a number a student types into a console in three clicks; a derived total is
  exactly as good as the records behind it. Two things fall out for free: **no
  farming, with no anti-farming code**, and a multi-board lesson awarding on its
  last board.
- ⚠️ **NO POLICY LIVES IN THE INLINE SCRIPT.** Every award value, threshold and
  condition arrives as **data**, computed at build time by `scoreboard.ts` from
  `points.ts`.
- ⚠️ **NO DAILY OR CONSECUTIVE-DAY STREAK. EVER** (Critical Feature 34). The club
  meets weekly; a daily streak would punish the normal rhythm of the people it is
  for. The session streak (`sessionStorage`) is the honest version, and it is
  **never presented as a loss**.
- ⚠️ **A loss costs nothing** (Critical Feature 35). Losses and draws are recorded
  and read by no scoring rule at all.
- ⚠️ **Thresholds are absolute numbers against a MOVING ceiling** — since batch 6,
  0 / 75 / 200 / 790 / 1380 against a measured **1575** (learning **1455**).
  ⚠️ **RECOMPUTE AGAINST `ceilingOf()` WHENEVER CONTENT GROWS OR SHRINKS**, and say
  what full marks totals — the numbers are meaningless without it.
- ⚠️⚠️ **THE OLD "NEVER DEMOTE" RULE IS GONE, AND ITS REMEDY WAS THE PROBLEM.**
  It said thresholds may only move in the direction that does not demote a
  holder, "in practice raising them only alongside a `v2` progress key". But a
  `v2` key **deletes every reader's records** to protect a badge — trading a
  visible demotion for actual data loss. Raising demotes and that is now the
  accepted cost (Seàn's call): a reader on 250 was Tour and is Fou, and **their
  work is untouched**, because points are DERIVED (Critical Feature 33).
  ⚠️ **Say so in the CHANGELOG when it happens** — a rank that moves without
  explanation is the part a student notices.
- ⚠️ **A HINT OPENED ON A BOARD ALREADY SOLVED COSTS NOTHING** (v0.34.0, Seàn's
  call) — `recordHintUsed()` records nothing for a solved key. ⚠️ **"N
  exercices résolus" and "Dix exercices résolus" count CATALOGUE EXERCISES**
  (`computeLedger().solvedExercises`), never solved rows — rows include
  tutorial steps, every lesson board and slugs since cut.
- ⚠️ **When accounts land, the balance must be computed SERVER-SIDE.** No endpoint
  may take a total, a rank or an achievement list as input. The client may send
  *what it solved*; the server decides what that is worth. Nothing in `points.ts`
  may become a wire format for a client-supplied total.
  ⚠️⚠️ **AND THAT IS NOT ENOUGH FOR ANYTHING THAT BUYS AN OBJECT** — the solves
  themselves are client-written. So points stay declarative and the shop spends
  **jetons**, which come only from a prof (Critical Features 82–83).

### ⚠️ A CARD THAT RENDERS HAS A DESTINATION

`CardItem.href` is **required**. There is no unlinked card state on `/cours/`,
`/pieges/` or `/exercices/`, and there is not going to be one. `/cours/` shipped
one: a full card that did nothing when clicked. **That is worse than the card
being absent** — an absent card tells a reader nothing is there; a present, inert
one tells them the site is broken, and nothing is *missing* from the page for a
test to notice.

Two halves hold it: the type (`href: string`), and `index-cards.spec.ts`, which
asserts every card's link **resolves 200** and that the index is non-empty first.

**A course with no lessons FAILS THE BUILD**, naming the slug and both ways out.
`draft: true` is how you park a course that is genuinely being written.

**➡️ [`docs/reference/progression.md`](./docs/reference/progression.md)** — the
thresholds and why those numbers, the achievement bookmark, the inline-script
size decision, and why the `les-bases` record was removed rather than linked.
