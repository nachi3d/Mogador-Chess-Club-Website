# Reference — accounts, Supabase, RLS and the parent/child model

**Read when:** touching auth, a migration, RLS, progress sync, the child-profile model, or the test-environment interlock.

> Part of the Mogador Chess Club reference set. The binding rules live in
> [CLAUDE.md](../../CLAUDE.md); this file holds the detail behind them.
>
> ⚠️ This text was split out of CLAUDE.md verbatim, so a phrase like "the rule
> above" or "see the section below" may point at a neighbouring section **here**
> or at the rule it belongs to **in CLAUDE.md**. Nothing was cut; if a reference
> does not resolve on this page, it resolves there.

---

## ⚠️ ACCOUNTS ARE SWITCHED OFF IN PRODUCTION (v0.3.0)

`PUBLIC_AUTH_ENABLED`, read once in `src/config/auth.ts`. **Default `false`.**
Everything below in the v2 section is built, tested and merged; it is simply not
shipped yet.

**Why:** v2-S1 delivered the whole auth stack, but there is nothing to sync
until v2-S3. An account is currently a door into an empty room, and opening it
would ask parents to hand over a child's email address in exchange for nothing.

### OFF means NOT BUILT — five things, all tested

| | |
|---|---|
| Routes | `/connexion/`, `/compte/` (both locales) and `/auth/callback/` are **not in `dist/`**. They 404 like any unwritten URL. |
| Bundle | **No Supabase project ref, host or anon key anywhere in `dist/`.** |
| Client | `@supabase/supabase-js` is not bundled at all. |
| Header | `AccountButton` renders nothing — not a hidden link, not a disabled one. |
| Nothing deleted | Every page, spec, migration and RLS policy stays. v2-S3 sets the variable to `true` and the feature returns unchanged. |

`tests/e2e/auth-disabled.spec.ts` asserts all of it, against **`dist/` on disk**
as well as over HTTP. The auth specs skip **visibly**, naming the flag, so a
build with no auth in it can never read as "auth works".

### ⚠️ `getStaticPaths()` RETURNING `[]` IS NOT ENOUGH ON ITS OWN

That is what stops a **page** being emitted (and it is why those five routes are
named `[...slug].astro` — a static `.astro` route has no way to opt out, a
dynamic one decides for itself).

But **Astro collects a page's `<script>` blocks from the module graph, not from
what actually renders.** The first disabled build therefore shipped **216 KB of
unreachable `@supabase/supabase-js`, precached by the service worker** — every
first visit on Essaouira mobile data paying for a switched-off feature.

The fix is in `astro.config.mjs`: when the flag is off, `@lib/supabase` is
**aliased to `src/lib/supabase.disabled.ts`**, cutting the graph at the module.
The config reads the flag through Vite's `loadEnv` rather than `process.env`, so
the alias and `import.meta.env` can never disagree — a build with sign-in pages
that cannot sign anyone in would be worse than either state.

### ⚠️⚠️ `import.meta.env['X']` LEAKS THE ENTIRE ENV. USE DOT ACCESS.

Vite statically replaces **`import.meta.env.FOO` only**. Given a computed key it
cannot know what to substitute, so it emits the **whole env object** into the
chunk — every `PUBLIC_*` variable, including `PUBLIC_SUPABASE_ANON_KEY`.

That is not a style nit. The first version of the flag was
`import.meta.env['PUBLIC_AUTH_ENABLED']`, and the build meant to prove accounts
were disabled contained:

```js
r={ASSETS_PREFIX:void 0,…,PUBLIC_SUPABASE_ANON_KEY:`eyJhbGciOi…`}
```

The anon key is a JWT whose payload carries the project ref, so **one bracket
access put the production ref into a shipped file while the flag it implemented
was supposed to keep it out.** It also meant `AUTH_ENABLED` was never folded to
a constant, so none of the dead-branch elimination happened either.

Nothing was exploitable — the anon key is public by design and RLS is the real
boundary. The lesson is that **the guarantee was false while looking true**, and
only reading `dist/` showed it.

`src/env.d.ts` now declares every `PUBLIC_*` variable so dot access type-checks,
and `src/config/site.ts` was switched over too (it had the same pattern for
Umami). The grep in `auth-disabled.spec.ts` is what makes this enforced rather
than remembered.

### Turning accounts back on

Set `PUBLIC_AUTH_ENABLED=true` in the Cloudflare build variables. Nothing else
changes: the database is already at 0001/0002, ahead of the site, which is the
safe ordering. Run the suite with the same variable set to exercise the ON path
— `npx playwright test` alone tests the OFF artefact, which is the one that
ships.

---

## v2 architecture — Supabase, and what it is NOT allowed to change

v2 adds accounts. It does **not** change what this site is.

### Locked decisions

| | |
|---|---|
| Hosting | **Still static.** Astro + Workers assets, `output: 'static'`, no adapter, no SSR, no server. **Non-negotiable.** |
| Supabase | Called **client-side only** |
| Security | **ALL of it is RLS.** The anon key is public by design |
| Guests | **First-class forever.** Every lesson, trap and exercise works with no account |
| Content | **Stays in git.** The database holds identities, roles, progress, sessions, attendance — nothing a lesson is made of |
| Roles | `admin` / `prof` / `eleve`. All profs see all students (v2.0); groups are v2.1 |
| Auth | Magic link (v2-S1) + Google OAuth and prof-created accounts (v2-S2). **NO passwords, anywhere** |
| SMS | **Rejected.** No Twilio, no SMS/WhatsApp OTP. Do not reintroduce |

**Accounts add sync and teacher oversight. They gate nothing.** If a feature ever
requires an account to read content, it is the wrong feature.

### ⚠️ The guest zero-request rule wins every conflict

A visitor reading a lesson must cause **zero** requests to any Supabase origin
and must not download `@supabase/supabase-js` at all. Three mechanisms:

1. **`src/lib/supabase.ts` is the only file importing the client**, and it is a
   lazy singleton — importing the module constructs nothing.
2. **Every caller reaches it through `await import()`**, so Vite gives it its
   own chunk. At v2-S1 that chunk is **207 KB raw**, fetched only by an auth
   page or a submitted sign-in form.
3. **`src/lib/auth-flag.ts` knows nothing about Supabase.** The header asks it
   whether showing an account link is worth it, and never asks Supabase.

⚠️ **`auth-flag.ts` must never import `supabase.ts`, directly or transitively.**
One static import and Vite hoists the client into every page's graph. The theme
head script in `BaseLayout.astro` (which sets `html.auth-in` for
`AccountButton`; since 2026-12-16 no script sits inside the header, see that
component) duplicates the key string `mcc:auth:v1` verbatim
for the same reason the theme head script duplicates `applyTheme()` — importing
would reintroduce the request it exists to avoid. Three copies exist
(`auth-flag.ts`, the inline script, and `tests/e2e/helpers/auth.ts`); the spec
pins the contract.

`tests/e2e/auth.spec.ts` asserts this against the **network log** on six content
routes, so it holds however the chunking changes.

**The flag is a HINT, never authorisation.** A hand-edited `true` buys one
wasted module fetch and a page that says "you are not signed in".

### The magic-link flow is IMPLICIT, and that is what makes a static host work

`flowType: 'implicit'` is set explicitly in `supabase.ts`.

The link returns tokens in the URL **fragment** (`#access_token=…`). A fragment
is never transmitted to the origin, so `/auth/callback` is served as an ordinary
static HTML file and the exchange happens entirely in the browser. **Verified:
`dist/auth/callback/index.html` is a plain static file; no server, no adapter,
no Function.**

⚠️ **PKCE would break magic links here.** It keeps a `code_verifier` in the
localStorage of the browser that *requested* the link — and email is routinely
opened somewhere else (a phone when the request came from a laptop, a mail app's
in-app browser). Every one of those fails with an opaque error. The cost of
implicit is tokens briefly in the address bar, so `completeSignIn()` scrubs the
fragment as soon as it is consumed.

`/auth/callback` is the **only unlocalised route on the site**. Supabase holds
one redirect allow-list per project, and this page renders a spinner and
redirects — the reader's locale comes from their profile. The
no-translated-segments rule is about pages a reader navigates to; this is
machinery.

### v2-S3 — progress sync (BUILT, and the flag is still OFF)

⚠️ **`PUBLIC_AUTH_ENABLED` IS READY TO FLIP AND WAS NOT FLIPPED.** Everything
below is built, migrated and verified against the TEST project with the flag on
locally. Turning accounts public is a release decision and Seàn's call, not a
side effect of a session. When it happens: set the variable in the Cloudflare
build vars, and nothing else changes — the database is already ahead of the
site, which is the safe ordering.

#### The schema decision: a `kind` discriminator, not three tables

Migration **0003**. The local store has exactly ONE map for every judged board —
a standalone exercise, a tutorial step and a lesson board all produce the same
`{solved, attempts, hintUsed, solvedAt}`, keyed by a namespaced slug. So one
local map maps to one table and the sync is a **mirror rather than a
translation**. Three tables would have meant the same four columns declared
three times, and a merge that branches on namespace — and this merge runs once,
on real student work, with no undo.

`kind` is stored (not derived in SQL) so v2-S4's teacher dashboard can count
tutorial steps without the database parsing slug prefixes. **The client
classifies**, because the client owns the convention.

`game_results` is a **row per game, not a counter**, and that is forced: two
counters cannot be merged. A guest with 3 wins and a cloud with 2 might mean 5
games or 3, and neither `sum` nor `max` is right in both cases. Rows with ids
can be unioned, which is the only operation that is idempotent.

⚠️ **`lesson_progress` from 0001 is DEPRECATED and deliberately not dropped.**
It has `completed_at` and nothing else, so it cannot hold a lesson board's
attempts or hint flag; and "this lesson is complete" is DERIVED from its boards,
exactly as points are. Storing it would be a second source of truth. Dropping it
is irreversible and buys nothing.

⚠️ **THE `service_role` GRANT IS THE TRAP 0002 EXISTS FOR, AND 0003 WALKED INTO
IT AGAIN.** Default privileges here do NOT give `service_role` DML on a *new*
table in `public`, so every new table must say so explicitly or trusted callers
get `42501 permission denied` on a table whose RLS is perfect. It cost a red
test run. Any future migration adding a table must include the grant.

#### The sync model

⚠️ **`progress.ts` IS STILL THE SINGLE READER**, and no component gained a
Supabase call. `progress-sync.ts` is a backend it writes through to; the two
surfaces that show sync state import `progress.ts`, which re-exports.

- **Signed out → `localStorage` only**, exactly as before. `hasAuthFlag()` gates
  every path, so a guest's write never reaches any Supabase code.
- **Signed in → `localStorage` is still the source of truth for the UI**, and
  the cloud is the durable copy. ⚠️ **Reads never touch the network.** A dead
  Supabase or a captive-portal wifi can never block a board.
- **Writes go local first, then queue.** A failed cloud write cannot lose the
  local record, because the local record is already written.

⚠️ **NO STATIC `@lib/supabase` IMPORT IN `progress-sync.ts`.** Every touch is
`await import()`. One static import would pull 207 KB of client into every page
with a board; `auth.spec.ts` asserts against the network log that a guest fetches
none of it.

#### The offline queue

`mcc:sync:v1`, bounded at 500 entries, surviving reload. **One entry per row**,
so the queue holds STATE rather than a history to replay — a later write of the
same row supersedes the earlier, which is what makes both a dropped entry and a
repeated flush survivable. Retries on `online` and on the tab becoming visible;
⚠️ **no polling and no spinner** — nobody is waiting on it.

⚠️ **The flush RE-READS before clearing.** A write that happened while the flush
was in flight is in the queue now, and clearing the whole thing is how an
offline session loses its last few moves.

#### ⚠️ Timestamps: Postgres and JavaScript disagree about the STRING

`timestamptz` comes back as `2026-01-01T10:00:00+00:00`; JavaScript writes
`...000Z`. Same instant, different string — and comparing them lexicographically
is **wrong**, not merely untidy: `+` (0x2B) sorts before `.` (0x2E), so a cloud
value would always win an "earliest" test whatever date it held, and a student's
first-solved date would drift to whatever the cloud last returned. Everything is
canonicalised through `Date.parse` → `toISOString` before comparison or storage.

Found by the idempotency test, which is exactly what that test is for.

#### ⚠️ ANTI-CHEAT — what is true now, and what a fix would need

**While progress is written from the client, a determined student can edit it.**
`localStorage` is three clicks away in a console, and so is a `PATCH` to
PostgREST with their own token. This is stated rather than defended against,
because the plausible defences are worse than the problem.

The mitigation is **not client-side validation** — the student controls that
too. It is that the database records **what was done**, and points are derived
from it. `game_results` holds a result, never a score; `exercise_progress` holds
solves and attempts, never a total. So a **server-side recomputation is possible
later with no migration**: the raw material is already there in the right shape.

⚠️ **Do not build server-side validation now.** What it would need, when it is
wanted: a Postgres function or Edge Function that recomputes the ledger from
`exercise_progress` + `game_results` using the same award table as `points.ts`
(which means that table moving to a place both can read, or being duplicated
with a test that pins them equal); a way to distinguish a *plausible* solve from
a typed one, which needs something the client cannot forge — a server-checked
move sequence, or a timing envelope — and that is a much larger feature than it
looks. Until then the honest position is the one `/progres/` already takes:
these numbers are local and declarative.

⚠️ **Nothing in `points.ts` may become a wire format for a client-supplied
total.** No endpoint may accept a total, a rank or an achievement list. The
client may send what it *did*; the server decides what that is worth.

⚠️⚠️ **WHEN POINTS WOULD HAVE BOUGHT AN OBJECT (0016), THIS WAS THE WALL.** A
server-side recomputation from client-written rows proves nothing about the
rows. The shop therefore does not spend points at all: it spends **jetons**,
which only a prof can write. See "The shop" at the end of this file.

### v2-S4 — teacher roles (FOUNDATION SHIPPED, SURFACES NOT YET)

⚠️ **WHAT EXISTS AND WHAT DOES NOT.** Migration 0004, the RLS/GRANT audit and
the role-separation specs are done and verified against the TEST project. The
**admin surfaces are not built** — `/admin`, `/admin/eleves`, `/admin/seances`,
the attendance marker and the award form. The agenda still reads the git
collection. A future session builds the UI on top of a boundary that is already
proven; nothing was half-built, because a present-but-inert admin page is worse
than an absent one (Critical Feature 32's lesson).

#### The role model, re-verified this session

`admin` / `prof` / `eleve`. All profs see all students; groups are v2.1.

Both protections on `profiles.role` were re-checked **live**, not re-read:

- `authenticated` holds `UPDATE` on **`display_name` and `locale` only** — a
  column grant, so `role` is unreachable even through a row the student owns;
- `admin_set_role()` is `EXECUTE`-granted to `postgres` and `service_role`
  **only**, so a student cannot reach it and neither can a prof.

⚠️ **A prof is not an admin.** The spec asserts a prof can mark attendance and
award points and **cannot promote anyone** — a boundary that is too tight is
also a bug, so the prof's own abilities are asserted alongside the student's
inabilities.

#### `point_awards` — teacher-awarded points (migration 0004)

E3 built `PointEntry` with `origin` and `source` precisely so a second producer
could arrive without a migration, and this is that producer. **One row per
award; still no balance anywhere.**

Three rules live in the DATABASE rather than in a form, because a form is the
half a future admin script skips:

- ⚠️ **`reason` is REQUIRED**, checked on the trimmed length. Points that appear
  with no explanation destroy trust faster than no points at all: a student who
  cannot tell why a number moved learns the number is arbitrary.
- ⚠️ **Points are POSITIVE. The 50 cap was REMOVED in migration 0014** (Seàn's
  call). Positive-only stays and is not a typo guard but a policy: this site
  records losses and charges nothing for them, and a prof who could award −50
  would turn the ledger into a disciplinary instrument.
  - The ceiling's original reasoning — 50 sits under the tutorial's own 65, so
    no single award can outweigh the work — was sound and is not what was
    disputed. What changed is **who decides**: the size of an award is a
    teaching judgement about a particular student on a particular day, and a
    schema constant took that away from the person in the room.
  - ⚠️ **What replaces it is ATTRIBUTION.** `awarded_by` and a required
    `reason` both survive, and every award is visible on the student's own
    page. A prof who awards 5,000 has not found a hole; they have signed their
    name to it.
  - ⚠️⚠️ **REMOVING THE CAP MEANT REMOVING IT IN THREE PLACES, AND TWO OF THEM
    WOULD HAVE EATEN A REAL AWARD SILENTLY.** `normalizeAwards` in
    `progress.ts` and the summation in `ScoreResolver.astro` both DISCARDED
    rows over 50 on read. Left in place, the first award above the old ceiling
    would have been accepted by the database, mirrored down, and then vanished
    from the page. ⚠️ **`computeLedger()` was already uncapped**, so the two
    summations would have disagreed — which is exactly what Critical Feature 47
    exists to prevent.
- ⚠️ **A student has no INSERT policy at all.** This is the one table where a
  client-side write would mint points directly, so the refusal is at the
  database — verified by a real student token getting `42501`.

#### ⚠️ THE ADMIN UI IS FRENCH ONLY — decided, and not to be undone

`/admin*` carries **no i18n scaffolding**, no `t()`, no `/en/` counterpart.
Same decision as BabyClub, and for the same reason: it is a single-operator
context. Seàn and one or two profs use it, in French, in a room in Essaouira.

The public site's FR/EN rule is about *readers* — students and parents who may
arrive in either language. An admin screen has no such audience, and running it
through the i18n layer would double every string in `ui.ts`, double the review
surface, and buy nothing. ⚠️ **A future session must not "fix" this by adding
translations** — the missing EN is the decision, not an omission.

#### The agenda moves to the database — DECIDED, NOT YET DONE

⚠️ **BUILD-TIME READ, NOT A RUNTIME FETCH, and that is forced by the
architecture.** With `PUBLIC_AUTH_ENABLED` off there is no Supabase client in
the bundle at all, and `/agenda` must still render — so the only design that
works in both flag states is fetching published sessions at BUILD time and
emitting them statically. That also keeps the guest rule absolutely intact: zero
requests, not merely zero *auth* requests.

The cost, and it is real: **a session a prof publishes does not appear until the
site rebuilds.** That needs a deploy hook or a scheduled rebuild, and it is in
BACKLOG rather than hand-waved. The alternative — a runtime anon read on
`/agenda` — was rejected because it cannot work with accounts off and would put
a Supabase request on a public content route.

Migrating the content is one row: `src/content/agenda/` holds a single entry
(`2026-09-12.json`), so it is an `insert` in the migration that retires the
collection, not a script.

### The parent/child model — the learner stops being the login (0005)

Decision: BACKLOG → "Modèle parent + profils enfants", taken by Seàn. **A parent
holds the account; each child is a profile beneath it with no credentials**,
carrying progress, points, rank and attendance. Most students at Dar Souiri
arrive with a parent.

⚠️ **THIS LANDED BEFORE THE ADMIN SURFACES, AND THE ORDER IS THE POINT.**
v2-S4 part 2 was next in the queue and was deliberately pushed behind it,
because it changes what an admin surface is a surface *of*: `/admin/eleves`
lists children, not accounts, and the attendance marker marks a child. Built the
other way round, the fix is a rewrite of the class table, the marker and the
foreign key at the same time.

| Table | Owner column | Why |
|---|---|---|
| `child_profiles` | `account_id` → `profiles` (**nullable**) | who holds this learner right now |
| `exercise_progress`, `game_results`, `attendance`, `point_awards` | `child_id` | the work belongs to the PERSON |
| `sessions.created_by`, `attendance.marked_by`, `point_awards.awarded_by` | `profiles` | an ACTOR has a login; a learner does not |

#### ⚠️ ONE CODE PATH, NOT TWO

**An autonomous teenager is an account holding exactly ONE child profile.** They
are not a second shape with its own branch — they are the family case with a
list of one. `resolveChild()` adopts a single child silently and never shows a
picker; a parent with three sees one. Nothing anywhere asks "is this a family
account", because there is no such property: the count decides, and a family
that shrinks to one child stops being asked without any code knowing.

A brand-new account holds none, so `resolveChild()` creates one from the profile
name. That keeps "every learner is a `child_profiles` row" true from the first
second of the first session — the alternative is progress with nowhere to go,
which is the state this migration exists to make impossible.

#### ⚠️ GRADUATION IS ONE FK UPDATE, AND THAT IS THE WHOLE TEST OF THE SHAPE

The backlog states it as a design test: *if graduating a child into their own
account requires copying rows between tables, the shape is wrong.* It passes
because the child has its own primary key and everything hangs off **that**, not
off the account — so `graduate_child()` is a single `update child_profiles set
account_id = …` and touches no other table.

Proved on the test project rather than argued: the child key was unchanged, the
row counts identical either side, the new account read all of it and the old
account read none.

`SECURITY DEFINER`, `service_role` only, like `admin_set_role` — a parent who
could point someone else's child at their own account is the worst hole this
schema could have.

#### ⚠️ THE CHILD ID IS CONTEXT, NOT A PARAMETER

`progress.ts` is still the single reader and **its public API did not change
shape**: `recordSolved(slug)` takes a slug and nothing else, exactly as it did
for a guest. `src/lib/child.ts` resolves the active child once; the sync layer
reads it.

Threading the id through every caller would have put the account model into
`ExerciseView`, `PlayView`, four page components and every spec, for a value
none of them has any business knowing. Same containment as `BoardSurface.tsx`
and `src/lib/progress.ts`.

⚠️ **The import bookmark keys on the CHILD, not the account.** Two siblings on
one tablet each get their own first-sign-in merge; keying on the account would
give the second one silently nothing.

#### ⚠️ WHOSE STORE IS IT — the owner tag (v0.34.0, Critical Features 88–89)

**Read when:** touching `progress.ts`, `progress-sync.ts`, the picker, or
sign-out.

The paragraph above was true about the bookmark and blind to what the merge
*merged*. `mcc:progress:v1` is **one store per device**, and the merge folded
it into whichever child was active. The points audit (2026-12-07) found three
ways that crossed learners, all live:

- **Siblings.** Picking Badr on "Qui joue ?" changed only where the sync wrote.
  Aya's store stayed on screen under Badr's name, and the next `/compte/` visit
  wrote it into Badr's rows, and later back into Aya's. Both drifted to the
  union, in the cloud, where a prof reads it.
- **A club tablet.** Sign-out kept the store (a spec pinned it: "signing out
  does NOT delete local progress"). The next student to sign in inherited the
  last one's whole record.
- **The queue.** Entries carried no child, so an unflushed queue drained into
  whoever signed in next.

**The rule now.** `Progress.owner` is a child id, or `null` for a guest.
`classifyStore()` in `progress-sync.ts` decides **own / guest / foreign**. Only
own and guest stores merge. A foreign store is **held** under its owner in
`mcc:progress-held:v1` (eight owners, oldest dropped), and the active child's
own copy is loaded instead. A held store comes back only when its owner is
active again, through `takeHeld()`. An untagged store from before this change
is judged by the import bookmark: never imported here means a guest's,
imported for this child means its own, imported only for others means foreign,
held under `unknown` and **never merged anywhere**.

Adoption happens on `/compte/`'s import, on the flush after a write, and on
`CHILD_EVENT`. With an empty queue the flush checks `activeChild()`
synchronously and makes no request.

**Sign-out (Seàn, 2026-12-07)** calls `releaseDevice()`, which runs the merge
and then the flush. Only when both are confirmed, and this learner's queue is
empty, does the device become an **empty guest store**. Otherwise it is
**kept, tagged**. If it had no owner (several children, picker never answered),
it is tagged `account:<id>` and so are its queued entries, so it can never read
as a guest's.

⚠️ **The residual window, stated:** work done in the first moments of a page
load after an account change, before the flush has adopted, is recorded
against the store's old owner, and so held for them. It is never merged into a
stranger; at worst it waits for its owner.

#### ⚠️ ONLY GUEST GAMES BECOME NEW ROWS (Critical Feature 89)

`gameEntriesFrom()` used to turn **every** game counter into
`legacy:<level>:<outcome>:<n>` ids on every import. A game played signed in
already had its row under a random id, so it came back as a `legacy:`
duplicate, **on every `/compte/` visit, without end**. A Node harness on the
old code measured one signed-in win as 2 rows after one visit and 7 after
three, with 80 points instead of 40. Points cap at 2 wins per level, so the
inflation is at most **+60** per child. Rows, draws and losses were unbounded.

`Progress.guest` now counts games recorded with **no account signed in**, under
a `batch` id. Only those are converted, as `guest:<batch>:…` (deterministic, so
a lost clear is a no-op). They are cleared once the upload succeeds, and the
counters are **rebuilt from the rows**, plus queued games not yet flushed. A
store from before the field reads as `legacy: true` with its whole counter set,
which is the old behaviour, honoured **only on a child's first import on that
device**.

Measuring what reached production: [`docs/audits/points-audit-2026-12.md`](../audits/points-audit-2026-12.md)
(read-only SQL; no clean-up, Seàn's decision).

⚠️ **`child.ts` may not statically import `@lib/supabase`**, same rule as
`progress-sync.ts` — one static import puts 207 KB of client into every page
with a board, and `auth.spec.ts` asserts against the network log that a guest
fetches none of it.

#### ⚠️ "Qui joue ?" IS A CHOICE, NOT A PASSWORD

No PIN, no lock, no "are you sure". These are children in the same room as the
parent who signed in; a lock buys nothing and puts a credential in front of an
eight-year-old who wants to solve a mate in one. **The account is the security
boundary.** Which child is playing is a preference, exactly like the board theme.

Remembered **per device** (`mcc:child:v1`, keyed by account — one device may be
shared by two parents), so a child's own phone answers once and the family
tablet asks when the answer is genuinely unknown. The remembered choice is
re-validated against what the account actually holds: a child who was graduated
away must not keep receiving this device's progress, or the queue would fill
with rows RLS then refuses and never drain.

#### ⚠️ THE FORM THAT EXISTED, WAS PERMITTED, AND COULD NOT BE REACHED

The narrative behind Critical Feature 48, kept because it is the most
instructive failure the account work has produced so far.

`ChildPicker.astro` shipped an **Ajouter un élève** form that inserted into
`child_profiles`. RLS permitted the insert — `child_profiles_own` is `for all`,
a parent may do anything to their own children — and the markup was correct. But
one line hid the **whole section**, form included, whenever the account held one
child or none:

```js
if (children.length <= 1 && active) { root.hidden = true; return; }
```

- a brand-new account has **zero** children, so `resolveChild()` silently
  creates **one** from the profile name;
- at exactly one child the section hid itself, because there was nothing to ask;
- so the form was invisible to **every account that had never had a second child
  inserted by SQL**.

A parent with two children could add a third; a parent with one could add none.
**Two rules had been written as one** — "there is nothing to ask" and "there is
nothing to manage" are different claims, and only the first is true at one child.

⚠️ **EVERY CHECK IN THE PROJECT PASSED THROUGHOUT.** The build was clean.
`child-profiles.spec.ts` was green — and could not have been anything else,
because it asserts the boundary through **PostgREST**, where the form does not
exist. `admin.spec.ts` was green. Nothing renders wrong; nothing 404s; nothing
is missing from the page for a test to notice. It was found by a human trying to
add a second child on a seeded project and failing.

**The lesson, and the reason CF48 is phrased about reachability rather than
about this component:** a permission model that says *yes* proves nothing about
whether a reader can get there, and a spec that talks to the database can never
tell you. `family.spec.ts` drives the browser and asserts against the row
afterwards; it fails on the shape of account **every signup produces**.

Two smaller defects lived in the same file for the same reason — nobody had
looked at it in a browser signed in with one child:

- ⚠️ **its scoped `<style>` could not reach its own buttons.** The choice
  buttons are built by script and carry no `data-astro-cid-*`, so
  `.child-choice[data-astro-cid-hcrewwfn]{…}` matched nothing. Same trap as
  `admin.css`; the styles now live in `src/styles/family.css`.
- ⚠️ **and two of those declarations named tokens that do not exist** —
  `--mcc-text` and `--mcc-text-muted`, against the real
  `--mcc-text-primary`/`--mcc-text-secondary`. The fourth and fifth entries in
  CLAUDE.md's unknown-custom-property table.

**Still not built, and still deliberate:** creating a student from the *admin*
UI. Staff hold `SELECT` on `child_profiles` and nothing else — a teacher
renaming a child is indistinguishable from a teacher inventing one. That is the
"guest attendance" backlog item and should be designed with it.

#### ⚠️ DROPPING A COLUMN DROPS ITS PRIMARY KEY AND ITS INDEXES, SILENTLY

`exercise_progress` was keyed `(profile_id, exercise_slug)`. Dropping the column
without rebuilding the key leaves the table with **no uniqueness at all**, and
the sync layer's upsert becomes an insert on every write. The composite indexes
from 0001/0003/0004 go the same way, and their loss reports as nothing worse
than "the class list got slow" months later. 0005 rebuilds all of them.

And **a policy naming the column blocks the drop entirely** — `2BP01`, *"cannot
drop column profile_id because other objects depend on it"*. Postgres will not
silently loosen a policy, which is correct; the consequence is that the owner
policies come off **before** the column and are recreated after. That ordering
is not cosmetic and it is what the first attempt at 0005 got wrong.

### Schema and RLS

`supabase/migrations/`, numbered, **never edited after merge** — a fix is 0002.

#### ⚠️ THE CHECKLIST FOR A MIGRATION THAT ADDS A TABLE

> **The checklist itself lives in [CLAUDE.md](../../CLAUDE.md) § "THE CHECKLIST
> FOR A MIGRATION THAT ADDS A TABLE"** — four lines, the last of which has been
> forgotten twice — and it is deliberately kept there rather than repeated here:
> it must be in context for a session that does not know this file exists. What
> follows is the history behind it.

⚠️ **It has now bitten twice.** 0002 was written to repair it across every
existing table, and **0003 reproduced it on `game_results`** anyway: the RLS
audit passed in full, and the e2e admin client then failed on a plain `select`.
The tell is a `42501` from a caller that is supposed to bypass RLS entirely —
`service_role` never hits a policy, so a permission error from it is *always* a
missing grant and never a policy bug.

⚠️ **`anon` gets nothing**, and that is a deliberate line rather than an
omission: a guest writes progress to their own device only, which is the whole
of the guest-first promise.

And the audit that catches it: **exercise the table with a real trusted client
after pushing**, not by re-reading the migration. See the live RLS audit under
v2-S3 — reading the file is what produced the bug both times.

⚠️ **Slugs are free text, deliberately not foreign keys.** Content lives in git,
so there is nothing to point at. Orphaned progress after a lesson is renamed is
harmless; the alternative makes the database a second, lagging source of truth
and turns a content rename into failing writes in production.

⚠️ **`is_staff()` must be `SECURITY DEFINER` with a pinned `search_path`.** A
policy on `profiles` that checks staffness by selecting `profiles` re-enters
itself and Postgres raises *"infinite recursion detected in policy"*.

⚠️ **Ordering inside a migration matters.** A `language sql` function body has
its object references resolved at `CREATE` time, so `is_staff()` cannot precede
the `profiles` table. Tables → functions → policies.

⚠️ **`role` is never client-updatable, and RLS alone does not achieve that.**
Policies operate on rows, and the row *is* the reader's own — so
`profiles_update_own` would happily allow it. The actual mechanism is
**column-level privileges** (`grant update (display_name, locale)`), with
`forbid_role_self_change()` as a second line and no INSERT policy at all.
Promotion is SQL only — `docs/ADMIN.md` holds the exact statements.

**Deletion cascades** from `auth.users` → profile → progress → attendance. The
erasure right depends on that chain and nothing else, so delete the *auth user*,
never just the profile. `tests/e2e/helpers/purge.ts` re-checks the cascade on
every run.

⚠️ **`handle_new_user()` clamps the locale, and that is a bug prevented in
advance.** A Google claim arrives as `en-GB` / `fr_CA`; written verbatim it
violates the CHECK, the trigger raises, and signup fails as an opaque *"Database
error saving new user"* with nothing pointing at the locale.

### Test infrastructure — the interlock

`assertNotProduction()` runs at **Playwright config load**, before a test is
collected, and aborts the whole run. The suite creates users and **purges by
pattern**; pointed at production it would delete real accounts.

It **fails closed**: refs equal, production ref undeclared, service key absent,
or an unparseable URL all abort. The single exception is a completely **absent**
`.env.test` — no credentials are reachable at all then (the loader never reads
`process.env`), and aborting would instead brick the ~750 specs that have
nothing to do with auth. Auth specs skip **visibly** in that case.

⚠️ **Never widen `tests/e2e/env.ts` to fall back to `.env` or `.env.local`.**
That single edit is what would let a developer's production credentials into a
suite that deletes by pattern.

**The known gap, stated rather than hidden:** nothing automated proves Supabase
*delivers* email. Users and links are minted through the admin API, so the flow
under test begins at "the link resolves". Real delivery is a manual check in
`docs/MANUAL-TESTS.md`. It is written at the top of `auth.spec.ts` because a
suite that appears to cover email and does not is worse than one that admits it.

### Environment variables

| Variable | Where | Notes |
|---|---|---|
| `PUBLIC_AUTH_ENABLED` | Cloudflare build vars | **Unset in production.** `'true'` — exactly that string — emits the account routes. Anything else is off. |
| `PUBLIC_SUPABASE_URL` | Cloudflare build vars + `.env` | Public by design |
| `PUBLIC_SUPABASE_ANON_KEY` | Cloudflare build vars + `.env` | Public by design; RLS is the boundary |
| `SUPABASE_SERVICE_ROLE_KEY` | **`.env.test` only** | Bypasses RLS. Never in a build |
| `SUPABASE_PRODUCTION_REF` | `.env.test` | Feeds the interlock — **see the trap below** |
| `E2E_EMAIL_DOMAIN` | `.env.test` | The purge pattern |

`.env.test` is gitignored because it carries a service-role key. Local
development uses **`.env.local`**, not `.env` — Vite loads both and `.env.local`
wins, so keeping two is a way to lose an hour.

### Setup — which template goes where

> **`.env.test` comes from `.env.test.example`, never from `.env.example`.**

| Copy | To | For |
|---|---|---|
| `.env.example` | `.env.local` | local development / the real build |
| `.env.test.example` | `.env.test` | the e2e suite |

Adapting `.env.example` into `.env.test` is what lost `SUPABASE_PRODUCTION_REF`
twice. The interlock now refuses that file on sight — an unprefixed
`PUBLIC_SUPABASE_*` key in `.env.test` is the signature, and it aborts even when
the rest of the file looks complete, because the shape being wrong means the
file's provenance is wrong.

### ⚠️ TRAP: .env.test copied from the WRONG template

`SUPABASE_PRODUCTION_REF` went missing from `.env.test` twice, aborting the whole
suite both times. Root cause, found by comparing the file against its own comment
header: **it had been created by copying `.env.example`** — the build-time
template — **instead of `.env.test.example`**. `.env.example` has no such key, so
it disappears by construction on every recreation.

- **The tell**: a commented-out `PUBLIC_UMAMI_WEBSITE_ID` inside `.env.test`.
  Analytics has nothing to do with testing; that line exists only in the wrong
  template.
- **local development** → copy `.env.example` → `.env.local`
- **e2e suite** → copy `.env.test.example` → `.env.test`

Three things now make a third occurrence self-diagnosing:

1. `.env.test.example` carries the **real** production ref rather than a
   placeholder, so a straight copy is already correct. The ref is not a secret —
   it is the subdomain of the public project URL and already ships in the bundle.
2. `.env.example` opens with a warning that it is NOT the test template.
3. The interlock error names this cause when the TEST_ values are present but the
   production ref is not.

### ⚠️ TRAP: the production project ref begins with "vtest"

```
SUPABASE_PRODUCTION_REF=vtestpaufxmrvdhgrrsy
```

**That is PRODUCTION.** Supabase refs are random strings and this one happens to
start with the letters `vtest`, which reads exactly like "the test project". It
is not. It is the live database, in EU (`aws-1-eu-west-1`), holding real
accounts.

Why this specific string is dangerous rather than merely unfortunate: the
interlock in `tests/e2e/env.ts` decides "am I about to delete real data?" by
comparing the resolved test ref against `SUPABASE_PRODUCTION_REF`. Put the wrong
value there — or leave it out because "that one is obviously the test project" —
and the guard compares against nothing useful. The e2e suite **purges by
pattern**.

So when the test project is created:

- `SUPABASE_PRODUCTION_REF` in `.env.test` **must be `vtestpaufxmrvdhgrrsy`**;
- `PUBLIC_SUPABASE_URL` in `.env.test` must be the *other* ref, whatever it is;
- if the two are ever equal, the run aborts — which is the interlock working.

Read the ref, never the vibe of the ref.

---

## ⚠️ Verifying PRODUCTION's schema — per migration, against the catalog

**Read when:** promoting `dev` → `main`, or any time the question "is production
current?" is asked. This is one of the two configuration invariants in
CLAUDE.md → Deployment, and it exists because production ran **three migrations
behind** the repo while every local check stayed green.

### Why the obvious answers are all wrong

| Tempting check | Why it does not answer |
|---|---|
| `supabase db push` exited 0 | It cannot have run against production — `scripts/db-push.mjs` refuses production by design, and that refusal stays |
| `supabase_migrations.schema_migrations` | **Production's ledger lists 0001 and 0002 only**, while the schema holds everything through 0007. The ledger records what a *tool* applied, not what the database *contains* |
| The site looks fine | The failure mode of a behind-schema production is a **blank agenda**, and `npm run smoke:prod` passes on one |
| Re-reading the migration files | This is exactly what produced the missing-`service_role`-grant bug twice |

**Ask the catalog what exists.** Below is what was run on 2026-08-14, in the
Supabase SQL editor against the production project — which is where it belongs:
no credentials on disk, and the ref is typed by a human, on the same principle
that keeps `db:push` pointed away from production.

⚠️ **These are all `SELECT`s. Open the editor's session read-only if you can.
Nothing here may be adapted into a script that writes.**

### The queries

```sql
-- 0001 · the five base tables exist and every one has RLS ON
select c.relname, c.relrowsecurity
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public'
   and c.relname in ('profiles','exercise_progress','lesson_progress','sessions','attendance');

-- 0001 · is_staff() is SECURITY DEFINER with a PINNED search_path
--        (without both, a policy on `profiles` re-enters itself: 42P17)
select proname, prosecdef, proconfig
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and proname in ('is_staff','is_admin_direct','owns_child');

-- 0001 · `role` is NOT client-updatable. The mechanism is COLUMN privileges,
--        not RLS — this must return exactly display_name, locale and
--        onboarded_at (0009 added the third), and NEVER `role`.
-- ⚠️ THE ASSERTION IS THE ABSENCE OF `role`, not a fixed list: the list grows
--    whenever a genuinely self-editable field lands, and updating it here is
--    part of that migration.
select column_name from information_schema.column_privileges
 where table_schema='public' and table_name='profiles'
   and grantee='authenticated' and privilege_type='UPDATE';

-- 0002 · ⚠️ THE LINE FORGOTTEN TWICE. Every public table must show 4.
select t.tablename, count(distinct g.privilege_type) as service_role_dml
  from pg_tables t
  left join information_schema.role_table_grants g
         on g.table_name = t.tablename and g.table_schema = 'public'
        and g.grantee = 'service_role'
        and g.privilege_type in ('SELECT','INSERT','UPDATE','DELETE')
 where t.schemaname = 'public'
 group by t.tablename order by 2, 1;

-- 0003/0004 · the added column and the two added tables
select table_name, column_name from information_schema.columns
 where table_schema='public'
   and (table_name, column_name) in (('exercise_progress','kind'));
select relname, relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and relname in ('game_results','point_awards');

-- 0005 · THE LEARNER IS A CHILD. profile_id must be GONE from all four, child_id
--        present on all four, and every FK must cascade (CF41's blast radius).
select table_name, column_name from information_schema.columns
 where table_schema='public' and column_name in ('profile_id','child_id')
   and table_name in ('exercise_progress','game_results','attendance','point_awards')
 order by 1,2;
select conrelid::regclass as tbl, conname, confdeltype  -- 'c' = CASCADE
  from pg_constraint where contype='f' and confrelid='public.child_profiles'::regclass;

-- 0005 · graduate_child is service_role ONLY (CF41)
-- 0007 · delete_own_account is `authenticated` ONLY, and takes ZERO arguments —
--        the parameter list IS the security design, so pronargs must be 0.
select p.proname, p.pronargs, p.prosecdef, p.proconfig
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname in ('graduate_child','delete_own_account','admin_set_role');
select routine_name, grantee from information_schema.routine_privileges
 where routine_schema='public'
   and routine_name in ('graduate_child','delete_own_account','admin_set_role');

-- 0006 · the public agenda. sessions_select_published must be GONE, replaced by
--        sessions_select_public admitting published AND cancelled and NOT draft.
select policyname, qual from pg_policies
 where schemaname='public' and tablename='sessions';
select id, starts_at, status from public.sessions
 where id = '5e5e0912-0000-4000-8000-000000000912';

-- what anon and authenticated actually hold, everywhere. See the warning below.
select table_name, grantee, string_agg(privilege_type, ',' order by privilege_type)
  from information_schema.role_table_grants
 where table_schema='public' and grantee in ('anon','authenticated')
 group by 1,2 order by 1,2;
```

### What the 2026-08-14 run found

**26 of 29 checks passed.** Everything 0003–0007 declares is present in
production — tables, RLS, policies, cascades, both function grants,
`delete_own_account()` at `pronargs = 0` with `search_path=public, auth,
pg_temp`, and the seeded 12 September row. Two findings:

1. **The ledger is five migrations behind the schema** (`0001,0002` only). The
   schema is right and the bookkeeping is wrong, which is the harmless direction
   for the site and the dangerous direction for tooling: a future
   `supabase db push` at production would try to **replay 0003–0007**, and 0005
   contains `alter table … drop constraint exercise_progress_pkey` with no
   `if exists`. It would abort rather than corrupt — but it is a landmine, and
   nobody should discover it during a promotion.
2. **`anon` holds `TRUNCATE`, `REFERENCES` and `TRIGGER` on every public table
   except `profiles`.** Not granted by any migration — it arrives from the
   project's `alter default privileges … grant all on tables to anon,
   authenticated`, which fires on `create table` before a migration's own
   `grant` line is reached. `profiles` escaped only because 0001 happens to
   `revoke all` first. **TRUNCATE is not filtered by RLS**, so the row-level
   design is not what is stopping it; what is stopping it is that PostgREST
   exposes no verb that reaches it. Reachability is not the same as
   authorisation, and CLAUDE.md's "`anon` gets nothing" should be true in the
   grants as well as in effect. The repair is a migration that revokes the
   default-privilege set from `anon` on the seven tables, plus
   `revoke all … from anon, authenticated;` as step 0 of the new-table checklist.

⚠️ **Neither finding is visible from this repository**, which is the whole point
of the invariant: nothing in `npm run build`, `npm run quick` or
`npm run test:release` can go red for either one.

---

## Parent onboarding and account hygiene (migration 0009)

**Read when:** touching `/bienvenue/`, the account model copy, the sign-up form,
or `/admin/comptes/`.

### `profiles.onboarded_at` — why the server and not the device

"Shown once" is a claim about a **person**, not a browser. In `localStorage` it
would mean "once per device": a parent who signs up on their phone and later
opens the site on the family tablet would be walked through naming a child who
already has a name — and the site would look like it had forgotten them.

The column is set by **both** outcomes, completing and dismissing, and
deliberately does not record which. Storing "they skipped" is an invitation for
a later session to re-ask them, which is the exact behaviour the column exists
to prevent. A parent who dismissed the screen made a choice.

It required one line of privilege: `grant update (onboarded_at) … to
authenticated`. ⚠️ **That is an addition to 0001's column list, not a
replacement.** The list — `display_name, locale, onboarded_at` — is what stops a
client writing `role`, because RLS operates on rows and would happily allow it.
A future session that "tidies" this into `grant update on public.profiles` hands
every reader their own role column.

### The placeholder problem, stated exactly

`handle_new_user()` seeds `display_name` from the **email local part** when no
provider supplied a real name. `resolveChild()` then copies that into the first
child profile the moment an account has none. So a brand-new account silently
contains a student called `nachiketas3d`, and that string goes on to appear on
`/progres/` and on a prof's attendance sheet.

The detection is an **exact comparison against the email local part**, not a
heuristic about what names look like — the heuristic version is the one that
tells somebody genuinely called `Alex99` that their name is not a name. When it
matches, the field is rendered **empty**: prefilling the placeholder invites a
parent to press Save and ship it, which is the whole failure being fixed.

### `admin_delete_account()` vs `delete_own_account()` — two functions, on purpose

Critical Feature 51 says the parameter list of `delete_own_account()` **is** its
security design, and warns that "a `delete_account(target uuid)` with an
ownership check inside is one refactor away from deleting anybody". That warning
is about **that function**, and it still holds: it takes no argument and must
never grow one.

`admin_delete_account(target, reason)` is a second, differently named function
for a different actor:

| | `delete_own_account()` | `admin_delete_account()` |
|---|---|---|
| Arguments | none, ever | target + reason |
| EXECUTE | `authenticated` | `authenticated` |
| Who it serves | any reader, on themselves | `is_admin_direct()` only |
| Own account | this is the only route | **refused** — `target = auth.uid()` raises |
| Audit | none at all | one row in `account_deletions` |

⚠️ **Refusing the caller's own id is what keeps the no-target rule true.** An
admin erasing themselves has exactly one route — the zero-argument function,
behind the typed-word confirmation. Without that guard this would be a second,
weaker path to the same irreversible act.

⚠️ **`is_admin_direct()`, not `is_staff()`.** A prof marks a register; removing a
family's account is not the same class of act.

### What the audit may hold when erasure is absolute

`account_deletions` has four columns: `id`, `deleted_at`, `deleted_by`,
`reason`. **There is no reference to the deleted account** — no id, no address,
no counts.

That is a deliberate reading of CF51's "nothing is retained: no statistics, no
archive, no anonymised copy". It was written for the self-service button and it
binds just as hard when a volunteer presses the admin one: an "anonymised"
reference to somebody who exercised their erasure right is precisely the copy
CF51 forbids.

What survives is enough to notice twenty deletions nobody authorised, and not
enough to reconstruct anything. `role-separation.spec.ts` asserts the **column
list**, so a future session adding `target_id` "because it would be useful"
fails a test rather than quietly changing what erasure means. If a fuller trail
is ever wanted it is a privacy decision, and it is in BACKLOG as one.

⚠️ **Self-service erasure writes NO audit row at all.** Only the admin path does.

### Junk sign-ups — what was decided, and the tradeoff

Anyone can create an account on a public static site. **The anon key ships to
every browser by design**, so the sign-up endpoint is reachable with `curl` and
never touches `/connexion/`. Every consequence follows from that:

- **Client-side checks are noise reduction, not security.** The honeypot on the
  form catches scrapers that fill every input they find. It is bypassed by not
  using the form, and the code says so in as many words.
- **A CAPTCHA is not a drop-in here.** hCaptcha and Turnstile are third-party
  script loads on a public page, which Critical Feature 9 forbids outright. It
  is not a wiring problem — it is a policy decision that would have to be taken
  first, and it would be the site's only third-party request.
- **The honeypot fails VISIBLY and CLEARS ITSELF.** Standard advice is to fake
  success, denying the bot its signal; that also leaves a parent whose password
  manager filled the field waiting forever for an email that was never sent. The
  trade goes the other way here: show the error, empty the field, let the second
  press through. A bot loops, a human presses twice.
- **The real answer is visibility plus removal.** For twenty families, being
  able to see the list and delete a row beats any amount of friction — and it is
  the only half that works against a determined human. That is `/admin/comptes/`.

⚠️ **What is NOT done, and is a configuration task rather than a code one:**
Supabase's own per-address and per-IP rate limits on the OTP endpoint are the
server-side half, and they live in the dashboard. Recorded in BACKLOG.

### Live deletion audit — 2026-08-14

A real parent account holding **two** children, every learner table seeded for
each, erased through `delete_own_account()` with the parent's own token on the
test project:

```
BEFORE  profiles 1 · child_profiles 2 · auth.users 1
        Amine  exercise_progress 2 · game_results 1 · point_awards 1 · attendance 1
        Salma  exercise_progress 2 · game_results 1 · point_awards 1 · attendance 1

delete_own_account() → 198 ms, no arguments passed

AFTER   every count 0, auth user gone
        club session kept, created_by nulled
        account_deletions rows mentioning the account: 0
```

⚠️ **Two children rather than one, because one proves less than it looks.** An
implementation that deleted "the child" rather than "the children" — a
`.single()`, a `limit(1)`, a loop that stopped early — passes the one-child test
perfectly and leaves a real family's second child in the database forever.
`account-deletion.spec.ts` now carries both shapes.

---

## Migration 0010 — who the account is for (v0.14.0)

**Read when:** touching `/bienvenue/`, `/compte/`, `account-shape.ts`, or any
copy that addresses the reader as a parent or as a player.

### The problem it fixes

v0.13.0's welcome screen asked for **« Le prénom de l'élève »**. That question
carries a premise the site had never checked: that the account holder is *not*
one of the players.

For Mogador's typical family it is false. A parent brings two children to the
workshop **and plays**. Under v0.13.0 that parent had exactly two options —
give their own profile a child's framing, or not have one — and either way the
points they earned were filed under a heading about their children. Nothing in
the database distinguishes that parent from a teenager who signed up alone
(Critical Feature 40), so **the only honest way to know is to ask.**

### What is stored, and why it is two columns

```sql
alter table public.profiles       add column account_shape text;  -- 'self'|'children'|'both'|null
alter table public.child_profiles add column is_self boolean not null default false;
create unique index child_profiles_one_self_idx
  on public.child_profiles (account_id) where is_self;
grant update (account_shape) on public.profiles to authenticated;
```

- **`is_self` is the fact.** Which row belongs to the account holder. It is what
  puts the « Vous » badge on a card, and it is what makes the holder a learner
  like any other — same progress rows, same points, same FK target everywhere.
- **`account_shape` is the sentence they typed once.** It exists to separate
  exactly one pair of states that `is_self` cannot: *"they told us the players
  are their children"* from *"they never told us"*.

⚠️ **NO GRANT LINE ON `child_profiles`, AND THAT WAS CHECKED RATHER THAN
ASSUMED.** 0005 grants the four verbs on the **whole table** to `authenticated`
and `service_role`, so a new column is covered. `profiles` is column-level
precisely so `role` is unreachable — which is why `account_shape` needs its own
`grant update (…)` line and `is_self` does not.

⚠️ **THE UNIQUE INDEX IS PARTIAL, AND `account_id` IS NULLABLE.** Only the true
rows are constrained, so an account may hold any number of ordinary children;
and because Postgres allows repeated NULLs in a unique index, a row in flight
through graduation (Critical Feature 41) never blocks another account.

### `effectiveShape()` — the roster wins wherever it can speak

`src/lib/account-shape.ts`, pure, imported by `/compte/` and by specs in Node.

| `is_self` present? | other profiles | stored answer | result |
|---|---|---|---|
| yes | ≥ 1 | anything | `both` |
| yes | 0 | anything | `self` |
| no | any | `children` | `children` |
| no | any | `both` | `children` |
| no | any | `self` | `unknown` |
| no | any | `null` | `unknown` |

Three of those rows are the interesting ones:

- **`both` stored, no flagged row → `children`.** The holder removed their own
  profile. The children really are the players now, and the roster says so.
- **`self` stored, no flagged row → `unknown`.** A write went missing. The
  neutral copy is the only thing certain to still be true, so it falls back
  rather than asserting something the data does not support.
- **`null` → `unknown`, always.** Skipping is a supported outcome (Critical
  Feature 52) and it is *not* an answer. Guessing "children" from a lone
  unflagged profile is precisely the failure Critical Feature 54 was written
  about — a lone profile is the same object for a parent and for an autonomous
  teenager.

### The copy, per answer

| | FR | EN |
|---|---|---|
| Question | « Qui va utiliser ce compte ? » | "Who is this account for?" |
| `self` | « Moi, je joue » → « Comment vous appelez-vous ? » | "Me — I play" → "What is your first name?" |
| `children` | « Mon enfant (ou mes enfants) » → « Le prénom de votre enfant » | "My child (or my children)" → "Your child's first name" |
| `both` | « Les deux » → both steps, in that order | "Both" → both steps |
| `self` heading | « Votre profil » | "Your profile" |
| `children` heading | « Vos enfants » | "Your children" |
| `both` heading | « Vous et vos enfants » | "You and your children" |
| `unknown` heading | « Les profils de ce compte » | "The profiles on this account" |

⚠️ **"Les deux" carries its consequence in the option itself** — « Vous jouez
aussi : vous avez votre propre profil, exactement comme vos enfants. » A parent
who plays must not feel they are bending the tool by choosing it.

### What the save does, and in what order

| Answer | the auto-created row becomes | inserted | `profiles.display_name` |
|---|---|---|---|
| `self` | the holder, `is_self = true` | — | set to their name |
| `children` | the first child | the siblings | untouched |
| `both` | the holder, `is_self = true` | every child | set to their name |

⚠️ **THE RENAME AND `is_self` GO IN ONE STATEMENT.** Two writes would leave a
window in which the holder's profile is named and unflagged, which reads on
`/compte/` as an account whose vocabulary contradicts the answer just given.

⚠️ **THE RENAME COMES FIRST, AND A FAILED INSERT DOES NOT UNDO IT.** There is no
transaction available to a PostgREST client, so the order is chosen so the
partial state is the harmless one: a correctly named account plus a visible
error, with the roster able to finish the job.

### `PROFILE_COLUMNS` — why `getProfile()` degrades instead of failing

An explicit `select` naming a column the database does not have gets a `42703`,
which `getProfile()` turns into `null` — and `null` is indistinguishable from
"not signed in" to every caller. So **one unapplied migration does not degrade
the account, it silently empties it**: no name, no role, no staff link, and
`/auth/callback/` reading `onboarded_at === null ? … : false` sends every first
sign-in **past** the welcome screen with nothing reporting anything.

That is not hypothetical — it is written up in CLAUDE.md as the hazard for 0009,
and 0010 would have added a second column to the same fragile line. Instead the
line stopped being fragile: `PROFILE_COLUMNS` is a ladder of column lists,
newest first, and the first one the database accepts wins.

⚠️ **IT DEGRADES, IT DOES NOT REPAIR.** A missing column comes back as `null`,
which is the same value a fresh account carries — so an older database reads as
"never answered", the neutral state, which every rule downstream already
handles. Nothing writes, nothing infers, and a genuinely absent row still
returns `null` on the last rung. The cost is one extra round trip on a
misconfigured deployment and nothing at all on a correct one.

⚠️ **ANYTHING ADDED TO THAT SELECT GETS A NEW RUNG IN THE SAME COMMIT.**

### The suite's own rate limit — measured, not guessed

Adding accounts to `onboarding.spec.ts` pushed the suite over Supabase's auth
burst limit, and the failure looked exactly like a broken callback: bare
`waitForURL` timeouts, on a **different set of tests every run**, all passing
when the file was run on its own. Two full gate runs were spent on it before
anybody screenshotted the page, which showed:

```json
{"code":429,"error_code":"over_request_rate_limit","msg":"Request rate limit reached"}
```

Probed directly against the test project:

```
22 verifications in 7s → 429      (ONSET, from cold — not the window)
no Retry-After header
clear again within ~2 minutes     (an ISOLATED probe; a full suite does not —
                                   a 40s backoff exhausts still limited)

the setting itself, in the dashboard, is the authority:
  Authentication -> Rate Limits -> "Rate limit for token verifications"
  PER IP ADDRESS, per 5 minutes. Default 30; TEST project now 300.
```

So it is a **burst** limit, not a quota — which is why `followMagicLink()` in
`tests/e2e/helpers/auth.ts` retries twice (12s, then 30s) and why that is a fix
rather than a cover-up. It retries **only on a positively identified 429**;
anything else re-throws on the first attempt, because a blanket "try again"
would hide the class of bug those specs exist to catch.

⚠️ **EVERY MAGIC-LINK NAVIGATION IN THE SUITE GOES THROUGH IT.** Seven spec
files had their own `page.goto(await magicLinkFor(…))`; one that keeps its own
copy is one that still dies mysteriously.

### Why `/compte/`'s three blocks are in that order

The page was one flat column. A parent opening it saw, in equal weight: a
"coming soon" notice, their display name, the interface language, and a button
that permanently erases their children's progress.

1. **Profiles first** — it is what they came for, and it is the only block that
   carries information rather than settings.
2. **Settings collapsed** — real, reachable, and not competing.
3. **Deletion behind a second disclosure** — the privacy notice promises erasure
   and this is the button that keeps that promise, so it has to be **findable**,
   which is not the same as being in the way.

⚠️ **NATIVE `<details>`.** No-JS, keyboard, screen reader and find-in-page all
work for free; a scripted accordion is three of those reimplemented worse.

⚠️ **`openAccountBlock()` CLICKS THE SUMMARY, NEVER SETS `open`.** Forcing the
attribute would pass on a disclosure whose summary is unreachable, unlabelled or
covered — and "the control is reachable" is exactly the class of bug this site
shipped once already (Critical Feature 48).

⚠️ **THE SETTINGS BLOCK OPENS ITSELF WHEN `display_name` IS STILL THE EMAIL
LOCAL PART.** That is the skipped-onboarding remedy: the one thing `/bienvenue/`
would have fixed, in the one place it can still be fixed. A warning inside a
collapsed disclosure is a warning nobody reads. It opens for nobody else, or the
page is just the flat column again.

⚠️ **THE OLD PAGE PRINTED A RANK AND A POINT TOTAL THAT NOTHING COMPUTED.**
`<dd data-score-points>0</dd>` and an empty `data-score-rank` sat in the markup
with **no `ScoreResolver` on the page** to fill them — so every account read
"0 points" and a blank rank forever. Critical Feature 30 forbids exactly this on
`/progres/`; the same rule now holds here, and the cards derive their numbers
through `computeLedger()` or say they are still loading.

### ⚠️ AND SUSTAINED ABUSE ESCALATES PAST 429

After roughly two hours of back-to-back auth runs while this feature was being
built, the test project stopped answering the **browser** at all:

```
net::ERR_CONNECTION_REFUSED at https://<ref>.supabase.co/auth/v1/…
```

⚠️ **AND `curl` FROM NODE REACHED THE SAME PROJECT, 200, AT THE SAME MOMENT.**
So it is not the project being down and it is not the credentials. It also looks
**exactly** like a dead preview server in the report — until you read the HOST in
the error and notice the refusals are to `supabase.co`, not to
`http://localhost:4321`.

Nothing in this repository fixes it. The backoff does not help (it is not a
burst), the worker cap does not help (the damage is already done), and rerunning
makes it worse. **Stop, wait, then run once.** Raising the TEST project`s auth
rate limit in the dashboard is the actual fix and is in BACKLOG.

⚠️ **A SECOND, SELF-INFLICTED VARIANT LOOKS THE SAME AND IS NOT THIS.** Piping a
test run into `head` or `grep -m1` SIGPIPEs the runner mid-flight; its
`astro preview` teardown then races the next run`s server, and everything after
that point fails `ERR_CONNECTION_REFUSED at http://localhost:4321/`. CLAUDE.md
already says never pipe a test run — this is the failure it produces, and it
cost this session two gate runs on top of the rate limit.

---

## Erasing an account — the full record (moved from CLAUDE.md, v0.17.0)

**Read when:** touching `delete_own_account()`, `/compte/`'s danger block, or
anything exported from `src/lib/supabase.ts`.

### ⚠️ AN ACCOUNT DELETES ITSELF, AND THE FUNCTION TAKES NO TARGET

`delete_own_account()` (migration 0007), reached from `/compte/`. The privacy
notice always promised erasure; until now that promise was a volunteer
remembering to run SQL.

- ⚠️ **NO ARGUMENT, AND IT MUST NEVER GAIN ONE.** The id can only come from
  `auth.uid()`. A `delete_account(target uuid)` with an ownership check inside
  is one refactor away from deleting anybody — **the parameter list is the
  guarantee, not the body.** `authenticated` only; not `service_role`.
- ⚠️ **Two steps, and the second is a TYPED WORD** (`SUPPRIMER` / `DELETE`,
  case-exact). Two buttons in one place is one mis-tap on a family tablet, on
  the only action here nobody can undo.
- ⚠️ **The confirmation NAMES what goes** — children, progress, games, points,
  attendance. "Are you sure?" tells a reader nothing.
- ⚠️ **NOTHING IS RETAINED.** No statistics, no archive, no anonymised copy —
  and a spec asserts that rather than the notice claiming it. Device-local
  progress is deliberately untouched: it is the reader's own copy, it is what a
  guest has, and erasing it is not what the request asks for.
- ⚠️ **Local state is cleared only AFTER the server confirms** — the opposite of
  `signOut()`, which clears first. Wiping a device for a delete that did not
  happen destroys data the account still holds.
- ⚠️ **Anything exported from `supabase.ts` and imported by a page script must
  also be exported by `supabase.disabled.ts`**, or the accounts-OFF build fails
  outright — the alias replaces the module for scripts that are still *built*
  behind unemitted routes. The stub returns `{ ok: false }`: a stubbed success
  would tell a reader their data was erased.

## Recurring sessions — migration 0012, and the decision NOT to build an engine

**Read when:** touching `/admin/seances`, `sessions.series_id`, or anything that
looks like it wants to know "what does the schedule say about next week".

A teacher running a weekly workshop should not create thirteen sessions by
hand. Since v0.17.0 they do not: the create form on `/admin/seances` takes a
cadence and an end date, shows every date it is about to create, and writes
them in one action.

### ⚠️ NO RRULE ENGINE, NO RECURRENCE TABLE — AND THAT IS THE FEATURE

The expansion happens **once**, in the browser, at the moment the button is
pressed (`src/lib/recurrence.ts`). What comes out of it is thrown away; what is
stored is thirteen ordinary rows, each independently editable, publishable and
cancellable.

This is the same decision BabyClub took, for the same reason: **one cancelled
week must not require reasoning about a rule.** The moment a rule owns the set,
cancelling the 6th of November means an exception list, and the exception list
means every reader of a session has to ask the rule what this week is supposed
to be before it can say what it is. A prof calling off one session becomes a
data-modelling problem.

The cost is honest and small: changing "every Wednesday at 16:00" to 17:00 for
the rest of the term is not one edit. That is the trade, and it is the right way
round — the rare bulk edit costs more so that the common single edit costs
nothing.

### The shared marker — `series_id`, and why it exists at all

⚠️ **DECISION: THE GENERATED ROWS DO CARRY A SHARED MARKER, AND IT IS A LABEL,
NEVER A RULE.**

`sessions.series_id uuid` (nullable, partially indexed, minted client-side).
Nothing may read it to decide **what a session is** — only to **select rows the
prof is already looking at**.

Two things bought it its column:

1. **Bulk publish and bulk cancel become ONE statement.** `update … in (…)` —
   which is what keeps the statement-level rebuild trigger from migration 0011
   firing once per prof action rather than once per session. Without the label,
   "cancel the rest of the term" is twelve taps and twelve Cloudflare builds; a
   multi-select checkbox UI would have been a bigger surface for the same
   result.
2. **The list can say `série · 3/13`.** Thirteen near-identical cards with
   nothing tying them together is a wall, not a set.

The argument against — that a marker invites an engine later — is answered by
writing the rule down rather than by refusing the column: it is in the migration
header, in `AdminSession.seriesId`, and in `sessionsInSeries()`, which
deliberately filters a list **already in hand** rather than re-querying.

⚠️ **NULL IS THE COMMON CASE.** A one-off session carries no series and nothing
may treat that as an error or a lesser state.

⚠️ **`series_id` IS NOT IN `sessionFingerprint()`, AND THAT IS CORRECT.** The
public agenda card does not render it, so a change to it cannot make the
deployed site wrong. The rule ("anything the card renders goes in the
fingerprint, in the same commit") is about what a reader can see.

### What the form does, and what it refuses

- **Two cadences: weekly and fortnightly.** Monthly ("the third Wednesday") is
  where a date list stops being obvious and a rule starts being tempting, and it
  has never been asked for. Adding it is a new entry in `STEP_DAYS` plus a
  label; adding it now would be inventing a requirement.
- **The cap is 52, and it REFUSES rather than truncating.** 52 is a year of
  weekly sessions — more than the club's September-to-June year, so no
  legitimate use meets it. What it catches is `2039` typed where `2029` was
  meant. Creating the first 52 of 523 and saying nothing would leave a prof
  believing the rest exist, in the public agenda, where nobody would check.
- **Every date is listed before anything is created**, in a scrolling list, not
  summarised as "and 8 more". A prof is about to put these in the public agenda,
  and "and 8 more" is exactly where a wrong end date hides. The submit button
  says the number too — "Créer" and "Créer les 13 séances" are different
  promises.
- **The series block offers "annuler les N séances à venir", never the past
  ones.** A session that already happened happened; marking it cancelled
  afterwards would tell a student who attended that it did not take place.

### ⚠️ THE STEP IS IN LOCAL CALENDAR DAYS, AND MOROCCO IS WHY

`setDate(getDate() + 7)`, never `+ 7 × 86 400 000`. The country drops from UTC+1
to UTC+0 for Ramadan and back again, so millisecond arithmetic moves a 16:00
session to 15:00 for part of the spring and back afterwards — with nothing on
any screen looking wrong, and a parent arriving an hour late.

Same reasoning as `site.timezone` being an IANA name and never `+01:00`.
`recurring-sessions.spec.ts` asserts the local clock time and the weekday are
identical across a full year of occurrences, which is the assertion millisecond
arithmetic fails in any zone that has a transition.

⚠️ **AND THE END DATE IS PARSED BY HAND.** ECMAScript reads a date-TIME string
with no offset as **local** and a date-ONLY string as **UTC**. Passing both to
`new Date()` puts the end of the range an hour into the previous day in Morocco,
silently dropping the last occurrence of a term — the one a prof would notice
last.

## The admin surfaces — the full record (moved from CLAUDE.md, v0.15.0)

**Read when:** building, changing or debugging anything under `/admin*`.

### The admin surfaces (v2-S4 part 2) — BUILT, and the flag is still OFF

`/admin/` (dashboard), `/admin/eleves/` (the class), `/admin/eleve/?id=…` (one
learner), `/admin/seances/` (sessions + the register). Reached from `/compte/`,
which is the only entry point. **No new migration** — 0001/0004/0005 already
carried every table and policy these needed, which is what "the boundary
underneath is already proven" in BACKLOG meant.

- ⚠️ **FRENCH ONLY** (Critical Feature 43). No `t()`, no `/en/admin/`, no i18n
  scaffolding. Same decision as BabyClub, same reason: a single-operator context
  — Seàn and one or two profs, in French, in a room in Essaouira. The FR/EN rule
  is about **readers**, and an admin screen has no such audience. **A future
  session must not "fix" this by adding translations; the missing English is the
  decision.** `admin.spec.ts` asserts `/en/admin*` 404s.
- ⚠️ **`singleLocale` on BaseLayout suppresses the hreflang alternates AND the
  language switcher.** Both halves are needed: left on, the alternates advertise
  a 404 to search engines and the switcher offers a reader a one-way trip to it.
  It is **not** an escape hatch for public pages, and a spec asserts a public
  page still carries both.
- ⚠️ **RLS is the security; the role check is UX** (Critical Feature 44). The gate
  in `AdminShell` decides what to DRAW. `role-separation.spec.ts` proves the real
  boundary through PostgREST with a real student's token — including that a
  student cannot read the class list, a prof can read every child and **write
  none**, and the award bounds hold with the form nowhere in the picture. **If an
  assertion about who may see what ever lands in `admin.spec.ts`, it is in the
  wrong file.** ⚠️ The gate **fails closed**: a thrown fetch denies.
- ⚠️ **The class list is CHILDREN, not accounts.** A parent with three children is
  three rows. This is why 0005 landed first.
- ⚠️ **The child id is a QUERY PARAMETER, not a route segment**, and that is
  forced: a static build would have to enumerate real students at build time to
  emit `/admin/eleve/<uuid>/`, which means publishing the class list in `dist/`.
- ⚠️ **The register is one tap per child, no modal, no save button** (Critical
  Feature 45). The write is **optimistic** — the state flips on the tap, because
  a prof cannot wait for a round trip twenty times on mobile data — and a failed
  write is **loud and does not revert**, because a mark that silently undoes
  itself is worse than one that never happened. **Nothing moves after a tap**: a
  list that reorders under a thumb is how the next student gets marked wrong.
  Measured at **59 ms of UI per child** — see `attendance-timing.spec.ts`.
- ⚠️ **A cancelled session is a STATE, never a deletion** (Critical Feature 46).
  `on delete cascade` means deleting one destroys a register that may already
  have been marked, so the UI offers no delete at all.
- ⚠️ **Teacher awards are ROWS mirrored into the local store, never a balance.**
  They are pulled on sign-in and **never pushed** — the client has no INSERT
  policy and must not act as though it might. `mirrorAwards()` **replaces**
  rather than merges, because the server is the only author; merging would make
  a withdrawn award immortal on whichever device saw it first.
- ⚠️ **`computeLedger()` in `src/lib/ledger.ts` is the ONE summation** (Critical
  Feature 47). `ScoreResolver`'s inline copy stays because it must run before
  first paint, and `admin.spec.ts` pins the two equal — a prof and a student
  reading different totals is the worst failure a progression display can have,
  and both numbers would look plausible.
- ⚠️ **Admin button colours live in `admin.css`, not a scoped `<style>`.** The
  session cards are built with `innerHTML` at runtime and Astro stamps its
  scoping attribute at **build** time, so a scoped rule would style the template's
  buttons and silently skip every identical one the script creates.
- ⚠️ **`src/lib/admin.ts` may be imported ONLY from `/admin*`.** It imports
  `@lib/supabase` statically, which is safe there and would break the guest
  zero-request rule anywhere else. A spec greps the built public pages for an
  admin chunk.
- ⚠️ **`role-separation.spec.ts` runs ONE AT A TIME.** Its tests share the same
  student, session and awards, and v2-S4 part 2 took it from two mutating tests
  to seven. They passed first time in parallel, which is exactly how that flake
  ships.

**Not built, deliberately:** creating a student from the admin UI (staff hold
SELECT on `child_profiles` and nothing else — a teacher renaming a child is
indistinguishable from a teacher inventing one). ✅ **The agenda now reads the
database** — see the rule below.

---

## The public agenda, baked at build time — the full record (moved from CLAUDE.md, v0.15.0)

**Read when:** touching `/agenda/`, `fetch-agenda.mjs` or the `sessions` table — or wondering why the live agenda disagrees with the database.

### ⚠️ THE PUBLIC AGENDA IS BAKED AT BUILD TIME — AND THAT IS FORCED

`/agenda/` reads the `sessions` table. **The git collection is retired and must
not come back** (`src/content/agenda/` is gone; `content.config.ts` says why).

The read happens in `scripts/fetch-agenda.mjs` at build, writing
`src/data/agenda.json`, which `src/lib/agenda.ts` is the only reader of.
**A runtime read is not available to this site** and the reasoning is closed:

- static output, no adapter, no SSR — there is no server to ask;
- **Critical Feature 9** — a public page makes no third-party request, so an
  anonymous visitor would otherwise contact supabase.co to find out when a club
  for children meets;
- **Critical Feature 18** — accounts OFF ships no Supabase ref, host or anon key
  at all, and a runtime read needs all three;
- and gating it on `PUBLIC_AUTH_ENABLED` fixes nothing, because production
  ships with accounts OFF — `/admin/seances` would go on silently doing nothing
  in exactly the state it is broken in.

⚠️ **THE FAILURE MODE IS STALENESS, AND IT IS MADE LOUD RATHER THAN SOLVED.** A
session published after the last deploy is not on the site. The public page
cannot know that; `/admin/seances` can, and says so — it is built in the same
build, so it knows what was baked, and it compares that against the live table
by fingerprint. **Anything added to the public agenda card must be added to
`sessionFingerprint()` in the same commit**, or a prof edits that field,
publishes, and is told the site is up to date.

- ⚠️ **The credentials are the BUILD's, never the bundle's.** The script runs in
  Node and exits; `anon` has held `select` on published sessions since 0001, so
  the anon key is enough and the service role is not wanted.
- ⚠️⚠️ **THERE ARE TWO DEPLOY PATHS AND THEY OVERWRITE EACH OTHER.**
  **Cloudflare Workers Builds IS connected**: a push to `main` triggers a
  Cloudflare-side `npm run build` with the **dashboard build variables**, which
  deploys on its own. `npx wrangler deploy` uploads a `dist/` built **here**,
  where `fetch-agenda.mjs` reads `process.env` in its own process and
  `.env.local` never reaches it — so a local build bakes the committed fallback
  and says so in yellow. **The two produce different agendas, and last writer
  wins.** At the v0.12.0 promotion a Cloudflare build landed **21 seconds
  after** a CLI deploy and replaced it.
- ⚠️⚠️ **A CREDENTIALED BUILD EMPTIES THE PUBLIC AGENDA WHENEVER PRODUCTION IS
  BEHIND ON MIGRATIONS.** It did exactly that on 2026-08-14: production was
  missing 0005–0007, so `sessions` held no readable row, and `/agenda/` rendered
  "Aucune séance programmée" to the public for roughly fourteen hours.
  **Resolved** — 0003–0007 applied at `12:29Z`, deployment `d580b90c` at
  `13:15Z`, and the 12 September session is live. **The order is migrations
  FIRST, credentials SECOND, a build THIRD**, and the third step is the one that
  looks optional and is not: the fix was invisible until something rebuilt.
- ⚠️⚠️ **THE AGENDA'S CONTENT CANNOT TELL THE TWO PATHS APART — ONLY ITS
  EMPTINESS CAN.** 0006 seeds the 12 September row with the **same fixed id and
  the same text** as `agenda.fallback.json`, deliberately (a random id would
  read as a pending change forever), so the rendered card is byte-identical
  whichever source produced it. What actually discriminates: **zero sessions is
  a credentialed build**, because the fallback can never yield zero; and the
  row's `created_at` compared against the deployment timestamp settles which
  came first. Do not reach for the card's text — it is the one field guaranteed
  not to answer.
- ⚠️ **`Source: Unknown (deployment)` IN `wrangler deployments list` IS NOT
  EVIDENCE OF A CLI UPLOAD.** Workers Builds deployments carry the same label
  here, and reading it as "nothing on Cloudflare builds this site" is a
  conclusion this project has already published once and had to retract. Tell
  the paths apart by their OUTPUT, per the rule above, or by correlating
  deployment timestamps against a push. See
  [`docs/reference/deployment.md`](./docs/reference/deployment.md).
- ⚠️ **`npm run smoke:prod` ASSERTS A SESSION IS LISTED, AND AN EMPTY AGENDA IS
  A FAILURE.** It used to accept `/class="(sessions|empty)"/` — the list *or*
  the empty state — and passed green, all 14 routes, while the club's one
  session was off the site. The sentinel is now `/<li class="session\b/` and the
  route reports its count. **Zero sessions is never correct for a club that
  meets weekly**, so it is a deploy fault, not a scheduling fact, and it now
  reads as one.
- ⚠️ **`src/data/agenda.json` is a GENERATED ARTEFACT and is gitignored.** The
  committed source is `agenda.fallback.json`. One committed file would be a
  footgun: a Playwright run builds against the TEST project, so `git add -A`
  would ship test sessions to the club as the production fallback.
- ⚠️ **No credentials is a dev build; broken credentials is a fatal build.**
  Shipping a stale agenda while believing it fresh is the failure the feature
  exists to remove, so that case exits non-zero.
- ⚠️ **`site.timezone` is an IANA name, never `+01:00`** — Morocco drops to
  UTC+0 for Ramadan and back. The snapshot records the zone it was baked in and
  the build FAILS if it disagrees with the config.
- ⚠️ **A cancelled session stays PUBLICLY visible with its state** (0006 widened
  the select policy). Critical Feature 46 is only half kept if a student cannot
  see the cancellation. **A draft never leaks.**
- ⚠️ **The seed must not delete migrated rows.** `seed-test.mjs` cleared every
  session, including the one 0006 inserted, moments after the migration created
  it.

---

## Migrations that add a table — the audit behind the checklist (moved from CLAUDE.md, v0.15.0)

**Read when:** writing any migration, and before believing a GRANT does what you think. ⚠️ The four-line checklist itself STAYS in CLAUDE.md; this is the evidence behind it.

### ⚠️ THE CHECKLIST FOR A MIGRATION THAT ADDS A TABLE

Four lines, and the last one has been forgotten **twice**. Work down it before a
migration ships:

```sql
create table public.<t> (...);                      -- 1. the table
alter table public.<t> enable row level security;   -- 2. RLS ON
create policy ... on public.<t> ...;                -- 3. the policies
grant select, insert, update, delete on public.<t> to authenticated;
grant select, insert, update, delete on public.<t> to service_role;  -- ⚠️ 4
```

⚠️ **EVERY NEW TABLE MUST GRANT `service_role` DML EXPLICITLY.** Default
privileges here do **not** hand it over; migration 0002 exists solely to repair
that across every existing table, and **0003 reproduced the bug anyway**.

⚠️ **RLS BEING CORRECT DOES NOT MEAN THE TABLE IS REACHABLE.** `GRANT` decides
whether a role may touch the table at all; RLS decides which rows. They fail
independently. **The tell is a `42501` from a caller that bypasses RLS entirely**
— `service_role` never hits a policy, so a permission error from it is *always* a
missing grant and never a policy bug.

⚠️ **Audit by exercising the table with a real trusted client after pushing**, not
by re-reading the migration. Reading the file is what produced the bug both times.

⚠️ **`anon` gets nothing** — deliberate: a guest writes to their own device only.

⚠️⚠️ **A `grant` IS NOT THE ONLY WAY A PRIVILEGE ARRIVES, AND FOR SEVEN TABLES
IT WAS NOT.** A Supabase project ships `alter default privileges in schema
public grant all on tables to anon, authenticated`, so **every `create table`
hands `anon` the full set before any migration says a word** — a later
`grant select` narrows nothing, because it adds to a set that already contains
it. Only `profiles` was clean, because 0001 is the one place that wrote
`revoke all … from anon, authenticated` *before* granting; `sessions`,
`child_profiles`, `exercise_progress`, `lesson_progress`, `game_results`,
`attendance` and `point_awards` all left `anon` holding **TRUNCATE, REFERENCES
and TRIGGER**, found against the live catalog. **TRUNCATE is not filtered by
RLS** — what was actually preventing it is that PostgREST exposes no verb
reaching it, and **reachability is not authorisation**.

**Migration 0008 repairs it**: `anon` now holds `select` on `sessions` and
nothing anywhere else, and the default-privilege entry no longer grants it.
⚠️ **The `grant select on public.sessions to anon` in 0008 is not optional** —
`fetch-agenda.mjs` bakes the public agenda with the anon key, so a bare
`revoke all` there empties `/agenda/` on every future build.

- ⚠️ **A new table starts with `revoke all … from anon, authenticated;` as step
  0**, and step 4's `service_role` line still applies. 0008 cancels the default
  for `anon` so this is belt-and-braces there, and load-bearing for
  `authenticated`, which **still inherits TRUNCATE** — deliberately out of
  0008's scope, and in BACKLOG.
- ⚠️ **Do not audit the default-privilege half by reading `pg_default_acl`.**
  Two entries govern `public`: one owned by `supabase_admin` and one by
  `postgres`. Only the second applies to what a migration creates, and the
  first still lists `anon`, correctly and permanently. **Exercise it** — create
  a throwaway table and read its grants; the query is in 0008's footer.

Migrations are numbered and **never edited after merge** — a fix is the next
number. Also binding:

- **Slugs are free text, deliberately not foreign keys.** Content lives in git.
- **`is_staff()` must be `SECURITY DEFINER` with a pinned `search_path`**, or a
  policy on `profiles` re-enters itself: *"infinite recursion detected in policy"*.
- **Ordering matters**: tables → functions → policies.
- **`role` is never client-updatable, and RLS alone does not achieve that** — the
  mechanism is **column-level privileges**. Promotion is SQL only (`docs/ADMIN.md`).
- ⚠️ **Dropping a column drops its primary key and its indexes, silently**, and a
  policy naming the column blocks the drop entirely (`2BP01`) — so policies come
  off **before** the column and are recreated after.
- **Deletion cascades from `auth.users`** — delete the *auth user*, never just the
  profile, or the erasure right is not honoured.
- **`handle_new_user()` clamps the locale** (a Google claim arrives as `en-GB`).

---

## The account surfaces — the full record (moved from CLAUDE.md, v0.15.0)

**Read when:** touching `/bienvenue/`, `/compte/`, `/connexion/`, `FamilySection.astro`, `account-shape.ts`, or any copy that addresses a reader as a parent or a player.

### ⚠️ PARENT ONBOARDING — `/bienvenue/`, ONCE PER ACCOUNT (v2-S5)

A parent signed up and silently received one child profile named from their
email address, with nothing anywhere suggesting it could be renamed. The welcome
screen asks the one question the site cannot answer for itself.

- ⚠️ **"ONCE" IS RECORDED ON THE ACCOUNT** (`profiles.onboarded_at`), **not on
  the device** (Critical Feature 52). In `localStorage` it would mean once per
  browser, and the family tablet would re-ask a parent to name an already-named
  child. Set by **both** outcomes, and it deliberately does not record which —
  writing down "they skipped" is an invitation to re-ask them.
- ⚠️ **GUIDANCE, NOT A GATE.** Everything on it is also on `/compte/`, "Passer"
  is a real button rather than small grey text, and `onboarding.spec.ts` asserts
  that a skipped onboarding leaves the family section doing the whole job.
- ⚠️ **THE PLACEHOLDER IS NEVER PRE-FILLED** (Critical Feature 53). Detection is
  an **exact match against the email local part**, not a guess about what names
  look like — the guess is the version that insults someone called `Alex99`.
- ⚠️ **THE EXTRA NAME FIELDS ARE SERVER-RENDERED AND HIDDEN**, not built by
  script: Astro stamps its scoping attribute at build time, so a runtime element
  misses every scoped rule. Four slots is a limit on a welcome screen, not on a
  family — the roster adds a fifth.
- ⚠️ **`onboarded_at` IS AN ADDITION TO 0001's COLUMN GRANT LIST**, which is what
  stops a client writing `role`. Never "tidy" it into `grant update on
  public.profiles`. (`account_shape` joins it in 0010 — same rule.)
- ⚠️ **The callback defaults to `/compte/`.** A profile that could not be read
  must not land on a one-time prompt.
- ⚠️⚠️ **AND THAT DEFAULT IS WHY AN EXPLICIT SELECT IS A LIABILITY.**
  `getProfile()` naming a column production does not have gets a `42703`, which
  becomes `null`, which is indistinguishable from "not signed in" — so **one
  unapplied migration silently sends every first sign-in past the welcome
  screen** with no error anywhere. `PROFILE_COLUMNS` in `supabase.ts` is a
  ladder of column lists, newest first, that **degrades instead of failing**.
  ⚠️ **Anything added to that select gets a new rung in the same commit.**

### ⚠️ THE ACCOUNT MODEL IS ASKED, THEN STATED — NEVER INFERRED (v0.14.0)

v0.13.0 asked a parent to name "the student". That carries a hidden premise —
that the account holder is **not** one of the players — and for the club's
typical family it is false. **`/bienvenue/` now asks « Qui va utiliser ce
compte ? »**, and the answer chooses the vocabulary of every later page:

| Answer | Stored `account_shape` | `/compte/` reads |
|---|---|---|
| **Moi, je joue** | `self` | « Votre profil » — first person throughout |
| **Mon enfant (ou mes enfants)** | `children` | « Vos enfants » |
| **Les deux** | `both` | « Vous et vos enfants », holder's card badged « Vous » |
| *skipped* | `null` | the neutral, structure-naming register (Critical Feature 54) |

- ⚠️ **"LES DEUX" IS THE TYPICAL CASE** (Critical Feature 57) and its own note
  says so. The holder gets a `child_profiles` row like anyone else — **one code
  path, not two**, as Critical Feature 40 requires. `is_self` marks a row; it
  does not branch one.
- ⚠️ **THE ANSWER IS NOT THE TRUTH** (Critical Feature 58). `effectiveShape()`
  in `src/lib/account-shape.ts` is the only place they meet, and **the roster
  wins wherever it can speak**. A second copy of that decision is how two
  surfaces come to address the same reader differently.
- ⚠️ **SKIPPING RECORDS NO SHAPE.** Writing a default would manufacture a claim
  the reader never made.
- ⚠️ **« C'est moi » ON THE ROSTER IS THE ONLY WAY BACK**, because `/bienvenue/`
  is shown once per account. Absent once any profile is flagged —
  `child_profiles_one_self_idx` would refuse the write.
- ⚠️ **`account_shape` IS AN ADDITION TO 0001's COLUMN GRANT LIST**, like
  `onboarded_at`. Never "tidy" these into `grant update on public.profiles`.

#### ⚠️ `/compte/` IS THREE BLOCKS, AND THE ORDER IS THE FEATURE

It was one flat column in which the email address, the interface language and
**permanent deletion** all carried the same weight as the children's progress.

1. **Profiles** — cards with name, rank, points, progress; add, rename, remove,
   « C'est moi ». Open, first, and the page's subject.
2. **Réglages du compte** — `<details>`, collapsed.
3. **Options avancées** — `<details>`, collapsed. Deletion only.

- ⚠️ **NATIVE `<details>`, NOT A SCRIPTED ACCORDION.** Specs open it by
  **clicking the summary**, never by setting `open` — "the control is reachable"
  is the class of bug this site has already shipped once (Critical Feature 48).
- ⚠️ **SIGNING OUT AND THE STAFF LINK STAY OUTSIDE BOTH.** A prof at Dar Souiri
  must not have to know that "Réglages du compte" is where the register lives.
- ⚠️ **THE SETTINGS BLOCK OPENS ITSELF WHEN THE NAME IS STILL THE EMAIL
  FRAGMENT** — the skipped-onboarding remedy, and for nobody else.
- ⚠️ **THE CARDS' NUMBERS ARE DERIVED BY `computeLedger()`** (Critical Features
  47 and 61), in three queries for the whole account rather than three per
  profile. A card whose rows have not arrived **never prints a zero**.
- ⚠️ **`FamilySection.astro` MUST NOT IMPORT `@lib/admin`** — that module
  statically imports `@lib/supabase`.

#### ⚠️ "élève" IS STAFF VOCABULARY (Critical Feature 60)

« votre élève : Seàn » is meaningless for somebody who plays themselves.
Parent-facing copy says **enfant** or **profil**; `/admin*` keeps **élève**,
because that audience really is looking at a class of students. The heading at
`unknown` is « Les profils de ce compte » — **never** « Mes élèves », which is
false for the autonomous teenager.

**➡️ The three answers with their exact copy, the derivation table for
`effectiveShape()`, and the reasoning behind each block's position:
[`docs/reference/supabase.md`](./docs/reference/supabase.md).**

### ⚠️ SIGN-UP HYGIENE — AND WHAT IT IS NOT

⚠️ **The honeypot on `/connexion/` is NOISE REDUCTION, NOT SECURITY** (Critical
Feature 56). The anon key ships to every browser by design, so the sign-up
endpoint is reachable with `curl` and never touches the form. **A CAPTCHA is not
a drop-in** — it is a third-party script on a public page, which Critical
Feature 9 forbids; adopting one is a policy decision, not a wiring task.

- ⚠️ **IT FAILS VISIBLY AND CLEARS ITSELF — never a fake success.** The usual
  advice denies the bot its signal and leaves a parent whose password manager
  filled the field waiting for an email that was never sent. Here: show the
  error, empty the field, let the second press through.
- **The real answer is `/admin/comptes/`** — seeing the sign-ups and removing
  one. For twenty families that beats any amount of friction, and it is the only
  half that works against a determined human.
- ⚠️ **`admin_delete_account()` IS NOT A SECOND ROUTE TO `delete_own_account()`**
  (Critical Feature 55). Different name, admin only, reason required, and it
  **refuses `auth.uid()`** — which is what keeps CF51's "the parameter list is
  the guarantee" true for the function that rule is about.
- ⚠️ **THE AUDIT RECORDS THE ACT, NOT THE PERSON.** `account_deletions` holds
  `deleted_at`, `deleted_by`, `reason` and nothing else. An "anonymised"
  reference to somebody who exercised their erasure right is exactly the copy
  CF51 forbids, and a spec asserts the **column list** so a helpful `target_id`
  fails a test rather than quietly changing what erasure means.

**➡️ [`docs/reference/supabase.md`](./docs/reference/supabase.md)** — migration
0009 in full, the two delete functions side by side, the CAPTCHA reasoning, and
the live two-child deletion audit.

#### ⚠️ THE FAMILY SECTION AND THE PICKER ARE TWO RULES, NOT ONE

`FamilySection.astro` on `/compte/`. Coupling these is what made "Ajouter un
élève" unreachable for every account that had never had a second child inserted
by SQL — see Critical Feature 48 and
[`docs/reference/supabase.md`](./docs/reference/supabase.md).

1. **The section renders for every signed-in account.** Adding, renaming and
   removing a student are things a parent does with one child exactly as much as
   with three.
2. **Only the "Qui joue ?" picker is conditional** — hidden at one child or
   fewer, because `resolveChild()` adopts a lone child silently and there is
   genuinely nothing to ask.

- ⚠️ **The roster and the picker are two lists of the same names, deliberately.**
  The picker is tapped by a child on a shared tablet; "Retirer" must not sit
  beside the button they are aiming for.
- ⚠️ **Removal is never offered for the last child.** `resolveChild()` creates
  one from the profile name the instant an account has none, so the control
  would be a lie: the child returns, renamed, with its history gone by cascade.
  The button is **absent**, not disabled, and a sentence says why.
- ⚠️ **Removal is the one control on the site that destroys what a child
  earned** — `child_profiles` is the FK target of progress, games, attendance
  and awards, all `on delete cascade`. Two steps, in place, naming the child and
  what goes with them. That is not the same thing as the picker's no-PIN rule
  (Critical Feature 42), which is about *choosing*, not *erasing*.
- ⚠️ **A removal or a rename must update the device's remembered choice.** Left
  behind, resolution keeps handing progress to a child id RLS now refuses and
  the offline queue never drains.
- ⚠️ **TWO LOADS ARE ROUTINELY IN FLIGHT AND CAN LAND OUT OF ORDER.**
  `resolveChild()` fires `CHILD_EVENT`, whose listener re-enters `load()`, so
  the first paint already has a second read behind it. **Last to finish is not
  most recent** — a generation counter drops the older answer, and a repaint
  never touches a row that is mid-edit. Both were measured failures, not
  precautions: a removal left one name on screen and two rows in the table, and
  a rename input was detached from under the typing.
- ⚠️ **`family.spec.ts` is the UI spec and `child-profiles.spec.ts` is the
  boundary spec.** RLS permitted every one of these writes throughout the whole
  time the form was invisible, so an assertion about *reachability* belongs in
  the first and can never live in the second.

---

## ⚠️ THE CHECKLIST FOR A MIGRATION THAT ADDS A TABLE

**Read when:** writing any migration — especially one that adds a table. Two of these five lines have each been forgotten in a shipped migration.

> Moved verbatim out of CLAUDE.md at the v0.16.0 split. The binding
> rule stayed there; this is the detail behind it.

### ⚠️ THE CHECKLIST FOR A MIGRATION THAT ADDS A TABLE

Five lines, and the last two have each been forgotten. Work down it before a
migration ships:

```sql
revoke all on public.<t> from anon, authenticated;   -- ⚠️ 0. FIRST, see below
create table public.<t> (...);                       -- 1. the table
alter table public.<t> enable row level security;    -- 2. RLS ON
create policy ... on public.<t> ...;                 -- 3. the policies
grant select, insert, update, delete on public.<t> to authenticated;
grant select, insert, update, delete on public.<t> to service_role;  -- ⚠️ 4
```

⚠️ **EVERY NEW TABLE MUST GRANT `service_role` DML EXPLICITLY.** Default
privileges do **not** hand it over; migration 0002 exists solely to repair that
across every existing table, and **0003 reproduced the bug anyway**.

⚠️ **RLS BEING CORRECT DOES NOT MEAN THE TABLE IS REACHABLE.** `GRANT` decides
whether a role may touch the table at all; RLS decides which rows. They fail
independently. **The tell is a `42501` from a caller that bypasses RLS entirely**
— `service_role` never hits a policy, so a permission error from it is *always* a
missing grant and never a policy bug.

⚠️⚠️ **STEP 0 IS NOT BELT-AND-BRACES: A `grant` IS NOT THE ONLY WAY A PRIVILEGE
ARRIVES.** A Supabase project ships `alter default privileges … grant all on
tables to anon, authenticated`, so **every `create table` hands `anon` the full
set before any migration says a word**. Seven tables shipped that way. Migration
0008 repaired it; `authenticated` **still inherits TRUNCATE**, which is why the
revoke line is load-bearing for new tables.

⚠️ **Audit by exercising the table with a real trusted client after pushing**,
not by re-reading the migration — reading the file is what produced the bug both
times. ⚠️ **And do not audit the default-privilege half by reading
`pg_default_acl`**; create a throwaway table and read its grants.

⚠️ **`anon` gets nothing** — deliberate: a guest writes to their own device only.
The one exception is `select on public.sessions`, which `fetch-agenda.mjs`
needs; removing it empties `/agenda/` on every future build.

Migrations are numbered and **never edited after merge** — a fix is the next
number. Also binding:

- **Slugs are free text, deliberately not foreign keys.** Content lives in git.
- **`is_staff()` must be `SECURITY DEFINER` with a pinned `search_path`**, or a
  policy on `profiles` re-enters itself: *"infinite recursion detected in policy"*.
- **Ordering matters**: tables → functions → policies.
- **`role` is never client-updatable, and RLS alone does not achieve that** — the
  mechanism is **column-level privileges**. Promotion is SQL only (`docs/ADMIN.md`).
- ⚠️ **Dropping a column drops its primary key and its indexes, silently**, and a
  policy naming the column blocks the drop entirely (`2BP01`) — so policies come
  off **before** the column and are recreated after.
- **Deletion cascades from `auth.users`** — delete the *auth user*, never just the
  profile, or the erasure right is not honoured.
- **`handle_new_user()` clamps the locale** (a Google claim arrives as `en-GB`).

**➡️ The live catalog audit, the seven tables, and why the ledger is not evidence:
[`docs/reference/supabase.md`](./docs/reference/supabase.md).**

---

## ⚠️ THE ACCOUNT SURFACES — `/bienvenue/`, `/compte/`, `/connexion/`

**Read when:** touching `/bienvenue/`, `/compte/`, `/connexion/`, the family section, the child picker or the sign-up form.

> Moved verbatim out of CLAUDE.md at the v0.16.0 split. The binding
> rule stayed there; this is the detail behind it.

### ⚠️ THE ACCOUNT SURFACES — `/bienvenue/`, `/compte/`, `/connexion/`

The rules. **Everything below has a full counterpart in
[`docs/reference/supabase.md`](./docs/reference/supabase.md)** — read it before
touching any of these three pages.

**First-run onboarding (`/bienvenue/`)**

- ⚠️ **"ONCE" IS RECORDED ON THE ACCOUNT** (`profiles.onboarded_at`), **not on
  the device** (Critical Feature 52) — in `localStorage` it would mean once per
  browser, and the family tablet would re-ask a parent to name an already-named
  child. Set by **both** outcomes, and it deliberately does not record which.
- ⚠️ **GUIDANCE, NOT A GATE.** Everything on it is also on `/compte/`, and a
  skipped onboarding must leave a fully working account.
- ⚠️ **THE PLACEHOLDER IS NEVER PRE-FILLED** (Critical Feature 53). Detection is
  an **exact match against the email local part**, never a guess about what names
  look like — the guess is the version that insults someone called `Alex99`.
- ⚠️ **THE EXTRA NAME FIELDS ARE SERVER-RENDERED AND HIDDEN**, not built by
  script: Astro stamps its scoping attribute at build time.
- ⚠️ **`onboarded_at` AND `account_shape` ARE ADDITIONS TO 0001's COLUMN GRANT
  LIST**, which is what stops a client writing `role`. Never "tidy" them into
  `grant update on public.profiles`.
- ⚠️ **The callback defaults to `/compte/`.** A profile that could not be read
  must not land on a one-time prompt.
- ⚠️⚠️ **AN EXPLICIT SELECT IS A LIABILITY, AND `PROFILE_COLUMNS` IS WHY.**
  `getProfile()` naming a column production lacks gets a `42703`, which becomes
  `null`, which is indistinguishable from "not signed in" — **one unapplied
  migration silently sends every first sign-in past the welcome screen.** The
  ladder in `supabase.ts` degrades instead of failing. ⚠️ **Anything added to
  that select gets a new rung in the same commit.**

**The question, and the vocabulary it chooses (v0.14.0)**

- ⚠️ **"LES DEUX" IS THE TYPICAL CASE** (Critical Feature 57) — a parent who
  plays alongside their children gets their own profile and their own points.
- ⚠️ **THE ANSWER IS NOT THE TRUTH** (Critical Feature 58). `effectiveShape()`
  in `src/lib/account-shape.ts` is the only place they meet, and **the roster
  wins wherever it can speak**.
- ⚠️ **SKIPPING RECORDS NO SHAPE.** Writing a default would manufacture a claim
  the reader never made; `null` falls back to the neutral, structure-naming copy
  Critical Feature 54 exists for.
- ⚠️ **« C'est moi » ON THE ROSTER IS THE ONLY WAY BACK**, because `/bienvenue/`
  is shown once per account.

**`/compte/` — three blocks (Critical Feature 59)**

Profiles first and open, **Réglages du compte** collapsed, **Options avancées**
(deletion only) collapsed at the bottom.

- ⚠️ **NATIVE `<details>`, NOT A SCRIPTED ACCORDION.** Specs open it by clicking
  the summary, never by setting `open` — "the control is reachable" is a bug this
  site has already shipped (Critical Feature 48).
- ⚠️ **SIGNING OUT AND THE STAFF LINK STAY OUTSIDE BOTH.**
- ⚠️ **THE SETTINGS BLOCK OPENS ITSELF WHEN THE NAME IS STILL THE EMAIL
  FRAGMENT** — the skipped-onboarding remedy, and for nobody else.
- ⚠️ **THE CARDS' NUMBERS ARE DERIVED BY `computeLedger()`** (Critical Features
  47 and 61) in three queries for the whole account, and a card whose rows have
  not arrived **never prints a zero**.
- ⚠️ **`FamilySection.astro` MUST NOT IMPORT `@lib/admin`.**
- ⚠️ **"élève" IS STAFF VOCABULARY** (Critical Feature 60). Parent-facing copy
  says **enfant** or **profil**; `/admin*` keeps **élève**.

**The family section and the picker are TWO rules, not one**

1. **The section renders for every signed-in account** — coupling these is what
   made "Ajouter un élève" unreachable for every normal account for two releases.
2. **Only the "Qui joue ?" picker is conditional**, hidden at one child or fewer.

- ⚠️ **Removal is never offered for the last child**, and the button is **absent**
  rather than disabled.
- ⚠️ **A removal or a rename must update the device's remembered choice**, or
  resolution keeps handing progress to a child id RLS now refuses.
- ⚠️ **TWO LOADS ARE ROUTINELY IN FLIGHT AND CAN LAND OUT OF ORDER** — a
  generation counter drops the older answer, and a repaint never touches a row
  that is mid-edit. Both were measured failures. **Any surface that loads twice
  copies the counter** (the admin register did not, and lost a prof's taps).
- ⚠️ **`family.spec.ts` is the UI spec and `child-profiles.spec.ts` is the
  boundary spec.** An assertion about *reachability* can only live in the first.

**Sign-up hygiene — and what it is not**

- ⚠️ **The honeypot is NOISE REDUCTION, NOT SECURITY** (Critical Feature 56). The
  anon key ships to every browser, so the endpoint is reachable with `curl`.
  **A CAPTCHA is not a drop-in** — it is a third-party script on a public page,
  which Critical Feature 9 forbids.
- ⚠️ **IT FAILS VISIBLY AND CLEARS ITSELF — never a fake success.**
- ⚠️ **`admin_delete_account()` IS NOT A SECOND ROUTE TO `delete_own_account()`**
  (Critical Feature 55): different name, admin only, reason required, and it
  **refuses `auth.uid()`**.
- ⚠️ **THE AUDIT RECORDS THE ACT, NOT THE PERSON.** A spec asserts the column
  list, so a helpful `target_id` fails a test rather than quietly changing what
  erasure means.

---

## v2 — the locked decisions, in full

**Read when:** any auth, sync or child-profile work. Moved out of CLAUDE.md at
v0.17.1; the locked decisions themselves and the guest zero-request rule stay
there.

⚠️ **The block below is a VERBATIM move** — `check-split.mjs` compares normalised
lines, so nothing inside it may be reworded, including its relative links. Paths
like `./docs/reference/…` are written from the repository root (CLAUDE.md's
position), and a `➡️` pointer back to this same file is the move showing its
seam, not a mistake.

### v2 — the locked decisions

**Still static** (no adapter, no SSR, non-negotiable). Supabase is **client-side
only**; **all** security is RLS. **Guests are first-class forever** — accounts add
sync and teacher oversight, and **gate nothing**. Content **stays in git**. Auth is
magic-link + Google, **no passwords**; **SMS is rejected**, do not reintroduce it.

- ⚠️ **The guest zero-request rule wins every conflict.** A visitor reading a
  lesson causes **zero** requests to any Supabase origin and does not download the
  client at all. `supabase.ts` is the only file importing it, every caller uses
  `await import()`, and **`auth-flag.ts`, `progress-sync.ts` and `child.ts` must
  never statically import it** — one static import puts 207 KB into every page
  with a board. Asserted against the network log on six content routes.
- **The magic-link flow is IMPLICIT**, deliberately: PKCE keeps a verifier in the
  browser that *requested* the link, and email is routinely opened elsewhere.
- ⚠️ **`progress.ts` is still the single reader** and its public API did not
  change shape. Signed out is `localStorage` only; signed in, **reads never touch
  the network** and writes go local first, then queue.
- ⚠️ **Canonicalise timestamps through `Date.parse` → `toISOString` before
  comparing.** Postgres returns `+00:00` and JS writes `Z`; `+` sorts before `.`,
  so a lexicographic compare is *wrong*, not merely untidy.
- ⚠️ **The learner is a child profile, never the account** (Critical Feature 40).
  An autonomous teenager is an account holding exactly **one** child — one code
  path, not two. **Graduation is one FK update** (41); if it ever requires copying
  rows between tables, the shape is wrong. **"Qui joue ?" is a choice, not a
  password** (42) — the account is the security boundary.

---

## Superseded: the 2026-08-15 reading of production's schema (through 0009)

**Read when:** you need the technique rather than the number. ⚠️ **The status
claim here is SUPERSEDED** — production was verified through 0012 on 2026-08-18.
What survives is *how* it was asked: the error code PostgREST returns tells a
missing table from a forbidden one. Moved out of CLAUDE.md at v0.17.1, where two
contradictory schema claims were standing three lines apart.

⚠️ **The block below is a VERBATIM move** — `check-split.mjs` compares normalised
lines, so nothing inside it may be reworded, including its relative links. Paths
like `./docs/reference/…` are written from the repository root (CLAUDE.md's
position), and a `➡️` pointer back to this same file is the move showing its
seam, not a mistake.

⚠️ **PRODUCTION'S SCHEMA IS CURRENT THROUGH 0009**, contrary to what this file
said for two releases. Verified 2026-08-15 against the catalog, by the error code
PostgREST returns: `account_deletions` answers **`42501`** (permission denied —
the table exists) where a missing table answers **`PGRST205`**. `sessions` also
answers `anon` `select`, which is 0008. **Never read
`supabase_migrations.schema_migrations` for this** — it lists 0001–0002 only and
is wrong in the dangerous direction.

---

## Session booking — capacity as a property of Postgres (0013)

**Read when:** touching `bookings`, `create_booking()`, the agenda's booking
controls, or the attendee list on `/admin/seances`.

### The live RLS and grant audit, 2026-08-20

⚠️ **Audited by exercising the tables with real clients after pushing**, never
by re-reading the migration — reading the file is what produced the grant bug
in 0003 after 0002 existed solely to repair it. Twenty-eight assertions against
the TEST project, all passing:

| Claim | Result |
|---|---|
| anon reads `bookings` | `42501` — a GRANT refusal, not an empty list |
| anon calls `session_availability()` | `42501` |
| a parent books their own child | `ok` |
| a parent books another family's child | `forbidden` |
| a parent INSERTs into `bookings` directly | refused (`42501`) |
| the same child booked twice | `already` |
| capacity 2 + margin 1 | third booking `ok`, fourth `full` |
| a parent cancels their own booking | `ok`, and the place is re-bookable |
| a parent cancels another family's booking | `forbidden` |
| a member cancels inside 2 hours | `too_late` |
| a prof cancels inside 2 hours | `ok` |
| a prof reads every booking for a session | 4 of 4 |
| a parent reads the same session | 2 of 4 — their own children only |
| `service_role` INSERT / UPDATE / DELETE | all `ok` |

⚠️ **THE TWO FAILURES THE AUDIT FOUND WERE IN THE AUDIT, AND THAT IS WORTH
RECORDING.** Both prof assertions failed at first because the harness set
`profiles.role` with a direct `UPDATE` as `service_role`. **A guard trigger
refuses a role write even for `service_role`**, because `auth.uid()` is null;
the sanctioned path is `admin_set_role(target_id, new_role)`, which
`tests/e2e/helpers/supabase-admin.ts` already uses. The role column being
genuinely un-writable is the *feature* — the audit rediscovered it the
expensive way.

### The concurrency measurement

Six bookings fired at one session with **three** places, nothing awaited
between them: **exactly three `ok` and three `full`**, and the row count asked
of the database afterwards is 3. Repeated in `booking.spec.ts`.

⚠️ **NO CLIENT CAN FORCE TWO TRANSACTIONS TO INTERLEAVE**, so the test does not
claim to. What it asserts is the invariant that survives any interleaving: the
database ends holding exactly the number of places that exist. Without
`select … for update` the count-then-insert window is wide open across six
overlapping requests, and the assertion fails.

⚠️ **THE LOCK IS TAKEN BEFORE THE COUNT AND ON THE SESSION ROW.** Counting
first and locking after would let two transactions both read 13 of 14 and both
insert. And the lock is **not a write** — it fires none of 0011's triggers,
which is the whole reason capacity is counted rather than cached.

### The staleness answer, stated

`/agenda/` is baked, so "places restantes" is live data on a static page. The
answer has two halves:

1. **The baked page never claims a remaining count.** `capacity` and
   `overbook_margin` are baked and fingerprinted — they are session properties
   a prof edits and a reader sees. The **booking count is not baked at all**.
   ⚠️ Baking it would put a number in a static file that every booking
   invalidates, and since a booking deliberately fires no rebuild, the deployed
   agenda would be permanently stale — which is precisely how a staleness
   warning stops being read. A signed-in member reads the live number from
   `session_availability()`; a signed-out one sees the capacity and an
   invitation to sign in, and makes zero requests.
2. **The function is the truth and its refusal is readable.** A stale page can
   still offer a button for a session that filled a moment ago. Pressing it
   returns `full`, the surface renders *« Cette séance est complète »*, and it
   then **re-reads from the database rather than guessing** — a refusal means
   the page was out of date, so the repair is to refresh, not to decrement a
   number the server never agreed to.

⚠️ **AN UNKNOWN CODE RENDERS THE GENERIC REFUSAL, NEVER SILENCE.** If the
database grows a code a deployed build predates, the reader is told the booking
did not go through — recoverable — rather than watching a button do nothing.

### Why a code and not a French sentence

The brief asked for the rejection to be readable in French. It is — and it is
also readable in English, which a Postgres-supplied string could not be. The
member surface is FR/EN (only `/admin*` is French-only, CF43), so
`create_booking()` returns `full` / `already` / `past` / `not_published` /
`forbidden` and `src/i18n/ui.ts` owns both wordings under `booking.code.*`.

### What is NOT built, deliberately

- **No waiting list.** Full means the button is disabled and says «Complet».
- **No per-session detail route.** The controls live on the agenda card; a
  session has no page of its own yet, and inventing one for a button would add
  a route with nothing else on it.
- **No prof-side booking creation.** A prof can cancel and can mark attendance
  for anyone; adding a walk-in is done by marking the register, which is the
  record of who came rather than of who said they would.

---

## The admin surfaces — every rule, in full

**Read when:** touching any `/admin*` page.

⚠️ **Moved verbatim out of CLAUDE.md at the v0.18.0 split.**
`scripts/check-split.mjs` compares normalised lines, so nothing inside the
block below may be reworded. Relative links like `./docs/reference/…` are
written from the repository root — CLAUDE.md's position, not this file's.

### The admin surfaces (v2-S4 part 2) — BUILT, and behind the flag

`/admin/`, `/admin/eleves/`, `/admin/eleve/?id=…`, `/admin/seances/`,
`/admin/comptes/`. Reached from `/compte/`, which is the only entry point.

The rules that bind work elsewhere — the rest is reference:

- ⚠️ **FRENCH ONLY** (Critical Feature 43). No `t()`, no `/en/admin/`, no i18n
  scaffolding. **A future session must not "fix" this; the missing English is
  the decision.**
- ⚠️ **`singleLocale` on BaseLayout suppresses the hreflang alternates AND the
  language switcher**, and both halves are needed. It is **not** an escape hatch
  for public pages.
- ⚠️ **RLS is the security; the role check is UX** (Critical Feature 44), and the
  gate **fails closed**. ⚠️ **An assertion about who may see what belongs in
  `role-separation.spec.ts`, never in `admin.spec.ts`.**
- ⚠️ **The class list is CHILDREN, not accounts**, and the child id is a **query
  parameter, not a route segment** — a static build would otherwise have to
  publish the class list in `dist/`.
- ⚠️ **Teacher awards are ROWS mirrored into the local store, never a balance**,
  pulled on sign-in and **never pushed**.
- ⚠️ **`computeLedger()` is the ONE summation** (Critical Feature 47), and
  `ScoreResolver`'s inline copy is pinned equal to it by a spec.
- ⚠️ **Admin button colours live in `admin.css`, not a scoped `<style>`** — the
  session cards are built with `innerHTML` at runtime.
- ⚠️ **`src/lib/admin.ts` may be imported ONLY from `/admin*`.** It imports
  `@lib/supabase` statically, which would break the guest zero-request rule
  anywhere else. A spec greps the built public pages for an admin chunk.
- ⚠️ **`role-separation.spec.ts` runs ONE AT A TIME.** Its tests share a student,
  a session and awards.

**⚠️⚠️ THE REGISTER'S COUNT AND THE READ THAT WIPED IT (v0.30.0)**

The generation counter borrowed from `FamilySection.astro` was applied to
`loadRegister()` and **was not enough**, because it answers the wrong question:
it decides which of two LOADS is authoritative, and says nothing about the prof.

The sequence that broke it has nothing unusual in it. The page boots, fills the
session picker, and the prof — who is standing in front of the class — picks a
session and starts marking the moment names appear. The boot handler's own
`loadRegister()` is still in flight; it carries the register as it was **before
the first tap**; it lands two hundred milliseconds into the pass; it is the
NEWEST load, so the counter waves it through; and `renderMarkList()` starts by
clearing `marks` and every `aria-pressed`.

- **Measured at the v0.30.0 gate**: twenty taps, **all twenty rows durable in
  Postgres**, and the summary reading `16 sur 26 marqués` with the **first four**
  rows blank. Three retries gave 16, 19 and 17 — the number depends on where in
  the pass the stale answer lands, which is why it read as flake.
- ⚠️ **THE DATA WAS NEVER WRONG. THE PROF'S COUNT WAS** — and the count is the
  whole point of the summary: it is what stops them losing their place in a room
  of twenty children. Critical Feature 45 is measured in taps; this is the same
  claim seen from the prof's side.
- **The remedy is a MERGE, not a better ordering.** Every tap is stamped with a
  counter; a landing load re-applies any mark made after the read was issued,
  scoped to the session it was made against. A load can no longer discard
  something it could not have known about.
- A failed mark keeps its note across a repaint for the same reason — otherwise
  a row that did not save quietly repaints as one that did.

⚠️ **THE GENERAL RULE, NOW IN CLAUDE.md:** a generation counter orders loads
against each other, never against the reader.

**Not built, deliberately:** creating a student from the admin UI.

**➡️ What each surface does, the measured 59 ms register, the sign-up hygiene
and the two delete functions:
[`docs/reference/supabase.md`](./docs/reference/supabase.md).**


---

## The baked public agenda — every rule that binds it

**Read when:** touching `/agenda/`, `scripts/fetch-agenda.mjs`, `sessionFingerprint()`, the rebuild trigger or a recurring session.

⚠️ **Moved verbatim out of CLAUDE.md at the v0.18.0 split.**
`scripts/check-split.mjs` compares normalised lines, so nothing inside the
block below may be reworded. Relative links like `./docs/reference/…` are
written from the repository root — CLAUDE.md's position, not this file's.

### ⚠️ THE PUBLIC AGENDA IS BAKED AT BUILD TIME — AND THAT IS FORCED

`/agenda/` reads the `sessions` table at BUILD time via
`scripts/fetch-agenda.mjs` → `src/data/agenda.json` → `src/lib/agenda.ts`. **The
git collection is retired and must not come back.** A runtime read is not
available to this site: static output with no adapter, Critical Feature 9 (no
third-party request from a public page) and Critical Feature 18 (accounts OFF
ships no Supabase ref at all) each rule it out on their own.

- ⚠️ **THE FAILURE MODE IS STALENESS, AND IT IS MADE LOUD RATHER THAN SOLVED.**
  `/admin/seances` compares what the deployed build baked against the live table
  by fingerprint. ⚠️ **Anything added to the public agenda card must be added to
  `sessionFingerprint()` in the same commit**, or a prof edits that field,
  publishes, and is told the site is up to date.
- ⚠️⚠️ **THERE ARE TWO DEPLOY PATHS AND THEY OVERWRITE EACH OTHER**, last writer
  wins — a Cloudflare Workers Build from a push to `main`, and `npx wrangler
  deploy` uploading a local `dist/`. They bake **different agendas**.
  ⚠️ **`Source: Unknown (deployment)` does NOT tell them apart.**
- ⚠️⚠️ **A CREDENTIALED BUILD EMPTIES THE PUBLIC AGENDA WHENEVER PRODUCTION IS
  BEHIND ON MIGRATIONS.** The order is **migrations FIRST, credentials SECOND, a
  build THIRD**, and the third step is the one that looks optional and is not.
- ⚠️ **`npm run smoke:prod` asserts a session is listed; an empty agenda is a
  FAILURE**, not a scheduling fact.
- ⚠️ **`src/data/agenda.json` is GENERATED and gitignored**; the committed source
  is `agenda.fallback.json`. **No credentials is a dev build; broken credentials
  is a fatal build.**
- ⚠️ **`site.timezone` is an IANA name, never `+01:00`** — Morocco drops to UTC+0
  for Ramadan and back, and the build fails if the snapshot disagrees.
- ⚠️ **A cancelled session stays PUBLICLY visible with its state** (Critical
  Feature 50). **A draft never leaks.** **The seed must not delete migrated rows.**
- ⚠️⚠️ **SINCE 0011 A SESSION CHANGE ASKS CLOUDFLARE TO REBUILD** — a
  statement-level trigger poking a deploy hook whose URL lives in **Supabase
  Vault**, never in this repository (Critical Features 67, 68, 70). The
  staleness banner is still the backstop; the trigger just makes the window
  short. ⚠️ **The Database Webhooks UI CANNOT be used on this project** and the
  hour spent proving it is recorded rather than repeatable — see the reference.
- ⚠️ **A recurring set is thirteen ORDINARY ROWS, one statement, one rebuild**
  (67, 69). `src/lib/recurrence.ts` expands once and the cap **refuses rather
  than truncating**. ⚠️ **The step is in local calendar days, not
  milliseconds** — same reason `site.timezone` is an IANA name.

**➡️ The fourteen-hour blank agenda, why the card's text cannot tell the two
deploy paths apart, the recurring-session decision and the series label:
[`docs/reference/supabase.md`](./docs/reference/supabase.md). The rebuild
trigger, the vault secret, the webhook-UI dead end, the measured firing counts
and the suppression seam:
[`docs/reference/deployment.md`](./docs/reference/deployment.md).**


---

## Session booking (0013) — every rule that binds it

**Read when:** touching `bookings`, `create_booking()`, `cancel_booking()`, `session_availability()`, the admin session form or the agenda booking UI.

⚠️ **Moved verbatim out of CLAUDE.md at the v0.18.0 split.**
`scripts/check-split.mjs` compares normalised lines, so nothing inside the
block below may be reworded. Relative links like `./docs/reference/…` are
written from the repository root — CLAUDE.md's position, not this file's.

### ⚠️ SESSION BOOKING — CAPACITY IS A PROPERTY OF POSTGRES (0013)

A member reserves a place for a child in a published session. One row per
`(session, child)`; a parent with two attending children makes two bookings,
and a parent who plays books their own profile the same way (CF57).

The rules that bind work elsewhere — the rest is reference:

- ⚠️ **CAPACITY IS ENFORCED IN THE DATABASE** (CF71). No insert policy for a
  parent; `create_booking()` takes `select … for update` on the session row
  **before** counting, so two parents cannot both take the last place. ⚠️ **It
  is measured, not assumed** — six concurrent bookings for three places, and
  the row count is asked of the database afterwards.
- ⚠️⚠️ **A BOOKING WRITES NOTHING TO `sessions`** (CF72). This is the one that
  will be broken by a well-meaning optimisation.
- ⚠️ **THE MARGIN IS DELIBERATE** (CF73) and the admin form says so on screen,
  not only in the migration.
- ⚠️ **CANCELLATION IS FREED BY A PARTIAL UNIQUE INDEX** —
  `unique (session_id, child_id) where status <> 'cancelled'`. A plain unique
  constraint would let a child cancel once and never re-book.
- ⚠️ **THE 2-HOUR CUTOFF LIVES IN `cancel_booking()`**, and `cancellable()` only
  greys the button. Staff are exempt: "the prof handles it" means they can.
  The boundary is closed against the member, so button and rule cannot disagree.
- ⚠️ **A CANCELLED SESSION CANCELS ITS BOOKINGS** with `cancel_reason =
  'session_cancelled'` (CF46's other half), via a row trigger that **swallows
  every failure** — it may never block a prof from cancelling (CF70).
- ⚠️ **`session_availability()` EXISTS BECAUSE A PARENT CANNOT COUNT.**
  `bookings_select_own` shows them their own rows, so `count(*)` would return
  their own bookings. It returns numbers only, never a name, and is **not
  granted to `anon`** — which is what stops a page calling it on load and
  breaking the guest zero-request rule.
- ⚠️ **`SESSION_COLUMNS` GAINED A RUNG AND SO DID `fetch-agenda.mjs`.** That
  second ladder is the higher-stakes one: an explicit select naming `capacity`
  against a pre-0013 production database would **fail the whole build**, and
  the agenda incident is what that costs.
- ⚠️ **THE SESSION FORM IS ONE FORM WITH TWO MODES, NEVER TWO FORMS.** A second
  form is a second place for the field list to be wrong — capacity reached the
  create form alone once, and a prof could not change it afterwards. Edit mode
  **short-circuits the repeat preview** (a series is a label, so editing a
  member edits that member only), and `datetime-local` is refilled from **local
  wall-clock parts**, never the stored ISO instant, which lands silently empty.
- ⚠️ **THE CARD PRINTS `booked / (capacity + margin)`** — the number that
  actually refuses. Printing the capacity alone makes the margin invisible
  again. An absent count prints "—", never 0 (Critical Feature 30's rule).


---

## Self-deletion — the no-argument rule and the disabled-build stub

**Read when:** touching `delete_own_account()`, `/compte/`, or anything exported from `supabase.ts`.

⚠️ **Moved verbatim out of CLAUDE.md at the v0.18.0 split.**
`scripts/check-split.mjs` compares normalised lines, so nothing inside the
block below may be reworded. Relative links like `./docs/reference/…` are
written from the repository root — CLAUDE.md's position, not this file's.

### ⚠️ AN ACCOUNT DELETES ITSELF, AND THE FUNCTION TAKES NO TARGET

`delete_own_account()` (migration 0007), reached from `/compte/`. Two rules here bind work that has nothing to do with deletion, so they stay:

- ⚠️ **NO ARGUMENT, AND IT MUST NEVER GAIN ONE.** The id can only come from
  `auth.uid()`. A `delete_account(target uuid)` with an ownership check inside
  is one refactor away from deleting anybody — **the parameter list is the
  guarantee, not the body.** `authenticated` only; not `service_role`.
- ⚠️ **Anything exported from `supabase.ts` and imported by a page script must
  also be exported by `supabase.disabled.ts`**, or the accounts-OFF build fails
  outright — the alias replaces the module for scripts that are still *built*
  behind unemitted routes. The stub returns `{ ok: false }`: a stubbed success
  would tell a reader their data was erased.

**➡️ The typed-word confirmation, what the confirmation names, why nothing is
retained and why local state is cleared only after the server confirms:
[`docs/reference/supabase.md`](./docs/reference/supabase.md).**


---

## The checklist for a migration that adds a table

**Read when:** writing ANY migration that creates a table. ⚠️ This is the checklist itself, not background — work down it.

⚠️ **Moved verbatim out of CLAUDE.md at the v0.18.0 split.**
`scripts/check-split.mjs` compares normalised lines, so nothing inside the
block below may be reworded. Relative links like `./docs/reference/…` are
written from the repository root — CLAUDE.md's position, not this file's.

### ⚠️ THE CHECKLIST FOR A MIGRATION THAT ADDS A TABLE

Five lines, and the last two have each been forgotten:

```sql
revoke all on public.<t> from anon, authenticated;   -- ⚠️ 0. FIRST, see below
create table public.<t> (...);                       -- 1. the table
alter table public.<t> enable row level security;    -- 2. RLS ON
create policy ... on public.<t> ...;                 -- 3. the policies
grant select, insert, update, delete on public.<t> to authenticated;
grant select, insert, update, delete on public.<t> to service_role;  -- ⚠️ 4
```

⚠️ **EVERY NEW TABLE MUST GRANT `service_role` DML EXPLICITLY.** Migration 0002
exists solely to repair that across every existing table, and **0003 reproduced
the bug anyway**.

⚠️ **RLS BEING CORRECT DOES NOT MEAN THE TABLE IS REACHABLE.** `GRANT` decides
whether a role may touch the table at all; RLS decides which rows. **The tell is
a `42501` from a caller that bypasses RLS entirely** — always a missing grant,
never a policy bug.

⚠️⚠️ **STEP 0 IS NOT BELT-AND-BRACES:** a Supabase project ships
`alter default privileges … grant all on tables to anon, authenticated`, so
**every `create table` hands `anon` the full set before any migration says a
word**. Seven tables shipped that way.

⚠️ **Audit by exercising the table with a real trusted client after pushing**,
not by re-reading the migration — reading the file is what produced the bug both
times.

Also binding: migrations are **never edited after merge**; **slugs are free text,
not foreign keys**; **`is_staff()` must be `SECURITY DEFINER` with a pinned
`search_path`**; ordering is **tables → functions → policies**; **`role` is never
client-updatable** (column-level privileges, not RLS); **dropping a column drops
its PK and indexes silently**; **deletion cascades from `auth.users`**.

**➡️ The reasoning behind each line, the live catalog audit and the seven
tables: [`docs/reference/supabase.md`](./docs/reference/supabase.md).**


---

## The test-environment interlock, and both `.env.test` traps

**Read when:** touching `tests/e2e/env.ts`, the Playwright config, or any test credential.

⚠️ **Moved verbatim out of CLAUDE.md at the v0.18.0 split.**
`scripts/check-split.mjs` compares normalised lines, so nothing inside the
block below may be reworded. Relative links like `./docs/reference/…` are
written from the repository root — CLAUDE.md's position, not this file's.

### ⚠️ The test-environment interlock

`assertNotProduction()` runs at **Playwright config load** and aborts the whole
run. The suite creates users and **purges by pattern**; pointed at production it
would delete real accounts. It **fails closed**.

⚠️ **Never widen `tests/e2e/env.ts` to fall back to `.env` or `.env.local`.** That
single edit is what would let production credentials into a suite that deletes by
pattern.

⚠️ **`.env.test` comes from `.env.test.example`, never from `.env.example`** — the
wrong template has cost `SUPABASE_PRODUCTION_REF` twice. And ⚠️ **the production
ref begins with `vtest`** (`vtestpaufxmrvdhgrrsy`) — it reads like the test
project and is the **live database**. Read the ref, never the vibe of the ref.

**➡️ [`docs/reference/supabase.md`](./docs/reference/supabase.md)** — the schema
decisions and their reasoning, the offline queue, the anti-cheat position and what
a real fix would need, the parent/child model in full, the RLS/GRANT audit, the
env-var table and both `.env.test` traps. **Read it before any migration or auth
work.**


---

## Manual testing with accounts ON — why never a hand-typed env line

**Read when:** testing anything behind `PUBLIC_AUTH_ENABLED` on this machine.

⚠️ **Moved verbatim out of CLAUDE.md at the v0.18.0 split.**
`scripts/check-split.mjs` compares normalised lines, so nothing inside the
block below may be reworded. Relative links like `./docs/reference/…` are
written from the repository root — CLAUDE.md's position, not this file's.

#### Accounts ON — `npm run demo:accounts`, and never a hand-typed env line

```sh
npm run demo:accounts     # + `-- --host` for a real phone
```

⚠️ **`.env.local` HOLDS THE PRODUCTION PROJECT**, because that is what a deploy
build needs. So the dangerous mistake is not a build that fails — it is one that
**succeeds** while wired to the live database, where signing in on localhost
creates a real account and nothing announces it. `demo:accounts` reads the test
credentials through the same interlock as the e2e suite and **fails closed**;
never reconstruct it as `PUBLIC_SUPABASE_URL=… npm run demo`.

⚠️ **Never put `PUBLIC_AUTH_ENABLED` in `.env.local`.** The default build on this
machine must stay the shape production ships.

**➡️ [`docs/LOCAL-ACCOUNTS.md`](./docs/LOCAL-ACCOUNTS.md)** — seeding, the
no-email magic link, becoming a prof, and the walkthrough of the picker,
`/compte/` and the admin surfaces. **Read it before testing anything behind the
flag** — and its §7, which is what is *not* built.


---

## The account surfaces — `/bienvenue/`, `/compte/`, `/connexion/`

**Read when:** touching any of those three pages, `getProfile()`, `PROFILE_COLUMNS`, `effectiveShape()` or `FamilySection.astro`.

⚠️ **Moved verbatim out of CLAUDE.md at the v0.18.0 split.**
`scripts/check-split.mjs` compares normalised lines, so nothing inside the
block below may be reworded. Relative links like `./docs/reference/…` are
written from the repository root — CLAUDE.md's position, not this file's.

### ⚠️ THE ACCOUNT SURFACES — `/bienvenue/`, `/compte/`, `/connexion/`

The rules that bind work elsewhere. **Everything below has a full counterpart in
[`docs/reference/supabase.md`](./docs/reference/supabase.md)** — read it before
touching any of these three pages.

- ⚠️ **"ONCE" IS RECORDED ON THE ACCOUNT** (`profiles.onboarded_at`), **not on
  the device** (Critical Feature 52). Set by **both** outcomes.
- ⚠️ **GUIDANCE, NOT A GATE** — a skipped onboarding must leave a fully working
  account, and **THE PLACEHOLDER IS NEVER PRE-FILLED** (Critical Feature 53):
  detection is an **exact match against the email local part**, never a guess.
- ⚠️ **THE EXTRA NAME FIELDS ARE SERVER-RENDERED AND HIDDEN**, not built by
  script — Astro stamps its scoping attribute at build time.
- ⚠️⚠️ **AN EXPLICIT SELECT IS A LIABILITY, AND `PROFILE_COLUMNS` IS WHY.**
  `getProfile()` naming a column production lacks gets a `42703`, which becomes
  `null`, which is indistinguishable from "not signed in" — **one unapplied
  migration silently sends every first sign-in past the welcome screen.**
  ⚠️ **Anything added to that select gets a new rung in the same commit.**
  ⚠️ **`SESSION_COLUMNS` (`src/lib/admin.ts`) IS THE SECOND LADDER**, since
  0012: without it one unapplied migration EMPTIES `/admin/seances` rather than
  degrading it. ⚠️ **Reads degrade; WRITES fail loudly** — `createSessions()`
  omits `series_id` when there is none rather than sending null.
- ⚠️ **"LES DEUX" IS THE TYPICAL CASE** (Critical Feature 57), **THE ANSWER IS
  NOT THE TRUTH** (58) — `effectiveShape()` is the only place the stored answer
  and the roster meet, and **the roster wins wherever it can speak** — and
  **SKIPPING RECORDS NO SHAPE**.
- ⚠️ **`/compte/` IS THREE BLOCKS** (Critical Feature 59), built on **NATIVE
  `<details>`, NOT A SCRIPTED ACCORDION**; signing out and the staff link stay
  outside both; the settings block **opens itself when the name is still the
  email fragment**.
- ⚠️ **THE CARDS' NUMBERS ARE DERIVED BY `computeLedger()`** (47, 61) and a card
  whose rows have not arrived **never prints a zero**.
- ⚠️ **`FamilySection.astro` MUST NOT IMPORT `@lib/admin`**, and **"élève" IS
  STAFF VOCABULARY** (Critical Feature 60).
- ⚠️ **THE FAMILY SECTION AND THE PICKER ARE TWO RULES, NOT ONE** — the section
  renders for every signed-in account, only the picker is conditional. Coupling
  them made "Ajouter un élève" unreachable for two releases.
- ⚠️ **TWO LOADS ARE ROUTINELY IN FLIGHT AND CAN LAND OUT OF ORDER** — a
  generation counter drops the older answer. **Any surface that loads twice
  copies the counter** (the admin register did not, and lost a prof's taps).
- ⚠️ **The honeypot is NOISE REDUCTION, NOT SECURITY** (56); it **FAILS VISIBLY
  AND CLEARS ITSELF**; **a CAPTCHA is not a drop-in** (Critical Feature 9).
- ⚠️ **`admin_delete_account()` IS NOT A SECOND ROUTE TO `delete_own_account()`**
  (55), and **THE AUDIT RECORDS THE ACT, NOT THE PERSON.**

**➡️ Every one of these in full, with the incidents behind them:
[`docs/reference/supabase.md`](./docs/reference/supabase.md).**

---

## ⚠️ THE CHECKLIST FOR A MIGRATION THAT ADDS A TABLE

**Read when:** writing ANY migration that creates a table — read it before, not after.


⚠️ **The checklist itself — six lines of SQL to copy, with the reasoning behind
each — lives in [`docs/reference/supabase.md`](./docs/reference/supabase.md).
Read it before writing the migration, not after.** Its two most-forgotten lines,
named here so that skipping one is a decision rather than an oversight:

- ⚠️⚠️ **`revoke all on public.<t> from anon, authenticated` COMES FIRST, AND IS
  NOT BELT AND BRACES.** A Supabase project ships default privileges that hand
  `anon` the full set on `create table`, before any migration says a word.
  **Seven tables shipped that way.**
- ⚠️ **EVERY NEW TABLE MUST GRANT `service_role` DML EXPLICITLY.** Migration 0002
  exists solely to repair that omission across every existing table, and **0003
  reproduced the bug anyway**. ⚠️ **RLS being correct does not mean the table is
  reachable** — the tell is a `42501` from a caller that bypasses RLS entirely,
  which is always a missing grant and never a policy bug.

⚠️ **Audit by exercising the table with a real trusted client after pushing**,
not by re-reading the migration — reading the file is what produced the bug both
times. Also binding, each detailed in the reference: migrations are **never
edited after merge**; **slugs are free text, not foreign keys**; **`is_staff()`
must be `SECURITY DEFINER` with a pinned `search_path`**; ordering is **tables →
functions → policies**; **`role` is never client-updatable**; **dropping a column
drops its PK and indexes silently**; **deletion cascades from `auth.users`**.

## Signing in with a pseudo — migration 0015 (v0.18.0)

**Read when** touching `/connexion/`, `/inscription/`, `/mot-de-passe/`, the
reset control on `/admin/comptes/`, `src/lib/pseudo.ts`, or anything that reads
`profiles.pseudo`, `guardian_phone`, `contact_email` or `must_change_password`.

### The reader this was written for

The magic link was built for somebody who is not the club's typical student. It
works beautifully for two adults with real inboxes — Seàn and Michael — and it
is unusable for a fourteen-year-old in Essaouira who has no active email
address, or who reads mail on a shared family phone where a Supabase-branded
"Confirm your signup" arrives beside nothing else they recognise and is taken,
correctly, for spam.

So the front door is now a pseudo and a password, and the recovery channel is a
WhatsApp number, because that is the channel this club actually reaches its
families on.

⚠️ **THE MAGIC LINK STAYS, AND IT IS NOT "LEGACY".** It is second on the page,
inside a `<details>`, and it is a first-class path. The locked decision in
CLAUDE.md that said "no passwords" was made when the only imagined reader had an
inbox; it is superseded for the pseudo path only, and the inbox path it was
written to protect is untouched. **SMS/OTP is still rejected** — nothing here
sends anything anywhere.

### The synthetic address, and why `.invalid`

Supabase Auth has no username identity type: every email/password user is keyed
by an address, so a pseudo has to become one.
`<pseudo>@pseudo.mogadorchess.invalid` was chosen for three properties, and
`.invalid` is the only candidate that has all three:

1. **It can never reach anybody.** `.invalid` is reserved by RFC 6761 §6.4 and
   is guaranteed never to resolve. There is no MX record to find, so a message
   to it is never delivered, never bounces off a real mailbox, and never costs
   the project its sending reputation. A domain we own
   (`pseudo.mogadorchess.nachi3dlabs.com`) would have this property only for as
   long as nobody adds an MX record — a guarantee held by a DNS console rather
   than by a standard.
2. **It can never collide with a real person's address.** Nobody can own a
   mailbox under `.invalid`, so a pseudo can never be an address somebody else
   controls and a magic link can never be legitimately requested for one.
3. It is obviously synthetic on sight — in a log, in the dashboard, in a row.

⚠️ **IT IS NEVER SHOWN TO A READER.** `admin_list_accounts()` replaces it with
NULL in SQL, so the surfaces cannot leak what they never receive;
`/compte/` prints the pseudo and hides the address row entirely; and the
placeholder-name test on `/compte/` and `/bienvenue/` is **suppressed** for
pseudo accounts, because the local part of the synthetic address *is* the name
the reader chose. Without that suppression a student called Yassine with the
pseudo `yassine` would be told their own name "came from your email address".

⚠️ **THE DOMAIN IS DUPLICATED — IN `src/lib/pseudo.ts` AND IN
`public.pseudo_email_domain()` — AND THE DUPLICATE IS PINNED BY A SPEC.** The
browser has to build the address to sign in with, and it cannot call a function
before it has a session. If the two ever disagree, **every existing account stops
opening with correct credentials**, which is the worst failure this feature can
have and one no other test would notice. `pseudo-auth.spec.ts` asks the database
to build three addresses and compares them to the module's, exactly as
`admin.spec.ts` pins `computeLedger()` against the inline resolver.

### ⚠️ Why sign-up is a database function and not `supabase.auth.signUp()`

The obvious implementation is the client calling `signUp({ email, password })`
with the synthetic address. It does not work:

- with email confirmations **ON** — this project's setting, and the setting the
  magic link needs — GoTrue sends a confirmation to the synthetic address and
  refuses the sign-in until it is answered. **Nobody can answer it. The account
  is born locked.**
- turning confirmations **OFF** to make that work applies to the whole project,
  including real addresses, and hands anyone the ability to sign up as somebody
  else's email and hold it before they ever arrive.

So `register_with_pseudo()` mints the account in one transaction, already
confirmed, with no mail entering the picture at all.

⚠️ **THE COST IS THAT 0013 WRITES `auth.users` AND `auth.identities` DIRECTLY.**
That is Supabase-internal and unsupported. The risk is real and it is accepted
with its mitigation named rather than hidden: `pseudo-auth.spec.ts` registers
and signs in through the **real** endpoints on every gate, so a GoTrue schema
change surfaces as a red test rather than as a Saturday at Dar Souiri. If it
ever does go red there, the failure is a schema drift, not a bug in this repo —
read the new `auth.users` shape before changing anything else.

⚠️ **EVERY TOKEN COLUMN IS `''`, NOT NULL.** `confirmation_token`,
`recovery_token`, `email_change`, `email_change_token_new`,
`email_change_token_current`, `phone_change`, `phone_change_token`,
`reauthentication_token`. GoTrue scans these into Go strings, and a NULL makes
every later sign-in fail with the opaque *"Database error querying schema"* —
which looks like a broken project rather than a bad row. This is the single most
common way a hand-made auth user is wrong.

⚠️ **`email_confirmed_at` IS SET AT CREATION**, because nothing can ever confirm
an unreachable address. What is actually being confirmed — that a real person is
at the other end — is the **WhatsApp number**, confirmed by Seàn the first time
he messages it.

### ⚠️ The namespace is reserved at the `auth.users` door

Without a guard, anybody holding the published anon key could call
`signInWithOtp({ email: 'yassine@pseudo.mogadorchess.invalid' })`. GoTrue would
create that user, and the pseudo `yassine` would be permanently taken by an
account nobody can sign into — a free, scriptable denial of service on the
club's own name space, leaving a mail attempt behind it.

`guard_pseudo_namespace()` is a BEFORE INSERT trigger on `auth.users` that
refuses any address in the reserved domain unless the transaction-local GUC
`mcc.pseudo_signup` is `'on'`. Only `register_with_pseudo()` sets it, and
`set_config(..., true)` means it cannot survive into the next statement on a
pooled connection.

⚠️ **THIS TRIGGER IS *MEANT* TO FAIL A WRITE**, unlike the rebuild trigger of
0011 (Critical Feature 70). The write it fails is one that must not happen and
its caller is a scraper. A real reader cannot reach it.

⚠️ **A SIDE EFFECT WORTH KNOWING: THE SERVICE ROLE CANNOT MINT A PSEUDO ACCOUNT
EITHER.** `forbid_pseudo_change()` refuses `update profiles set pseudo` from
anybody without the same GUC, so there is exactly one way a pseudo comes into
existence. That is why `role-separation.spec.ts` registers its pseudo fixtures
through the **anon** client rather than with the admin key, and why any future
"create an account for a student who has no phone" feature needs its own
SECURITY DEFINER function rather than an INSERT.

### What is stored, and what is not client-writable

| Column | Meaning |
|---|---|
| `profiles.pseudo` | The name typed at sign-in. Lowercase, unique, **immutable once set**. NULL on every magic-link account, and that null **is** the discriminator — there is no `auth_kind` enum to drift. |
| `profiles.contact_email` | An optional REAL address, contact only. Nothing signs in with it and nothing is sent to it today. |
| `profiles.must_change_password` | True between an admin reset and the reader choosing their own. |
| `profiles.guardian_phone` | Now **required** for a pseudo account: it is the only recovery channel. Still not an auth channel — no SMS, no OTP. |

⚠️ **THE COLUMN GRANT LIST IS UNCHANGED: `display_name, locale, onboarded_at,
account_shape`.** None of the three new columns is client-writable, and
`guardian_phone` deliberately is not either — it is written through
`update_own_contact()` so that **one** normaliser decides what a phone number
is. `grant update (guardian_phone)` would let the client store `06 12 34 56 78`,
`0612345678` and `+212612345678` as three different values, and the `wa.me/`
link Seàn taps would work for some rows and not others.

⚠️ **`pseudo` IS IMMUTABLE BECAUSE THE ADDRESS IS DERIVED FROM IT.** A changed
pseudo would leave `auth.users.email` naming the old one, so the reader's next
sign-in fails **with correct credentials** — the worst class of bug for a
teenager who will conclude the site is broken and stop coming. Renaming is
possible later only as a function that rewrites both, in one transaction.

### `normalize_whatsapp()` — one normaliser, in the database

A parent at Dar Souiri types `06 12 34 56 78`; a French parent types `+33 6 …`;
somebody pastes `00212612345678`. All three are the same act and only one shape
can be dialled from `wa.me/`.

⚠️ **THE LOCAL-ZERO RULE ASSUMES MOROCCO, AND THE LENGTH CHECK IS THE
LOAD-BEARING HALF.** `0` + **nine** digits is read as Moroccan (+212); anything
else starting `0` is **refused**, not rewritten. A UK `07700 900000` bent to
`+2127700900000` would pass every shape check and reach nobody — on the one
field that is the sole way back into an account, a plausible wrong answer is far
worse than a refusal the reader can see. A French `06 12 34 56 78` is genuinely
ambiguous (same length, same shape), which is why both hints now ask for the
country code outside Morocco rather than leaving it to be inferred. The function returns NULL for anything that does not end up
matching `^\+[1-9][0-9]{7,14}$`, and the callers raise `whatsapp_invalid`.

⚠️ **THERE IS NO TYPESCRIPT MIRROR OF THIS ONE, DELIBERATELY.** The sign-up form
checks only that the field is non-empty and lets Postgres decide the rest: a
second opinion in the client is exactly how `06…` becomes valid on one side and
not on the other.

### Recovery is a person — `admin_reset_password()`

There is no self-service reset and there is not going to be one: a reset link
needs an inbox, and an SMS code needs a budget, a provider and a decision this
project made against years ago. What the club has instead is Seàn.

1. Admin presses **Réinitialiser le mot de passe** on `/admin/comptes/`.
2. The function checks `is_admin_direct()` — ⚠️ **not `is_staff()`**: a prof
   marks a register; handing out a credential for somebody else's account is not
   the same class of act. Letting Michael do it during a workshop is a decision
   to take deliberately in a later migration, not a default to drift into.
3. It refuses any account with no pseudo. Giving a password to a magic-link
   account creates a credential that cannot be used to sign in — a reset that
   reads as broken.
4. It generates one lowercase word plus four digits (`cavalier4827`) — ⚠️ shaped
   to be **read out loud over a phone**: no punctuation, no ambiguous
   characters, and rendered in the monospace face on screen so `l` and `1` are
   not a guess.
5. It replaces the hash, sets `must_change_password`, **deletes that account's
   `auth.sessions`** — after a reset the temporary password is the only way in,
   or "reset" means something different on each device — writes the audit row,
   and returns the password.

⚠️ **THE RETURNED STRING IS THE ONLY COPY THAT EXISTS.** Nothing stores it. A
reload does not bring it back; resetting again costs one tap. That is the honest
behaviour rather than a retrievable credential sitting in a table.

⚠️ **THE PASSWORD NEVER REACHES A LOG.** It arrives (and leaves) as a bound
parameter of a PostgREST RPC — a POST body, not a URL — is hashed in the same
statement, and `pg_stat_statements` normalises parameters away.

### `password_resets` names the student, and `account_deletions` names nobody

That looks inconsistent and is the same rule applied honestly. Critical Feature
51 forbids retaining anything about an **erased** account: no statistics, no
archive, no anonymised copy. A password reset erases nothing — the account is
still there, still the reader's — and *"whose password have we reset three times
this term"* is precisely the question the log exists to answer. The FK is
`on delete cascade`, so when the account is erased the rows go with it and
nothing survives the person.

⚠️ **AND THE READER SEES THEIR OWN.** `password_resets_select_own` exists so that
a surprise sign-in failure is explainable to the one person it happened to.
A prof sees nothing: who forgot a password is a fact about a family, not about
the class.

### The forced change is guidance, not a gate

`must_change_password` decides where `landingAfterSignIn()` puts a reader, and
nothing else. A student who navigates away keeps a working account.

⚠️ **THE CURRENT PASSWORD IS REQUIRED EVEN IN THE FORCED CASE**, and verified in
Postgres with `crypt()`. The family phone left signed in on the kitchen table is
the normal case at this club; without that check `/mot-de-passe/` is a "take
this account" button for whoever picks it up next. In the forced case the
"current" password is the temporary one the reader typed thirty seconds ago,
which is the least friction that is still safe.

⚠️ **THE FLAG IS CLEARED IN THE SAME STATEMENT AS THE NEW HASH.** If clearing it
were a separate client write, a student could clear it and keep the password
Seàn read out over WhatsApp — the one password that is knowingly known by
somebody else.

### `landingAfterSignIn()` — one rule, three doors

`/auth/callback/` (magic link), `/connexion/` (pseudo) and `/inscription/`
(which signs in immediately after creating the account) all ask the same
function where to go: forced password change → first-run welcome
(`onboarded_at`) → `/compte/`. The default is `/compte/`, the page that always
works. A second copy of this decision is how two doors into the same house come
to disagree about which room you arrive in — the same reasoning that keeps the
resume rule in one file.

### The decisions that will look like omissions

- ⚠️ **No complexity requirements. Six characters, and nothing else.** These are
  minors on shared phones. A rule that guarantees a forgotten password
  guarantees a WhatsApp message and a hand reset every week; a short password a
  student remembers beats a strong one that is reset weekly. The threat model is
  a club roster — no money, and no personal data beyond a first name. Six is
  also GoTrue's own default, so anything that ever goes through Supabase's
  endpoints agrees with us.
- ⚠️ **No "repeat the password" field on sign-up** — but there is one on the
  change page. A typo on sign-up is caught by *reading* what you typed (the
  reveal checkbox); a typo when changing locks an account that already has
  progress in it.
- ⚠️ **One message for a wrong password and for an unknown pseudo.**
  Distinguishing them answers "does this child have an account here?" for
  anyone who asks, from a public page.
- ⚠️ **The sign-up throttle is GLOBAL — 40 accounts an hour — and the weakness
  is accepted.** GoTrue's per-IP sign-up limit does not apply to a function
  call, so without it a script could mint a hundred thousand rows. A global cap
  means somebody determined can also deny sign-ups for an hour: for a club of
  twenty families that is an annoyance Seàn can see in `/admin/comptes/` and
  wait out, where an unbounded table is not. A whole workshop registering at
  once is ~20.
- ⚠️ **The honeypot stays on the magic-link form only.** It is noise reduction
  against scrapers that fill every input they find; the pseudo form's equivalent
  answer is the throttle plus `/admin/comptes/`, which is where junk sign-ups
  are actually dealt with.

### Testing it

- `tests/e2e/pseudo-auth.spec.ts` — the flows, through the real forms and the
  real endpoints: registration, the mirror pin, sign-in, the shared error
  message, a taken pseudo, the refusals, the reserved namespace, and the whole
  reset → forced change → sign-in-again story. A second describe at the bottom
  needs **no credentials** (the email path is still reachable, recovery is
  explained, and `/inscription/` fits 390px and 360px), so it keeps running on a
  machine with no `.env.test`.
- `tests/e2e/role-separation.spec.ts` — every boundary: a student cannot reset
  anybody's password including their own, a prof cannot either, a student cannot
  write `pseudo` or clear `must_change_password`, and the journal is admin-only
  with a student seeing only their own row.
- ⚠️ **Test pseudos all start `e2e-`** (`e2ePseudo()`), because a pseudo
  account's address cannot carry the e2e email domain and `purge.ts` would
  otherwise never find them — leaving rows that hold pseudos a later run wants
  to register again.

---

## The pseudo path — the rules as CLAUDE.md carried them (moved, v0.30.0)

**Read when** touching `/connexion/`, `/inscription/`, `/mot-de-passe/` or the
reset control. CLAUDE.md keeps the four rules a session could break without
going looking; this is the full list it carried before the size guard warned.

The rules that bind work elsewhere. Everything else — the `.invalid` reasoning,
the `auth.users` write and its mitigation, the normaliser, the throttle — is in
the reference.

- ⚠️ **SIGN-UP IS AN RPC, NOT `supabase.auth.signUp()`, AND THAT IS NOT STYLE.**
  With confirmations ON (the setting the magic link needs) GoTrue mails the
  synthetic address and refuses the sign-in until somebody answers it. **Nobody
  can.** `register_with_pseudo()` mints the account already confirmed, in one
  transaction, with no mail at all.
- ⚠️ **IT WRITES `auth.users` AND `auth.identities` DIRECTLY**, which is
  Supabase-internal. The mitigation is `pseudo-auth.spec.ts` registering and
  signing in through the REAL endpoints on every gate — **do not weaken it into
  a mock.** Every token column is `''`, never NULL, or every later sign-in fails
  with "Database error querying schema".
- ⚠️ **`profile.pseudo` IS THE DISCRIMINATOR** — non-null means "this account has
  a password". No second column, no `auth_kind` enum to drift.
- ⚠️ **THE PLACEHOLDER-NAME TEST IS SUPPRESSED FOR PSEUDO ACCOUNTS.** The local
  part of the synthetic address IS the name the reader chose (Critical Feature
  53 asks "did anybody type this?", and here somebody did).
- ⚠️ **`landingAfterSignIn()` IS THE ONE RULE FOR WHERE A READER ARRIVES**, shared
  by the callback, the pseudo sign-in and registration: forced password change →
  `/bienvenue/` → `/compte/`. A second copy is how two doors disagree.
- ⚠️ **THE FORCED CHANGE IS GUIDANCE, NOT A GATE**, and the CURRENT password is
  required even there — a family phone left signed in is the normal case here.
  The flag is cleared **in the same statement** as the new hash.
- ⚠️ **ONE MESSAGE FOR A WRONG PASSWORD AND AN UNKNOWN PSEUDO.** Distinguishing
  them answers "does this child have an account here?" from a public page.
- ⚠️ **`guardian_phone` IS WRITTEN THROUGH `update_own_contact()`, NEVER BY A
  COLUMN GRANT** — one normaliser decides what a phone number is, or the `wa.me`
  link works for some rows only.

**➡️ Every one of these in full, with the incidents behind them:
[`docs/reference/supabase.md`](./docs/reference/supabase.md).**

---

## The shop — jetons, a published price list, and redemptions (0016)

**Read when:** touching `/boutique/`, `/admin/jetons/`, `/admin/boutique/`,
`point_awards`, `redemptions`, `shop_items`, or anything that sums a balance.

### Why jetons exist at all — the brief that was wrong

The first brief (2026-09-22) said: compute the spendable balance in Postgres
from `exercise_progress`, `game_results` and `point_awards`, and *prove* that a
student writing fake progress cannot raise it. Those two cannot both hold.
`exercise_progress` and `game_results` are `for all using owns_child()` (0005):
any student with their own token can `PATCH solved = true` onto every real
exercise key through PostgREST, and Postgres would value those rows exactly
like real solves. **Moving the SUM server-side stops a client sending a total;
it does nothing about a client sending fake ROWS.** The anti-cheat section
above already said as much: telling a real solve from a typed one needs a
witness the client cannot forge.

Seàn's decision: **staff-witnessed only.**

- **Points** stay the rank and the progress — derived, declarative, unchanged.
- **Jetons** (FR) / **tokens** (EN) are what the shop spends. They come from
  `point_awards` only — a prof wrote the row, a student gets `42501`. The table
  keeps its name; its ROLE in the copy is "jetons given by a prof".
- ⚠️ **`point_awards` LEFT THE POINTS TOTAL IN THE SAME CHANGE** —
  `computeLedger()`, the inline `ScoreResolver`, `/admin/eleve/`, `/admin/eleves/`
  and `/compte/`'s cards. Otherwise one prof award would raise both numbers and
  the two would read as one. ⚠️ **A reader who had teacher awards sees their
  POINTS drop by that amount** (and may drop a rank); nothing is lost — the rows
  are intact and are now their jetons.

The two options not taken, for the record: valuing client progress server-side
(fake solves of real exercises still count, up to the ~900 ceiling); and
server-checked move sequences (a much larger feature — solutions synced to the
database, every board island changed, existing solves not counting, games never
counting — and still beaten by reading the answers out of the page bundle).

### The schema

| | |
|---|---|
| `shop_items` | slug, `price_jetons`, `price_mad`, `allow_jetons`, `allow_whatsapp`, `in_stock`. SELECT for `authenticated`; **no write policy for anyone** — writes are `admin_publish_shop()` and `admin_set_stock()`. |
| `redemptions` | one order: child, item, path (`jetons` \| `whatsapp`), jetons spent, price snapshot, status (`pending` → `handed_over` \| `cancelled`). **SELECT only** for `authenticated`, staff included. Cancelled rows are kept. |
| `jeton_balances()` | THE summation: per child, Σ awards − Σ live redemptions. Own children for a member, all for staff. Not granted to `anon`. |
| `redeem(child, item, via, discount)` | the only writer of an order. Returns a CODE. |
| `cancel_redemption(id)` | member (own, pending) or admin; handed-over orders never cancel. |
| `admin_publish_shop(jsonb)` / `admin_set_stock` / `admin_hand_over` | `is_admin_direct()`, raise/refuse otherwise. |

The card path has **no row anywhere**: it is a link to nachi3dlabs.com.

### `redeem()` — the order of operations is the design

1. **`owns_child(child)`** — SECURITY DEFINER bypasses RLS, so this is the
   whole authorisation. Staff get no exemption: a prof redeems for their own
   profile or not at all.
2. **`select … from child_profiles … for no key update`** — THE LOCK, before any
   sum. Two tabs spending the same jetons serialise.
   ⚠️ **`FOR NO KEY UPDATE`, not `FOR UPDATE`.** A prof inserting a
   `point_awards` row takes `FOR KEY SHARE` on the child through the foreign
   key; `FOR UPDATE` conflicts with that and would make a prof's tap in the room
   wait on a child's order. `NO KEY UPDATE` still conflicts with itself.
3. **The price from `shop_items`**, never from the caller. The only number a
   caller supplies is the WhatsApp discount, checked against a cap computed here.
4. **The balance recomputed from rows inside the lock**, then refused if short.

### The discount cap — 25%, at 1 jeton = 1 DH, rounded down

The brief allowed 20–30%. 25% is the middle, and at the club's rhythm (a few
jetons a session) a 150 DH figurine can take 37 DH off after a couple of months
of Saturdays: real, and never most of the price. `src/lib/shop.ts` mirrors the
numbers for display only; the database refuses `cap + 1` (`shop.spec.ts`).

### Why the catalogue is in git and ALSO in `shop_items`

Git holds the product (names, descriptions, image, prices, paths) because the
brief says so and because it is content like everything else. But `redeem()`
must trust the price, so it cannot take it from the caller — so the numbers are
**published** into `shop_items` by an admin from `/admin/boutique/`, whose page
is built from the same git content and compares, per item, what the site shows
against what the database charges. "À publier" is loud, as the agenda's
staleness line is. Publishing **withdraws** (marks out of stock) every item the
payload omits; past orders still name it.

⚠️ **Stock is a flag in the database, not a count and not a git field.** A git
flag makes "we ran out of keyrings" a commit and a Cloudflare build. A count was
rejected: nobody at the club counts inventory, a count that drifts from the
shelf refuses a child an item sitting in the box, and a pending order is
already the reservation.

### `/admin/jetons/` — seconds per student

It is now the ONLY way a student earns spending power, so it is the register's
shape: amount (1/2/3/5) and reason ONCE — the reason prefilled with today's
session and editable, because the database requires one and the student sees
it — then one tap per student. A second tap is a second row; the last tap on a
row can be undone. Present students (today's register) come first. Balances are
re-read from `jeton_balances()` after each tap with a generation counter, never
incremented. `shop-ui.spec.ts` measures the tap at 390px.

### The live proof (`shop.spec.ts`, against the TEST project)

With the student's own token: every real exercise key upserted `solved = true`
and forty `avance` wins inserted — **both writes succeed and are counted by the
service role** — and then `jeton_balances()` returns **0** and `redeem()` returns
`insufficient`, with zero order rows. Then: a direct `point_awards` insert is
refused; a direct `redemptions` insert with −500 jetons gets `42501`; repricing
`shop_items` gets `42501`; `admin_publish_shop` and `admin_set_stock` raise; a
negative discount is `discount_too_large`. Six concurrent redemptions against
30 jetons for a 10-jeton item leave **exactly three** rows. Another family's
child is `forbidden` and unreadable; `anon` gets `42501` on all three objects.

## The award notice — a read cursor over `point_awards` (0017)

**Read when:** touching `award_notices()`, `mark_awards_seen()`,
`child_profiles.awards_seen_at`, `src/lib/award-notice*.ts`, or adding any
other "you have something new" surface.

### What it is, and what it is not

A prof's award (a jeton, since 0016) used to appear silently. 0017 announces it
on the home page and on `/boutique/`, naming the **amount, the reason and the
prof** — the reason is required (0004) precisely so the judgement is visible,
and a notice with only "+5" would be the silent balance change it replaces.

⚠️ **It stores a CURSOR and nothing else.** `child_profiles.awards_seen_at` is
"the newest award this child acknowledged"; an award later than it is unread.
There is no notification table, no copy of the amount or the reason, and no
unread count. The notice is a query over the same rows `jeton_balances()` sums,
so **nothing stored can disagree with the balance** — a withdrawn award leaves
the notice exactly as it leaves the total. A future "you have a new badge" or
"your booking was cancelled" notice should follow the same shape: a cursor over
rows that already exist, never a second table of copies.

### Why the cursor is on the child, not in `localStorage`

The brief said "per child profile". A device cursor would re-announce what the
student acknowledged at the club on the parent's phone, and a cleared browser
would re-announce a term of awards at once. `announced` in `progress.ts` is the
local precedent and was **not** followed, because an achievement toast repeating
is harmless and a jeton notice repeating reads as jetons given twice.

### The decisions that look like omissions

- ⚠️ **The cursor moves by AWARD ID, never by a timestamp from the browser.**
  `Date` keeps milliseconds, Postgres keeps microseconds; a round-tripped
  timestamp lands just before the award and leaves it unread for ever.
  `mark_awards_seen(child, through_award)` resolves the id to the stored value.
- ⚠️ **`greatest()` — forward only.** A stale tab acknowledging an older award
  must not re-open newer ones.
- ⚠️ **Not `now()` either** — that would swallow an award given while the page
  was open. The reader acknowledged what was on screen.
- ⚠️ **The backfill is "read up to the migration".** `add column … not null
  default now()` stamps every existing child, so the first visit after release
  does not present every award since 0004 as news.
- ⚠️ **SECURITY DEFINER for one column**: the prof's `display_name`, which a
  member cannot read under `profiles` RLS. The function returns that and
  nothing else of the giver — **never the pseudo**, which is a login name.
  A null or blank name is NULL; the page says « le club » (CF74's reasoning:
  the database returns data, the page owns the sentence).
- ⚠️ **Staff get no exemption, in either function.** `c.account_id =
  auth.uid()` — a prof's home page shows their own children's news, and a prof
  cannot mark a student's notice read. `/admin/jetons/` is the room's view.
- ⚠️ **The owner CAN write `awards_seen_at` directly** (`child_profiles_own` is
  `for all`, the grant is table-level). Accepted: it can only hide or re-show
  the family's own notices, grants nothing, and feeds no summation.
- **No trigger on `child_profiles`**, so acknowledging fires no rebuild (CF67).

### Where it appears, and where it deliberately does not

Home (top, above the dashboard AND the desktop menu — a mobile-only notice
would be Critical Feature 36's defect) and `/boutique/` (above the balance).
⚠️ **Not a dot in the bottom bar**: that is an RPC on every page load for every
signed-in reader, to answer a question that changes about once a week.
**Not push, not email** — both filed in BACKLOG with the constraints they carry.

### Testing it

`award-notice.spec.ts`: the pure grouping; then against the TEST project with
each account's own token — another family and a prof get `forbidden`, a foreign
award id gets `no_award`, `anon` cannot call it, the cursor only moves forward,
marking read leaves `jeton_balances()` untouched, and a prof's undo empties the
notice; then the page at 360px and 1280px, `/boutique/`, EN, axe, the guest
zero-request check, and the OFF build carrying no notice at all.

## Grades — the grade cursor, and attendance points from the register (0018, v0.39)

`child_profiles.grade_seen smallint not null default 0`, check 0–5: the highest
grade (0 Fantassin … 5 Général) this child has been TOLD about. Never the
grade — that is derived (CF33) from the ledger, attendance included.
`mark_grade_seen(child, grade)` is `security definer`, owner account only,
`greatest()` so a stale tab cannot re-open a newer announcement; `revoke all`
from public and anon, execute to authenticated and service_role.

⚠️ **No new table and no new policy for attendance.** Points are read from
`attendance` under the policies it has had since 0001/0005: a family SELECTs
its own children's rows (`attendance_select_own`), staff do everything
(`attendance_staff_all`). Only `status = 'present'` counts, 25 each.

⚠️ **Accepted posture, unchanged from 0017:** `child_profiles` keeps its
table-wide update grant under `child_profiles_own`, so an owner could set its
own cursor directly. That hides or repeats an announcement on its own screen,
nothing else — the cursor is not an input to any total.

### The live RLS and grant audit, 2026-12-20 (TEST project, after `db-push`)

`grades.spec.ts` → "against the real database", each account with its own token:

| Caller | Action | Result |
|---|---|---|
| family | insert a `present` row for its own child | refused |
| family | update its `excuse` row to `present` | 0 rows changed |
| family / other family | read the register of one session | own child only |
| prof | read the same session | both children |
| anon | read the register | nothing |
| anon | `mark_grade_seen` | refused (no execute) |
| other family, prof | `mark_grade_seen` on the child | `forbidden` |
| service_role | `mark_grade_seen` | `forbidden` (owns no child) |
| owner | grade 9 | `bad_grade` |
| owner | 2, then 1 | 2, then still 2 |
| owner | direct update to 7 | refused by the range check |

## Held stores are released only once read back (v0.34.0)

**Read when:** touching `releaseSiblings()`, `cloudHolds()` or anything that
removes a held store.

Seàn's rule (2026-12-07): clear set-aside progress once its upload is
confirmed, never before.

- **Confirmed means read back, not inferred.** "Nothing queued for that child"
  is not proof: a store kept after an offline sign-out and then used by a
  GUEST takes solves that are neither queued (a guest never enqueues) nor
  counted as guest games. So `cloudHolds()` reads the owner's
  `exercise_progress` and `game_results` (paged) and requires every record of
  the held copy to be there: each solve solved, attempts at least as many, the
  hint flag if the copy has one, at least as many games of every level and
  outcome, and no guest games outstanding.
- **Only a sibling can be confirmed.** The owner must be one of the signed-in
  account's children (`knownChildren()`, or one `fetchChildren()` read when the
  page has not resolved the list). Another account's held store is unreadable
  and unwritable from here and stays until its owner signs in on the device.
- **The sibling's queued work is uploaded first**, to that sibling's rows
  (`pushQueuedFor()`). That is what makes the common case confirmable: a switch
  on "Qui joue ?" while one child's last solve was still in the queue.
- **What a release loses, stated:** the copy's device-only game LOG and its
  achievement bookmark. Neither is in the cloud. Exercises, hints, attempts,
  games and awards come back from the cloud when the child is chosen again. A
  released child may therefore see an achievement toast once more.
- **When it runs:** at the end of every flush that has a signed-in user, and in
  the empty-queue path only when a held store exists, so an ordinary page pays
  nothing.

## The jetons on /progres/ are refreshed there (v0.34.0)

`refreshAwards()` re-reads the child's `point_awards` (paged) and, when the
mirror changed, writes it and fires `AWARDS_EVENT`. `/progres/` redraws the list
and calls `refreshScore()`, so the resolver recomputes the subtotal and un-hides
the block. Previously the mirror moved only on `/compte/`'s full merge.

- **Into the child's own store only.** If the device's store is not this
  child's (the reader left `/compte/` before its merge finished, or it is
  somebody else's), it runs the MERGE instead, which adopts correctly and
  mirrors as it goes. It never writes awards around the merge.
- **A failed read keeps the mirror.** `readAwards()` returns null on error. The
  merge used to mirror `cloudAwardsRes.data ?? []`, so one dropped request
  erased a student's jetons from the screen until the next successful merge.
- **The merge's own reads are paged now** (exercises, games, awards), per
  Critical Feature 90: the game counters are rebuilt from those rows.
- **A guest pays nothing:** no flag, no module fetch, no request.

## The game history on /progres/ is the child's rows (v0.35.0)

**Read when:** touching the game list on `/progres/`, `recordGame()`, the
game queue, or how the merge rebuilds the game counters.

The list used to be the device log (`Progress.log`, 50 entries, this device
only) while the counters counted every device: 3 games listed beside points
from 5 wins.

- **One rule, two consumers.** `gameRowsFor()` in `progress-sync.ts` turns
  the cloud rows + guest games not yet carried up + this child's queued games
  (each id once) into one list. `tallyGames()` turns that list into the
  counters. The merge uses both; `loadGameHistory()` uses both. A second copy
  of either is how the list and the counters come to disagree again.
- **`loadGameHistory()` rebuilds the counters too**, writing only when they
  differ, and the page calls `refreshScore()` after. Otherwise rows another
  device wrote since the last merge would be listed and not counted.
- **The queue is read BEFORE the cloud.** A flush landing between the two then
  leaves a game in both (deduplicated); the other order loses it from both.
- **Paged** (Critical Feature 90), ordered on `id`.
- **A store that is not this child's is adopted first**, through the merge, so
  "Qui joue ?" switches the list. `/progres/` also redraws on `CHILD_EVENT`.
- **Undated rows.** `legacy:…` and `guest:…` ids were derived from counters
  at upload; their `played_at` is the column default, i.e. the upload time.
  They are returned with `at: null` and drawn under "Sans date" / "No date",
  after every dated game, with a sentence saying they count. Never an invented
  day.
- **Queued games carry `a`, the time played**, and `gameRow()` always sends
  `played_at` (`a` or now): a bulk upsert names the union of its rows' keys,
  so a row missing the key would send NULL into a NOT NULL column and fail the
  batch.
- **Unreadable rows → the device log.** Offline or signed out mid-session, the
  page draws `gameLog()` with its "the last 50" note, rather than nothing.
- **Guests** never reach any of this: `hasAuthFlag()` is false, the device log
  is drawn, no module is fetched.

---

## « Séance du jour » — the prof's one screen (`/admin/`)

**Read when:** touching `/admin/`, the register on `/admin/seances/`, or the jetons
on `/admin/jetons/` — the three share writers and rules.

`/admin/` opens today's session (club day, `site.timezone`) and puts the register
and the jetons on one screen. The dashboard that was `/admin/` is now
`/admin/tableau/`; « Promus cette semaine » moved to the bottom of the new screen
(one copy, not two). No new table, no new function: `markAttendance()`,
`giveJetons()`, `takeBackJetons()`, `listBookings()` and their RLS, unchanged.

### Measured — taps and page loads, signed in as a prof, from the site's home at 390px

Three jobs: (a) mark one student present, (b) give that student 2 jetons, (c) see
who booked. Driven by Playwright against the test project, counting clicks and
main-frame navigations.

| | taps | page loads |
|---|---|---|
| Before: Moi → Compte → Espace encadrants → Séances → **P** → Jetons → **2** → **+2** (the booked list is on the Séances page) | 8 | 5 |
| After: Moi → Compte → Espace encadrants → **P** → **2** → **+2** (booked children lead the list) | 6 | 3 |

Everything after the first load of `/admin/` is on one page: the spec marks twenty
and awards five with a main-frame navigation counter at zero.

### Which session opens — `pickToday()` in `src/lib/today.ts`

Among today's sessions that are not cancelled (drafts count — a prof may run one
they never published): the one ON NOW (latest start), else the next to start
today, else the last that ended today. Several today → a picker. None → the next
session after today, who booked it, "Programmer une séance"
(`/admin/seances/#nouvelle`, which opens the form) and "Ouvrir cette séance"
(`/admin/?id=…`). `?id=` opens any non-cancelled session; specs use it, because
the test project always holds other runs' sessions today.

### The register rules, as they hold on this screen

- **Rows are built once per session** and never rebuilt by a read. A re-read
  (on `visibilitychange` → visible, i.e. a phone unlocked) only repaints marks.
- **A landing read is merged**: a tap stamped after the read was issued, or a tap
  whose save failed, wins over what the read says (the `/admin/seances/` incident,
  copied rather than rediscovered).
- **« Non enregistré » lives in the row's one-line slot**, next to the name, which
  also carries « +25 pts » (from `AWARD_ATTENDANCE`) and « +N jetons ». The slot
  truncates; the row's height never changes after a tap, and every row carries a
  transparent 3px edge so a booked or failed edge shifts nothing sideways. The
  spec compares the next row's bounding box before and after a failure.
- **Undo is one button in a sticky bar** with the counts, reachable from the last
  row; it pops the last award of this screen only.
- **Amount and reason are set once**; the reason is "Séance du <date>" until the
  prof types in it.

### Two things found on the way

- **`.admin-shell` was a prefix no element carried.** Ten rules in `admin.css`
  (booked list, phone link's 44px target, the booked edge on the register,
  the occupancy badge) matched nothing. Now `.admin`. The register's booked
  children were listed first but not marked as booked in any visible way.
- **`hidden` loses to `display`** on `.mcc-stack`, `.mcc-field` and the button
  classes (CLAUDE.md, CONTAINMENT). The screen scopes `.today [hidden]
  { display: none !important }` rather than relying on each element.

### v0.42 — one answer to "which session is this?", and a staff door

- **`currentSession()` (`src/lib/today.ts`) is the one rule for the three admin
  pages**: `pickToday().chosen`, else `.next`. `/admin/` opens it,
  `/admin/seances/` preselects it (it was "nearest by absolute time", whatever
  the day: twenty minutes into a class it picked the one starting in ten), and
  `/admin/jetons/` orders present-first by today's chosen session (it was the
  FIRST session on the BROWSER's day; the reason's date is now on the club's
  clock too). `seance-du-jour.spec.ts` → "the register and the jetons page name
  the same session" pins it with a clock set inside that exact window — the
  register failed it before the change.
- **The staff door** (`src/components/nav/StaffEntry.astro`): « Séance du jour »
  on the home page (above both homes, every width) and on `/moi/`. The content
  sits in an inert `<template>` and is put in the page only when the profile says
  `prof` or `admin` — a guest or a learner has NO element pointing at `/admin/`,
  not a hidden one. Guest gate first (`hasStoredSession()`, no import, no
  request); `<html data-staff-entry="shown|absent">` records the decision for the
  specs. With accounts OFF the template is not built. French on both locales,
  like `/compte/`'s staff block (CF43). `staff-entry.spec.ts` (ON) and
  `auth-disabled.spec.ts` (OFF) prove both shapes.
- **Taps, counted the same way as the table above** (from the home page, the
  first load not counted): home → **Séance du jour** → **P** → **2** → **+2** =
  **4 taps, 1 page load**, down from 6 and 3.

## « Devoirs de la semaine » — migration 0019 (v0.43)

**Read when:** touching `homework`, `learner_activity()`, `/admin/devoirs/`, the
learner's card (`HomeworkCard.astro`, `homework-ui.ts`), `/devoirs.json`, or
`homework.spec.ts`.

### What is stored, and what is derived

The ASSIGNMENT only: at most one lesson (`<course>/<lesson>`, free text), up to
five exercise slugs, an optional one-line note (≤ 140, no newline), `due_at`.
**Who has done it is derived** from `exercise_progress` — the rows points come
from — so nothing can disagree with the progress page, an item solved before
the homework was set counts, and there is no tick table to drift. A lesson is
done when every one of its exercise-board keys is solved; a lesson with no
exercise board is left out of the catalogue (nothing records it).

`due_at` is the **end of the chosen club day** (`clubDayEnd()`, computed on
`site.timezone` by the client) so SQL holds no time zone and "until its due
date" is `now() < due_at`.

### One open homework — the database's rule

"Open" = neither withdrawn nor replaced. `homework_replace_open()` (BEFORE
INSERT, SECURITY DEFINER, advisory lock) stamps `replaced_at` on every open row
— past-due ones included, because due-ness is not in the index predicate — and
`homework_one_open` (partial unique index) makes a second open row impossible.
A refused insert (a CHECK failing after the trigger ran) rolls the replacement
back with it — asserted.

### The policies

| Who | Reads | Writes |
|---|---|---|
| anon | nothing — **no grant** (`42501`) | nothing |
| a signed-in member | the open, not-yet-due row only | nothing (no policy; DELETE not granted) |
| staff | everything, history included | INSERT as themselves; UPDATE `lesson, exercises, note, due_at, withdrawn_at` (column grant) while the row is open and not due |
| service_role | all | all (step 4 of the checklist) |

`homework_touch()` stamps `updated_at` and a withdrawal with the database's
clock. `learner_activity()` is SECURITY INVOKER: staff see every child, a family
its own, anon is not granted.

### The live RLS audit, 2026-12-23 — TEST project, real tokens

Run by `homework.spec.ts` after `db:push` applied 0019. All passing:

| Claim | Result |
|---|---|
| anon reads / inserts `homework` | `42501` / `42501` |
| anon calls `learner_activity()` | `42501` |
| a learner reads the current homework | 1 row; every row a learner can read is open and not due |
| a learner inserts / updates / deletes | `42501` / 0 rows, row unchanged / `42501` |
| a learner calls `learner_activity()` | their own child only |
| a prof sets a second homework | the first gets `replaced_at`; learners stop seeing it; staff still do |
| a prof edits a replaced homework | 0 rows |
| a prof edits the open one | ok |
| a prof writes `replaced_at` | `42501` (column grant) |
| a prof sets homework with `set_by` = someone else | `42501` |
| six exercises / a two-line note / no item / a bad lesson id / due before set | `23514` each — and the open homework is NOT replaced by the refused insert |
| a prof deletes homework | `42501` — withdrawing is a state |
| two open rows (service role clears `replaced_at`) | `23505` |
| a prof edits a homework 1.5 s past its due time | 0 rows; learners no longer see it |
| a prof withdraws | ok, stamped with the server's clock (a 2000-01-01 value was overridden); learners stop seeing it; a second edit is 0 rows |
| service_role UPDATE / DELETE | ok |
| `learner_activity()` as staff | every child; NULL for one with nothing synced, a date for one with progress |
| a homework insert, edit and withdrawal fire the agenda rebuild | **no** `rebuild_requests` row with the write's own `now()`; a draft-session control in the same probe **does** show `sessions.insert` |

### ⚠️ The prof view and a student who never opened the site

The database cannot tell "did nothing" from "did it on a device that never
signed in" — progress is the device's until it syncs. So a child with **no
synced progress or game at all** (`learner_activity()` NULL) reads « Rien
d’enregistré pour l’instant », never « 0 sur N »; one who has synced something
gets the ticks and « dernière activité le … ». A failed `learner_activity()`
read falls back to the ticks (and the screen says Indicatif either way). The
list is alphabetical, never sorted by completion.

### ⚠️ Testing a GLOBAL row on a shared project — the lease

One open homework for the whole database means any run's insert replaces any
other's, and two gates run at once at every promotion. `homework.spec.ts`
therefore holds a lease: before inserting it waits while another run's
e2e-noted homework is open and younger than 4 minutes, and after inserting it
re-reads its row and backs off if a concurrent insert replaced it. Its rows are
told apart by a note starting with `scopePrefix()`; `purge.ts` deletes abandoned
ones by that prefix and age.

### ⚠️ « Qui joue ? » looped on a device that had never chosen (fixed v0.43)

`resolveChild()` with several children and no remembered choice dispatched
`CHILD_EVENT {choices}` on every call; `/compte/`'s family section (and the
sync, and now the homework card) re-resolve on that event after an `await` — an
endless loop, and the section never painted. It now dispatches only when the
pending set changes. `check-sync choices-once` pins it (25 firings in 100 ms
before the fix).
