# Reference — dev environment and process hygiene

**Read when:** a session starts or ends a long-lived process (`astro preview`, `npm run demo`, a watch), or when a test run behaves as though it is testing something other than what you just built.

> Part of the Mogador Chess Club reference set. The binding rules live in
> [CLAUDE.md](../../CLAUDE.md); this file holds the detail behind them.
>
> ⚠️ This text was split out of CLAUDE.md verbatim, so a phrase like "the rule
> above" or "see the section below" may point at a neighbouring section **here**
> or at the rule it belongs to **in CLAUDE.md**. Nothing was cut; if a reference
> does not resolve on this page, it resolves there.

---

#### ⚠️ KILL EVERY LONG-LIVED PROCESS THE SESSION STARTED

A session that starts a server **terminates it when the task that needed it
ends** — `astro preview`, `npm run demo`, a watch, anything holding a port.

**This is not tidiness.** A stale listener on 4321 is the documented trap that
has already cost real debugging time twice: Playwright's `reuseExistingServer`
silently skips its own build and tests **whatever is on disk from before**, and
`astro preview` quietly moves to 4322 and serves the old build to anyone who
opens the URL they expected. A fixed bug then keeps "failing".

One ran for **4h28m** during the M3 session before anyone noticed.

⚠️ **Stopping the npm wrapper does NOT stop the server.** `npm run preview`
spawns `astro preview` as a child; killing the parent leaves the child holding
the port. Verify the port is actually free, and kill by PID if it is not:

```sh
netstat -ano | grep -E ':432[1-5]'    # NOT `-p tcp` — that is IPv4 only, and
                                      # node binds [::1]. See the note below.
```

```powershell
Stop-Process -Id <pid> -Force
```

#### ⚠️ A PORT LIST IS NOT THE SWEEP. SWEEP BY REPO PATH.

`netstat` on 4321-4325 only answers "is anything on the ports astro walks to
on its own". It says nothing about a server someone started with an explicit
`--port`, and nothing stops anyone doing that.

**Found at the end of the M3-suite session: 26 orphaned
`astro preview --port 4399` processes for this repo, one still listening** —
entirely outside the swept range, and therefore invisible to every previous
run of `npm run demo` and to every session that "checked the ports".

So the real question is *"is anything previewing THIS repo?"*:

```powershell
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -like '*Mogador-Chess-Club-Website*' -and
                 $_.CommandLine -like '*preview*' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
```

`scripts/demo.mjs` now does both on startup **and on Ctrl+C** — the port walk,
then `previewsForRepo()`. Three details in that function are load-bearing:

- **Match the repo path AND `preview`.** The path alone kills `astro dev`, a
  Playwright run and the editor's TypeScript server; `preview` alone kills
  another project's server, which is not ours to touch.
- **The wrapper does not carry the path; the server does.** `npx astro preview`
  shows as `…/npx-cli.js astro preview` with the repo only as its cwd, which
  `Win32_Process` does not expose. The path match finds the process that owns
  the socket — which is the one that matters.
- **Its PARENT is taken too, when the parent's own command line also mentions
  `preview`.** Both conditions together mean the pair is one invocation. Without
  this the wrappers pile up: one sweep that killed only the servers left **13**
  husks behind, and a husk per run is how a machine reaches dozens of processes
  nobody can account for.

**PowerShell, not `wmic`** — wmic is deprecated and absent from recent Windows
11 builds, so it fails silently exactly where this matters. And the matching is
done in JS rather than in the query: a path is far easier to compare there than
to quote correctly through two layers of shell.

`npm run demo` doing this on startup is a safety net rather than a substitute:
it protects the next session, not this one.

#### ⚠️ AND THE CONVERSE: 4321 IS NOT THIS REPO'S PORT.

The same match protects the neighbours. `N:\Nachi3D-Labs` holds several sites on
the same Astro defaults — `Caracol-Adventures-Website` is the one most likely to
be running at the same time as this one — so a listener on 4321 is *evidence of
a server*, not evidence of ours. A blind `kill-port 4321` at the top of a test
run then takes down whatever a session in the next window was mid-way through,
and it fails silently in both directions: that session sees a dead preview, and
this one sees a suite that looks like it started clean.

So the probe above is a precondition, not only a cleanup: match the PID holding
the port against this repo's path *before* killing it. When it belongs to a
neighbour, the answer is not to negotiate for the port — run the suite on an
alternate one (4331 is free) through a temporary Playwright config, and leave
their server alone.

#### ⚠️ AND THE BROWSERS. A KILLED MATRIX LEAVES ITS BROWSERS RUNNING.

Neither probe above can see them: an orphaned Playwright browser holds no port
and its command line says nothing about this repo. **~60 of them were found on
this machine** during the v0.10.0 promotion, left by a killed `test:release`,
and the next full matrix then failed on five unrelated specs across four
projects — every one of which passed when re-run serially on a clear machine.
Three red gates in a row, and none of them a defect.

`orphanedBrowsers()` in `scripts/demo.mjs` sweeps them, in the same `sweep()`
the previews use — so it runs on startup and on Ctrl+C, with no second routine
to remember.

- ⚠️ **MATCH ON THE EXECUTABLE PATH, NEVER ON THE PROCESS NAME.** `chrome.exe`
  is also the name of Seàn's own browser; killing that would be a far worse bug
  than the one this fixes. On Windows the filter is `ExecutablePath` — the real
  image path, which `Name` and `CommandLine` are not — and it must sit under a
  directory Playwright itself installs into. Verified against a live machine:
  **25 browser-named processes outside the cache were spared** while the
  orphan was taken.
- ⚠️ **`PLAYWRIGHT_BROWSERS_PATH` FIRST — the documented default is often
  wrong.** On this machine it is `D:\AppData\ms-playwright`, nowhere near
  `%LOCALAPPDATA%`. A sweep that assumed the default would search an empty
  directory, find nothing and report success. The bare `ms-playwright` path
  segment is the fallback for a shell where the variable is not exported.
- ⚠️ **ORPHANS ONLY.** A browser whose launcher is still alive belongs to a run
  IN PROGRESS — possibly this repo's own matrix in another terminal, possibly
  another project's, since the browser cache is machine-wide and nothing about
  it is per-repo. Verified: with the launcher alive, **3 browsers were spared**;
  once it was gone, the same shape was swept.
- ⚠️ **Tree roots only, killed with `taskkill /T`.** Chromium is a process tree
  — a renderer, a GPU process and a utility process per browser. Killing the
  top alone leaves the children reparented and running, and listing them
  separately would report sixty kills for six browsers. Verified: one orphan
  reported, **four processes gone**.

Known limit, and it errs the safe way: Windows reuses pids, so a dead
launcher's pid may belong to something live by the time this runs. The orphan
then looks parented and is **left alone**. Under-killing is the right direction
for a routine that runs unattended.

---

## ⚠️ A KILLED `test:release` LEAVES A LARGE MESS — sweep BEFORE re-running

Measured on 2026-08-15, when the accounts-ON matrix was stopped part-way through
its second project:

```
repo node procs:      5   (playwright runner, astro preview, npm wrappers)
playwright browsers: 44
free RAM before sweep: 5.2 GB → after: 6.7 GB
```

The matrix normally tears its own browsers down between projects. **An
interrupted one does not** — and the browsers are the expensive half: 44 of them
is most of a gigabyte, and CLAUDE.md already records that orphaned browsers cost
this project three red gates in a row. Re-running on top of them starts the new
matrix already starved, which is exactly the memory-exhaustion condition
`--workers=3` and one-project-at-a-time exist to avoid.

⚠️ **SWEEP BY `ExecutablePath -like '*ms-playwright*'`, NEVER BY PROCESS NAME.**
Matching `chrome.exe` by name kills Seàn's own browser. The node half is matched
by repo path, per the probes above.

⚠️ **AND VERIFY THE SWEEP TOOK**, rather than assuming: re-count both, and check
nothing is LISTENING on 4321-4325. A surviving `astro preview` is worse than a
surviving browser, because Playwright will happily reuse it and test whatever is
on disk from before.

---

## ⚠️ Kill every long-lived process the session started — the incidents

**Read when:** writing or changing a sweep, or wondering why a fixed bug still
fails. Moved out of CLAUDE.md at v0.17.1, which keeps the rule, the sweep-by-path
requirement and the neighbouring-project warning.

⚠️ **The block below is a VERBATIM move** — `check-split.mjs` compares normalised
lines, so nothing inside it may be reworded, including its relative links. Paths
like `./docs/reference/…` are written from the repository root (CLAUDE.md's
position), and a `➡️` pointer back to this same file is the move showing its
seam, not a mistake.

#### ⚠️ KILL EVERY LONG-LIVED PROCESS THE SESSION STARTED

A session that starts a server **terminates it when the task that needed it
ends** — `astro preview`, `npm run demo`, a watch, anything holding a port.

This is not tidiness. A stale listener makes Playwright's `reuseExistingServer`
skip its own build and test **whatever is on disk from before**, so a fixed bug
keeps "failing". One preview ran for 4h28m before anyone noticed; 26 orphaned
previews on an out-of-range port and ~60 orphaned Playwright browsers have each
been found on this machine, and the browsers cost three red gates in a row.

⚠️ **A port list is not the sweep — sweep by repo path**, and sweep the browsers
too, because an orphaned browser holds no port and its command line never
mentions this repo. `scripts/demo.mjs` does all three on startup **and** on
Ctrl+C. ⚠️ **Stopping the npm wrapper does not stop the server**; verify the port
is free and kill by PID.

⚠️ **And the converse: what is on 4321 may not be ours.** Other local projects
use that port too — `Caracol-Adventures-Website` among them. Confirm the
listener's command line carries this repo's path before killing it, and on a
collision run the suite on an alternate port (e.g. 4331) through a temporary
config rather than taking down a neighbour's server.

**➡️ The exact probes, the load-bearing details of each one, and the
verification behind them: [`docs/reference/dev-environment.md`](./docs/reference/dev-environment.md).**
Read it before writing or changing any sweep — matching on `chrome.exe` by name
rather than by executable path would kill Seàn's own browser.

---

## ⚠️⚠️ NEVER ROUND-TRIP A SOURCE FILE THROUGH `Get-Content` / `Set-Content`

**Read when:** making ANY scripted edit to a source file on Windows, or explaining mojibake in a diff.


Windows PowerShell 5.1 reads a BOM-less file as the system **ANSI** codepage and
writes with `-Encoding utf8`. A read-modify-write therefore **double-encodes
every non-ASCII character**: `séances` becomes `sÃ©ances`, `d’une` becomes
`dâ€™une`. ⚠️ **THIS REPOSITORY IS FULL OF ACCENTED FRENCH** — the UI strings,
every `/admin*` surface, the content, this file — so the damage is both silent
and widespread. One three-line edit corrupted **141 sequences** and turned a
tiny change into a 536-line diff.

**Use the editing tool.** It preserves encoding. If a scripted edit is genuinely
unavoidable, do it in Node (`readFileSync(p, 'utf8')` → `writeFileSync(p, s,
'utf8')`), which is byte-honest on every platform.

- ✅ **APPENDING IS SAFE.** `Add-Content -Encoding utf8` only writes new UTF-8
  bytes at the end and never re-encodes what is already there. The corruption
  comes from the READ, not the write.
- ⚠️ **THE GATE CAUGHT IT, AND ONLY BECAUSE AN ASSERTION READ THE TEXT.**
  `recurring-sessions.spec.ts` expects `toContainText('13 séances')` and got
  `13 sÃƒÂ©ances`. A spec that had checked structure — an element exists, a
  count is right — would have passed while every accent on the page was
  mangled. Content assertions on real French are what make this visible.
- ⚠️⚠️ **REVERSING THE DOUBLE-ENCODING IS NOT THE REPAIR WHEN THE FILE IS
  MIXED**, and it will be mixed whenever any edit landed after the bad write:
  those parts are already correct and a blanket reversal destroys them.
  Measured on the real case — **357 characters would have been lost**, because
  cp1252 cannot represent `⚠`, `’` or `—` and they degrade to `?`.
  **RESTORE FROM GIT AND RE-APPLY THE CHANGES.** It is slower and it is the
  only version that cannot lose bytes.
- **Check before trusting a file you scripted:** a scan for `Ã` or `Â` finds it
  instantly, and `git diff --stat` shows a whole-file rewrite where a small
  change was intended.

## ⚠️ A BARE `tsc --noEmit` REPORTS ~20 ERRORS IN `src/lib/boutique.ts`. THEY ARE NOT REAL.

`tsc` and `astro check` disagree because they read different content types.
`astro:content`'s collection types come from `.astro/content.d.ts`, which is
GENERATED (`astro sync`, which `astro check` runs first) and gitignored.

- **`astro check`** (inside `npm run build`, so on every CI build) regenerates
  the file from `src/content.config.ts`, where the `boutique` collection is
  defined, then type-checks. It passes: the gate's web server is
  `npm run build && npm run preview`, chained with `&&`, so not one spec could
  have run if it had failed.
- **A bare `tsc`** reads whatever `.astro/content.d.ts` is on disk. On the
  Smart App Control machine that copy dates from 1 Sep 2026; `boutique`
  arrived on 22 Sep (0a65926). So `getCollection('boutique')` is "not a
  collection", its entries are `never`, and every field access after it errors.
  `astro sync` cannot refresh the file there either: it hangs and writes
  nothing (checked 16 Dec 2026, killed after 120 s).

**So on that machine, treat those boutique.ts lines as the baseline and look
only for NEW lines.** On any machine where Astro runs, `npx astro sync` clears
them. Never "fix" them with casts in `boutique.ts`, because the code is right
and the generated file is stale.
