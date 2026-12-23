/**
 * UI string tables.
 *
 * FR is the REFERENCE table. EN is typed against it (`Record<keyof typeof fr, string>`),
 * so a missing or misspelled English key is a compile error rather than a
 * French word surfacing on the English site.
 *
 * No component may hardcode a user-facing FR/EN string — everything public
 * goes through `t()`. Content strings (lesson titles, trap summaries) live in
 * the content collections' `*_fr` / `*_en` fields instead; this table is for
 * chrome only.
 */

import { DEFAULT_LOCALE, type Locale } from '@config/site';

const fr = {
  'nav.home': 'Accueil',
  'nav.courses': 'Cours',
  'nav.traps': "Pièges d'ouverture",
  'nav.exercises': 'Exercices',
  'nav.play': 'Jouer',
  'nav.agenda': 'Agenda',
  'nav.contact': 'Contact',
  'nav.about': 'À propos',
  'nav.group.learn': 'Apprendre',
  'nav.group.practise': "S'entraîner",
  'nav.group.club': 'Le club',
  'nav.basics': 'Les bases',
  /* ── The five SECTIONS (M4, revised) ──────────────────────────────────
     ⚠️ THESE ARE SECTIONS, NOT SHORTCUTS. Each has a landing screen, which is
     what makes a fifth bar entry defensible after M1 capped it at four: the
     bar stopped being a row of links to leaf pages and became a map of the
     site.

     ⚠️ "RÉGLAGES" LEFT THE BAR AND IS NOT GONE — it is inside Moi, where it
     always also lived, plus the desktop header gear and the footer. It held a
     slot as "the home of theme, language and sound", which is true and was
     still the weakest claim of the five: one page, reached rarely, sitting
     permanently in the most valuable strip of a phone screen. "Club" took the
     slot because the club itself — when it meets, how to reach it, what it is
     — had no home at all on a phone. `nav.settings` went with it; `/paramètres`
     is named by `me.settings.name` in the chooser that now owns it. */
  'nav.me': 'Moi',
  'nav.club': 'Club',
  /* The section landing, seen from inside the desktop "Apprendre" group —
     "Apprendre › Apprendre" would read as a mistake. */
  'nav.overview': 'Vue d’ensemble',

  /* ── The trail (M4) ───────────────────────────────────────────────────
     ⚠️ A BACK AFFORDANCE THAT DOES NOT SAY WHERE IT GOES IS A GUESS. Every
     page below a section landing names its PARENT — "‹ Exercices", "‹ Bien
     ouvrir une partie" — never a bare "Retour". The visible label is the
     parent's own name; this string is only the accessible one, which needs to
     say what the arrow means. */
  'trail.upTo': 'Remonter à %s',

  /* ── /apprendre — the learning chooser ──────────────────────────────── */
  'learn.title': 'Apprendre',
  'learn.intro': 'Trois façons d’avancer. Commence où tu veux, reviens quand tu veux.',
  'learn.lessons.name': 'Leçons',
  'learn.lessons.body': 'Des cours progressifs, du déplacement des pièces aux finales de tours.',
  'learn.traps.name': 'Pièges',
  'learn.traps.body': 'Les pièges d’ouverture classiques : comment les poser, comment ne pas y tomber.',
  'learn.exercises.name': 'Exercices',
  'learn.exercises.body': 'Des positions à résoudre sur un échiquier, avec un indice si tu bloques.',
  'learn.basics.name': 'Les bases',
  'learn.basics.body': 'Jamais joué ? Treize étapes courtes et tu sais jouer une partie.',
  /* ⚠️ COUNTS, NOT PERCENTAGES. A reader mid-pass needs to know how much is
     LEFT, which a percentage makes them work out — the same rule the
     attendance summary follows. */
  'learn.progress.lessons': '%s sur %s leçons terminées',
  'learn.progress.exercises': '%s sur %s exercices résolus',
  'learn.progress.traps': '%s sur %s pièges lus',
  'learn.progress.steps': '%s sur %s étapes terminées',
  'learn.progress.none': 'Pas encore commencé',
  /* ⚠️ A FACT, NOT A TALLY. Nothing records that a trap has been READ — traps
     are reading material and progress.ts tracks solving — so this card says
     how many there are rather than inventing a "read" key to fill the slot.
     A bare number with no unit was the first attempt and read as a bug. */
  'learn.traps.count': '%s pièges à découvrir',

  /* ── /moi — the personal chooser ────────────────────────────────────── */
  'me.title': 'Moi',
  'me.intro': 'Ta progression et ton compte.',
  'me.progress.name': 'Ma progression',
  'me.progress.body': 'Ce que tu as terminé, tes points et ton rang.',
  'me.account.name': 'Mon compte',
  'me.account.body': 'Les profils de ce compte, tes réglages et la suppression.',
  /* ⚠️ SIGNED OUT, "MOI" LEADS TO LA CONNEXION RATHER QUE DE DISPARAÎTRE. A bar
     whose shape changes is a bar you cannot learn, so the entry and the card
     both stay put and only the sentence underneath changes. */
  'me.account.signedOut': 'Se connecter pour retrouver ta progression sur tous tes appareils.',
  'me.settings.name': 'Réglages',
  'me.settings.body': 'Thème, langue et sons.',

  /* ── /club — the club chooser ───────────────────────────────────────────
     ⚠️ THE ONE SECTION THAT IS NOT ABOUT LEARNING. Everything else in the bar
     is the site; this is the club — when it meets, how to reach it, and what
     it actually is. On a phone that had no home at all: the agenda and contact
     sat under "Le club" in the desktop header and nowhere below 768px. */
  'club.title': 'Le club',
  'club.intro': 'Quand on se retrouve, comment nous joindre, et qui nous sommes.',
  'club.agenda.name': 'Agenda',
  'club.agenda.body': 'Les prochaines séances, avec le lieu et l’horaire.',
  'club.contact.name': 'Contact',
  'club.contact.body': 'Nous écrire sur WhatsApp, ou nous suivre sur Instagram.',
  'club.about.name': 'À propos',
  'club.about.body': 'Le club, l’association qui le porte, et comment nous rejoindre.',
  /* ⚠️ A FACT, NOT A TALLY — the same rule as `learn.traps.count`. Nothing
     tracks "sessions attended" for a guest, so the card states what is coming
     rather than inventing a counter to fill the slot. */
  'club.agenda.count': '%s séances annoncées',
  'club.agenda.none': 'Aucune séance annoncée pour l’instant',

  /* ── /a-propos ──────────────────────────────────────────────────────────
     ⚠️ EVERY FACT HERE THAT COULD MOVE IS DATA, NOT PROSE. The venue, the
     WhatsApp number and the association's handle come from `src/config/site.ts`
     through the page, never from these strings — venue portability is a hard
     rule and a sentence naming Dar Souiri would break it silently. What lives
     here is only the wording around those values. */
  'about.title': 'À propos',
  'about.intro': 'Un club d’échecs à Essaouira, et un site pour continuer entre les séances.',
  'about.club.heading': 'Le club',
  'about.club.body':
    'Le Mogador Chess Club réunit chaque semaine des joueuses et des joueurs de tous niveaux, des débutants complets aux joueurs de club. Les séances sont encadrées, le matériel est fourni, et il n’est pas nécessaire de savoir jouer pour venir la première fois.',
  'about.who.heading': 'Pour qui',
  'about.who.body':
    'Le club accueille surtout des enfants et des adolescents, et les adultes sont les bienvenus. On y vient pour apprendre, pour jouer, ou simplement pour voir.',
  'about.site.heading': 'Et ce site',
  'about.site.body':
    'Ce site existe pour la semaine entre deux séances : des cours progressifs, une bibliothèque de pièges d’ouverture, des exercices à résoudre et une partie contre l’ordinateur. Tout fonctionne sans compte, et rien n’est envoyé nulle part.',
  'about.association.heading': 'L’association',
  'about.association.body':
    'Le club est porté par l’Association Essaouira Mogador, qui accueille les séances et soutient le projet.',
  'about.join.heading': 'Nous rejoindre',
  'about.join.body':
    'Le plus simple est de venir à une séance — l’agenda dit quand et où. Pour poser une question avant, écrivez-nous.',
  'about.join.agenda': 'Voir l’agenda',
  'about.join.contact': 'Nous contacter',

  'nav.label': 'Navigation principale',
  'nav.skipToContent': 'Aller au contenu principal',

  'lang.switchTo': 'English',
  'lang.label': 'Changer de langue',

  'home.title': 'Mogador Chess Club',
  'home.intro':
    "Le club d'échecs d'Essaouira. Des cours progressifs, une bibliothèque de pièges d'ouverture, et des exercices pour s'entraîner — en français comme en anglais.",
  /* ── The beginner tutorial ───────────────────────────────────────── */
  'tutorial.title': 'Apprendre les bases',
  'tutorial.intro':
    "Tu n'as jamais joué aux échecs ? Commence ici. Treize étapes courtes, un échiquier à chaque fois, et tu sauras jouer une partie complète.",
  'tutorial.homeCta': 'Nouveau aux échecs ? Commence ici',
  'tutorial.prerequisite': 'Jamais joué ? Commence par apprendre les bases.',
  'tutorial.step': 'Étape',
  'tutorial.of': 'sur',
  'tutorial.prev': 'Précédent',
  'tutorial.next': 'Suivant',
  'tutorial.backToIndex': 'Toutes les étapes',
  'nav.backToCourse': 'Toutes les leçons',
  'nav.whatNext': 'Et maintenant ?',
  'nav.toTraps': 'Les pièges d’ouverture',
  'tutorial.yourTurn': 'Essaie toi-même',
  'tutorial.done': 'Terminé',
  'tutorial.finished.title': 'Tu connais les règles.',
  'tutorial.finished.body':
    'Tu peux maintenant jouer une partie complète. La suite : les exercices pour t’entraîner, ou une partie contre l’ordinateur.',
  'tutorial.toExercises': "Passer aux exercices",
  'tutorial.toPlay': "Jouer contre l'ordinateur",

  'home.cta.play': 'Jouer',
  'home.cta.traps': 'Découvrir les pièges',

  /* The three pillars. Order is the learning path, not the nav order:
     you learn, then you drill, then you play. */
  /* ── The main menu (E5) ──────────────────────────────────────────
     ⚠️ The menu entries themselves DO NOT get their own strings. They reuse
     `nav.*` verbatim, because two different names for the same destination
     reads as two different sites. Only the entries with no nav counterpart
     are declared here. */
  /* ── Mobile app shell (M1/M2) ────────────────────────────────────────
     ⚠️ The bottom bar reuses `nav.*` labels wherever one exists, for the same
     reason the E5 menu does: two names for one destination reads as two
     sites. Only "Progrès", which has no nav counterpart, is declared here. */
  'nav.progress': 'Progrès',
  'nav.mobile': 'Navigation principale',

  /* ── The mobile dashboard (M2) ───────────────────────────────────────
     These are CARD titles, not menu labels: a card has room for a verb and a
     line of explanation, and the E5 identical-labels rule is about the menu.
     The bar above still borrows the nav's words. */
  'home.dash.play.title': 'Jouer une partie',
  'home.dash.play.text': "Contre l'ordinateur, dans le navigateur. Trois niveaux.",
  'home.dash.resume.title': 'Reprendre',
  'home.dash.resume.progress': '%s / %s étapes',
  'home.dash.basics.title': 'Apprendre les bases',
  'home.dash.basics.text': 'Treize étapes courtes, depuis zéro.',
  'home.dash.playShort.title': 'Jouer',
  'home.dash.playShort.text': "Une partie contre l'ordinateur.",
  'home.dash.practise.title': "S'entraîner",
  'home.dash.practise.text': 'Des positions à résoudre.',
  'home.dash.stats.solved': 'résolus',
  'home.dash.stats.lessons': 'leçons',
  'home.dash.stats.rank': 'Rang',
  'home.dash.stats.soon': 'bientôt',
  'home.dash.next.title': 'Prochaine séance',
  'home.dash.next.none': "Aucune séance annoncée pour l'instant.",

  /* ── The local progress view ─────────────────────────────────────── */
  'progress.title': 'Progrès',
  'progress.intro':
    "Ce que vous avez terminé. Tout est enregistré sur cet appareil uniquement — rien n'est envoyé nulle part.",
  'progress.basics': 'Les bases',
  'progress.courses': 'Cours',
  'progress.exercises': 'Exercices',
  'progress.of': 'sur',
  /* ── The section headings (M3) ──────────────────────────────────────
     `progress.empty`, `progress.emptyCta`, `progress.continue` and
     `progress.done` were removed with the old shape. The empty state is no
     longer a sentence and a button: the page now shows real counts at zero
     and names the first three things to do, which is a truer answer than
     "vous n'avez rien commencé" and is the same markup a returning reader
     sees. The way back in is the shared resume card. */
  'progress.sections.done': 'Ce que vous avez terminé',
  'progress.sections.byLevel': 'Exercices par niveau',
  'progress.sections.byTheme': 'Exercices par thème',
  'progress.sections.next': 'La suite',
  'progress.allDone': 'Vous avez tout terminé. Bravo.',
  'progress.rank': 'Rang et points',

  /* ══ E3 — rangs, points, séries, accomplissements ════════════════════════
     The ranks are the piece values, which is the direction's own proposal
     (§ B1) and is why the Cours 1 lesson "la valeur des pièces" gains a second
     meaning. They are NOT translated as words — a "Pion" is a "Pawn" — because
     these are the pieces, and the English page says so. */
  'score.rank.pion': 'Pion',
  'score.rank.cavalier': 'Cavalier',
  'score.rank.fou': 'Fou',
  'score.rank.tour': 'Tour',
  'score.rank.dame': 'Dame',
  /* ══ v0.39 — six grades above the pieces. A learner reads "Capitaine, Fou":
     the grade, then the piece walked inside it. The pattern is a whole phrase
     (grade, piece) so a language that wants the other order can have it. */
  'score.grade.fantassin': 'Fantassin',
  'score.grade.ecuyer': 'Écuyer',
  'score.grade.capitaine': 'Capitaine',
  'score.grade.commandant': 'Commandant',
  'score.grade.stratege': 'Stratège',
  'score.grade.general': 'Général',
  'score.step': '%s, %s',
  /* The three plain lines under the rank. Learning is everything done on the
     site; attendance is the register a prof keeps. */
  'score.line.learning': 'Apprentissage',
  'score.line.games': 'Parties gagnées',
  'score.line.attendance': 'Présence au club',
  'score.line.attendanceNote': '25 points par séance où l’on est marqué présent.',
  /* The promotion notice. ⚠️ No pronoun for the reader (CF54): a parent may
     be the one reading it. */
  'grade.title': 'Nouveau grade',
  'grade.body': '{name} passe au grade de {grade}.',
  'grade.body.guest': 'Nouveau grade atteint : {grade}.',
  'grade.read': 'Compris',
  'grade.read.aria': 'Compris — ne plus annoncer ce grade',
  'grade.saving': 'Un instant…',
  'grade.failed': 'Pas enregistré. Réessayez dans un instant.',
  /* ── « Devoirs de la semaine » (0019) — the learner's card ──────────── */
  'homework.title': 'Devoirs de la semaine',
  'homework.due': 'Pour le {date}',
  'homework.lesson': 'Leçon',
  'homework.exercise': 'Exercice',
  'homework.done': 'fait',
  'homework.todo': 'à faire',
  'homework.progress': '{done} sur {total} faits',
  'homework.complete': 'Tout est fait. Bravo !',
  'homework.review': 'Revoir la liste',
  'homework.indicative': 'Coché d’après la progression enregistrée.',

  'score.title': 'Rang',
  'score.points': 'points',
  'score.pointsLabel': 'Points',
  /* "encore %s points avant Tour" — the gap, never a percentage. A number of
     points maps onto something the reader can DO; a percentage does not. */
  'score.next': 'encore %s points avant %s',
  'score.top': 'Rang le plus élevé atteint.',
  'score.breakdown': 'D’où viennent les points',
  'score.source.basics': 'Les bases',
  'score.source.lessons': 'Leçons',
  'score.source.exercises': 'Exercices',
  'score.source.games': 'Parties gagnées',
  /* ⚠️ v2-S4 — "attribués par ton prof" must read as a DIFFERENT KIND of point,
     not a bigger one. A student who cannot tell what they earned from what they
     were given loses the meaning of both. Tutoiement here and nowhere else on
     the site is deliberate: this is the one line addressed to the child rather
     than to the reader in general. */
  'score.earnedTitle': 'Points gagnés',
  'score.streak.title': 'Série en cours',
  /* ⚠️ "dans cette session" is load-bearing wording. It tells the reader the
     number is not a record being kept about them, which is exactly why there
     is no daily streak — see progress.ts. */
  'score.streak.value': '%s exercices d’affilée dans cette session',
  /* ── The game history (/progres/) ───────────────────────────────────────
     ⚠️ IT NAMES THE OUTCOME PLAINLY AND DOES NOT DRESS UP A LOSS. Critical
     Feature 35: a loss costs nothing and is read by no scoring rule. A history
     that said "défaite" in red, or hid losses, would turn a record of play into
     a record of failure — which is the one thing this site's progression rules
     exist to prevent. Wins are not congratulated here either; the points block
     above already does that. */
  /* ── The weekly habit mark (/progres/) ───────────────────────────────────
     ⚠️ IT COUNTS PRESENCES AND NEVER A STREAK, and the wording is where that
     is either kept or thrown away. There is no "vous avez perdu votre série",
     because there is no série: a missed week is a week not in the list, and
     costs one mark rather than a run. Critical Feature 34 rules out a daily
     streak for exactly this reason and a consecutive-WEEK counter would
     reintroduce it in the club's own rhythm.

     ⚠️ THE UNMARKED WEEK IS AN INVITATION WITH AN ACTION IN IT, not a scold and
     not a blank. "Un exercice ou une partie" tells a student precisely what
     would mark it, which is the difference between encouragement and nagging. */
  'habit.title': 'Tes semaines',
  'habit.intro': 'Une semaine est marquée dès que tu résous un exercice ou joues une partie.',
  'habit.count': '%s semaines',
  'habit.countOne': '1 semaine',
  'habit.thisWeek.done': 'Cette semaine est marquée.',
  'habit.thisWeek.open': 'Un exercice ou une partie, et cette semaine est marquée.',
  'habit.none': 'Aucune semaine marquée pour l’instant — la première t’attend.',
  'games.title': 'Tes parties',
  'games.intro': 'Les parties jouées contre l’ordinateur, la plus récente en premier.',
  'games.none': 'Aucune partie pour l’instant. Une partie contre l’ordinateur, et elle apparaîtra ici.',
  'games.win': 'Gagnée',
  'games.draw': 'Nulle',
  'games.loss': 'Perdue',
  'games.takenBack': 'coup annulé, sans points',
  /* "%s parties" — the count above the list. */
  'games.count': '%s parties',
  'games.countOne': '1 partie',
  /* Shown when the log is full and older games have fallen off the end. */
  'games.trimmed': 'Les %s dernières.',
  /* Games counted from before dates were kept (legacy counters, or guest play
     carried up at sign-in): listed apart, never given an invented day. */
  'games.undated.title': 'Sans date',
  'games.undated.intro': 'Ces parties comptent, mais leur jour n’a pas été noté : elles datent d’avant que le site l’enregistre, ou d’avant ta connexion.',
  'score.achievements': 'Accomplissements',
  'score.achievements.count': '%s sur %s',
  'score.achievements.locked': 'Pas encore',
  'score.toast.earned': 'Accomplissement',

  'score.ach.firstMate': 'Premier mat',
  'score.ach.tenExercises': 'Dix exercices résolus',
  'score.ach.streakFive': 'Cinq d’affilée',
  'score.ach.allMates': 'Tous les mats élémentaires',
  'score.ach.courseComplete': 'Un cours terminé',
  'score.ach.winDebutant': 'Première victoire — Débutant',
  'score.ach.winIntermediaire': 'Première victoire — Intermédiaire',
  'score.ach.winAvance': 'Première victoire — Avancé',

  /* ⚠️ THE HONESTY NOTE, AND IT STAYS. Points are derived from local records
     and localStorage is editable — see CLAUDE.md → anti-cheat. Saying so is
     cheaper than pretending otherwise, and it is the same posture as
     `progress.cleared` directly below it. */
  'score.local':
    'Rang et points sont calculés sur cet appareil, à partir de ce que vous avez résolu.',
  'progress.noJs':
    "L'affichage de la progression a besoin de JavaScript : elle est lue depuis cet appareil.",
  'progress.cleared':
    'Si vous videz les données du navigateur, cette progression disparaît. Elle ne vit que sur cet appareil.',

  /* The three card states (M3). "none" is deliberately the quietest wording on
     the card: it is what every first visitor sees, and an index that shouts it
     reads as a list of failures rather than a list of things to do. */
  'progress.state.none': 'Pas encore commencé',
  'progress.state.started': 'En cours',
  'progress.state.solved': 'Résolu',
  'progress.state.lessonDone': 'Terminé',

  /* The tally under a resume card. Deliberately units-free — the same card
     stands for tutorial steps on one page, lessons on another and exercises
     on a third, and `home.dash.resume.progress` already says "étapes" where
     the journey really is the steps. */
  'progress.countPattern': '%s / %s terminés',

  'menu.label': 'Menu principal',
  'menu.resume': 'Reprendre',
  /* Announced instead of the bare label once resolved, so a screen-reader user
     hears WHERE they are being resumed to. `%s` is the step title. */
  'menu.resume.aria': 'Reprendre — %s',
  'menu.more': 'En savoir plus',
  'home.about.title': 'Un club, et un site pour apprendre entre les séances',
  'home.about.lede':
    "Le Mogador Chess Club enseigne les échecs à Essaouira, aux enfants comme aux adultes. Ce site prolonge les séances : des cours progressifs, une bibliothèque de pièges d'ouverture, des exercices interactifs et une partie contre l'ordinateur — gratuitement, en français comme en anglais, sans compte et sans publicité.",
  'home.about.cta': 'Commencer par les bases',
  'home.pillars.title': 'Trois façons de progresser',
  'home.pillar.learn.title': 'Apprendre',
  'home.pillar.learn.text':
    "Des leçons progressives, du déplacement des pièces jusqu'aux finales.",
  'home.pillar.practise.title': "S'entraîner",
  'home.pillar.practise.text':
    'Des positions à résoudre sur un échiquier interactif, avec indice et solution.',
  'home.pillar.play.title': 'Jouer',
  'home.pillar.play.text':
    "Une partie contre l'ordinateur, directement dans le navigateur. Trois niveaux.",

  'courses.title': 'Cours',
  'courses.intro': "Des leçons progressives, du premier déplacement de pièce à la finale de tours.",

  'traps.title': "Pièges d'ouverture",
  'traps.intro':
    "Les pièges classiques : comment les poser, et surtout comment ne pas tomber dedans.",
  'traps.themes': 'Thèmes',
  'traps.share': 'Partager sur WhatsApp',
  'traps.backToIndex': 'Tous les pièges',

  'replay.board': "Échiquier — position après le coup affiché",
  'replay.start': 'Position de départ',
  'replay.prev': 'Coup précédent',
  'replay.next': 'Coup suivant',
  'replay.end': 'Position finale',
  'replay.moveList': 'Liste des coups',
  'replay.controls': 'Navigation dans la partie',
  'replay.jumpTo': 'Aller au coup',
  'replay.commentary': 'Commentaire',
  'replay.intro': "Utilisez les flèches ← et → du clavier, ou cliquez un coup dans la liste.",
  'replay.launch': 'Lancer la démonstration',
  'board.tag.demo': 'Démonstration — utilise les flèches',
  'board.tag.exercise': 'À toi de jouer',
  'replay.checkmate': 'Échec et mat',
  'replay.startLabel': 'Départ',

  'exercises.title': 'Exercices',
  'exercises.intro': "Des positions à résoudre sur l'échiquier, avec indice et correction.",
  'exercises.moveCount.one': 'coup',
  'exercises.moveCount.other': 'coups',
  'exercises.solved': 'Résolu',
  'exercises.unsolved': 'À résoudre',
  'exercises.backToIndex': 'Tous les exercices',
  'exercises.share': 'Partager sur WhatsApp',

  'exercise.board': 'Échiquier — position à résoudre',
  'exercise.loading': "Chargement de l'échiquier…",
  'exercise.status': 'État de la résolution',
  'exercise.turn.white': 'Aux blancs de jouer',
  'exercise.turn.black': 'Aux noirs de jouer',
  'exercise.instructions':
    "Jouez votre coup sur l'échiquier : glissez une pièce, ou touchez-la puis touchez sa case d'arrivée.",
  'exercise.step': 'Coup',
  'exercise.attempts': 'Essais',
  'exercise.hint.show': "Afficher l'indice",
  'exercise.hint.heading': 'Indice',
  'exercise.correct': 'Bien joué.',
  /* onlyMove: true — the stored line really is the only one that works. */
  'exercise.wrong': "Ce n'est pas le bon coup. Réessayez.",
  /* WHY, not just THAT. The move reached the judge, so it was legal — the site
     knows that and should say it, rather than leaving a beginner to wonder
     whether they attempted something the rules forbid. */
  'exercise.wrong.reason':
    "Ce coup est légal, mais il ne fait pas ce qu'on cherche ici.",
  /* onlyMove: false — see the validation rule in CLAUDE.md. We do NOT say
     "faux": another move may well win, and we cannot yet prove otherwise. */
  'exercise.offLine': "Ce n'est pas la ligne que nous avions en tête. Réessayez.",
  'exercise.offLine.note':
    "D'autres coups gagnent peut-être aussi : le site ne sait pas encore les vérifier, et ne les comptera donc jamais comme des fautes.",
  'exercise.solved': 'Exercice résolu',
  'exercise.solved.again': 'Déjà résolu — vous pouvez le refaire.',
  /* ── The one-time sound invitation (E2) ───────────────────────────────
     Offered once, at the first solve, and never again whichever button is
     pressed. The wording says what it costs ("courts") and where to undo it,
     because an offer that hides its off switch is not discreet, it is sly. */
  'sound.invite.question': 'Activer les sons ?',
  'sound.invite.detail':
    "Des sons courts pendant les exercices. Vous pouvez les couper à tout moment dans Paramètres.",
  'sound.invite.accept': 'Activer',
  'sound.invite.decline': 'Non merci',
  'sound.invite.accepted': 'Son activé. Réglable dans Paramètres.',
  /* E3. Shown only when there is something to show: a re-solve awards nothing
     and prints nothing, rather than "+0 points" — which would read as a mark
     out of ten rather than as the absence of a reward. */
  'exercise.points': '+%s points',
  'exercise.streak': '%s d’affilée',
  'exercise.retry': 'Recommencer',
  'exercise.promotion.heading': 'Promouvoir le pion en :',
  'exercise.promotion.queen': 'Dame',
  'exercise.promotion.rook': 'Tour',
  'exercise.promotion.bishop': 'Fou',
  'exercise.promotion.knight': 'Cavalier',
  'exercise.promotion.cancel': 'Annuler',
  'exercise.solution.heading': 'La solution',
  'exercise.solution.hint': 'Cliquez un coup pour revoir la position.',

  /* Keyboard move entry — the alternative to dragging a piece. */
  'move.label': 'Jouer un coup au clavier',
  'move.placeholder': 'Fc4, Cxe5, O-O, f1c4…',
  'move.submit': 'Jouer',
  /* R roi, D dame, T tour, F fou, C cavalier — the French piece letters. */
  'move.help':
    "Notation française (Fc4, Cxe5, O-O), anglaise (Bc4, Nxe5) ou par cases (f1c4). Majuscules : R roi, D dame, T tour, F fou, C cavalier.",
  'move.error.unreadable': "Coup non compris. Essayez « Fc4 », « Cxe5 » ou « f1c4 ».",
  'move.error.illegal': "Ce coup n'est pas possible dans cette position.",
  'move.error.empty': 'Écrivez un coup avant de valider.',

  'play.title': "Jouer contre l'ordinateur",
  'play.intro':
    "Une partie complète contre Stockfish, dans votre navigateur. Rien n'est envoyé nulle part : le moteur tourne sur votre appareil.",
  'play.setup.heading': 'Votre partie',
  'play.colour.legend': 'Vos pièces',
  'play.colour.white': 'Les blancs',
  'play.colour.black': 'Les noirs',
  'play.level.legend': 'Niveau de l’ordinateur',
  'play.start': 'Commencer la partie',
  /* The engine is ~3,6 Mo and is fetched only when this button is pressed. */
  'play.start.note':
    "Le moteur (environ 3,6 Mo) est téléchargé au moment où vous commencez, jamais avant.",
  'play.loading': 'Chargement du moteur…',
  'play.loadError':
    "Le moteur n'a pas pu être chargé. Vérifiez votre connexion et réessayez.",
  'play.retryLoad': 'Réessayer',
  'play.thinking': "L'ordinateur réfléchit…",
  'play.yourTurn': 'À vous de jouer',
  'play.board': 'Échiquier — partie contre l’ordinateur',
  'play.moveList': 'Les coups',
  'play.resign': 'Abandonner',
  'play.newGame': 'Nouvelle partie',
  'play.status': 'État de la partie',
  'play.result.youWin': 'Vous gagnez.',
  'play.result.youLose': 'L’ordinateur gagne.',
  'play.result.checkmate': 'Échec et mat',
  'play.result.stalemate': 'Pat — la partie est nulle.',
  'play.result.draw': 'Partie nulle.',
  'play.result.repetition': 'Nulle par répétition.',
  'play.result.material': 'Nulle : matériel insuffisant pour mater.',
  'play.result.fiftyMove': 'Nulle par la règle des cinquante coups.',
  'play.result.resigned': 'Vous avez abandonné.',
  'play.check': 'Échec',
  // Full screen (v0.36). The toggle's two states; Escape also leaves.
  'play.screen.enter': 'Plein écran',
  'play.screen.exit': 'Quitter le plein écran',
  // Captured pieces (v0.36) — the sentence a screen reader hears for each row.
  // "{list}" is built from the names below: "dame, deux pions".
  'play.captures.white': 'Les blancs ont pris : {list}',
  'play.captures.black': 'Les noirs ont pris : {list}',
  'play.captures.whiteNone': 'Les blancs n’ont rien pris',
  'play.captures.blackNone': 'Les noirs n’ont rien pris',
  'play.captures.ahead': 'Avance matérielle : {n}',
  // A game in progress, offered back after a reload (v0.38).
  'play.resume.heading': 'Partie en cours',
  'play.resume.continue': 'Reprendre la partie',
  'play.resume.movesOne': '1 coup',
  'play.resume.movesMany': '{n} coups',
  // Take back a move — Débutant only (v0.38). The warning is said BEFORE the
  // first take-back of a game applies, in one plain sentence.
  'play.takeback': 'Annuler le coup',
  'play.takeback.warning': 'Une partie où l’on annule un coup ne rapporte pas de points.',
  'play.takeback.confirm': 'Annuler quand même',
  'play.takeback.keep': 'Garder le coup',
  'play.takeback.marked': 'Coup annulé : cette partie ne rapportera pas de points.',
  'piece.queen.one': 'dame',
  'piece.queen.many': 'dames',
  'piece.rook.one': 'tour',
  'piece.rook.many': 'tours',
  'piece.bishop.one': 'fou',
  'piece.bishop.many': 'fous',
  'piece.knight.one': 'cavalier',
  'piece.knight.many': 'cavaliers',
  'piece.pawn.one': 'pion',
  'piece.pawn.many': 'pions',
  // At most eight of a kind can be taken (a promoted piece counts as a pawn).
  'number.2': 'deux',
  'number.3': 'trois',
  'number.4': 'quatre',
  'number.5': 'cinq',
  'number.6': 'six',
  'number.7': 'sept',
  'number.8': 'huit',

  'agenda.title': 'Agenda',
  'agenda.intro': 'Les prochaines séances du club.',
  'agenda.empty': 'Aucune séance programmée pour le moment.',
  /* ⚠️ A WORD, NOT A COLOUR. A cancelled session stays on the agenda so nobody
     wonders whether they misremembered — which only works if it SAYS so. */
  'agenda.cancelled': 'Séance annulée',

  /* ── Réservation (0013) ───────────────────────────────────────────────
     ⚠️ EVERY `booking.code.*` KEY MIRRORS A CODE RETURNED BY
     `create_booking()` / `cancel_booking()`. The database returns a code and
     never a sentence, precisely so both languages exist — see src/lib/booking.ts.
     A code with no key here would render as `booking.code.error`, which is a
     refusal the reader can act on; it must never be a silent no-op. */
  'booking.places': 'places restantes',
  'booking.places.one': 'place restante',
  'booking.capacity': '{n} places',
  'booking.full': 'Complet',
  'booking.book': 'Réserver',
  'booking.booking': 'Réservation…',
  'booking.booked': 'Réservé',
  'booking.cancel': 'Annuler',
  'booking.cancelling': 'Annulation…',
  'booking.signedOut': 'Connectez-vous pour réserver une place.',
  'booking.signIn': 'Se connecter',
  'booking.noChildren': 'Ajoutez un profil pour réserver une place.',
  'booking.forWhom': 'Pour qui ?',
  /* ⚠️ The cutoff is mirrored from the database rule, never invented here. */
  'booking.cutoff': 'Annulation possible jusqu’à 2 h avant la séance.',
  'booking.cutoffPassed': 'Trop tard pour annuler — prévenez le club.',
  'booking.sessionCancelled': 'La séance a été annulée.',
  'booking.youCancelled': 'Vous avez annulé cette réservation.',

  'booking.code.ok': 'C’est réservé.',
  /* ⚠️ THE STALE-PAGE SENTENCE. `/agenda/` is baked, so a reader can press a
     button that a moment ago said there was room. This is what they must read
     — never a silent failure. */
  'booking.code.full': 'Cette séance est complète.',
  'booking.code.already': 'Cette place est déjà réservée.',
  'booking.code.past': 'Cette séance a déjà commencé.',
  'booking.code.too_late': 'Trop tard pour annuler — prévenez le club.',
  'booking.code.not_published': 'Cette séance n’est plus ouverte à la réservation.',
  'booking.code.forbidden': 'Vous ne pouvez pas réserver pour ce profil.',
  'booking.code.no_session': 'Cette séance n’existe plus.',
  'booking.code.no_booking': 'Cette réservation n’existe plus.',
  'booking.code.error': 'La réservation n’a pas pu aboutir. Réessayez.',

  /* ── Boutique (0016) ─────────────────────────────────────────────────
     ⚠️ "JETONS", NEVER "POINTS". Points are the rank; jetons are what the
     shop spends, and a prof gives them. The two words must never share a
     sentence as if they were one number. ⚠️ No venue name here — "au club"
     only (Critical Feature 1). ⚠️ The shop's own copy says "vous": an order
     is an account's act, like a booking. */
  'nav.shop': 'Boutique',
  'club.shop.name': 'Boutique',
  'club.shop.body': 'Des objets du club, à échanger contre les jetons donnés en séance.',
  'club.shop.soon': 'Ouverture prochaine',
  'club.shop.count': '%s objets',
  'shop.title': 'Boutique',
  'shop.intro':
    'De petits objets fabriqués pour le club, à échanger contre des jetons ou à acheter.',
  'shop.jetons': 'jetons',
  'shop.jeton': 'jeton',
  'shop.soon.title': 'La boutique ouvre bientôt',
  'shop.soon.body':
    'Aucun objet n’est encore en vente. Quand les premiers arriveront, vous pourrez les obtenir de trois façons.',
  'shop.soon.earned':
    'Les jetons déjà reçus comptent : rien n’est perdu en attendant l’ouverture.',
  'shop.paths.title': 'Trois façons d’obtenir un objet',
  'shop.path.jetons.name': 'Avec des jetons',
  'shop.path.jetons.body':
    'Les petits objets s’échangent contre des jetons, et se récupèrent en main propre au club.',
  'shop.path.whatsapp.name': 'Sur WhatsApp, en espèces',
  'shop.path.whatsapp.body':
    'Vos jetons font baisser le prix, jusqu’à 25 % (1 jeton = 1 DH). Le reste se règle en espèces au club.',
  'shop.path.card.name': 'Par carte',
  'shop.path.card.body': 'Sur le site de Nachi3D Labs. Aucun paiement ne passe par ce site.',
  'shop.jetons.what':
    'Les jetons sont donnés par les professeurs, en séance. Ils ne s’achètent pas, et ils ne font pas partie des points de progression.',
  'shop.balance.label': 'Jetons disponibles',
  'shop.balance.for': 'Jetons de',
  'shop.balance.signedOut': 'Connectez-vous pour voir vos jetons et commander.',
  'shop.signIn': 'Se connecter',
  'shop.noChildren': 'Ajoutez un profil pour échanger des jetons.',
  'shop.orders.title': 'Mes commandes',
  'shop.orders.empty': 'Aucune commande pour l’instant.',
  'shop.status.pending': 'En attente — à récupérer au club',
  'shop.status.handed_over': 'Remise',
  'shop.status.cancelled': 'Annulée',
  'shop.cancel': 'Annuler',
  'shop.cancelling': 'Annulation…',
  'shop.price.jetons': '{n} jetons',
  'shop.price.mad': '{n} DH',
  'shop.outOfStock': 'Épuisé pour l’instant',
  'shop.unavailable': 'Pas encore disponible à la commande',
  'shop.redeem': 'Échanger contre {n} jetons',
  'shop.redeeming': 'Commande…',
  'shop.short': 'Il vous manque {n} jetons.',
  'shop.whatsapp.order': 'Commander sur WhatsApp',
  'shop.whatsapp.discount': 'Réduction avec vos jetons : {n} DH (25 % au maximum).',
  'shop.whatsapp.noDiscount': 'Sans réduction : ce profil n’a pas encore de jetons.',
  'shop.whatsapp.send': 'Envoyer le message WhatsApp',
  'shop.whatsapp.message':
    'Bonjour, je voudrais commander « {item} » pour {child}. Prix : {price} DH, réduction jetons : {discount} DH, reste à payer : {rest} DH. Commande {ref}.',
  'shop.card.buy': 'Acheter par carte sur nachi3dlabs.com',
  'shop.card.note': 'Vous quittez ce site. Aucun jeton n’est utilisé.',
  'shop.item.paths': 'Comment l’obtenir',
  'shop.item.see': 'Voir l’objet',
  'shop.code.ok': 'C’est commandé.',
  'shop.code.insufficient': 'Pas assez de jetons pour cet objet.',
  'shop.code.out_of_stock': 'Cet objet est épuisé pour l’instant.',
  'shop.code.unknown_item': 'Cet objet n’est pas encore disponible à la commande.',
  'shop.code.path_not_allowed': 'Cet objet ne se commande pas de cette façon.',
  'shop.code.discount_too_large': 'Cette réduction dépasse le maximum autorisé.',
  'shop.code.forbidden': 'Vous ne pouvez pas commander pour ce profil.',
  'shop.code.no_order': 'Cette commande n’existe plus.',
  'shop.code.already_handed_over': 'Cette commande a déjà été remise.',
  'shop.code.error': 'La commande n’a pas pu aboutir. Réessayez.',
  /* 0017 — the award notice. ⚠️ NO PRONOUN FOR THE READER: a parent reads
     it as often as the student does (Critical Feature 54), so the copy names
     the child and the jetons, never "tes" or "vos". */
  'award.title': 'Jetons reçus',
  'award.new': 'Nouveau',
  'award.for': 'Pour {name}',
  'award.amount': '+{n} jetons',
  'award.amount.one': '+1 jeton',
  'award.reason': '« {reason} »',
  'award.by': 'Donné par {name}',
  'award.by.club': 'Donné par le club',
  'award.read': 'Compris',
  'award.read.aria': 'Compris — marquer les jetons de {name} comme lus',
  'award.saving': 'Un instant…',
  'award.done': 'C’est noté.',
  'award.failed': 'Pas enregistré. Réessayez dans un instant.',
  'award.shop': 'Voir la boutique',
  'score.jetons.title': 'Jetons donnés par ton prof',
  'score.jetons.intro':
    'Donnés en séance, pour quelque chose que le site ne peut pas voir. Ils ne comptent pas dans tes points : ils se dépensent à la boutique.',
  'score.jetons.on': 'le %s',
  'score.jetons.toShop': 'Voir tes jetons à la boutique',

  'contact.title': 'Contact',
  'contact.intro': 'Une question, une inscription, une envie de jouer ? Écrivez-nous.',
  'contact.whatsapp': 'Écrire sur WhatsApp',

  'level.debutant': 'Débutant',
  'level.intermediaire': 'Intermédiaire',
  'level.avance': 'Avancé',
  'level.label': 'Niveau',

  'settings.title': 'Paramètres',
  'settings.intro':
    "L'apparence du site et de l'échiquier. Tout est enregistré sur cet appareil uniquement — rien n'est envoyé nulle part.",
  'settings.mode.heading': 'Apparence',
  'settings.mode.light': 'Clair',
  'settings.mode.dark': 'Sombre',
  'settings.mode.system': 'Comme le système',
  'settings.mode.systemHint': "Suit le réglage de votre téléphone ou de votre ordinateur.",
  /* ── Son (E2) ─────────────────────────────────────────────────────────
     Désactivé par défaut. Le libellé du réglage dit ce que le son fait —
     des sons courts sur les coups — pour qu'on sache ce qu'on active. */
  'settings.sound.heading': 'Son',
  'settings.sound.toggle': 'Sons courts pendant les exercices',
  'settings.sound.hint':
    "Un petit son quand une pièce se pose, quand une prise a lieu, et quand un exercice est réussi. Rien pendant la navigation. Désactivé par défaut.",
  'settings.sound.volume': 'Volume',
  'settings.sound.volume.doux': 'Doux',
  'settings.sound.volume.moyen': 'Moyen',
  'settings.sound.volume.fort': 'Fort',
  'settings.sound.on': 'Son activé.',
  'settings.sound.off': 'Son désactivé.',
  /* ── Level 2 and 3, behind one disclosure ─────────────────────────────
     "Personnaliser" is deliberately ONE control hiding TWO sections. The
     hierarchy is about how many decisions a reader is offered at once, and
     two collapsed panels side by side is two decisions again. */
  'settings.advanced.heading': 'Personnaliser',
  'settings.advanced.hint':
    "Le thème choisit déjà un damier. Ouvrez ceci seulement si vous voulez le vôtre.",
  'settings.board.heading': "Échiquier",
  'settings.board.hint': 'Choisissez un damier. Les coordonnées restent lisibles sur chacun.',
  'settings.board.follow': 'Suivre le thème',
  'settings.board.followHint':
    "Le damier change avec le thème. C'est le réglage par défaut.",
  'settings.board.pinned': 'Ce damier est conservé quand vous changez de thème.',
  'settings.custom.heading': 'Vos propres couleurs',
  'settings.custom.hint':
    "Choisissez les deux couleurs des cases. La couleur des coordonnées est calculée automatiquement pour rester la plus lisible possible.",
  'settings.custom.light': 'Cases claires',
  'settings.custom.dark': 'Cases sombres',
  'settings.custom.apply': 'Appliquer mes couleurs',
  'settings.custom.reset': 'Revenir au damier choisi',
  'settings.custom.active': 'Vos couleurs sont actives.',
  'settings.custom.contrast': 'Contraste des coordonnées',
  'settings.warning.low': 'Lisibilité réduite',
  'settings.warning.detail':
    "Les coordonnées passent sous le seuil de lisibilité recommandé (4,5:1) sur au moins une des deux couleurs. Vous pouvez les garder — l'avertissement restera affiché tant qu'elles sont actives.",
  'settings.preview.label': 'Aperçu du damier',
  'settings.saved': 'Réglage enregistré.',
  'settings.noJs':
    "Les réglages d'apparence ont besoin de JavaScript. Sans lui, le site s'affiche en thème clair et reste entièrement utilisable.",

  'board.classique': 'Classique',
  'board.bois': 'Bois',
  'board.tournoi': 'Vert tournoi',
  'board.bleu': 'Bleu',
  'board.glace': 'Glace',
  'board.phosphore': 'Phosphore',

  /* ── Level 1: the themes (E6) ────────────────────────────────────────
     The hint is one line and says what the theme IS, not what it does —
     a reader picking an appearance is choosing a mood, not a feature. */
  'theme.heading': 'Thème',
  'theme.hint':
    "Le thème règle le fond, les couleurs, le titrage, l'échiquier et les pièces d'un seul coup.",
  'theme.bois': 'Bois',
  'theme.bois.hint': 'Chêne et noyer, fond parchemin, pièces chaleureuses.',
  'theme.marbre': 'Marbre',
  'theme.marbre.hint': 'Blanc veiné et ardoise. Froid, sobre, très net.',
  'theme.souiri': 'Souiri',
  'theme.souiri.hint': "Zellige, bleu d'Essaouira et blanc de chaux.",
  'theme.terminal': 'Terminal',
  'theme.terminal.hint': 'Vert phosphore sur noir. Le clin d’œil rétro.',
  'theme.preview.label': 'Aperçu du thème',

  /* ── The piece sets ──────────────────────────────────────────────── */
  'pieces.heading': 'Pièces',
  'pieces.cburnett': 'Cburnett',
  'pieces.merida': 'Merida',
  'pieces.chessnut': 'Chessnut',
  'pieces.kiwen-suwi': 'Kiwen Suwi',

  'theme.toggle': "Changer l'apparence",
  'theme.now.light': 'Apparence : claire',
  'theme.now.dark': 'Apparence : sombre',
  'theme.now.system': 'Apparence : comme le système',

  'venue.heading': 'Où nous trouver',
  'venue.map': 'Voir sur la carte',
  'footer.credit': 'Site créé par',
  'footer.association': 'En partenariat avec',
  'footer.legalHeading': 'Le site',
  'footer.legal': 'Mentions légales',
  'footer.privacy': 'Confidentialité',
  'footer.source': 'Source (GPL)',
  'footer.pieces': 'Pièces : cburnett',

  /* ── Partager le site. La page d'ACCUEIL, jamais la page courante. ────── */
  'share.open': 'Partager le site',
  'share.title': 'Partager le Mogador Chess Club',
  'share.lede': 'Montrez ce code à quelqu’un : son appareil photo ouvre le site.',
  'share.qrAlt': 'Code QR menant à %s',
  'share.urlLabel': 'Adresse du site',
  'share.copy': 'Copier l’adresse',
  'share.copied': 'Adresse copiée.',
  'share.copyFailed': 'Copie impossible ici : sélectionnez l’adresse ci-dessus.',
  'share.native': 'Partager…',
  'share.whatsapp': 'Envoyer sur WhatsApp',
  'share.message': 'Le Mogador Chess Club : cours, pièges et exercices d’échecs',
  'share.close': 'Fermer',
  'share.club.name': 'Faire connaître le club',
  'share.club.body': 'Un code QR à montrer, ou l’adresse à envoyer.',

  /* ── Auth (v2-S1). Accounts add sync; they gate nothing. ─────────────── */
  'auth.signIn': 'Se connecter',
  'auth.account': 'Mon compte',
  'auth.signOut': 'Se déconnecter',
  'login.title': 'Se connecter',
  'login.intro':
    "Avec votre pseudo et votre mot de passe. Un compte sert à retrouver votre progression sur tous vos appareils ; tout le site reste accessible sans compte.",
  'login.emailLabel': 'Adresse e-mail',
  'login.submit': 'Recevoir le lien',
  'login.sending': 'Envoi…',
  'login.sent.title': 'Vérifiez votre boîte e-mail',
  'login.sent.body':
    "Nous avons envoyé un lien de connexion. Ouvrez-le sur cet appareil ou sur un autre — il fonctionne partout.",
  'login.error': "Le lien n'a pas pu être envoyé. Réessayez dans un instant.",
  'login.invalidEmail': 'Cette adresse e-mail ne semble pas valide.',
  'login.unconfigured': "La connexion n'est pas encore disponible sur cette version du site.",
  'login.guestNote': 'Continuer sans compte',
  /* ── Le champ-piège ───────────────────────────────────────────────────────
     ⚠️ CE N'EST PAS UNE SÉCURITÉ, ET LE CODE LE DIT AUSSI. La clé anon est
     publique : n'importe qui peut appeler Supabase sans passer par ce
     formulaire. Le champ ne fait que réduire le bruit des robots qui remplissent
     tout ce qu'ils trouvent.
     ⚠️ L'ÉCHEC EST VISIBLE ET RATTRAPABLE, jamais un faux succès : un parent
     dont le gestionnaire de mots de passe aurait rempli le champ doit voir un
     message et réussir au second essai, pas attendre un e-mail qui ne viendra
     jamais. */
  'login.hpLabel': 'Laissez ce champ vide',
  'login.retry': 'Vérification impossible. Appuyez à nouveau sur le bouton.',
  /* ── Google (v2-S2) ─────────────────────────────────────────────────────
     ⚠️ "Continuer avec", not "Se connecter avec" — the same button creates the
     account the first time and signs in every time after, and Google's own
     guidelines say the label must not promise one or the other. */
  'login.google': 'Continuer avec Google',
  'login.or': 'ou',
  /* Its own message rather than reusing `login.error`: that one says the link
     could not be sent, which is about email and would be nonsense here. */
  'login.googleError': "La connexion avec Google n'a pas pu démarrer. Réessayez, ou utilisez le lien par e-mail.",
  /* ⚠️ THE ONE LINE THAT PREVENTS A SILENT SECOND ACCOUNT — see the note in
     LoginPage.astro. Automatic linking keys on the ADDRESS, so a reader who
     signed up as one address and presses Google while signed into another gets
     a new account with an empty ledger, while their real progress sits intact
     and invisible on the first. It looks like data loss and is not, which is
     the worst combination. This says the one thing that avoids it.
     ⚠️ It names the CONSEQUENCE, not the mechanism: "sinon vous créerez un
     second compte" is what a parent can act on; "l'identité ne sera pas liée"
     is true and useless. */
  'login.googleSameAddress':
    'Utilisez la même adresse que votre lien e-mail — sinon vous créerez un second compte, vide.',
  /* ── Pseudo + mot de passe (v0.18.0) ─────────────────────────────────────
     ⚠️ C'EST LE CHEMIN PRINCIPAL, ET LE LIEN E-MAIL RESTE. Les élèves du club
     sont des adolescents d'Essaouira : beaucoup n'ont pas d'adresse e-mail
     active, et un message « Confirm your signup » signé Supabase ressemble à du
     spam pour leurs parents. Le lien par e-mail reste en second : c'est le
     chemin qui marche pour qui a une vraie boîte.
     ⚠️ « Pseudo ou mot de passe incorrect » NE DIT PAS LEQUEL, volontairement :
     un message qui distingue les deux transforme le formulaire en annuaire des
     comptes du club. */
  'login.pseudo.heading': 'Avec un pseudo',
  'login.pseudoLabel': 'Pseudo',
  'login.passwordLabel': 'Mot de passe',
  'login.pseudoSubmit': 'Se connecter',
  'login.signingIn': 'Connexion…',
  'login.badCredentials': 'Pseudo ou mot de passe incorrect.',
  'login.showPassword': 'Afficher le mot de passe',
  'login.noAccount': 'Pas encore de compte ?',
  'login.createAccount': 'Créer un compte',
  'login.forgot.heading': 'Mot de passe oublié ?',
  'login.forgot.body':
    'Écrivez au club sur WhatsApp : on vous donne un mot de passe provisoire, et vous en choisirez un nouveau à la connexion suivante.',
  'login.forgot.cta': 'Écrire au club sur WhatsApp',
  'login.forgot.message': 'Bonjour, j’ai oublié mon mot de passe pour le site du club. Mon pseudo est : ',
  'login.email.heading': 'Avec une adresse e-mail',
  'login.email.hint': 'Pour les comptes créés avec une adresse e-mail. Un lien, pas de mot de passe.',
  'callback.title': 'Connexion…',
  'callback.working': 'Connexion en cours…',
  'callback.failed': "Ce lien n'est plus valide. Demandez-en un nouveau.",
  'callback.retry': 'Retourner à la connexion',
  /* ── /inscription — le compte sans e-mail ────────────────────────────────
     ⚠️ LE NUMÉRO WHATSAPP EST OBLIGATOIRE PARCE QUE C'EST LA SEULE VOIE DE
     RÉCUPÉRATION. Il n'y a pas de lien « mot de passe oublié » : il n'y a pas
     de boîte e-mail où l'envoyer. Un compte sans numéro est un compte que
     personne ne peut aider, et l'élève le découvrirait au pire moment.
     ⚠️ AUCUNE EXIGENCE DE COMPLEXITÉ, volontairement. Ce sont des mineurs sur
     des téléphones partagés : une règle qui garantit l'oubli garantit une
     réinitialisation à la main chaque semaine. */
  'signup.title': 'Créer un compte',
  'signup.intro':
    'Pas besoin d’adresse e-mail. Choisissez un pseudo et un mot de passe : c’est tout ce qu’il faudra pour revenir.',
  'signup.nameLabel': 'Prénom',
  'signup.nameHint': 'Celui que le club affichera. Vous pourrez le changer.',
  'signup.pseudoLabel': 'Pseudo',
  'signup.pseudoHint':
    '3 à 20 caractères : lettres sans accent, chiffres, point, tiret. Il ne pourra plus être changé.',
  'signup.passwordLabel': 'Mot de passe',
  'signup.passwordHint':
    '6 caractères minimum. Prenez-en un dont vous vous souviendrez — c’est plus important qu’un mot de passe compliqué.',
  'signup.whatsappLabel': 'Numéro WhatsApp',
  /* ⚠️ L'INDICATIF EST MENTIONNÉ PARCE QUE LE NORMALISEUR SUPPOSE LE MAROC.
     Un « 0 » suivi de neuf chiffres devient +212 : pour un parent à Essaouira
     c'est juste, pour un numéro étranger ça donnerait un numéro valide qui ne
     joint personne — sur le seul canal de récupération du compte. */
  'signup.whatsappHint':
    'Celui d’un parent pour les mineurs. C’est par là que le club vous redonne l’accès si vous oubliez votre mot de passe. Exemple : 06 12 34 56 78. Hors du Maroc, indiquez l’indicatif : +33 6 12 34 56 78.',
  'signup.emailLabel': 'Adresse e-mail (facultatif)',
  'signup.emailHint':
    'Seulement pour que le club puisse vous écrire. Elle ne sert pas à se connecter.',
  'signup.submit': 'Créer le compte',
  'signup.working': 'Création du compte…',
  'signup.haveAccount': 'Vous avez déjà un compte ?',
  'signup.signIn': 'Se connecter',
  'signup.error.pseudo_invalid':
    'Ce pseudo ne convient pas : 3 à 20 caractères, lettres sans accent, chiffres, point, tiret.',
  'signup.error.pseudo_taken': 'Ce pseudo est déjà pris. Essayez-en un autre.',
  'signup.error.password_too_short': 'Le mot de passe doit faire au moins 6 caractères.',
  'signup.error.name_required': 'Indiquez un prénom (40 caractères maximum).',
  'signup.error.whatsapp_invalid':
    'Ce numéro ne semble pas valide. Exemple : 06 12 34 56 78, ou +33 6 12 34 56 78.',
  'signup.error.email_invalid': 'Cette adresse e-mail ne semble pas valide.',
  'signup.error.too_many_signups':
    'Trop d’inscriptions viennent d’être créées. Réessayez dans une heure, ou prévenez le club.',
  'signup.error.unknown': 'La création du compte a échoué. Réessayez dans un instant.',
  /* ⚠️ LE COMPTE EXISTE — CE N'EST PAS UN ÉCHEC DE CRÉATION. Dire le
     contraire enverrait l'élève réessayer, et on lui répondrait que son
     pseudo est déjà pris… par lui-même, sur un compte qu'on vient de lui
     dire inexistant. Et le pseudo ne peut plus changer. */
  'signup.error.created_not_signed_in':
    'Votre compte est créé, mais la connexion n’a pas abouti. Connectez-vous avec le pseudo et le mot de passe que vous venez de choisir.',
  /* ── /mot-de-passe — le changement, forcé ou volontaire ──────────────────
     ⚠️ LE MOT DE PASSE ACTUEL EST DEMANDÉ MÊME APRÈS UNE RÉINITIALISATION.
     Le téléphone familial reste connecté : sans cette vérification, cet écran
     serait un bouton « prendre ce compte » pour la personne suivante. */
  'password.title': 'Mot de passe',
  'password.intro': 'Changez le mot de passe de votre compte.',
  'password.forced':
    'Le club vous a donné un mot de passe provisoire. Choisissez le vôtre maintenant : lui seul ouvrira le compte ensuite.',
  'password.currentLabel': 'Mot de passe actuel',
  'password.currentHint': 'Celui que vous venez d’utiliser, ou celui que le club vous a donné.',
  'password.newLabel': 'Nouveau mot de passe',
  'password.confirmLabel': 'Répétez le nouveau mot de passe',
  'password.submit': 'Enregistrer',
  'password.working': 'Enregistrement…',
  'password.saved': 'Mot de passe modifié.',
  'password.mismatch': 'Les deux mots de passe ne sont pas identiques.',
  'password.error.wrong_password': 'Le mot de passe actuel est incorrect.',
  'password.error.password_too_short': 'Le nouveau mot de passe doit faire au moins 6 caractères.',
  'password.error.not_pseudo_account':
    'Ce compte se connecte avec un lien par e-mail : il n’a pas de mot de passe.',
  'password.error.unknown': 'Le changement a échoué. Réessayez dans un instant.',
  /* ── /bienvenue — le premier passage, une seule fois ──────────────────────
     ⚠️ UNE QUESTION, PAS UN FORMULAIRE. La v0.13.0 demandait « le prénom de
     l'élève », ce qui suppose que le titulaire du compte n'est PAS un joueur.
     Pour la famille type du club c'est faux : un parent vient à l'atelier avec
     deux enfants, joue aussi, gagne ses propres points — et se retrouvait pénalisé
     parce que c'est lui qui tient le compte.
     ⚠️ ON DEMANDE AU LIEU DE DEVINER, et c'est tout l'intérêt : la réponse
     choisit le VOCABULAIRE de tout ce qui suit. Aucune formulation neutre ne
     remplace « votre progression » pour l'un et « vos enfants » pour l'autre. */
  'welcome.title': 'Bienvenue au club',
  'welcome.intro': 'Une question, et nous ne vous la reposerons pas.',
  /* Étape 1 — la question. */
  'welcome.who.heading': 'Qui va utiliser ce compte ?',
  'welcome.who.body':
    'Cela nous sert uniquement à vous parler correctement ensuite. Tout reste modifiable depuis « Mon compte ».',
  'welcome.who.self': 'Moi, je joue',
  'welcome.who.selfNote': 'Le compte et le profil de joueur sont les vôtres.',
  'welcome.who.children': 'Mon enfant (ou mes enfants)',
  'welcome.who.childrenNote': 'Vous gardez le compte ; chaque enfant a son profil.',
  /* ⚠️ « LES DEUX » EST LE CAS COURANT, PAS UN CAS LIMITE, et la note le dit
     explicitement. Un parent qui joue ne doit pas avoir l'impression de
     détourner l'outil en cochant la troisième case. */
  'welcome.who.both': 'Les deux',
  'welcome.who.bothNote':
    'Vous jouez aussi : vous avez votre propre profil, exactement comme vos enfants.',
  /* Étape 2 — les prénoms, selon la réponse. */
  'welcome.back': 'Changer de réponse',
  'welcome.self.heading': 'Comment vous appelez-vous ?',
  'welcome.self.body':
    'Votre prénom apparaît sur votre progression et sur la feuille de présence.',
  'welcome.self.label': 'Votre prénom',
  'welcome.child.heading': 'Le prénom de votre enfant',
  'welcome.child.body':
    'Il apparaît sur sa progression et sur la feuille de présence du club.',
  'welcome.child.label': 'Le prénom de votre enfant',
  'welcome.child.otherLabel': 'Le prénom d’un autre enfant',
  'welcome.child.add': 'Ajouter un autre enfant',
  /* ⚠️ LE PROFIL CRÉÉ AUTOMATIQUEMENT PORTE LA PARTIE GAUCHE DE L'ADRESSE
     E-MAIL. Ce n'est pas un prénom, et le texte doit le dire au lieu de laisser
     le parent valider un « nachiketas3d » qui finira sur la feuille de
     présence. */
  'welcome.placeholderNote':
    'Nous avons créé un profil à partir de votre adresse e-mail. Ce n’est pas un prénom — remplacez-le.',
  'welcome.save': 'Enregistrer et continuer',
  'welcome.saving': 'Enregistrement…',
  'welcome.skip': 'Passer cette étape',
  'welcome.skipNote':
    'Vous pourrez ajouter, renommer ou retirer un profil à tout moment depuis « Mon compte ».',
  'welcome.needName': 'Indiquez un prénom, ou passez cette étape.',
  'welcome.needNameSelf': 'Indiquez votre prénom, ou passez cette étape.',
  'welcome.error': 'Impossible d’enregistrer. Réessayez, ou passez cette étape.',

  /* ── « Qui joue ? » — le sélecteur, sur un appareil partagé ───────────── */
  'child.heading': 'Qui joue ?',
  'child.intro':
    'Choisissez le profil. Ce choix est retenu sur cet appareil : le téléphone d’un enfant ne le demande qu’une fois.',
  'child.addLabel': 'Ajouter un profil',
  /* ⚠️ « ÉLÈVE » A DISPARU DU VOCABULAIRE DESTINÉ AUX PARENTS. Le mot reste
     juste côté encadrants — /admin* parle bien d'élèves — et sonnait faux
     partout ailleurs : « votre élève : Seàn » pour quelqu'un qui joue lui-même
     n'a aucun sens. */
  'child.addLabelChild': 'Ajouter un enfant',
  'child.add': 'Ajouter',
  'child.addError': 'Impossible d’ajouter ce profil. Réessayez.',

  /* ── Le bloc « profils », en haut de /compte ──────────────────────────────
     ⚠️ QUATRE REGISTRES, ET LE QUATRIÈME N'EST PAS UNE VALEUR PAR DÉFAUT. Un
     compte qui a passé l'écran d'accueil n'a rien répondu, et la Fonction
     critique 54 interdit de deviner : on nomme alors la STRUCTURE, jamais la
     relation. Voir `src/lib/account-shape.ts`. */
  'profiles.heading.self': 'Votre profil',
  'profiles.heading.children': 'Vos enfants',
  'profiles.heading.both': 'Vous et vos enfants',
  'profiles.heading.unknown': 'Les profils de ce compte',
  'profiles.intro.self':
    'Votre profil de joueur : il garde votre progression, vos points et vos présences.',
  'profiles.intro.childrenOne':
    'Le profil de votre enfant. Il garde sa progression, ses points et ses présences.',
  'profiles.intro.childrenMany':
    'Les profils de vos %s enfants. Chacun garde sa progression, ses points et ses présences.',
  'profiles.intro.both':
    'Votre profil et ceux de vos enfants. Chacun garde sa propre progression, ses points et ses présences.',
  /* ⚠️ LE CAS « UN SEUL PROFIL, ON NE SAIT PAS DE QUI » DOIT ÊTRE VRAI POUR DEUX
     LECTEURS QUE LE SITE NE PEUT PAS DISTINGUER : un parent qui a inscrit un
     enfant, et un adolescent qui a créé le compte pour lui-même. */
  'profiles.intro.unknownOne':
    'Ce compte porte un seul profil de joueur. C’est lui qui garde la progression, les points et les présences — le vôtre si c’est vous qui jouez, celui de votre enfant si vous l’inscrivez.',
  'profiles.intro.unknownMany':
    'Ce compte porte %s profils de joueur. Chacun garde sa propre progression, ses points et ses présences.',
  'profiles.you': 'Vous',
  'profiles.youLabel': 'Votre propre profil',
  'profiles.points': '%s points',
  'profiles.solved': '%s exercices résolus',
  'profiles.loading': 'Chargement de la progression…',
  'profiles.markSelf': 'C’est moi',
  'profiles.markSelfLabel': 'Indiquer que %s est votre propre profil',
  'profiles.markSelfError': 'Impossible de mettre à jour. Réessayez.',
  'family.rename': 'Renommer',
  'family.renameLabel': 'Nouveau prénom pour %s',
  'family.save': 'Enregistrer',
  'family.cancel': 'Annuler',
  'family.renameError': 'Impossible de renommer ce profil. Réessayez.',
  'family.remove': 'Retirer',
  'family.removeConfirm': 'Retirer %s ? Toute sa progression sera effacée.',
  'family.removeYes': 'Oui, retirer',
  'family.removeError': 'Impossible de retirer ce profil. Réessayez.',
  'family.onlyChild': 'Un compte garde toujours au moins un profil.',

  /* ── Réglages du compte — le bloc du milieu, replié ───────────────────────
     ⚠️ REPLIÉ PARCE QUE CE N'EST PAS CE QU'ON VIENT CHERCHER. La page était une
     colonne plate où l'adresse e-mail, la langue et la suppression définitive
     avaient exactement le même poids que la progression des enfants. */
  'account.settings.heading': 'Réglages du compte',
  'account.settings.summary': 'Votre nom, votre langue, votre adresse e-mail',
  'account.advanced.heading': 'Options avancées',
  'account.advanced.summary': 'Suppression définitive du compte',
  /* ── Suppression du compte ────────────────────────────────────────────
     ⚠️ LA LISTE NOMME CE QUI PART, article par article. « Êtes-vous sûr ? »
     ne dit rien : un parent doit lire les mots « progression » et
     « présences » avant de confirmer, pas après. */
  'account.delete.heading': 'Supprimer mon compte',
  'account.delete.body':
    'La suppression est définitive et immédiate. Il n’y a pas de corbeille et rien ne peut être restauré.',
  'account.delete.listIntro': 'Sont effacés :',
  'account.delete.item.account': 'le compte et son adresse e-mail ;',
  'account.delete.item.children': 'les profils de joueur rattachés à ce compte ;',
  'account.delete.item.progress': 'leur progression et leurs parties ;',
  'account.delete.item.points': 'leurs points, leurs jetons et leurs commandes à la boutique ;',
  'account.delete.item.attendance': 'leurs présences aux séances.',
  'account.delete.retained':
    'Rien n’est conservé : ni statistique, ni archive, ni copie anonymisée. La progression enregistrée dans ce navigateur reste sur cet appareil — elle vous appartient, et vous pouvez l’effacer en vidant les données du site.',
  'account.delete.start': 'Supprimer mon compte',
  'account.delete.confirmHeading': 'Confirmer la suppression',
  'account.delete.confirmPrompt': 'Pour confirmer, tapez %s ci-dessous.',
  'account.delete.confirmWord': 'SUPPRIMER',
  'account.delete.confirmLabel': 'Mot de confirmation',
  'account.delete.confirm': 'Supprimer définitivement',
  'account.delete.cancel': 'Annuler',
  'account.delete.working': 'Suppression en cours…',
  'account.delete.error':
    'La suppression a échoué et votre compte est intact. Réessayez, ou écrivez au club.',
  /* ── Comment le compte est organisé ───────────────────────────────────────
     ⚠️ CE BLOC EXISTE PARCE QUE LE MODÈLE N'EST PAS DEVINABLE. Le compte
     appartient à l'adulte ; les joueurs sont des profils en dessous. Il est
     descendu dans les réglages depuis que l'écran d'accueil pose la question :
     l'intro du bloc « profils » explique désormais le cas du lecteur, et ce
     paragraphe reste pour qui veut le modèle complet. */
  'account.model.heading': 'Comment ce compte est organisé',
  'account.model.body':
    'Vous êtes titulaire de ce compte, identifié par votre adresse e-mail. Les joueurs sont des profils rattachés à ce compte : chacun garde sa propre progression, ses points et ses présences.',
  /* ⚠️ LA PHRASE QUI DÉSAMORCE LE CAS DE L'ADOLESCENT. Sans elle, quelqu'un qui
     s'inscrit pour lui-même se demande s'il a mal fait quelque chose. */
  'account.model.teen':
    'Un adolescent qui s’inscrit seul est simplement un compte avec un seul profil : c’est le cas prévu, pas une exception.',
  'account.holder': 'Titulaire du compte',
  'account.title': 'Mon compte',
  'account.intro': 'Les profils de ce compte, vos réglages, et la suppression définitive.',
  /* ⚠️ « PRÉNOM AFFICHÉ » NE VOULAIT RIEN DIRE POUR UN PARENT — affiché où, et
     de qui ? C'est le nom du TITULAIRE, et l'indication le précise au lieu de
     laisser croire qu'il s'agit de l'enfant. */
  'account.displayName': 'Votre prénom',
  'account.displayNameHint':
    'Le prénom du titulaire du compte. Il n’apparaît sur aucun profil de joueur.',
  'account.displayNamePlaceholder':
    'Ce nom vient de votre adresse e-mail. Remplacez-le par votre prénom.',
  'account.locale': 'Langue',
  'account.save': 'Enregistrer',
  'account.saved': 'Enregistré.',
  'account.saveError': "Impossible d'enregistrer. Réessayez.",
  'account.email': 'Adresse e-mail',
  /* ── Le compte à pseudo (v0.18.0) ────────────────────────────────────────
     ⚠️ LE TITULAIRE EST DÉSIGNÉ PAR SON PSEUDO, JAMAIS PAR L'ADRESSE INTERNE.
     Cette adresse existe uniquement parce que Supabase exige un e-mail ; la
     montrer donnerait à l'élève une information fausse et inutilisable. */
  'account.pseudoLabel': 'Pseudo',
  'account.pseudoHint': 'C’est ce que vous tapez pour vous connecter. Il ne change pas.',
  'account.contact.heading': 'Contact et récupération',
  'account.contact.body':
    'Le numéro WhatsApp est la seule façon de vous redonner l’accès si vous oubliez votre mot de passe. Gardez-le à jour.',
  'account.whatsappLabel': 'Numéro WhatsApp',
  'account.whatsappHint':
    'Celui d’un parent pour les mineurs. Exemple : 06 12 34 56 78. Hors du Maroc, indiquez l’indicatif.',
  'account.contactEmailLabel': 'Adresse e-mail (facultatif)',
  'account.contactEmailHint': 'Pour que le club puisse vous écrire. Elle ne sert pas à se connecter.',
  'account.contactSave': 'Enregistrer le contact',
  'account.contact.error.whatsapp_invalid':
    'Ce numéro ne semble pas valide. Exemple : 06 12 34 56 78.',
  'account.contact.error.whatsapp_required':
    'Un numéro WhatsApp est nécessaire : c’est la seule façon de récupérer votre compte.',
  'account.contact.error.email_invalid': 'Cette adresse e-mail ne semble pas valide.',
  'account.contact.error.unknown': "Impossible d'enregistrer. Réessayez.",
  'account.password.heading': 'Mot de passe',
  'account.password.body': 'Vous pouvez le changer quand vous voulez.',
  'account.password.change': 'Changer de mot de passe',
  'account.password.mustChange':
    'Votre mot de passe actuel est provisoire : il a été donné par le club. Choisissez le vôtre.',
  'account.role': 'Rôle',
  'account.role.admin': 'Administrateur',
  'account.role.prof': 'Professeur',
  'account.role.eleve': 'Élève',
  'account.progress.heading': 'Progression',
  /* ── v2-S3 — the import report and the sync state ─────────────────────
     ⚠️ THE REPORT IS NOT DECORATION. A student who worked as a guest for a
     month needs to be TOLD their work arrived: silent success reads exactly
     like silent loss, and the second one is unrecoverable. */
  'account.import.recovered': '%s exercices et %s leçons récupérés depuis cet appareil.',
  'account.import.upToDate': 'Votre progression est à jour.',
  'account.sync.ok': 'Synchronisé.',
  'account.sync.pending': 'En attente de synchronisation.',
  'account.progress.soon': 'À venir',
  'account.progress.body':
    'La synchronisation de votre progression entre appareils arrive prochainement.',
  'account.attendance.heading': 'Présence',
  'account.attendance.soon': 'À venir',
  'account.attendance.body': 'Votre historique de présence aux séances arrivera avec l’agenda.',
  'account.signedOut': 'Vous n’êtes pas connecté.',
  'account.goSignIn': 'Se connecter',

  /* ── Privacy (v2-S1) ─────────────────────────────────────────────────── */
  'privacy.title': 'Politique de confidentialité',
  'privacy.intro':
    "Ce que le club conserve, pourquoi, et comment tout effacer. Le site s'utilise entièrement sans compte.",
  'privacy.guest.heading': 'Sans compte, rien n’est conservé',
  'privacy.guest.body':
    "Vous pouvez lire les cours, les pièges et résoudre les exercices sans créer de compte. Votre progression est alors enregistrée uniquement dans votre navigateur (localStorage) : elle ne quitte jamais votre appareil et nous ne pouvons pas la consulter.",
  'privacy.stored.heading': 'Avec un compte, ce que nous stockons',
  'privacy.stored.name': 'Un prénom d’affichage — jamais le nom complet.',
  'privacy.stored.email': "Votre adresse e-mail, qui sert uniquement à vous envoyer le lien de connexion.",
  'privacy.stored.guardian':
    "Éventuellement un numéro de téléphone de parent, à titre de contact du club. Il ne sert jamais à se connecter et ne reçoit aucun message automatique.",
  /* ⚠️ CETTE LISTE A ÉTÉ ÉCRITE AVANT LES PROFILS D'ÉLÈVE, LES POINTS ET LES
     PARTIES, et elle ne les mentionnait pas. Une politique qui sous-déclare est
     inexacte dans la seule direction qui compte. Trois entrées ajoutées, et
     « votre » est devenu « de chaque élève » — parce que ce qui est stocké est
     rattaché au profil, pas au titulaire du compte. */
  'privacy.stored.children':
    'Le prénom de chaque profil de joueur rattaché au compte — un prénom seul, jamais un nom de famille, jamais une date de naissance.',
  'privacy.stored.progress':
    'La progression de chaque profil : exercices résolus, tentatives, indices utilisés, leçons terminées.',
  'privacy.stored.points':
    'Ses points, gagnés sur le site ; ses jetons, donnés par un professeur avec la raison indiquée ; et ses commandes à la boutique.',
  'privacy.stored.games':
    'Ses parties contre l’ordinateur : le niveau et le résultat, jamais le détail des coups.',
  'privacy.stored.attendance': 'Sa présence aux séances, saisie par un professeur.',
  'privacy.why.heading': 'Pourquoi',
  'privacy.why.body':
    "Retrouver votre progression sur tous vos appareils, et permettre aux professeurs de suivre l’avancement du groupe et la présence. Rien n’est utilisé à d’autres fins : pas de publicité, pas de revente, pas de profilage.",
  'privacy.no.heading': 'Ce que nous ne faisons jamais',
  'privacy.no.photos': 'Aucune photo, jamais.',
  'privacy.no.messaging':
    "Aucune messagerie, aucun commentaire, aucun contenu publié par les utilisateurs. Personne ne peut contacter un enfant via ce site.",
  'privacy.no.tracking':
    "Aucun cookie publicitaire et aucun traceur tiers. La mesure d’audience, quand elle est activée, est anonyme et sans cookie.",
  'privacy.no.passwords': 'Aucun mot de passe n’est créé ni stocké : la connexion se fait par lien e-mail.',
  /* ── Mineurs ──────────────────────────────────────────────────────────────
     ⚠️ QUATRE CHOSES DOIVENT Y ÊTRE ÉCRITES NOIR SUR BLANC, parce que ce sont
     les quatre questions qu'un parent se pose avant d'inscrire son enfant : ce
     qui est stocké sur l'enfant, qui détient le compte, ce que la suppression
     emporte, et les photos. L'ancien paragraphe répondait à la première à moitié
     et ne connaissait ni les profils d'élève, ni les points, ni les présences. */
  'privacy.minors.heading': 'Mineurs',
  'privacy.minors.body':
    'Le club enseigne à des enfants, et tout ici est dimensionné pour cela : le strict minimum, et rien qui permette à un inconnu d’atteindre un enfant.',
  'privacy.minors.stored':
    'Sur un enfant, nous stockons quatre choses et pas une de plus : son prénom, sa progression, ses présences aux séances et ses points. Pas de nom de famille, pas de date de naissance, pas d’adresse, pas de photo.',
  'privacy.minors.holder':
    'L’enfant n’a pas de compte. Le compte appartient au parent — c’est son adresse e-mail qui sert à se connecter, et l’enfant est un profil rattaché à ce compte. Un adolescent peut détenir son propre compte : c’est alors un compte avec un seul profil.',
  'privacy.minors.deletion':
    'Supprimer le compte efface tout, d’un coup et sans délai : le compte, chaque enfant qui y est rattaché, leur progression, leurs parties, leurs points et leurs présences. Il ne reste rien, pas même une copie anonymisée.',
  'privacy.minors.photos':
    'Aucune photo d’enfant n’est stockée, publiée ni demandée, à aucun endroit du site. Il n’y a aucun moyen d’en envoyer une.',
  'privacy.minors.contact':
    'Aucune messagerie, aucun commentaire, aucun contenu publié : personne ne peut écrire à un enfant depuis ce site, et c’est une décision permanente, pas une limite de la version actuelle.',
  'privacy.retention.heading': 'Durée de conservation',
  'privacy.retention.body':
    "Les données sont conservées tant que le compte existe. Un compte inactif depuis deux ans est supprimé. La progression enregistrée localement dans votre navigateur reste sous votre contrôle et peut être effacée à tout moment en vidant les données du site.",
  'privacy.erasure.heading': 'Effacement',
  /* ⚠️ CETTE PAGE DÉCRIT CE QUE FAIT LE BOUTON, PAS UNE INTENTION. Le texte
     disait « vous pouvez demander » tant que l'effacement passait par un
     bénévole exécutant une requête SQL. Il y a maintenant un bouton, et la
     phrase doit changer en même temps que lui — sinon la page promet moins que
     ce que le site fait, ce qui est une autre façon d'être inexact. */
  'privacy.erasure.body':
    "Vous supprimez votre compte vous-même, depuis la page « Mon compte » : la suppression est immédiate et définitive. Elle est en cascade — le compte, les élèves qui y sont rattachés, leur progression, leurs parties, leurs points et leurs présences sont effacés ensemble. Rien n'est conservé : ni statistique, ni archive, ni copie anonymisée. Il ne reste rien à récupérer, y compris pour nous.",
  'privacy.erasure.local':
    "La progression enregistrée dans votre navigateur n'est pas concernée : elle est sur votre appareil, elle vous appartient, et vous l'effacez en vidant les données du site.",
  'privacy.processor.heading': 'Hébergement des données',
  'privacy.processor.body':
    "Les comptes et la progression sont hébergés par Supabase, en tant que sous-traitant, sur une infrastructure située dans l’Union européenne. Le site lui-même est servi par Cloudflare. Aucune donnée n’est transmise à d’autres tiers.",
  'privacy.contact.heading': 'Contact',
  'privacy.contact.body':
    'Pour toute question ou demande de suppression, écrivez au club via WhatsApp.',
  'privacy.updated': 'Dernière mise à jour',

  'legal.title': 'Mentions légales',
  'legal.intro':
    "Éditeur, hébergeur, licence du code et crédits des ressources utilisées par ce site.",
  'legal.editor.heading': 'Éditeur',
  'legal.editor.role': 'Développement et publication',
  'legal.host.heading': 'Hébergeur',
  'legal.host.note':
    "Le site est entièrement statique : il n'y a ni base de données, ni compte utilisateur, ni traitement de données personnelles côté serveur.",
  'legal.licence.heading': 'Licence et code source',
  'legal.licence.body':
    "Ce site utilise Chessground, la bibliothèque d'échiquier de Lichess, publiée sous licence GNU GPL v3. L'œuvre combinée ne peut donc être distribuée que sous cette même licence, et son code source doit être mis à la disposition de ses utilisateurs. Le dépôt est public : le lien ci-dessous est cette mise à disposition.",
  'legal.licence.source': 'Code source du site',
  'legal.licence.text': 'Texte de la licence GNU GPL v3',
  'legal.content.heading': 'Le code et le contenu ont deux licences',
  'legal.content.body':
    "Le logiciel de ce site est sous licence GNU GPL v3 ou ultérieure. Le contenu pédagogique — les textes français et anglais, les commentaires de coups, le choix des lignes montrées et la conception des exercices — est une œuvre distincte, simplement réunie avec le code dans le même dépôt.",
  'legal.content.terms':
    "Ce contenu est mis à disposition sous licence Creative Commons Attribution – Pas d'Utilisation Commerciale – Pas de Modification 4.0. Vous pouvez le partager tel quel, gratuitement, en citant le club. Vous ne pouvez ni le vendre, ni en publier une version modifiée ou traduite.",
  'legal.content.structure':
    "La distinction porte sur le fond, pas sur la forme : les schémas, les noms de champs et le format des fichiers restent du logiciel sous GPL. Vous pouvez donc reprendre ce site, écrire vos propres leçons et les publier, y compris commercialement — ce sont nos leçons à nous qui ne sont pas réutilisables ainsi.",
  'legal.content.link': 'Licence du contenu (CC BY-NC-ND 4.0)',
  'legal.content.ask': "Pour tout usage que cette licence n'autorise pas, écrivez-nous : la réponse est très probablement oui pour une école ou un club.",
  'legal.credits.heading': 'Crédits et licences des ressources',
  'legal.credits.intro':
    "Les ressources marquées d'un astérisque sont sous licence à réciprocité (GPL, CC BY-SA) : leur crédit est une obligation, pas une politesse.",
  'legal.credits.pieces.heading': 'Jeu de pièces',
  'legal.credits.pieces.body':
    "Les pièces affichées sur les échiquiers sont le jeu « cburnett », dessiné par Colin M. L. Burnett et diffusé sous licence Creative Commons Attribution-ShareAlike 3.0. Il est utilisé tel quel, sans modification.",
  'legal.table.work': 'Ressource',
  'legal.table.author': 'Auteur',
  'legal.table.licence': 'Licence',
  'legal.privacy.heading': 'Données et mesure d’audience',
  'legal.privacy.body':
    "Le site ne dépose aucun cookie et ne collecte aucune donnée personnelle. La progression dans les exercices est enregistrée dans le stockage local de votre navigateur, sur votre appareil uniquement : elle ne nous est jamais transmise et disparaît si vous videz votre navigateur.",
  'legal.privacy.analytics':
    "Si une mesure d'audience est activée, elle utilise Umami, sans cookie et sans identifiant permettant de vous reconnaître d'un site à l'autre. Elle est désactivée tant qu'elle n'est pas configurée.",
  'legal.thirdParty.heading': 'Requêtes vers des tiers',
  'legal.thirdParty.body':
    "Aucune ressource n'est chargée depuis un service tiers sans une action explicite de votre part. Les polices et les images sont servies par ce site. Une vidéo intégrée ne se charge qu'après un clic sur son aperçu.",

  /* ── Les vidéos ────────────────────────────────────────────────────────
     ⚠️ CES PHRASES SONT UN ENGAGEMENT, PAS UNE FORMULE. Elles décrivent ce
     que `VideoFacade.astro` fait réellement ; si le composant change, elles
     changent dans le même commit. Écrites au ras du concret — « votre
     adresse IP », « la vidéo demandée » — parce qu'un parent doit pouvoir
     décider sans traduire du jargon. */
  'legal.video.heading': 'Les vidéos, et ce qu’un clic envoie',
  'legal.video.before':
    "Avant tout clic, une vidéo n'est qu'une image fixe hébergée par ce site, un bouton et un titre. Rien n'est demandé à YouTube, à Google ou à qui que ce soit d'autre : ni la vidéo, ni son aperçu, ni un cookie, ni une simple résolution de nom de domaine. Une page qui contient une vidéo se charge exactement comme une page qui n'en contient pas.",
  'legal.video.after':
    "Si vous appuyez sur le bouton de lecture, votre navigateur se connecte alors à YouTube (Google) pour lire la vidéo. Cette connexion transmet à Google : votre adresse IP, des informations sur votre appareil et votre navigateur, l'identifiant de la vidéo demandée, et l'adresse de ce site — mais pas la page précise que vous lisiez.",
  'legal.video.nocookie':
    "Nous utilisons le domaine youtube-nocookie.com, qui ne dépose pas les cookies publicitaires du domaine habituel. Ce n'est pas « aucune donnée » et nous ne le présenterons pas ainsi : Google enregistre la lecture et peut stocker des données techniques dans votre navigateur pour ce domaine. Si vous êtes connecté à un compte Google dans le même navigateur, la lecture peut lui être rattachée.",
  'legal.video.choice':
    "Le choix vous appartient et il est révocable : tant que vous n'appuyez pas, rien ne part. Nous ne recevons aucune information sur les vidéos que vous regardez.",

  /* ── L'aperçu vidéo lui-même ───────────────────────────────────────── */
  'video.heading': 'Vidéo',
  'video.play': 'Lire la vidéo',
  'video.note':
    "L'aperçu est hébergé par ce site. Appuyer sur lecture connecte votre appareil à YouTube.",
  'video.noteLink': 'Ce qu’un clic envoie',

  /* ── Filtres des exercices (batch 5) ──────────────────────────
     27 exercices, ce n'est plus une grille qu'on parcourt à l'œil. Chaque
     puce est un lien vers une vraie page — rien n'est scripté ici. */
  'exercises.filter.label': 'Filtrer les exercices',
  'exercises.filter.byLevel': 'Par niveau',
  'exercises.filter.byTheme': 'Par thème',
  'exercises.filter.all': '← Tous les exercices',
} as const;

const en: Record<keyof typeof fr, string> = {
  'nav.home': 'Home',
  'nav.courses': 'Courses',
  'nav.traps': 'Opening traps',
  'nav.exercises': 'Exercises',
  'nav.play': 'Play',
  'nav.agenda': 'Schedule',
  'nav.contact': 'Contact',
  'nav.about': 'About',
  'nav.group.learn': 'Learn',
  'nav.group.practise': 'Practise',
  'nav.group.club': 'The club',
  'nav.basics': 'The basics',
  /* ── The five SECTIONS (M4). See the FR note. ─────────────────────── */
  'nav.me': 'Me',
  'nav.club': 'Club',
  'nav.overview': 'Overview',

  /* ── The trail (M4). See the FR note. ─────────────────────────────── */
  'trail.upTo': 'Back to %s',

  /* ── /apprendre — the learning chooser ────────────────────────────── */
  'learn.title': 'Learn',
  'learn.intro': 'Three ways to make progress. Start anywhere, come back any time.',
  'learn.lessons.name': 'Lessons',
  'learn.lessons.body': 'Progressive courses, from how the pieces move to rook endgames.',
  'learn.traps.name': 'Traps',
  'learn.traps.body': 'The classic opening traps: how to set them, how not to fall for them.',
  'learn.exercises.name': 'Exercises',
  'learn.exercises.body': 'Positions to solve on a board, with a hint when you are stuck.',
  'learn.basics.name': 'The basics',
  'learn.basics.body': 'Never played? Thirteen short steps and you can play a game.',
  'learn.progress.lessons': '%s of %s lessons finished',
  'learn.progress.exercises': '%s of %s exercises solved',
  'learn.progress.traps': '%s of %s traps read',
  'learn.progress.steps': '%s of %s steps finished',
  'learn.progress.none': 'Not started yet',
  'learn.traps.count': '%s traps to discover',

  /* ── /moi — the personal chooser ──────────────────────────────────── */
  'me.title': 'Me',
  'me.intro': 'Your progress and your account.',
  'me.progress.name': 'My progress',
  'me.progress.body': 'What you have finished, your points and your rank.',
  'me.account.name': 'My account',
  'me.account.body': 'The profiles on this account, your settings and deletion.',
  'me.account.signedOut': 'Sign in to keep your progress across all your devices.',
  'me.settings.name': 'Settings',
  'me.settings.body': 'Theme, language and sound.',

  /* ── /club — the club chooser. See the FR note. ────────────────────── */
  'club.title': 'The club',
  'club.intro': 'When we meet, how to reach us, and who we are.',
  'club.agenda.name': 'Agenda',
  'club.agenda.body': 'The next sessions, with the place and the time.',
  'club.contact.name': 'Contact',
  'club.contact.body': 'Message us on WhatsApp, or follow us on Instagram.',
  'club.about.name': 'About',
  'club.about.body': 'The club, the association behind it, and how to join us.',
  'club.agenda.count': '%s sessions announced',
  'club.agenda.none': 'No sessions announced yet',

  /* ── /a-propos. See the FR note — the venue and the handles are DATA. ── */
  'about.title': 'About',
  'about.intro': 'A chess club in Essaouira, and a site to keep going between sessions.',
  'about.club.heading': 'The club',
  'about.club.body':
    'Mogador Chess Club meets every week and welcomes players of every level, from complete beginners to club players. Sessions are taught, sets are provided, and you do not need to know how to play to come the first time.',
  'about.who.heading': 'Who it is for',
  'about.who.body':
    'The club is mostly children and teenagers, and adults are welcome too. People come to learn, to play, or simply to watch.',
  'about.site.heading': 'And this site',
  'about.site.body':
    'This site exists for the week between two sessions: progressive lessons, a library of opening traps, exercises to solve and a game against the computer. All of it works without an account, and nothing is sent anywhere.',
  'about.association.heading': 'The association',
  'about.association.body':
    'The club is run under Association Essaouira Mogador, which hosts the sessions and supports the project.',
  'about.join.heading': 'Joining us',
  'about.join.body':
    'The simplest way is to come to a session — the agenda says when and where. To ask something first, write to us.',
  'about.join.agenda': 'See the agenda',
  'about.join.contact': 'Contact us',

  'nav.label': 'Main navigation',
  'nav.skipToContent': 'Skip to main content',

  'lang.switchTo': 'Français',
  'lang.label': 'Change language',

  'home.title': 'Mogador Chess Club',
  'home.intro':
    "Essaouira's chess club. Progressive courses, an opening-trap library, and exercises to practise on — in English as well as French.",
  'tutorial.title': 'Learn the basics',
  'tutorial.intro':
    'Never played chess? Start here. Thirteen short steps, a board on every one, and you will know how to play a full game.',
  'tutorial.homeCta': 'New to chess? Start here',
  'tutorial.prerequisite': 'Never played? Start by learning the basics.',
  'tutorial.step': 'Step',
  'tutorial.of': 'of',
  'tutorial.prev': 'Previous',
  'tutorial.next': 'Next',
  'tutorial.backToIndex': 'All steps',
  'nav.backToCourse': 'All lessons',
  'nav.whatNext': 'What next?',
  'nav.toTraps': 'Opening traps',
  'tutorial.yourTurn': 'Your turn',
  'tutorial.done': 'Done',
  'tutorial.finished.title': 'You know the rules.',
  'tutorial.finished.body':
    'You can now play a full game. Next: the exercises to practise on, or a game against the computer.',
  'tutorial.toExercises': 'Go to the exercises',
  'tutorial.toPlay': 'Play the computer',

  'home.cta.play': 'Play',
  'home.cta.traps': 'Explore traps',

  'nav.progress': 'Progress',
  'nav.mobile': 'Main navigation',

  'home.dash.play.title': 'Play a game',
  'home.dash.play.text': 'Against the computer, in your browser. Three levels.',
  'home.dash.resume.title': 'Resume',
  'home.dash.resume.progress': '%s / %s steps',
  'home.dash.basics.title': 'Learn the basics',
  'home.dash.basics.text': 'Thirteen short steps, from scratch.',
  'home.dash.playShort.title': 'Play',
  'home.dash.playShort.text': 'A game against the computer.',
  'home.dash.practise.title': 'Practise',
  'home.dash.practise.text': 'Positions to solve.',
  'home.dash.stats.solved': 'solved',
  'home.dash.stats.lessons': 'lessons',
  'home.dash.stats.rank': 'Rank',
  'home.dash.stats.soon': 'soon',
  'home.dash.next.title': 'Next session',
  'home.dash.next.none': 'No session announced yet.',

  'progress.title': 'Progress',
  'progress.intro':
    'What you have finished. Everything is saved on this device only — nothing is sent anywhere.',
  'progress.basics': 'The basics',
  'progress.courses': 'Courses',
  'progress.exercises': 'Exercises',
  'progress.of': 'of',
  'progress.sections.done': 'What you have finished',
  'progress.sections.byLevel': 'Exercises by level',
  'progress.sections.byTheme': 'Exercises by theme',
  'progress.sections.next': 'What comes next',
  'progress.allDone': 'You have finished everything. Well played.',
  'progress.rank': 'Rank and points',

  /* E3. The rank names are the PIECES, so they translate as pieces. */
  'score.rank.pion': 'Pawn',
  'score.rank.cavalier': 'Knight',
  'score.rank.fou': 'Bishop',
  'score.rank.tour': 'Rook',
  'score.rank.dame': 'Queen',
  'score.grade.fantassin': 'Footsoldier',
  'score.grade.ecuyer': 'Squire',
  'score.grade.capitaine': 'Captain',
  'score.grade.commandant': 'Commander',
  'score.grade.stratege': 'Strategist',
  'score.grade.general': 'General',
  'score.step': '%s, %s',
  'score.line.learning': 'Learning',
  'score.line.games': 'Games won',
  'score.line.attendance': 'Club attendance',
  'score.line.attendanceNote': '25 points for each session marked present.',
  'grade.title': 'New grade',
  'grade.body': '{name} has reached the grade of {grade}.',
  'grade.body.guest': 'New grade reached: {grade}.',
  'grade.read': 'Got it',
  'grade.read.aria': 'Got it — stop announcing this grade',
  'grade.saving': 'One moment…',
  'grade.failed': 'Not saved. Try again in a moment.',
  /* ── "Devoirs de la semaine" (0019) — the learner's card ─────────────── */
  'homework.title': 'This week’s homework',
  'homework.due': 'Due {date}',
  'homework.lesson': 'Lesson',
  'homework.exercise': 'Exercise',
  'homework.done': 'done',
  'homework.todo': 'to do',
  'homework.progress': '{done} of {total} done',
  'homework.complete': 'All done. Well played!',
  'homework.review': 'See the list again',
  'homework.indicative': 'Ticked from saved progress.',

  'score.title': 'Rank',
  'score.points': 'points',
  'score.pointsLabel': 'Points',
  'score.next': '%s more points to reach %s',
  'score.top': 'Highest rank reached.',
  'score.breakdown': 'Where the points come from',
  'score.source.basics': 'The basics',
  'score.source.lessons': 'Lessons',
  'score.source.exercises': 'Exercises',
  'score.source.games': 'Games won',
  'score.earnedTitle': 'Points earned',
  'score.streak.title': 'Current run',
  'score.streak.value': '%s exercises in a row this session',
  /* ── The game history (/progres/). See the FR note. ─────────────────── */
  /* ── The weekly habit mark (/progres/). See the FR note. ────────────── */
  'habit.title': 'Your weeks',
  'habit.intro': 'A week is marked as soon as you solve an exercise or play a game.',
  'habit.count': '%s weeks',
  'habit.countOne': '1 week',
  'habit.thisWeek.done': 'This week is marked.',
  'habit.thisWeek.open': 'One exercise or one game, and this week is marked.',
  'habit.none': 'No weeks marked yet — the first one is waiting.',
  'games.title': 'Your games',
  'games.intro': 'Games played against the computer, most recent first.',
  'games.none': 'No games yet. Play one against the computer and it will appear here.',
  'games.win': 'Won',
  'games.draw': 'Drawn',
  'games.loss': 'Lost',
  'games.takenBack': 'move taken back, no points',
  'games.count': '%s games',
  'games.countOne': '1 game',
  'games.trimmed': 'The last %s.',
  'games.undated.title': 'No date',
  'games.undated.intro': 'These games count, but their day was not recorded: they were played before the site kept dates, or before you signed in.',
  'score.achievements': 'Achievements',
  'score.achievements.count': '%s of %s',
  'score.achievements.locked': 'Not yet',
  'score.toast.earned': 'Achievement',

  'score.ach.firstMate': 'First checkmate',
  'score.ach.tenExercises': 'Ten exercises solved',
  'score.ach.streakFive': 'Five in a row',
  'score.ach.allMates': 'Every elementary mate',
  'score.ach.courseComplete': 'A course finished',
  'score.ach.winDebutant': 'First win — Beginner',
  'score.ach.winIntermediaire': 'First win — Intermediate',
  'score.ach.winAvance': 'First win — Advanced',

  'score.local': 'Rank and points are worked out on this device, from what you have solved.',
  'progress.noJs': 'Showing your progress needs JavaScript: it is read from this device.',
  'progress.cleared':
    'If you clear your browser data this progress disappears. It lives on this device only.',

  'progress.state.none': 'Not started',
  'progress.state.started': 'In progress',
  'progress.state.solved': 'Solved',
  'progress.state.lessonDone': 'Completed',

  'progress.countPattern': '%s / %s done',

  'menu.label': 'Main menu',
  'menu.resume': 'Resume',
  'menu.resume.aria': 'Resume — %s',
  'menu.more': 'Find out more',
  'home.about.title': 'A club, and a site to learn between sessions',
  'home.about.lede':
    'Mogador Chess Club teaches chess in Essaouira, to children and adults alike. This site carries on between sessions: progressive courses, a library of opening traps, interactive exercises and a game against the computer — free, in English as well as French, with no account and no advertising.',
  'home.about.cta': 'Start with the basics',
  'home.pillars.title': 'Three ways to get better',
  'home.pillar.learn.title': 'Learn',
  'home.pillar.learn.text': 'Step-by-step lessons, from moving the pieces to endgames.',
  'home.pillar.practise.title': 'Practise',
  'home.pillar.practise.text':
    'Positions to solve on an interactive board, with a hint and a solution.',
  'home.pillar.play.title': 'Play',
  'home.pillar.play.text': 'A game against the computer, right in your browser. Three levels.',

  'courses.title': 'Courses',
  'courses.intro': 'Step-by-step lessons, from your first piece move to rook endgames.',

  'traps.title': 'Opening traps',
  'traps.intro': 'The classic traps: how to set them, and above all how not to fall for them.',
  'traps.themes': 'Themes',
  'traps.share': 'Share on WhatsApp',
  'traps.backToIndex': 'All traps',

  'replay.board': 'Chessboard — position after the displayed move',
  'replay.start': 'Starting position',
  'replay.prev': 'Previous move',
  'replay.next': 'Next move',
  'replay.end': 'Final position',
  'replay.moveList': 'Move list',
  'replay.controls': 'Game navigation',
  'replay.jumpTo': 'Go to move',
  'replay.commentary': 'Commentary',
  'replay.intro': 'Use the ← and → arrow keys, or click a move in the list.',
  'replay.launch': 'Play the demonstration',
  'board.tag.demo': 'Demonstration — use the arrows',
  'board.tag.exercise': 'Your turn',
  'replay.checkmate': 'Checkmate',
  'replay.startLabel': 'Start',

  'exercises.title': 'Exercises',
  'exercises.intro': 'Positions to solve on the board, with a hint and a solution.',
  'exercises.moveCount.one': 'move',
  'exercises.moveCount.other': 'moves',
  'exercises.solved': 'Solved',
  'exercises.unsolved': 'To solve',
  'exercises.backToIndex': 'All exercises',
  'exercises.share': 'Share on WhatsApp',

  'exercise.board': 'Chessboard — the position to solve',
  'exercise.loading': 'Loading the board…',
  'exercise.status': 'Solving status',
  'exercise.turn.white': 'White to move',
  'exercise.turn.black': 'Black to move',
  'exercise.instructions':
    'Play your move on the board: drag a piece, or tap it and then tap its destination square.',
  'exercise.step': 'Move',
  'exercise.attempts': 'Attempts',
  'exercise.hint.show': 'Show the hint',
  'exercise.hint.heading': 'Hint',
  'exercise.correct': 'Well played.',
  'exercise.wrong': 'That is not the right move. Try again.',
  'exercise.wrong.reason': "That move is legal, but it isn't what we're looking for here.",
  'exercise.offLine': 'That is not the line we had in mind. Try again.',
  'exercise.offLine.note':
    'Other moves may well win too: the site cannot check them yet, so it will never count them as mistakes.',
  'exercise.solved': 'Exercise solved',
  'exercise.solved.again': 'Already solved — you can play it again.',
  /* ── The one-time sound invitation (E2). See the FR note above. */
  'sound.invite.question': 'Turn sound on?',
  'sound.invite.detail':
    'Short sounds during exercises. You can switch them off at any time in Settings.',
  'sound.invite.accept': 'Turn on',
  'sound.invite.decline': 'No thanks',
  'sound.invite.accepted': 'Sound on. Adjustable in Settings.',
  'exercise.points': '+%s points',
  'exercise.streak': '%s in a row',
  'exercise.retry': 'Start again',
  'exercise.promotion.heading': 'Promote the pawn to:',
  'exercise.promotion.queen': 'Queen',
  'exercise.promotion.rook': 'Rook',
  'exercise.promotion.bishop': 'Bishop',
  'exercise.promotion.knight': 'Knight',
  'exercise.promotion.cancel': 'Cancel',
  'exercise.solution.heading': 'The solution',
  'exercise.solution.hint': 'Click a move to see the position again.',

  'move.label': 'Play a move with the keyboard',
  'move.placeholder': 'Bc4, Nxe5, O-O, f1c4…',
  'move.submit': 'Play',
  'move.help':
    'Standard notation (Bc4, Nxe5, O-O) or plain squares (f1c4). French piece letters work too: R king, D queen, T rook, F bishop, C knight.',
  'move.error.unreadable': 'Move not understood. Try "Bc4", "Nxe5" or "f1c4".',
  'move.error.illegal': 'That move is not possible in this position.',
  'move.error.empty': 'Type a move before playing it.',

  'play.title': 'Play the computer',
  'play.intro':
    'A full game against Stockfish, in your browser. Nothing is sent anywhere: the engine runs on your own device.',
  'play.setup.heading': 'Your game',
  'play.colour.legend': 'Your pieces',
  'play.colour.white': 'White',
  'play.colour.black': 'Black',
  'play.level.legend': 'Computer level',
  'play.start': 'Start the game',
  'play.start.note':
    'The engine (about 3.6 MB) is downloaded when you start, never before.',
  'play.loading': 'Loading the engine…',
  'play.loadError': 'The engine could not be loaded. Check your connection and try again.',
  'play.retryLoad': 'Try again',
  'play.thinking': 'The computer is thinking…',
  'play.yourTurn': 'Your move',
  'play.board': 'Chessboard — game against the computer',
  'play.moveList': 'Moves',
  'play.resign': 'Resign',
  'play.newGame': 'New game',
  'play.status': 'Game state',
  'play.result.youWin': 'You win.',
  'play.result.youLose': 'The computer wins.',
  'play.result.checkmate': 'Checkmate',
  'play.result.stalemate': 'Stalemate — the game is drawn.',
  'play.result.draw': 'The game is drawn.',
  'play.result.repetition': 'Draw by repetition.',
  'play.result.material': 'Draw: not enough material to mate.',
  'play.result.fiftyMove': 'Draw by the fifty-move rule.',
  'play.result.resigned': 'You resigned.',
  'play.check': 'Check',
  'play.screen.enter': 'Full screen',
  'play.screen.exit': 'Exit full screen',
  'play.captures.white': 'White has taken: {list}',
  'play.captures.black': 'Black has taken: {list}',
  'play.captures.whiteNone': 'White has taken nothing',
  'play.captures.blackNone': 'Black has taken nothing',
  'play.captures.ahead': 'Material lead: {n}',
  'play.resume.heading': 'Game in progress',
  'play.resume.continue': 'Resume the game',
  'play.resume.movesOne': '1 move',
  'play.resume.movesMany': '{n} moves',
  'play.takeback': 'Take back the move',
  'play.takeback.warning': 'A game in which a move is taken back earns no points.',
  'play.takeback.confirm': 'Take it back anyway',
  'play.takeback.keep': 'Keep the move',
  'play.takeback.marked': 'Move taken back: this game will earn no points.',
  'piece.queen.one': 'queen',
  'piece.queen.many': 'queens',
  'piece.rook.one': 'rook',
  'piece.rook.many': 'rooks',
  'piece.bishop.one': 'bishop',
  'piece.bishop.many': 'bishops',
  'piece.knight.one': 'knight',
  'piece.knight.many': 'knights',
  'piece.pawn.one': 'pawn',
  'piece.pawn.many': 'pawns',
  'number.2': 'two',
  'number.3': 'three',
  'number.4': 'four',
  'number.5': 'five',
  'number.6': 'six',
  'number.7': 'seven',
  'number.8': 'eight',

  'agenda.title': 'Schedule',
  'agenda.intro': "The club's upcoming sessions.",
  'agenda.empty': 'No sessions scheduled at the moment.',
  'agenda.cancelled': 'Session cancelled',

  'booking.places': 'places left',
  'booking.places.one': 'place left',
  'booking.capacity': '{n} places',
  'booking.full': 'Full',
  'booking.book': 'Book',
  'booking.booking': 'Booking…',
  'booking.booked': 'Booked',
  'booking.cancel': 'Cancel',
  'booking.cancelling': 'Cancelling…',
  'booking.signedOut': 'Sign in to book a place.',
  'booking.signIn': 'Sign in',
  'booking.noChildren': 'Add a profile to book a place.',
  'booking.forWhom': 'Who for?',
  'booking.cutoff': 'You can cancel up to 2 hours before the session.',
  'booking.cutoffPassed': 'Too late to cancel — please tell the club.',
  'booking.sessionCancelled': 'This session was cancelled.',
  'booking.youCancelled': 'You cancelled this booking.',

  'booking.code.ok': "That's booked.",
  'booking.code.full': 'This session is full.',
  'booking.code.already': 'That place is already booked.',
  'booking.code.past': 'This session has already started.',
  'booking.code.too_late': 'Too late to cancel — please tell the club.',
  'booking.code.not_published': 'This session is no longer open for booking.',
  'booking.code.forbidden': 'You cannot book for that profile.',
  'booking.code.no_session': 'That session no longer exists.',
  'booking.code.no_booking': 'That booking no longer exists.',
  'booking.code.error': 'The booking could not be completed. Please try again.',

  'nav.shop': 'Shop',
  'club.shop.name': 'Shop',
  'club.shop.body': 'Club items, to exchange for the tokens given in class.',
  'club.shop.soon': 'Opening soon',
  'club.shop.count': '%s items',
  'shop.title': 'Shop',
  'shop.intro': 'Small items made for the club, to exchange for tokens or to buy.',
  'shop.jetons': 'tokens',
  'shop.jeton': 'token',
  'shop.soon.title': 'The shop opens soon',
  'shop.soon.body':
    'Nothing is on sale yet. When the first items arrive, there will be three ways to get them.',
  'shop.soon.earned': 'Tokens you have already received count: nothing is lost while you wait.',
  'shop.paths.title': 'Three ways to get an item',
  'shop.path.jetons.name': 'With tokens',
  'shop.path.jetons.body':
    'Small items are exchanged for tokens and collected in person at the club.',
  'shop.path.whatsapp.name': 'On WhatsApp, in cash',
  'shop.path.whatsapp.body':
    'Your tokens lower the price, by up to 25% (1 token = 1 DH). The rest is paid in cash at the club.',
  'shop.path.card.name': 'By card',
  'shop.path.card.body': 'On the Nachi3D Labs website. No payment goes through this site.',
  'shop.jetons.what':
    'Tokens are given by the teachers, in class. They cannot be bought, and they are not part of your progress points.',
  'shop.balance.label': 'Tokens available',
  'shop.balance.for': 'Tokens for',
  'shop.balance.signedOut': 'Sign in to see your tokens and order.',
  'shop.signIn': 'Sign in',
  'shop.noChildren': 'Add a profile to exchange tokens.',
  'shop.orders.title': 'My orders',
  'shop.orders.empty': 'No orders yet.',
  'shop.status.pending': 'Waiting — to collect at the club',
  'shop.status.handed_over': 'Collected',
  'shop.status.cancelled': 'Cancelled',
  'shop.cancel': 'Cancel',
  'shop.cancelling': 'Cancelling…',
  'shop.price.jetons': '{n} tokens',
  'shop.price.mad': '{n} DH',
  'shop.outOfStock': 'Out of stock for now',
  'shop.unavailable': 'Not yet available to order',
  'shop.redeem': 'Exchange for {n} tokens',
  'shop.redeeming': 'Ordering…',
  'shop.short': 'You need {n} more tokens.',
  'shop.whatsapp.order': 'Order on WhatsApp',
  'shop.whatsapp.discount': 'Discount with your tokens: {n} DH (25% at most).',
  'shop.whatsapp.noDiscount': 'No discount: this profile has no tokens yet.',
  'shop.whatsapp.send': 'Send the WhatsApp message',
  'shop.whatsapp.message':
    'Hello, I would like to order "{item}" for {child}. Price: {price} DH, token discount: {discount} DH, left to pay: {rest} DH. Order {ref}.',
  'shop.card.buy': 'Buy by card on nachi3dlabs.com',
  'shop.card.note': 'You are leaving this site. No tokens are used.',
  'shop.item.paths': 'How to get it',
  'shop.item.see': 'See the item',
  'shop.code.ok': 'Ordered.',
  'shop.code.insufficient': 'Not enough tokens for this item.',
  'shop.code.out_of_stock': 'This item is out of stock for now.',
  'shop.code.unknown_item': 'This item is not yet available to order.',
  'shop.code.path_not_allowed': 'This item cannot be ordered this way.',
  'shop.code.discount_too_large': 'This discount is above the maximum allowed.',
  'shop.code.forbidden': 'You cannot order for this profile.',
  'shop.code.no_order': 'This order no longer exists.',
  'shop.code.already_handed_over': 'This order has already been collected.',
  'shop.code.error': 'The order could not be completed. Please try again.',
  'award.title': 'Tokens received',
  'award.new': 'New',
  'award.for': 'For {name}',
  'award.amount': '+{n} tokens',
  'award.amount.one': '+1 token',
  'award.reason': '“{reason}”',
  'award.by': 'Given by {name}',
  'award.by.club': 'Given by the club',
  'award.read': 'Got it',
  'award.read.aria': 'Got it — mark {name}’s tokens as read',
  'award.saving': 'One moment…',
  'award.done': 'Noted.',
  'award.failed': 'Not saved. Please try again in a moment.',
  'award.shop': 'See the shop',
  'score.jetons.title': 'Tokens from your teacher',
  'score.jetons.intro':
    'Given in class, for something the site cannot see. They do not count towards your points: they are spent in the shop.',
  'score.jetons.on': 'on %s',
  'score.jetons.toShop': 'See your tokens in the shop',

  'contact.title': 'Contact',
  'contact.intro': 'A question, a sign-up, or just want a game? Get in touch.',
  'contact.whatsapp': 'Message us on WhatsApp',

  'level.debutant': 'Beginner',
  'level.intermediaire': 'Intermediate',
  'level.avance': 'Advanced',
  'level.label': 'Level',

  'settings.title': 'Settings',
  'settings.intro':
    'How the site and the board look. Everything is saved on this device only — nothing is sent anywhere.',
  'settings.mode.heading': 'Appearance',
  'settings.mode.light': 'Light',
  'settings.mode.dark': 'Dark',
  'settings.mode.system': 'Match the system',
  'settings.mode.systemHint': 'Follows the setting on your phone or computer.',
  /* ── Sound (E2) — off by default. See the FR note above. */
  'settings.sound.heading': 'Sound',
  'settings.sound.toggle': 'Short sounds during exercises',
  'settings.sound.hint':
    'A small sound when a piece lands, when something is captured, and when an exercise is solved. Nothing while you browse. Off by default.',
  'settings.sound.volume': 'Volume',
  'settings.sound.volume.doux': 'Soft',
  'settings.sound.volume.moyen': 'Medium',
  'settings.sound.volume.fort': 'Loud',
  'settings.sound.on': 'Sound on.',
  'settings.sound.off': 'Sound off.',
  'settings.advanced.heading': 'Customise',
  'settings.advanced.hint':
    'The theme already picks a board. Open this only if you want your own.',
  'settings.board.heading': 'Board',
  'settings.board.hint': 'Pick a board. The coordinates stay legible on every one of them.',
  'settings.board.follow': 'Follow the theme',
  'settings.board.followHint': 'The board changes with the theme. This is the default.',
  'settings.board.pinned': 'This board is kept when you change theme.',
  'settings.custom.heading': 'Your own colours',
  'settings.custom.hint':
    'Choose the two square colours. The coordinate colour is worked out automatically to stay as legible as possible.',
  'settings.custom.light': 'Light squares',
  'settings.custom.dark': 'Dark squares',
  'settings.custom.apply': 'Use my colours',
  'settings.custom.reset': 'Back to the chosen board',
  'settings.custom.active': 'Your colours are in use.',
  'settings.custom.contrast': 'Coordinate contrast',
  'settings.warning.low': 'Reduced legibility',
  'settings.warning.detail':
    'The coordinates fall below the recommended legibility threshold (4.5:1) on at least one of the two colours. You may keep them — this warning will stay while they are in use.',
  'settings.preview.label': 'Board preview',
  'settings.saved': 'Setting saved.',
  'settings.noJs':
    'Appearance settings need JavaScript. Without it the site renders in the light theme and stays fully usable.',

  'board.classique': 'Classic',
  'board.bois': 'Wood',
  'board.tournoi': 'Tournament green',
  'board.bleu': 'Blue',
  'board.glace': 'Ice',
  'board.phosphore': 'Phosphor',

  'theme.heading': 'Theme',
  'theme.hint':
    'A theme sets the background, the colours, the headings, the board and the pieces in one go.',
  /* ⚠️ "Bois" and "Souiri" are NOT translated, and that is deliberate.
     "Souiri" is what someone from Essaouira is called — translating it to
     "Essaouira style" would turn the identity theme into a description of
     itself. "Bois" becomes "Wood" because it names a material, not a place.
     "Marbre"/"Marble" likewise. */
  'theme.bois': 'Wood',
  'theme.bois.hint': 'Oak and walnut, parchment background, warm pieces.',
  'theme.marbre': 'Marble',
  'theme.marbre.hint': 'Veined white and slate. Cool, sober, very crisp.',
  'theme.souiri': 'Souiri',
  'theme.souiri.hint': 'Zellige, Essaouira blue and lime white.',
  'theme.terminal': 'Terminal',
  'theme.terminal.hint': 'Phosphor green on black. The retro nod.',
  'theme.preview.label': 'Theme preview',

  'pieces.heading': 'Pieces',
  'pieces.cburnett': 'Cburnett',
  'pieces.merida': 'Merida',
  'pieces.chessnut': 'Chessnut',
  'pieces.kiwen-suwi': 'Kiwen Suwi',

  'theme.toggle': 'Change the appearance',
  'theme.now.light': 'Appearance: light',
  'theme.now.dark': 'Appearance: dark',
  'theme.now.system': 'Appearance: match the system',

  'venue.heading': 'Where to find us',
  'venue.map': 'View on the map',
  'footer.credit': 'Site by',
  'footer.association': 'In partnership with',
  'footer.legalHeading': 'The site',
  'footer.legal': 'Legal notice',
  'footer.privacy': 'Privacy',
  'footer.source': 'Source (GPL)',
  'footer.pieces': 'Pieces: cburnett',

  'share.open': 'Share the site',
  'share.title': 'Share the Mogador Chess Club',
  'share.lede': 'Show someone this code: their phone camera opens the site.',
  'share.qrAlt': 'QR code leading to %s',
  'share.urlLabel': 'Site address',
  'share.copy': 'Copy the address',
  'share.copied': 'Address copied.',
  'share.copyFailed': 'Copying is not available here: select the address above.',
  'share.native': 'Share…',
  'share.whatsapp': 'Send on WhatsApp',
  'share.message': 'The Mogador Chess Club: chess lessons, traps and exercises',
  'share.close': 'Close',
  'share.club.name': 'Spread the word',
  'share.club.body': 'A QR code to show, or the address to send.',

  'auth.signIn': 'Sign in',
  'auth.account': 'My account',
  'auth.signOut': 'Sign out',
  'login.title': 'Sign in',
  'login.intro':
    'With your username and your password. An account keeps your progress across your devices; the whole site stays available without one.',
  'login.emailLabel': 'Email address',
  'login.submit': 'Send the link',
  'login.sending': 'Sending…',
  'login.sent.title': 'Check your email',
  'login.sent.body':
    'We have sent a sign-in link. Open it on this device or another — it works anywhere.',
  'login.error': 'The link could not be sent. Try again in a moment.',
  'login.invalidEmail': 'That email address does not look valid.',
  'login.unconfigured': 'Signing in is not available yet on this version of the site.',
  'login.guestNote': 'Continue without an account',
  /* ⚠️ Noise reduction, NOT security — the anon key is public. See the FR note. */
  'login.hpLabel': 'Leave this field empty',
  'login.retry': 'Could not verify. Press the button again.',
  /* ── Google (v2-S2). See the FR note. ────────────────────────────────── */
  'login.google': 'Continue with Google',
  'login.or': 'or',
  'login.googleError': 'Google sign-in could not start. Try again, or use the email link.',
  /* See the FR note — it names the consequence, not the mechanism. */
  'login.googleSameAddress':
    'Use the same address as your email link — otherwise you will create a second, empty account.',
  /* ⚠️ The pseudo is the PRIMARY path and the email link stays. See the FR note
     for why — many of the club's students have no inbox at all. */
  'login.pseudo.heading': 'With a username',
  'login.pseudoLabel': 'Username',
  'login.passwordLabel': 'Password',
  'login.pseudoSubmit': 'Sign in',
  'login.signingIn': 'Signing in…',
  'login.badCredentials': 'Wrong username or password.',
  'login.showPassword': 'Show the password',
  'login.noAccount': 'No account yet?',
  'login.createAccount': 'Create an account',
  'login.forgot.heading': 'Forgotten your password?',
  'login.forgot.body':
    'Message the club on WhatsApp: we give you a temporary password, and you choose your own at the next sign-in.',
  'login.forgot.cta': 'Message the club on WhatsApp',
  'login.forgot.message': 'Hello, I have forgotten my password for the club website. My username is: ',
  'login.email.heading': 'With an email address',
  'login.email.hint': 'For accounts created with an email address. A link, no password.',
  'callback.title': 'Signing in…',
  'callback.working': 'Signing you in…',
  'callback.failed': 'This link is no longer valid. Request a new one.',
  'callback.retry': 'Back to sign in',
  /* ⚠️ The WhatsApp number is REQUIRED because it is the only way back in —
     there is no inbox to send a reset link to. See the FR note. */
  'signup.title': 'Create an account',
  'signup.intro':
    'No email address needed. Choose a username and a password: that is all it takes to come back.',
  'signup.nameLabel': 'First name',
  'signup.nameHint': 'What the club will display. You can change it later.',
  'signup.pseudoLabel': 'Username',
  'signup.pseudoHint':
    '3 to 20 characters: unaccented letters, digits, dot, dash. It cannot be changed later.',
  'signup.passwordLabel': 'Password',
  'signup.passwordHint':
    'At least 6 characters. Pick one you will remember — that matters more than a complicated one.',
  'signup.whatsappLabel': 'WhatsApp number',
  /* ⚠️ The country code is named because the normaliser assumes Morocco. See the FR note. */
  'signup.whatsappHint':
    'A parent’s number for under-18s. It is how the club gets you back in if you forget your password. Example: 06 12 34 56 78. Outside Morocco, include the country code: +33 6 12 34 56 78.',
  'signup.emailLabel': 'Email address (optional)',
  'signup.emailHint': 'Only so the club can write to you. It is not used to sign in.',
  'signup.submit': 'Create the account',
  'signup.working': 'Creating the account…',
  'signup.haveAccount': 'Already have an account?',
  'signup.signIn': 'Sign in',
  'signup.error.pseudo_invalid':
    'That username will not work: 3 to 20 characters, unaccented letters, digits, dot, dash.',
  'signup.error.pseudo_taken': 'That username is taken. Try another one.',
  'signup.error.password_too_short': 'The password must be at least 6 characters.',
  'signup.error.name_required': 'Give a first name (40 characters maximum).',
  'signup.error.whatsapp_invalid':
    'That number does not look valid. Example: 06 12 34 56 78, or +44 7700 900000.',
  'signup.error.email_invalid': 'That email address does not look valid.',
  'signup.error.too_many_signups':
    'Too many accounts have just been created. Try again in an hour, or tell the club.',
  'signup.error.unknown': 'The account could not be created. Try again in a moment.',
  /* ⚠️ The account EXISTS — this is not a creation failure. See the FR note. */
  'signup.error.created_not_signed_in':
    'Your account was created, but signing in did not complete. Sign in with the username and password you just chose.',
  /* ⚠️ The current password is asked for even right after a reset — a family
     phone left signed in is the normal case here. See the FR note. */
  'password.title': 'Password',
  'password.intro': 'Change your account password.',
  'password.forced':
    'The club gave you a temporary password. Choose your own now: from then on it is the only one that opens the account.',
  'password.currentLabel': 'Current password',
  'password.currentHint': 'The one you just used, or the one the club gave you.',
  'password.newLabel': 'New password',
  'password.confirmLabel': 'Repeat the new password',
  'password.submit': 'Save',
  'password.working': 'Saving…',
  'password.saved': 'Password changed.',
  'password.mismatch': 'The two passwords are not the same.',
  'password.error.wrong_password': 'The current password is wrong.',
  'password.error.password_too_short': 'The new password must be at least 6 characters.',
  'password.error.not_pseudo_account':
    'This account signs in with an email link: it has no password.',
  'password.error.unknown': 'The change failed. Try again in a moment.',
  /* ── /en/bienvenue — first run, once. See the FR note for the reasoning. */
  'welcome.title': 'Welcome to the club',
  'welcome.intro': 'One question, and we will not ask it again.',
  'welcome.who.heading': 'Who is this account for?',
  'welcome.who.body':
    'This only decides how we talk to you afterwards. You can change all of it from “My account”.',
  'welcome.who.self': 'Me — I play',
  'welcome.who.selfNote': 'The account and the player profile are both yours.',
  'welcome.who.children': 'My child (or my children)',
  'welcome.who.childrenNote': 'You keep the account; each child gets their own profile.',
  /* ⚠️ "Both" is the ORDINARY case, not an edge case, and the note says so. */
  'welcome.who.both': 'Both',
  'welcome.who.bothNote':
    'You play too: you get your own profile, exactly like your children.',
  'welcome.back': 'Change answer',
  'welcome.self.heading': 'What is your first name?',
  'welcome.self.body':
    'Your first name appears on your progress and on the attendance sheet.',
  'welcome.self.label': 'Your first name',
  'welcome.child.heading': 'Your child’s first name',
  'welcome.child.body':
    'It appears on their progress and on the club’s attendance sheet.',
  'welcome.child.label': 'Your child’s first name',
  'welcome.child.otherLabel': 'Another child’s first name',
  'welcome.child.add': 'Add another child',
  'welcome.placeholderNote':
    'We created a profile from your email address. That is not a first name — please replace it.',
  'welcome.save': 'Save and continue',
  'welcome.saving': 'Saving…',
  'welcome.skip': 'Skip this step',
  'welcome.skipNote':
    'You can add, rename or remove a profile at any time from “My account”.',
  'welcome.needName': 'Enter a first name, or skip this step.',
  'welcome.needNameSelf': 'Enter your first name, or skip this step.',
  'welcome.error': 'Could not save. Try again, or skip this step.',

  /* ── "Who is playing?" — the picker, on a shared device ───────────────── */
  'child.heading': 'Who is playing?',
  'child.intro':
    'Choose the profile. This device remembers the choice: a child’s own phone only asks once.',
  'child.addLabel': 'Add a profile',
  /* ⚠️ "student" is gone from parent-facing copy — it stays on the staff side. */
  'child.addLabelChild': 'Add a child',
  'child.add': 'Add',
  'child.addError': 'Could not add this profile. Try again.',

  /* ── The profiles block, at the top of /compte ─────────────────────────── */
  'profiles.heading.self': 'Your profile',
  'profiles.heading.children': 'Your children',
  'profiles.heading.both': 'You and your children',
  'profiles.heading.unknown': 'The profiles on this account',
  'profiles.intro.self':
    'Your player profile: it keeps your progress, your points and your attendance.',
  'profiles.intro.childrenOne':
    'Your child’s profile. It keeps their progress, their points and their attendance.',
  'profiles.intro.childrenMany':
    'The profiles of your %s children. Each one keeps its own progress, points and attendance.',
  'profiles.intro.both':
    'Your profile and your children’s. Each one keeps its own progress, points and attendance.',
  'profiles.intro.unknownOne':
    'This account has a single player profile. It is the one that keeps the progress, the points and the attendance — yours if you are the one playing, your child’s if you enrolled them.',
  'profiles.intro.unknownMany':
    'This account has %s player profiles. Each one keeps its own progress, points and attendance.',
  'profiles.you': 'You',
  'profiles.youLabel': 'Your own profile',
  'profiles.points': '%s points',
  'profiles.solved': '%s exercises solved',
  'profiles.loading': 'Loading progress…',
  'profiles.markSelf': 'This is me',
  'profiles.markSelfLabel': 'Mark %s as your own profile',
  'profiles.markSelfError': 'Could not update. Try again.',
  'family.rename': 'Rename',
  'family.renameLabel': 'New first name for %s',
  'family.save': 'Save',
  'family.cancel': 'Cancel',
  'family.renameError': 'Could not rename this profile. Try again.',
  'family.remove': 'Remove',
  'family.removeConfirm': 'Remove %s? All their progress will be erased.',
  'family.removeYes': 'Yes, remove',
  'family.removeError': 'Could not remove this profile. Try again.',
  'family.onlyChild': 'An account always keeps at least one profile.',

  /* ── Account settings — the middle block, collapsed ────────────────────── */
  'account.settings.heading': 'Account settings',
  'account.settings.summary': 'Your name, your language, your email address',
  'account.advanced.heading': 'Advanced options',
  'account.advanced.summary': 'Permanent account deletion',
  'account.delete.heading': 'Delete my account',
  'account.delete.body':
    'Deletion is permanent and immediate. There is no bin, and nothing can be restored.',
  'account.delete.listIntro': 'This erases:',
  'account.delete.item.account': 'the account and its email address;',
  'account.delete.item.children': 'the player profiles attached to this account;',
  'account.delete.item.progress': 'their progress and their games;',
  'account.delete.item.points': 'their points, their tokens and their shop orders;',
  'account.delete.item.attendance': 'their attendance at sessions.',
  'account.delete.retained':
    'Nothing is kept: no statistics, no archive, no anonymised copy. Progress saved in this browser stays on this device — it is yours, and you can erase it by clearing the site’s data.',
  'account.delete.start': 'Delete my account',
  'account.delete.confirmHeading': 'Confirm deletion',
  'account.delete.confirmPrompt': 'To confirm, type %s below.',
  'account.delete.confirmWord': 'DELETE',
  'account.delete.confirmLabel': 'Confirmation word',
  'account.delete.confirm': 'Delete permanently',
  'account.delete.cancel': 'Cancel',
  'account.delete.working': 'Deleting…',
  'account.delete.error':
    'Deletion failed and your account is intact. Try again, or write to the club.',
  'account.model.heading': 'How this account is organised',
  'account.model.body':
    'You hold this account, identified by your email address. Players are profiles attached to it: each one keeps its own progress, points and attendance.',
  'account.model.teen':
    'A teenager who signs up alone is simply an account with a single profile: that is the expected case, not an exception.',
  'account.holder': 'Account holder',
  'account.title': 'My account',
  'account.intro': 'The profiles on this account, your settings, and permanent deletion.',
  'account.displayName': 'Your first name',
  'account.displayNameHint':
    'The account holder’s first name. It does not appear on any player profile.',
  'account.displayNamePlaceholder':
    'This name came from your email address. Replace it with your first name.',
  'account.locale': 'Language',
  'account.save': 'Save',
  'account.saved': 'Saved.',
  'account.saveError': 'Could not save. Try again.',
  'account.email': 'Email address',
  /* ⚠️ The holder is named by their username, never by the internal address. */
  'account.pseudoLabel': 'Username',
  'account.pseudoHint': 'This is what you type to sign in. It does not change.',
  'account.contact.heading': 'Contact and recovery',
  'account.contact.body':
    'The WhatsApp number is the only way to get you back in if you forget your password. Keep it up to date.',
  'account.whatsappLabel': 'WhatsApp number',
  'account.whatsappHint':
    'A parent’s number for under-18s. Example: 06 12 34 56 78. Outside Morocco, include the country code.',
  'account.contactEmailLabel': 'Email address (optional)',
  'account.contactEmailHint': 'So the club can write to you. It is not used to sign in.',
  'account.contactSave': 'Save contact details',
  'account.contact.error.whatsapp_invalid':
    'That number does not look valid. Example: 06 12 34 56 78.',
  'account.contact.error.whatsapp_required':
    'A WhatsApp number is needed: it is the only way to recover your account.',
  'account.contact.error.email_invalid': 'That email address does not look valid.',
  'account.contact.error.unknown': 'Could not save. Try again.',
  'account.password.heading': 'Password',
  'account.password.body': 'You can change it whenever you like.',
  'account.password.change': 'Change password',
  'account.password.mustChange':
    'Your current password is temporary — the club gave it to you. Choose your own.',
  'account.role': 'Role',
  'account.role.admin': 'Administrator',
  'account.role.prof': 'Teacher',
  'account.role.eleve': 'Student',
  'account.progress.heading': 'Progress',
  'account.import.recovered': '%s exercises and %s lessons recovered from this device.',
  'account.import.upToDate': 'Your progress is up to date.',
  'account.sync.ok': 'Synced.',
  'account.sync.pending': 'Waiting to sync.',
  'account.progress.soon': 'Coming soon',
  'account.progress.body': 'Syncing your progress across devices is coming shortly.',
  'account.attendance.heading': 'Attendance',
  'account.attendance.soon': 'Coming soon',
  'account.attendance.body': 'Your session attendance history will arrive with the schedule.',
  'account.signedOut': 'You are not signed in.',
  'account.goSignIn': 'Sign in',

  'privacy.title': 'Privacy policy',
  'privacy.intro':
    'What the club keeps, why, and how to erase all of it. The site works entirely without an account.',
  'privacy.guest.heading': 'Without an account, we keep nothing',
  'privacy.guest.body':
    'You can read the courses and traps and solve the exercises without creating an account. Your progress is then stored only in your browser (localStorage): it never leaves your device and we cannot see it.',
  'privacy.stored.heading': 'With an account, what we store',
  'privacy.stored.name': 'A display first name — never a full name.',
  'privacy.stored.email': 'Your email address, used only to send you the sign-in link.',
  'privacy.stored.guardian':
    'Optionally a parent phone number, as a contact for the club. It is never used to sign in and receives no automated messages.',
  /* ⚠️ Written before student profiles, points and games existed — see the FR
     note. Three entries added, and "your" became "each student's", because what
     is stored hangs off the profile and not off the account holder. */
  'privacy.stored.children':
    'The first name of each player profile attached to the account — a first name only, never a surname, never a date of birth.',
  'privacy.stored.progress':
    'Each profile’s progress: exercises solved, attempts, hints used, lessons finished.',
  'privacy.stored.points':
    'Their points, earned on the site; their tokens, given by a teacher with the stated reason; and their shop orders.',
  'privacy.stored.games':
    'Their games against the computer: the level and the result, never the moves.',
  'privacy.stored.attendance': 'Their attendance at sessions, recorded by a teacher.',
  'privacy.why.heading': 'Why',
  'privacy.why.body':
    'To keep your progress across your devices, and to let teachers follow the group and attendance. Nothing is used for anything else: no advertising, no resale, no profiling.',
  'privacy.no.heading': 'What we never do',
  'privacy.no.photos': 'No photographs, ever.',
  'privacy.no.messaging':
    'No messaging, no comments, no user-submitted content of any kind. Nobody can contact a child through this site.',
  'privacy.no.tracking':
    'No advertising cookies and no third-party trackers. Audience measurement, when enabled, is anonymous and cookie-free.',
  'privacy.no.passwords': 'No password is created or stored: signing in is by email link.',
  /* ⚠️ Four things must be spelled out — see the FR note: what is stored about a
     child, who holds the account, what deletion takes, and photographs. */
  'privacy.minors.heading': 'Minors',
  'privacy.minors.body':
    'The club teaches children, and everything here is sized for that: the strict minimum, and nothing that would let a stranger reach a child.',
  'privacy.minors.stored':
    'About a child we store four things and not one more: their first name, their progress, their attendance at sessions, and their points. No surname, no date of birth, no address, no photograph.',
  'privacy.minors.holder':
    'The child has no account. The account belongs to the parent — it is their email address that signs in, and the child is a profile attached to that account. A teenager may hold their own account: that is then an account with a single profile.',
  'privacy.minors.deletion':
    'Deleting the account erases everything, at once and with no delay: the account, every child attached to it, their progress, their games, their points and their attendance. Nothing remains, not even an anonymised copy.',
  'privacy.minors.photos':
    'No photograph of a child is stored, published or requested, anywhere on the site. There is no way to send one.',
  'privacy.minors.contact':
    'No messaging, no comments, no user-published content: nobody can write to a child from this site, and that is a permanent decision rather than a limit of the current version.',
  'privacy.retention.heading': 'How long we keep it',
  'privacy.retention.body':
    'Data is kept for as long as the account exists. An account inactive for two years is deleted. Progress stored locally in your browser stays under your control and can be cleared at any time by clearing the site’s data.',
  'privacy.erasure.heading': 'Erasure',
  'privacy.erasure.body':
    'You delete your account yourself, from the “My account” page: deletion is immediate and permanent. It cascades — the account, the students attached to it, their progress, their games, their points and their attendance are erased together. Nothing is kept: no statistics, no archive, no anonymised copy. Nothing is left to recover, including by us.',
  'privacy.erasure.local':
    'Progress saved in your browser is not affected: it is on your device, it is yours, and you clear it by clearing the site’s data.',
  'privacy.processor.heading': 'Where the data lives',
  'privacy.processor.body':
    'Accounts and progress are hosted by Supabase, acting as a processor, on infrastructure located in the European Union. The site itself is served by Cloudflare. No data is passed to any other third party.',
  'privacy.contact.heading': 'Contact',
  'privacy.contact.body': 'For any question or deletion request, message the club on WhatsApp.',
  'privacy.updated': 'Last updated',

  'legal.title': 'Legal notice',
  'legal.intro':
    'Publisher, host, source licence, and credits for the resources this site uses.',
  'legal.editor.heading': 'Publisher',
  'legal.editor.role': 'Development and publication',
  'legal.host.heading': 'Host',
  'legal.host.note':
    'The site is fully static: there is no database, no user account, and no personal data processed on any server.',
  'legal.licence.heading': 'Licence and source code',
  'legal.licence.body':
    "This site uses Chessground, Lichess's chessboard library, released under the GNU GPL v3. The combined work may therefore be distributed only under that same licence, and its source code must be made available to its users. The repository is public: the link below is that availability.",
  'legal.licence.source': 'Source code of this site',
  'legal.licence.text': 'Text of the GNU GPL v3',
  'legal.content.heading': 'The code and the content are licensed separately',
  'legal.content.body':
    'The software behind this site is licensed under the GNU GPL v3 or later. The teaching content — the French and English text, the move commentary, the choice of lines shown and the design of the exercises — is a separate work, merely gathered together with the code in one repository.',
  'legal.content.terms':
    'That content is available under the Creative Commons Attribution–NonCommercial–NoDerivatives 4.0 licence. You may share it as it is, free of charge, crediting the club. You may not sell it, nor publish a modified or translated version of it.',
  'legal.content.structure':
    'The distinction is substance, not shape: the schemas, the field names and the file format remain GPL software. You are free to take this site, write your own lessons and publish them, commercially if you like — it is our lessons specifically that cannot be reused that way.',
  'legal.content.link': 'Content licence (CC BY-NC-ND 4.0)',
  'legal.content.ask':
    'For anything this licence does not allow, just ask — for a school or a community club the answer is very likely yes.',
  'legal.credits.heading': 'Credits and resource licences',
  'legal.credits.intro':
    'Resources marked with an asterisk are under share-alike licences (GPL, CC BY-SA): crediting them is an obligation, not a courtesy.',
  'legal.credits.pieces.heading': 'Piece set',
  'legal.credits.pieces.body':
    'The pieces shown on the boards are the "cburnett" set, drawn by Colin M. L. Burnett and released under the Creative Commons Attribution-ShareAlike 3.0 licence. It is used as-is, unmodified.',
  'legal.table.work': 'Resource',
  'legal.table.author': 'Author',
  'legal.table.licence': 'Licence',
  'legal.privacy.heading': 'Data and analytics',
  'legal.privacy.body':
    'The site sets no cookies and collects no personal data. Exercise progress is stored in your browser’s local storage, on your device only: it is never sent to us, and it disappears if you clear your browser.',
  'legal.privacy.analytics':
    'If analytics are enabled, they use Umami — no cookies, and no identifier that could recognise you across sites. They stay switched off until configured.',
  'legal.thirdParty.heading': 'Third-party requests',
  'legal.thirdParty.body':
    'No resource is loaded from a third-party service without an explicit action from you. Fonts and images are served by this site. An embedded video loads only after you click its preview.',

  'legal.video.heading': 'Videos, and what a click sends',
  'legal.video.before':
    'Before you click, a video is a still image hosted by this site, a button and a title. Nothing is asked of YouTube, of Google or of anyone else: not the video, not its thumbnail, not a cookie, not even a DNS lookup. A page with a video on it loads exactly like a page without one.',
  'legal.video.after':
    'If you press the play button, your browser then connects to YouTube (Google) to play the video. That connection tells Google: your IP address, information about your device and browser, which video was requested, and the address of this site — but not the particular page you were reading.',
  'legal.video.nocookie':
    'We use the youtube-nocookie.com domain, which does not set the advertising cookies the ordinary domain does. That is not "no data at all", and we will not present it as such: Google records the view and may store technical data in your browser for that domain. If you are signed in to a Google account in the same browser, the view may be attached to it.',
  'legal.video.choice':
    'The choice is yours and it stays yours: until you press play, nothing leaves your device. We receive no information about which videos you watch.',

  'video.heading': 'Video',
  'video.play': 'Play the video',
  'video.note': 'The preview is hosted by this site. Pressing play connects your device to YouTube.',
  'video.noteLink': 'What a click sends',

  'exercises.filter.label': 'Filter the exercises',
  'exercises.filter.byLevel': 'By level',
  'exercises.filter.byTheme': 'By theme',
  'exercises.filter.all': '← All exercises',
};

export type UIKey = keyof typeof fr;

const TABLES: Record<Locale, Record<UIKey, string>> = { fr, en };

/** Translator bound to one locale — `const t = useTranslations(locale)`. */
export function useTranslations(locale: Locale): (key: UIKey) => string {
  const table = TABLES[locale] ?? TABLES[DEFAULT_LOCALE];
  return (key: UIKey) => table[key];
}

/**
 * The nav, grouped.
 *
 * Seven flat items had outgrown a single row — especially on a phone, where
 * they wrapped into an unreadable block. Three groups follow how the site is
 * actually used: you learn something, you practise it, or you want the club
 * itself.
 *
 *  stays a top-level link rather than joining a group: home is where the
 * logo already goes, and burying it would be worse than the wrap.
 */
export const NAV_GROUPS = [
  {
    key: 'nav.group.learn',
    id: 'learn',
    items: [
      /* ⚠️ THE SECTION LANDING, AND IT IS HERE FOR CRITICAL FEATURE 36 (M4).
         The bottom bar's "Apprendre" points at `/apprendre/`, so a desktop
         reader must be able to reach it too — a route that exists on one
         layout only is the bug `/progres/` shipped with in M3.
         Labelled `nav.overview` rather than `nav.group.learn`: a group called
         "Apprendre" whose first item is also "Apprendre" reads as a mistake. */
      { path: '/apprendre/', key: 'nav.overview' },
      { path: '/apprendre-les-bases/', key: 'nav.basics' },
      { path: '/cours/', key: 'nav.courses' },
      { path: '/pieges/', key: 'nav.traps' },
    ],
  },
  {
    key: 'nav.group.practise',
    id: 'practise',
    items: [
      { path: '/exercices/', key: 'nav.exercises' },
      { path: '/jouer/', key: 'nav.play' },
    ],
  },
  {
    key: 'nav.group.club',
    id: 'club',
    items: [
      /* ⚠️ THE LANDING COMES FIRST, AND CRITICAL FEATURE 36 IS WHY IT IS HERE
         AT ALL. `/club/` is a bottom-bar destination, so the desktop header
         must reach it or a desktop reader has a section they cannot open —
         and `mobile-app.spec.ts` reads the list off the bar, so omitting this
         fails the gate rather than shipping quietly. Labelled `nav.overview`
         for the same reason Apprendre is: a group called "Le club" whose first
         item is also "Le club" reads as a mistake. */
      { path: '/club/', key: 'nav.overview' },
      { path: '/agenda/', key: 'nav.agenda' },
      { path: '/contact/', key: 'nav.contact' },
      { path: '/a-propos/', key: 'nav.about' },
      { path: '/boutique/', key: 'nav.shop' },
    ],
  },
] as const satisfies readonly {
  key: UIKey;
  id: string;
  items: readonly { path: string; key: UIKey }[];
}[];

/** Level → its label key. Keeps the badge component free of a switch statement. */
export const LEVEL_KEYS = {
  debutant: 'level.debutant',
  intermediaire: 'level.intermediaire',
  avance: 'level.avance',
} as const satisfies Record<string, UIKey>;
