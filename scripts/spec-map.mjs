/**
 * Which chromium specs cover which source paths — the ONE mapping.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ⚠️ IT LIVES HERE BECAUSE TWO SCRIPTS NEED IT, AND TWO COPIES WOULD DRIFT.
 *
 * `scripts/quick.mjs` (the fast path for a typo) and `scripts/test-branch.mjs`
 * (the per-session command) both answer "what covers what just moved". They
 * answered it identically until the mapping was extracted, which is exactly
 * the shape that produced three `.chip` definitions and two card presses.
 *
 * A spec that is mapped from nothing is a spec that runs only at the release
 * gate. That is a real cost, so when a new spec file lands, map it.
 * ─────────────────────────────────────────────────────────────────────────
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * `smoke.spec.ts` is always added by `specsFor()`: it is the "both locales
 * still render and the switcher still works" net, and it is cheap.
 */
export const SPEC_MAP = [
  /* Content that an index draws a card for maps to `index-cards.spec.ts` as
     well as to its own spec: adding or removing an entry is exactly when a
     card can end up on a page with nowhere to go. */
  [/^src\/content\/traps\//, ['replayer.spec.ts', 'index-cards.spec.ts', 'video.spec.ts']],
  /* ⚠️ An exercise now feeds the FILTER routes as well as the index: its
     level and its themes decide which static pages exist at all, so adding
     or retagging one can emit or delete a route. `index-cards.spec.ts` is
     what catches a card whose destination stopped being built.
     ⚠️ Content also moves the POINTS CEILING, which `progression.spec.ts`
     reads off the page — batch 7 broke it at the gate, not on the branch. */
  [/^src\/content\/exercices\//, ['exercise.spec.ts', 'index-cards.spec.ts', 'exercise-filters.spec.ts', 'progression.spec.ts']],
  [
    /^(src\/lib\/exercise-filters\.|src\/components\/ExerciseFilters\.|src\/pages\/(en\/)?exercices\/)/,
    ['exercise-filters.spec.ts', 'index-cards.spec.ts', 'smoke.spec.ts', 'themes.spec.ts'],
  ],
  [/^src\/content\/(cours|lessons)\//, ['lessons.spec.ts', 'index-cards.spec.ts', 'video.spec.ts', 'progression.spec.ts']],
  [/^src\/content\/tutoriel\//, ['tutorial.spec.ts']],
  /* The public agenda. ⚠️ The git collection is GONE — sessions come from the
     database via `scripts/fetch-agenda.mjs`, so the things that can break it
     are the script, the snapshot, the reader and the page. `main-menu` and
     `mobile-app` ride along because the home dashboard prints the next
     session from the same module. */
  [
    /^(scripts\/fetch-agenda\.|src\/data\/agenda|src\/lib\/agenda\.)/,
    ['agenda.spec.ts', 'main-menu.spec.ts', 'mobile-app.spec.ts', 'admin.spec.ts'],
  ],
  [
    /^src\/components\/pages\/AgendaPage\./,
    ['agenda.spec.ts', 'themes.spec.ts', 'booking.spec.ts', 'booking-ui.spec.ts'],
  ],
  /* The booking data layer, its painter and its stylesheet. agenda.spec.ts
     rides along because the controls render on that page — including the
     guest zero-request assertion, which the booking script could break. */
  [
    /^src\/lib\/booking(-ui)?\./,
    ['booking.spec.ts', 'booking-ui.spec.ts', 'agenda.spec.ts', 'auth-disabled.spec.ts'],
  ],
  [/^src\/styles\/booking\./, ['agenda.spec.ts', 'themes.spec.ts', 'booking-ui.spec.ts']],
  [/^src\/components\/pages\/PrivacyPage\./, ['auth.spec.ts', 'legal.spec.ts']],
  [/^src\/i18n\/ui\./, ['smoke.spec.ts', 'nav-coords.spec.ts', 'main-menu.spec.ts']],
  [/^src\/config\/site\./, ['legal.spec.ts', 'smoke.spec.ts']],
  [/^src\/config\/(board-themes|site-themes|piece-sets)\./, ['themes.spec.ts', 'theme.spec.ts']],

  /* The board and its libs. These used to be the "critical path" that
     triggered the whole matrix on any branch; they now get PRECISE chromium
     coverage instead, and their cross-browser pass at the release gate like
     everything else. Listing the specs is what makes that trade honest. */
  [
    /^src\/components\/board\/BoardSurface\./,
    [
      'exercise.spec.ts',
      'replayer.spec.ts',
      'board-pointer.spec.ts',
      'board-frame.spec.ts',
      'board-affordance.spec.ts',
      'nav-coords.spec.ts',
      'play.spec.ts',
    ],
  ],
  [
    /^src\/components\/board\//,
    [
      'exercise.spec.ts',
      'replayer.spec.ts',
      'board-pointer.spec.ts',
      'board-affordance.spec.ts',
      /* M3: the exercise chrome is what the phone-fit budget is spent on, so
         any change under here can move it. */
      'mobile-fit.spec.ts',
    ],
  ],
  /* v0.36 — full screen and the captured rows on /jouer/. Both specs use a
     SCRIPTED engine, so they are cheap; `play.spec.ts` keeps the real one. */
  [
    /^src\/components\/board\/(PlayView|PlayBoard|useFullscreen|CapturedRow|play)\./,
    ['play.spec.ts', 'play-screen.spec.ts', 'play-captures.spec.ts', 'mobile-fit.spec.ts', 'play-resume.spec.ts', 'play-takeback.spec.ts'],
  ],
  /* v0.38 — a game in progress survives a reload; Débutant may take a move
     back. The rule is in saved-game; the scoring half is in progress.ts. */
  [
    /^(src\/lib\/chess\/saved-game\.|tests\/captures\/saved-game\.)/,
    ['play-resume.spec.ts', 'play-takeback.spec.ts'],
  ],
  /* v0.38 — every move list prints the page's language (C, F, D, R, T). */
  [
    /^(src\/lib\/chess\/san-display\.|tests\/captures\/san-display\.)/,
    ['play-notation.spec.ts', 'play-screen.spec.ts', 'play-captures.spec.ts', 'play-takeback.spec.ts', 'replayer.spec.ts', 'replayer-captures.spec.ts', 'exercise.spec.ts'],
  ],
  /* v0.37 — the same rows in the lesson and trap replayer, at its cursor. */
  [
    /^(src\/components\/board\/(CapturedRow|captured)\.|src\/i18n\/capture-words\.)/,
    ['play-captures.spec.ts', 'replayer-captures.spec.ts', 'mobile-fit.spec.ts'],
  ],
  [/^src\/components\/board\/(ReplayView|ReplayBoard|replayer)\./, ['replayer-captures.spec.ts', 'mobile-fit.spec.ts']],
  [
    /^(src\/lib\/chess\/captures\.|tests\/captures\/|scripts\/check-captures\.)/,
    ['play-captures.spec.ts', 'replayer-captures.spec.ts'],
  ],
  [/^tests\/e2e\/helpers\/fake-engine\./, ['play-screen.spec.ts', 'play-captures.spec.ts', 'mobile-fit.spec.ts', 'play-resume.spec.ts', 'play-takeback.spec.ts']],
  /* The piece sets now draw the captured rows as well as the board. */
  [/^(public\/pieces\/|scripts\/build-pieces\.)/, ['themes.spec.ts', 'play-captures.spec.ts']],
  [/^src\/lib\/chess\/exercise\./, ['exercise.spec.ts', 'board-pointer.spec.ts']],
  [/^src\/lib\/chess\/replay\./, ['replayer.spec.ts', 'replayer-captures.spec.ts']],
  [/^src\/lib\/chess\//, ['exercise.spec.ts', 'replayer.spec.ts']],
  [/^src\/lib\/engine\//, ['play.spec.ts', 'engine-levels.spec.ts', 'play-takeback.spec.ts']],
  [/^src\/lib\/progress\./, ['exercise.spec.ts', 'tutorial.spec.ts', 'main-menu.spec.ts', 'mobile-app.spec.ts', 'resume.spec.ts', 'progression.spec.ts', 'play-takeback.spec.ts']],
  /* The journey table and the shared resolver (M3). Everything that reads
     `mcc:progress:v1` on a page now goes through these two. */
  [/^src\/lib\/journey\./, ['resume.spec.ts', 'main-menu.spec.ts', 'mobile-app.spec.ts']],
  /* E3 — the ledger, the ranks, the streak and the achievements. The policy
     and the catalogue builder are one feature with one spec; the surfaces that
     display them are mapped alongside their own specs below. */
  [/^src\/lib\/(points|scoreboard|score)\./, ['progression.spec.ts', 'grades.spec.ts']],
  /* v0.39 — grades and attendance points: the notice, the step labels, the
     "promus cette semaine" computation. */
  [
    /^(src\/lib\/(grade-notice-ui|step-labels|promotions)\.|src\/components\/grades\/)/,
    ['grades.spec.ts', 'progression.spec.ts', 'admin.spec.ts', 'themes.spec.ts'],
  ],
  [/^src\/components\/progress\/ScoreResolver\./, ['progression.spec.ts', 'resume.spec.ts']],
  [/^src\/styles\/score\./, ['progression.spec.ts', 'themes.spec.ts']],
  [/^src\/components\/progress\//, ['resume.spec.ts', 'main-menu.spec.ts', 'mobile-app.spec.ts']],
  [/^src\/lib\/theme\./, ['theme.spec.ts', 'themes.spec.ts']],
  [/^src\/lib\/motion\./, ['feel.spec.ts', 'motion.spec.ts']],
  /* ⚠️ `supabase.ts` now carries `deleteOwnAccount()`, so the erasure spec is
     mapped from it as well — the one path on this site that cannot be undone
     must not be able to change without its test running. */
  /* ⚠️ AND `markOnboarded()` — the first-run screen is the only caller, and the
     landing rule in the auth callback reads `onboarded_at` off the profile this
     module fetches. A change here moves where every new parent lands. */
  /* ⚠️ AND SINCE 0015 IT CARRIES THE PSEUDO PATH: registration, password
     sign-in, the password change and `landingAfterSignIn()` — the ONE rule
     deciding where all three doors put a reader. */
  [
    /^src\/lib\/(auth-flag|supabase)/,
    [
      'auth.spec.ts',
      'auth-disabled.spec.ts',
      'account-deletion.spec.ts',
      'onboarding.spec.ts',
      'pseudo-auth.spec.ts',
    ],
  ],
  /* The pseudo rules the browser mirrors from migration 0015. A change here
     breaks sign-in for every existing account, so it reaches the spec that
     pins the mirror against the database. */
  [/^src\/lib\/pseudo\./, ['pseudo-auth.spec.ts', 'auth.spec.ts', 'auth-disabled.spec.ts']],
  [
    /^src\/(components\/pages\/(SignupPage|PasswordPage)\.|pages\/(en\/)?(inscription|mot-de-passe)\/)/,
    ['pseudo-auth.spec.ts', 'auth.spec.ts', 'auth-disabled.spec.ts'],
  ],
  /* The welcome screen, its two routes, and the callback that decides between
     `/bienvenue/` and `/compte/`. ⚠️ `family.spec.ts` is here because skipping
     onboarding must leave the family section doing the whole job — guidance,
     not a gate — and that claim spans the two files. */
  [
    /^src\/(components\/pages\/OnboardingPage\.|pages\/(en\/)?bienvenue\/|pages\/auth\/callback\/)/,
    ['onboarding.spec.ts', 'family.spec.ts', 'auth.spec.ts', 'auth-disabled.spec.ts', 'pseudo-auth.spec.ts'],
  ],

  /* 0005 — the parent/child model. `child.ts` decides WHO progress belongs to,
     so it reaches the sync suite as well as its own; `progress-sync.ts` is the
     only writer of those rows. Both also touch the auth-off guarantee, because
     a guest must download none of it. */
  [
    /^src\/lib\/(child|progress-sync)\./,
    [
      'child-profiles.spec.ts',
      /* ⚠️ BOTH, and the split is the point: `child-profiles` proves the RLS
         boundary through PostgREST, `family` proves a browser can actually
         reach the controls. The add-a-child form was unreachable for two
         releases with the first of those fully green. */
      'family.spec.ts',
      'progress-sync.spec.ts',
      'auth.spec.ts',
      'auth-disabled.spec.ts',
    ],
  ],
  [
    /^src\/components\/account\//,
    ['child-profiles.spec.ts', 'family.spec.ts', 'auth.spec.ts', 'auth-disabled.spec.ts'],
  ],
  [
    /^src\/components\/pages\/AccountPage\./,
    [
      'account-deletion.spec.ts',
      'family.spec.ts',
      'auth.spec.ts',
      'admin.spec.ts',
      'pseudo-auth.spec.ts',
    ],
  ],
  /* The sign-up form. ⚠️ `auth.spec.ts` covers the honeypot, and the honeypot's
     one load-bearing behaviour is that it CLEARS itself so a false positive
     costs a parent one extra press rather than an email that never comes. */
  /* ⚠️ TWO DOORS SINCE v0.18.0: the pseudo form is primary and the magic
     link sits below it in a disclosure. A change here can break either. */
  [
    /^src\/components\/pages\/LoginPage\./,
    ['auth.spec.ts', 'auth-disabled.spec.ts', 'pseudo-auth.spec.ts'],
  ],
  [/^src\/styles\/family\./, ['family.spec.ts', 'themes.spec.ts']],
  [
    /^supabase\/migrations\//,
    [
      'account-deletion.spec.ts',
      'agenda.spec.ts',
      'child-profiles.spec.ts',
      'role-separation.spec.ts',
      'progress-sync.spec.ts',
      /* v2-S4 part 2 — the admin surfaces read every one of these tables. */
      'admin.spec.ts',
      /* 0011 hangs the rebuild trigger on `sessions` and 0012 adds the series
         label; this is the only spec that counts the trigger's firings. */
      'recurring-sessions.spec.ts',
      /* 0013 adds bookings, create_booking() and the cutoff. This is the
         only spec that proves the lock holds under concurrency and that a
         booking fires NO rebuild. */
      'booking.spec.ts',
      /* …and the surface a member actually taps. */
      'booking-ui.spec.ts',
      /* ⚠️ 0015 WRITES `auth.users` AND `auth.identities` DIRECTLY, which is
         Supabase-internal. This spec registers and signs in through the real
         endpoints — it is the only thing that would notice a GoTrue schema
         change before a Saturday at Dar Souiri does. */
      'pseudo-auth.spec.ts',
      /* 0016 — jetons, the catalogue and redemptions. The live proof. */
      'shop.spec.ts',
      'shop-ui.spec.ts',
      /* 0017 — the award read cursor and the two functions over it. */
      'award-notice.spec.ts',
      /* 0018 — the grade read cursor, and the register a family cannot write. */
      'grades.spec.ts',
    ],
  ],
  /* The recurrence expansion is pure and its spec runs with no credentials and
     in both flag shapes — so a change to it is always covered. */
  [/^src\/lib\/recurrence\./, ['recurring-sessions.spec.ts', 'admin.spec.ts']],

  /* v2-S4 part 2 — the admin surfaces.
     ⚠️ `ledger.ts` reaches BOTH specs on purpose: `progression.spec.ts` covers
     the student's own total and `admin.spec.ts` pins the two implementations
     equal. A change to the summation that only ran one of them would prove
     nothing about the thing the split exists to protect. */
  [/^src\/lib\/ledger\./, ['admin.spec.ts', 'progression.spec.ts', 'shop-ui.spec.ts', 'grades.spec.ts']],
  /* v0.34.0 points audit — the readers a PROF and a PARENT see. The row-cap
     pager, the admin list readers, and the surfaces printing a total or an
     "exercices résolus" count all reach the spec that seeds past the cap.
     `progress.ts` and the account page reach the sync suite because the
     device store's owner tag, guest-game count and sign-out release live there. */
  [
    /^src\/(lib\/(ledger|paged|admin)\.|components\/(account\/FamilySection|pages\/admin\/Admin(Student|Students|Dashboard)Page)\.)/,
    ['points-integrity.spec.ts'],
  ],
  [/^src\/lib\/progress(-sync)?\./, ['progress-sync.spec.ts', 'grades.spec.ts']],
  [/^src\/components\/pages\/AccountPage\./, ['progress-sync.spec.ts']],
  /* The offline sync check proves the logic; this spec proves it in a browser
     against real PostgREST and RLS. Both, whenever either half moves. */
  [/^(tests\/sync\/|scripts\/check-sync\.|src\/lib\/(child|paged)\.)/, ['progress-sync.spec.ts']],
  /* The share sheet: the dialog, its triggers, the committed codes, the
     generator, and the two places a trigger sits. */
  [
    /^(src\/components\/share\/|src\/data\/share-qr\.json|public\/share\/|scripts\/build-share-qr\.|tests\/e2e\/helpers\/qr\.|src\/components\/Footer\.|src\/components\/pages\/ClubPage\.)/,
    ['share.spec.ts'],
  ],
  [
    /^src\/lib\/admin\./,
    [
      'admin.spec.ts',
      'role-separation.spec.ts',
      'attendance-timing.spec.ts',
      'seance-du-jour.spec.ts',
      /* ⚠️ The session writers live here, and "one statement, one rebuild" is a
         property of THEM rather than of the trigger. A loop reintroduced in this
         file is invisible everywhere else. */
      'recurring-sessions.spec.ts',
    ],
  ],
  [/^src\/components\/admin\//, ['admin.spec.ts', 'auth-disabled.spec.ts', 'seance-du-jour.spec.ts']],
  /* « Séance du jour » — /admin/ itself: the register and the jetons on one
     screen, so a change re-runs the twenty-and-five pass and the old register. */
  [
    /^(src\/components\/pages\/admin\/AdminTodayPage\.|src\/lib\/today\.|src\/pages\/admin\/)/,
    ['seance-du-jour.spec.ts', 'admin.spec.ts', 'grades.spec.ts', 'auth-disabled.spec.ts'],
  ],
  /* ⚠️ The sessions page carries the attendance marker, whose SPEED is the
     design constraint of the whole feature — so a change to it re-measures
     rather than merely re-asserting that the buttons exist. */
  [
    /^src\/components\/pages\/admin\/AdminSessionsPage\./,
    [
      'admin.spec.ts',
      'attendance-timing.spec.ts',
      'auth-disabled.spec.ts',
      'recurring-sessions.spec.ts',
      /* its `#nouvelle` anchor is the empty day's way to create a session */
      'seance-du-jour.spec.ts',
    ],
  ],
  /* v0.42 — the jetons page picks the current session with the same chooser. */
  [/^src\/components\/pages\/admin\/AdminJetonsPage\./, ['seance-du-jour.spec.ts', 'shop-ui.spec.ts']],
  [/^src\/components\/pages\/admin\//, ['admin.spec.ts', 'auth-disabled.spec.ts']],
  [/^src\/styles\/admin\./, ['admin.spec.ts', 'themes.spec.ts', 'seance-du-jour.spec.ts']],

  /* i18n ROUTING, as distinct from the string tables above. */
  [/^src\/i18n\/paths\./, ['smoke.spec.ts', 'legal.spec.ts']],
  [/^src\/pages\//, ['smoke.spec.ts']],

  [/^src\/styles\/cards\./, ['exercise.spec.ts', 'tutorial.spec.ts', 'lessons.spec.ts', 'feel.spec.ts']],
  [/^src\/styles\//, ['themes.spec.ts', 'theme.spec.ts', 'feel.spec.ts']],

  [/^src\/layouts\//, ['smoke.spec.ts', 'mobile-app.spec.ts', 'pwa.spec.ts', 'mobile-fit.spec.ts', 'auth.spec.ts', 'resume.spec.ts']],
  /* ⚠️ THE BAR AND THE TRAIL ARE ONE FEATURE (M4). The bar says which SECTION
     you are in; the trail says how to leave the page you are on. Changing one
     without running the spec for the other is how the two halves of "where am
     I" drift apart — which is the state M4 found the site in. */
  [/^src\/components\/MobileNav\./, ['mobile-app.spec.ts', 'wayfinding.spec.ts', 'resume.spec.ts']],
  [/^src\/components\/nav\//, ['wayfinding.spec.ts', 'mobile-app.spec.ts']],
  /* Every page below a section landing carries a Trail, so any page component
     is a candidate for having lost it. */
  [/^src\/components\/pages\/(LearnHub|Me)Page\./, ['wayfinding.spec.ts', 'mobile-app.spec.ts']],
  /* E2 — the sound module and everything that can make one. `feel.spec.ts`
     rides along on the board views because a sound call sits next to the
     motion it accompanies. */
  [/^src\/lib\/sound\./, ['sound.spec.ts', 'exercise.spec.ts', 'play.spec.ts', 'theme.spec.ts']],
  [/^src\/components\/board\/(Exercise|Play)View\./, ['sound.spec.ts']],
  /* ⚠️ The site header mapped to NOTHING until the desktop-progress-nav
     session, so editing the navigation selected no specs at all — which is
     part of how `/progres/` came to be reachable on one layout only. Both
     files matter: mobile-app owns the breakpoint divergence and the
     bar-vs-header reachability rule, main-menu owns the shared `nav.*`
     labels the home menu reuses. */
  [/^src\/components\/(Header|SettingsLink|AccountButton)\./, ['mobile-app.spec.ts', 'main-menu.spec.ts', 'smoke.spec.ts', 'auth.spec.ts', 'resume.spec.ts']],
  [/^src\/components\/(CardGrid|NumberedCard|ProgressStates|LevelBadge)\./, ['exercise.spec.ts', 'tutorial.spec.ts', 'lessons.spec.ts', 'index-cards.spec.ts']],
  [/^src\/components\/home\//, ['main-menu.spec.ts', 'mobile-app.spec.ts', 'progression.spec.ts']],
  [/^src\/components\/pages\/HomePage\./, ['main-menu.spec.ts', 'mobile-app.spec.ts', 'resume.spec.ts', 'award-notice.spec.ts', 'grades.spec.ts']],
  /* v0.42 — the staff door, on home and /moi/: absent for guests and learners, in both shapes. */
  [
    /^src\/components\/(nav\/StaffEntry|pages\/HomePage|pages\/MePage)\./,
    ['staff-entry.spec.ts', 'auth-disabled.spec.ts', 'mobile-app.spec.ts'],
  ],
  /* 0019 — « Devoirs de la semaine »: the card, the prof screen, the catalogue, the OFF shape. */
  [
    /^(src\/components\/(homework\/|pages\/HomePage|pages\/MePage|pages\/admin\/AdminHomeworkPage|pages\/admin\/AdminTodayPage)|src\/lib\/(homework|homework-ui|journey|today)\.|src\/styles\/(homework|admin-homework)\.css|src\/pages\/\[catalogue\]|src\/pages\/admin\/devoirs\/|supabase\/migrations\/0019)/,
    ['homework.spec.ts', 'auth-disabled.spec.ts'],
  ],
  [/^src\/components\/pages\/(Trap|Exercice)Page\./, ['mobile-fit.spec.ts']],
  /* Both mount the facade — the two placements the one rule produces. */
  [/^src\/components\/pages\/(Trap|CourseDetail)Page\./, ['video.spec.ts']],
  [/^src\/components\/pages\/SettingsPage\./, ['theme.spec.ts', 'themes.spec.ts', 'sound.spec.ts']],
  /* ⚠️ THE LEGAL NOTICE AND THE FACADE ARE ONE FEATURE. `#video` on
     `/mentions-legales/` is what every facade links to and where the site
     states what pressing play sends to Google; renaming the section would
     break a link on every video page and nothing else would notice. */
  [/^src\/components\/pages\/LegalPage\./, ['legal.spec.ts', 'video.spec.ts']],

  /* The video facade — the component, its stylesheet and the poster pipeline.
     ⚠️ `pwa.spec.ts` rides along on the poster script: posters are files in
     `public/`, so they land in the precache manifest and their size is charged
     to every first visit. */
  [/^src\/components\/VideoFacade\./, ['video.spec.ts', 'mobile-fit.spec.ts', 'themes.spec.ts']],
  [/^src\/styles\/video\./, ['video.spec.ts', 'themes.spec.ts', 'feel.spec.ts']],
  [/^(scripts\/fetch-video-posters\.|public\/video\/)/, ['video.spec.ts', 'pwa.spec.ts']],
  /* ⚠️ THE FIXTURE GATE. `isListed` keeps test content off every index and
     every count, so a change here can put a fixture on `/pieges/` or make the
     trap count on `/apprendre/` one too high — neither of which looks wrong on
     the page. `index-cards.spec.ts` is the one that would catch a card with
     nowhere to go; `video.spec.ts` owns the reachability assertions. */
  [
    /^(src\/config\/fixtures\.|src\/content\/traps\/fixture-)/,
    ['video.spec.ts', 'index-cards.spec.ts', 'lessons.spec.ts', 'smoke.spec.ts'],
  ],
  [/^src\/components\/pages\/ProgressPage\./, ['mobile-app.spec.ts', 'resume.spec.ts', 'progression.spec.ts', 'progress-sync.spec.ts', 'play-takeback.spec.ts', 'grades.spec.ts']],
  [/^src\/components\/pages\/(Cours|Exercices|Pieges|TutorialIndex)Page\./, ['exercise.spec.ts', 'tutorial.spec.ts', 'lessons.spec.ts', 'resume.spec.ts', 'index-cards.spec.ts']],
  [/^src\/components\/pages\/ExercicesPage\./, ['exercise-filters.spec.ts']],
  /* Both consume the fixture predicates — the index draws the cards and the hub
     prints the count, and a fixture must appear in neither. */
  [/^src\/components\/pages\/(Pieges|LearnHub)Page\./, ['video.spec.ts']],
  [/^src\/components\/pages\/(Lesson|CourseDetail|TutorialStep)Page\./, ['lessons.spec.ts', 'tutorial.spec.ts', 'board-pointer.spec.ts']],
  /* 0016 — the shop and the jetons it spends. `shop.spec.ts` is the live proof
     that fake progress buys nothing (it needs only credentials); `shop-ui`
     drives every surface. */
  [
    /^(src\/lib\/(shop|shop-ui|boutique)\.|src\/components\/shop\/|src\/components\/pages\/Shop|src\/styles\/shop\.|src\/content\/boutique\/|src\/pages\/(en\/)?boutique\/)/,
    ['shop.spec.ts', 'shop-ui.spec.ts', 'mobile-app.spec.ts', 'wayfinding.spec.ts'],
  ],
  [
    /^src\/components\/pages\/admin\/Admin(Jetons|Shop)Page\./,
    ['shop-ui.spec.ts', 'admin.spec.ts', 'auth-disabled.spec.ts'],
  ],
  /* 0017 — the award notice, on home and /boutique/. */
  [
    /^(src\/lib\/award-notice(-ui)?\.|src\/components\/awards\/|src\/styles\/award-notice\.)/,
    ['award-notice.spec.ts', 'mobile-app.spec.ts', 'themes.spec.ts'],
  ],
  [/^src\/components\/pages\/ClubPage\./, ['shop-ui.spec.ts', 'wayfinding.spec.ts', 'mobile-app.spec.ts']],
  [/^src\/components\//, ['smoke.spec.ts']],

  [/^(scripts\/build-sw\.|public\/sw-navigation\.)/, ['pwa.spec.ts', 'sw-update.spec.ts']],
  [/^astro\.config\./, ['smoke.spec.ts', 'pwa.spec.ts', 'auth-disabled.spec.ts']],
];

/**
 * The spec files covering a set of changed repo-relative paths.
 *
 * Returns only specs that exist on disk, sorted — a mapping entry for a spec
 * that has been renamed must not fail the run it is meant to protect.
 */
export function specsFor(files, root) {
  const specs = new Set(['smoke.spec.ts']);
  for (const file of files) {
    /**
     * ⚠️ A SPEC YOU EDITED RUNS. This was missing until the
     * desktop-progress-nav session, which added eight tests to
     * `progression.spec.ts` and watched `test:branch` select three other
     * files and not that one. Writing a test the gate then declines to run is
     * the worst possible outcome: it looks like coverage and is not.
     *
     * Only top-level `tests/e2e/*.spec.ts` — a change under `helpers/` has no
     * single owning spec, and guessing one would be worse than the existing
     * behaviour of falling through to the source-path rules.
     */
    const own = /^tests\/e2e\/([^/]+\.spec\.ts)$/.exec(file.replace(/\\/g, '/'));
    if (own) specs.add(own[1]);

    for (const [pattern, list] of SPEC_MAP) {
      if (pattern.test(file)) for (const spec of list) specs.add(spec);
    }
  }
  return [...specs].filter((spec) => existsSync(join(root, 'tests/e2e', spec))).sort();
}
