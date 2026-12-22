# Reference — content authoring, claims and the tutorial

**Read when:** writing or editing a trap, lesson, exercise or tutorial step — especially any board whose caption makes a claim about the position.

> Part of the Mogador Chess Club reference set. The binding rules live in
> [CLAUDE.md](../../CLAUDE.md); this file holds the detail behind them.
>
> ⚠️ This text was split out of CLAUDE.md verbatim, so a phrase like "the rule
> above" or "see the section below" may point at a neighbouring section **here**
> or at the rule it belongs to **in CLAUDE.md**. Nothing was cut; if a reference
> does not resolve on this page, it resolves there.

---

### `cours` long-form bodies → per-locale Markdown (DECIDED, not yet implemented)

Decided in Session 2. Course *bodies* will be **per-locale Markdown pairs** — `roquer-tot.fr.md` and `roquer-tot.en.md` — not more `*_fr` / `*_en` frontmatter fields.

A lesson is prose: headings, lists, diagrams, worked examples. That is what Markdown is for, and a `summary_fr`-style string field is the wrong shape for three screens of teaching. One file per language keeps each body in exactly one language, which is the same reason the rest of the content is JSON — the constraint is honoured, just at file granularity instead of field granularity.

The JSON entry stays as the course **index record** (title, level, order, summary). **Do not add body fields to the `cours` schema in the meantime.**

Lesson *ordering within* a course is still open — see the open questions. When lessons become their own documents, add a `lessons` collection with a `reference('cours')` back-link rather than reshaping this one.

### Content validity is checked, not assumed

`node scripts/check-content.mjs` replays every line through chess.js. A Zod schema proves an entry is well-*shaped*; it cannot prove it is legal chess — `"e2e5"` is a valid UCI string and an illegal move.

The script checks that PGNs parse, that note plies exist, that solutions and opponent replies interleave legally from the FEN, and that anything tagged `mat` actually ends in checkmate. As of Session 3 it also checks:

- **`onlyMove: true` is not a lie** — for a mating line of ≤ 2 player moves, that no *other* first move forces mate in the same number. See the `onlyMove` rule; this one has already fired for real.
- **the student always plays the same colour** — if `solution` and `opponentReplies` fall out of step, the moves stay individually legal while the board hands the student their opponent's pieces to move.
- **the FEN has all six fields** — a four-field FEN parses in chess.js and silently assumes White, quietly changing whose puzzle it is.
- **no duplicate slugs**, and **no half-translated hints** (same rule as `moveComments`).

#### ⚠️ A LEGAL POSITION IS NOT A CORRECT ONE — verify the CLAIM, not the chess

`check-content.mjs` proves a position is *possible* and a line is *legal*. It
cannot read the sentence next to the board, and that is where content actually
goes wrong.

Content batch 3 (course 3) shipped **four** positions that passed every check —
legal, six fields, solution legal, plies in range — and each described a
mechanism the position did not contain:

| Lesson | The prose said | The board had |
|---|---|---|
| le clouage | the c6 knight "cannot move" | a **d7 pawn** blocking the diagonal; the knight had 5 legal moves |
| la découverte | `Bb3` aims at h8 through `Ne5` | b3–h8 is not a diagonal, and e5 was not on the bishop's line |
| l'attraction | `Ng6+` forks king and queen | `2...fxg6` — a pawn on f7 simply takes the knight |
| la surcharge | the recapture allows `Re8#` | the recapture came **with check**, and a queen on c5 covers f8 anyway |

Two of those are the classic beginner misconceptions they were meant to teach
*against* — a "pin" that is blocked by the d7 pawn is the single most common
wrong idea about the Ruy Lopez, and it would have shipped as fact.

Two of those are the classic beginner misconceptions they were meant to teach
*against*. A "pin" blocked by the d7 pawn is the single most common wrong idea
about the Ruy Lopez, and it would have shipped as fact.

#### THE RULE — every diagram is replayed and its claim asserted BEFORE merge

**No board merges on "it parses".** For each one, replay the position and
assert the specific thing the sentence beside it says: *is the knight actually
unable to move; does the bishop actually reach h8 once the screen leaves; can
anything capture the forking piece; is that actually mate.* If the sentence
makes a claim you have not asserted, you have not checked the board.

Since batch 3 that is **data, not discipline**: a `position` or `exercise`
board carries a `claims[]` array, and `check-content.mjs` proves each one on
every build. The claim is language-neutral, so the fr/en pair must agree on it.

| kind | what is asserted |
|---|---|
| `pin` | the named piece has **zero** legal moves, **and** removing it exposes its own king — the second half is what separates a pin from a piece that is merely blocked in |
| `fork` | the piece on `from` attacks **every** square in `targets`, and each holds an enemy piece |
| `discovery` | `by` does **not** attack `target` now, and **does** once `screen` is lifted — so the screen is load-bearing |
| `line` | the moves are legal in sequence and the final position is the stated `ends` (`mate`/`check`/`quiet`/`stalemate`), optionally capturing a stated piece |

`after: [...]` replays moves first, because a caption usually describes the
position the diagram is *about* to reach ("le cavalier saute en c7 …").

#### ⚠️ A TRAP'S CLAIMS CARRY A `ply`; A LESSON BOARD'S MUST NOT

A trap has a PGN, not a FEN, so a claim has to say **which position** it is
about — on the same 0-based scheme as `moveComments`: the position AFTER that
half-move, with `-1` for the start. `after`/`moves` continue from there, and
that is what lets a claim prove a **refutation the PGN does not contain** —
`mat-du-berger` asserts that at ply 4 the line `3...Qe7 4.Qxe5?? Qxe5` wins the
queen, which is the lesson rather than the trap.

Both mistakes fail the build, and both were verified to:

| | |
|---|---|
| trap claim with no `ply` | it would silently pick a base position and prove something true about the **wrong move** |
| lesson claim **with** a `ply` | the board has its own FEN, so the ply indexes nothing and the author believes an anchor that does not exist |

⚠️ **Zod cannot express "required here, forbidden there"** across two
collections sharing one union without duplicating the union, so `ply` is
structurally optional and the rule lives in `check-content.mjs`. A claim
anchored one ply off fails loudly — verified with a fixture whose `line` claim
was anchored at ply 4 instead of 5 (*"move[0] 'h5f7' is not legal in …"*).

⚠️ **`kind: 'manual'` is the honest escape and REQUIRES a `note`.** Some claims
genuinely are not properties of a position — "the king must step aside and then
the queen falls", "if she recaptures it is mate in two" need a forcing-line
search over every legal reply. Those are **not** machine-stated, and pretending
otherwise would be worse than the gap. They declare `manual` with a note saying
what a human must verify, and `check-content.mjs` prints them as a **review
queue**. A board with **no** claims at all is printed there too — the point is
that nothing passes silently, not that everything passes.

⚠️ **The queue does not fail the build, deliberately.** Most of it is content
written before claims existed (17 boards across courses 1 and 2 at the time of
writing). Failing would force either a retrofit in one sitting or switching the
check off, and a visible list that shrinks is worth more than a red build
somebody disables. Retrofit opportunistically, when touching a lesson anyway.

⚠️ **Each assertion was verified to FAIL on the real broken position** before
being trusted — the original Ruy Lopez FEN, the b3 bishop, a wrong fork target,
and the g1-king overload. The two older mechanical classes (`[SetUp]` FEN
contradicting the PGN's first move; side-not-to-move in check) were re-proved
the same way. Anything added to `assertClaim` gets the same treatment: **write
the fixture that must fail, watch it fail, then delete it.**

---

## The beginner tutorial — `/apprendre-les-bases/`

Thirteen steps for someone who has never played, sitting **below** `debutant`.
Index at `/apprendre-les-bases/`, one route per step, both locales.

### ⚠️ It adds NO new board and NO new mode — and here is why none was needed

The brief asked whether to build a lightweight "sandbox" sub-mode where tapping a
piece highlights its legal destinations. **Exercise mode already does exactly
that**, and it is worth knowing so nobody builds the second thing later:

> `destsOf()` in `src/lib/chess/exercise.ts` builds `dests` from
> `game.moves({ verbose: true })` — **every legal move in the position**, not the
> expected one. Chessground lights all of them when a piece is picked up.

So the board that demonstrates a rule *is* the board that checks it, judged
through the same `judgeMove` path as every other exercise, with `MoveInput` for
keyboard entry and `mcc:progress:v1` for progress. `BoardSurface.tsx` and
`ChessBoard.tsx` are untouched by this feature, which is why it merged on
chromium rather than the full matrix.

### Progress is namespaced, not special-cased

Each step records under **`tutorial:<slug>`** in the same `mcc:progress:v1` store
as every exercise. v2-S3's sync therefore picks the tutorial up with no branching
at all — the namespace is the only thing distinguishing it, and it is only there
so a tutorial step and an exercise can never collide on a slug.

### The index mounts no board

Thirteen live boards on one page would be thirteen hydrated islands on the page a
complete beginner opens first, usually on a phone. The index is a list; the board
lives on each step's route, exactly as `/exercices/` works. A spec asserts zero
`astro-island` and zero `cg-board` on the index.

### Entry points — and why it gets no nav slot

- **Home**: a quiet underlined line *below* the two CTAs. A beginner must find it
  instantly; everyone else must not have it competing with Jouer and Pièges.
- **`/cours/`**: named at the TOP as the prerequisite — a beginner who scrolls
  past it has already started the wrong thing.
- **Nav: deliberately not.** The nav already carries seven items and is tight on
  a phone. More importantly the tutorial is a *journey you finish*, not a
  destination you return to; a permanent slot would keep advertising it to people
  who completed it months ago. Home and `/cours/` reach the people who need it.

### `onlyMove: true` is honest here

Elsewhere `onlyMove: true` is a claim that must be proven (see the exercise
validation rule). Tutorial tasks name a destination — "bring the rook to h8" — so
a different move genuinely is not the task, and saying so is accurate rather than
a lie about correctness. `check-content.mjs` still brute-forces uniqueness for
any step that ends in mate.

### Content is checked, not trusted

`scripts/check-content.mjs` validates the `tutoriel` collection on every build:
FEN parses and has six fields, the solution is legal, `onlyMove: true` on a
mate-in-1 is genuinely unique, no duplicate slugs, **`order` is contiguous
1..N** (a gap strands a reader mid-sequence, because prev/next walks that order),
and neither language of any prose field is empty.

⚠️ **The chess is machine-verified. The teaching is not.** The FR pedagogy is
flagged for Seàn's review — see BACKLOG.md.

---

---

## `onlyMove` — how it is implemented, and how it is policed

**Read when:** touching the exercise validator, either verdict's copy, or
`opponentReplies`. Moved out of CLAUDE.md at v0.17.1; the `onlyMove` rule itself
stays there.

⚠️ **The block below is a VERBATIM move** — `check-split.mjs` compares normalised
lines, so nothing inside it may be reworded, including its relative links. Paths
like `./docs/reference/…` are written from the repository root (CLAUDE.md's
position), and a `➡️` pointer back to this same file is the move showing its
seam, not a mistake.

#### How this is implemented, and how it is policed

**Both verdicts count an attempt, both shake, both reset the board, and both look identical on the board.** The *only* difference is which sentence renders — `exercise.wrong` vs `exercise.offLine` — plus the caveat line that only the permissive verdict carries. `.mcc-message-wrong` and `.mcc-message-off-line` share a colour on purpose: under `onlyMove: false` we do not know that the reader was wrong, so we must not paint them as wrong either.

**Winning-alternative acceptance is DEFERRED, not faked.** v1 validates against the stored `solution[]` and nothing else. There is no heuristic, no "close enough", no material count pretending to be judgement. When Stockfish lands (Phase 2) it can adjudicate an alternative properly, and that is the only thing that will change this. Do not ship a fake in the meantime — a validator that is wrong 5% of the time is worse than one that admits it does not know.

**`scripts/check-content.mjs` polices `onlyMove: true`.** For a mating line of ≤ 2 player moves it brute-forces every first move that also forces mate in the same number, and **fails the build** if there is more than one. `onlyMove: true` makes the site tell a student that any other move is wrong; that claim has to be true.

This is not hypothetical — it fired during Session 3 on `opposition-et-mat`, where `1. Kf7` mates as surely as `1. Kg6` does. That exercise is `onlyMove: false` for exactly that reason, and `tests/e2e/exercise.spec.ts` asserts it never says "wrong" in either language. **If that test ever fails because the copy changed, it is not a test to update. It is a regression.**

`opponentReplies` is aligned index-for-index with `solution`: `opponentReplies[i]` is played after `solution[i]`. It is normally `solution.length - 1` long, because the last player move ends the exercise. The schema enforces `opponentReplies.length <= solution.length`.

Moves are stored as **UCI** (`e2e4`, `e7e8q`), not SAN: UCI is unambiguous without a board, and it maps 1:1 onto what Chessground emits and chess.js accepts.

---

## Content validity is checked, not assumed

**Read when:** writing or reviewing ANY content entry — a trap, a lesson board, an exercise.


`node scripts/check-content.mjs` replays every line through chess.js. A Zod
schema proves an entry is well-*shaped*; it cannot prove it is legal chess —
`"e2e5"` is a valid UCI string and an illegal move. It checks PGNs parse, plies
exist, solutions and opponent replies interleave legally, `onlyMove: true` is not
a lie, the student always plays the same colour, the FEN has all six fields, and
that nothing is half-translated.

#### ⚠️ A LEGAL POSITION IS NOT A CORRECT ONE — verify the CLAIM, not the chess

`check-content.mjs` proves a position is *possible*. It cannot read the sentence
next to the board, and that is where content actually goes wrong. Content batch 3
shipped **four** positions that passed every check and each described a mechanism
the position did not contain — including a "pin" blocked by the d7 pawn, which is
the single most common wrong idea about the Ruy Lopez and would have shipped as
fact.

**THE RULE — every diagram is replayed and its claim asserted BEFORE merge.** No
board merges on "it parses". Since batch 3 that is **data, not discipline**: a
board carries a `claims[]` array (`pin`, `fork`, `discovery`, `line`) and
`check-content.mjs` proves each one on every build.

- ⚠️ **A trap's claims carry a `ply`; a lesson board's must not.** Both mistakes
  fail the build.
- ⚠️ **`kind: 'manual'` is the honest escape and REQUIRES a `note`.** Manual
  claims and boards with no claims at all print as a **review queue**, which
  deliberately does not fail the build.
- ⚠️ Anything added to `assertClaim` gets the same treatment as the originals:
  **write the fixture that must fail, watch it fail, then delete it.**

**➡️ [`docs/reference/content.md`](./docs/reference/content.md)** — the four
positions that shipped wrong, the claim kinds in full, the deferred per-locale
Markdown decision for course bodies, and the beginner tutorial
(`/apprendre-les-bases/`, which adds no new board and no new mode, and namespaces
its progress under `tutorial:<slug>`). **Read it before writing any content.**

---

---

## Batch 6 — the advanced tier, and how a verdict is proved

**Read when:** writing any exercise whose point is a *verdict* rather than a
mate — an endgame, a defence, a perpetual — or touching the exercise checks in
`scripts/check-content.mjs`.

### Three tiers of proof, and the claim says which one was used

`check-content.mjs` proves legality, mates and forced replies. It cannot prove
"this is the only move that wins", and for half of batch 6 that IS the
exercise. So each verdict was proved in a workbench outside the build and
written down as a `manual` claim **naming its source**:

| Tier | Used for | How strong |
|---|---|---|
| **Syzygy tablebase** (tablebase.lichess.ovh) | every position of 7 pieces or fewer — opposition, the race, Lucena, Philidor, zugzwang, Réti, underpromotion | exact: win/draw/loss for **every** legal move |
| **Exhaustive search** (chess.js, every reply) | every forced mate — h-file, fianchetto, rook lift, mate in 3, quiet move, interference, X-ray | exact, and also proves each stored reply's alternatives |
| **Stockfish 11** (the vendored engine, MultiPV, depth 22) | the two middlegames that are not mates — Greek gift, perpetual | an engine judgement, and the claim says so |

⚠️ **The tablebase overturned two engine readings.** Stockfish 11 called the
Saavedra finale's king moves "+60, winning slowly" and Philidor's alternatives
"−0.81"; the tablebase said Kb3 genuinely wins (so Saavedra could not be
`onlyMove: true` and was replaced) and that Rh5–Rh8 hold as well as Rh3 (so
Philidor is `onlyMove: false`). **An engine number is not a verdict**; where a
tablebase exists, ask it.

⚠️ **The manual claims are a review queue on purpose.** They do not fail the
build, they print. Fourteen of the sixteen carry one (the other two are proved
entirely by the build), because their truth is a
property no build step can recompute. That is the honest shape, not a gap to
close by inventing a claim kind that pretends.

### ⚠️ The side NOT to move must not be in check — now enforced for exercises

The lesson boards had this guard since batch 2; the exercises did not. Batch 6's
rook-lift draft had a bishop on b2 already giving check to h8 with White to
move: legal to chess.js, every check green, and Black's only "reply" was a king
move. The guard was added, watched to fail on that draft, and on its first full
run **it found a published exercise with the same defect** —
`mat-dame-soutenue` (batch 5), whose queen on b3 was already checking g8. Fixed
by moving the queen to b1: same idea, same `Qb8#`, still the only mate, same
slug so nobody's progress moved.

### The underpromotion needed the picker

`judgeMove` used to ADOPT the expected promotion piece. For the first
under-promotion exercise that meant a drag "solved" `e8=N` with no choice made,
and a typed `e8=Q` was called correct. See [`board.md`](./board.md) → the
promotion picker. **Any future promotion exercise gets the picker for free; do
not route around it.**

### What did not fit cleanly

- **A quiet move INSIDE a combination** (sacrifice → quiet move → mate, every
  step unique) was not achieved: in each attempt the deflected defender came
  back in one move. #11 ships as the quiet queen move (Lolli): `Qh6`, no check,
  the only mate in 2 — the key move is the quiet one.
- **Philidor** has no position (searched) where the third-rank rook is the
  *sole* draw; distant side checks also hold. `onlyMove: false`.
- **Saavedra** was the first underpromotion candidate and was dropped: the
  tablebase found king moves that also win. The knight fork that replaced it is
  the only win.

## Batch 7 — débutant/intermédiaire, and course 4 « Les finales »

**Read when:** adding exercises or a lesson, or arguing that a batch-7 position
duplicates something.

### How each verdict was proved

- **Mates in one and two:** the build's own exhaustive search (`onlyMove:
  true` + `line … ends: mate`), plus a manual note per mate in two that the
  first move is the only one and the reply the only legal one
  (`forcedReplies: true`, which the build also proves).
- **« Spot the threat »:** exhaustive — the stored move is the ONLY move after
  which Black has no mate in one; Stockfish then checked the position holds.
- **Material puzzles (win a piece, out of check):** Stockfish MultiPV, depth
  16, the gap to the second move stated in the note.
- **Every endgame (exercises and the six lesson closers):** Syzygy tablebase —
  the stored move is the only win, or the only draw. Each lesson replay was
  generated from tablebase-optimal play or checked move by move against it.

### `alsoAccepted` — a second move that really solves it (v0.40.0)

`chasser-l-attaquant` first shipped to `dev` as `onlyMove: true`, though Qe1,
Qe3 and Qe2 keep both attacked pieces and win at about +9.9. It is now `false`
with those three in `alsoAccepted`: each counts as solved, earns the points, and
stays on the board as played. Moves that give up material (Qb2, Rc8…) still win
on the engine's count (+7.7 or less) but miss the point, so they are not listed
and get the neutral « pas la ligne que nous avions en tête ».

It is a DECLARED list, not judgement. The build requires a one-move, non-mate,
`onlyMove: false` exercise, legal distinct moves, and a `manual` claim naming
the source.

`prendre-la-plus-grosse` was rebuilt at the same time: White used to start a
rook down and Nxd7 only levelled. Material is now level before the capture
(R+N+4 each); Nxd7 wins a clean rook (+7.7), Nxc6 bxc6 only trades (0.0).

### ⚠️ Lesson exercises are ONE move

`check-content.mjs` replays a lesson exercise's solution WITHOUT interleaving
`opponentReplies`, and no lesson exercise has ever used replies. The six
closers are therefore single-move « find the only move » boards. A two-move
lesson exercise needs that loop fixed first.

### The duplicate audit

No new board shares a position (start, or any position along a solution or
replay) with the forty older exercises, any lesson board, any replay or any
trap — 0 of 289. Mechanism neighbours, kept on purpose because the brief asked
for the motif:

| New | Nearest existing | Difference |
|---|---|---|
| mat-luft-surveillee, mat-deux-tours-contre-une, mat-defenseur-cloue | mat-du-couloir, mat-du-couloir-tour | back rank, each with a twist: the luft is covered / two against one / the defender is pinned |
| mat-etouffe-dans-le-coin | attraction-puis-mat, the smothered-mate lesson | the plain one-move pattern, no sacrifice |
| mat-de-damiano, mat-dame-et-cavalier | echec-le-roi-fuit-mat | same family: check, one flight square, mate there |
| echec-puis-fourchette-cavalier | attraction-avec-sacrifice, fourchette-royale | the check drives the king, it does not sacrifice to attract it |
| enfilade-du-fou | enfilade-roi-puis-dame | bishop and rook, not rook and queen |
| echec-et-decouverte | decouverte-simple | the MOVING piece checks and the rook wins the queen — the reverse roles |
| l-opposition closer | opposition-diagonale | direct opposition, not diagonal |
| la-regle-du-carre closer | course-de-pions | the king catches one pawn; no race |

### What did not fit cleanly

- **The discovered-check mate in two** (a planned mate) could not be made
  unique — every knight move mated — so the discovered-attack slot is a
  material win (Bxh7+ then Rxd8).
- **Two rooks:** the « escalier » is already taught, so the two-rook mate in
  one is doubled rooks against a back rank held once.
- **Simple fork:** a knight fork is everywhere in the older set; this one is a
  rook fork of two loose minor pieces.
- **Lesson replays** follow tablebase-optimal play, which is not always the
  move a coach would show (the rook ending wanders before the pawn runs); the
  comments point at the idea, not at every move.

## Batch 8 — « Les ouvertures » and « Parties célèbres »

**Read when:** touching either course, or adding a historical game.

### Openings

Names were checked against the lichess-org/chess-openings list, every move
against the vendored Stockfish (depth 14; closers at 18). The seven published
traps are LINKED, never replayed: Fegatello and Blackburne-Shilling from the
Italian, Noah's Ark from the Spanish, the Elephant from the Queen's Gambit.
⚠️ Scholar's Mate, Légal and the Caro-Kann mate belong to openings this course
does not teach, so they are linked from lesson 6 (the unknown opening).

### Famous games — the sources

Scores were fetched, compared ply by ply by script, and replayed. No annotation
was copied. chessgames.com refuses automated access and is not a source.

| Game | Sources that agree | Differences |
|---|---|---|
| Opera, 1858 | Löwenthal 1860; Ed. Lasker 1915; Winter; Wikipedia | none in the moves. The exact day and the opera are disputed, so the lesson names neither |
| Immortal, 1851 | La Régence, July 1851; Wikipedia | move ORDER at plies 5-8, 15/17, 18-21 and 35-38 in The Chess Player 1851, Lasker and Chess Sparks 1895 — all transpose. Horæ 1852 has 20.Kg2, an error. **La Régence stops after 20.Ke2**; The Chess Player adds 20...Na6 and « mate in three ». The mate may never have been played: a comment says so |
| Evergreen, 1852 | Steinitz in The Field, 1879; Wikipedia; Chess Sparks 1895 to ply 39 | Lasker's Common Sense: 10.Ba3/11.Re1 transposed, 12.Bxb5, and 22...Kc6 23.Bd7#. Some books give 23...Kd8 |
| Réti – Tartakower, 1910 | Ed. Lasker 1915; Winter; Tartakower 1929 (to ply 19 — it misprints 11.Bd8 as « Lc8 ») | the earliest printings, per Winter, end at 10.Bg5+ resigns: a comment says so |
| Ed. Lasker – Thomas, 1912 | Lasker's 1912 score card; Deutsches Wochenschach, 8 Dec 1912 | Lasker's 1922 version opens 1...f5 2...e6 and plays Bd3 before Ne5: same position by move 10. Both 1912 records end 18.Kd2#; later books that give 18.O-O-O# are not followed, and the lesson does not mention castling |

⚠️ The two 1912 Lasker – Thomas records are contemporary but both probably come
from Lasker himself, so they are the least independent pair here. The lesson says so in one line (Seàn, 2026-12-22).

Each closer is the only move that forces mate (depth 18), and its whole line is
a `line … ends: mate` claim the build replays. In the Opera game Qb7 also wins,
slowly: the task says « mat en deux », which only Qb8+ does.
