---
course: "les-finales"
slug: "la-regle-du-carre"
order: 4
lang: "fr"
title: "La règle du carré"
summary: "Ton roi peut-il rattraper ce pion ? Trace un carré, et tu le sais sans calculer."
boards: [{"kind":"replay","pgn":"[SetUp \"1\"]\n[FEN \"7k/8/8/1p6/5K2/8/8/8 b - - 0 1\"]\n\n1... b4 2. Ke3 b3 3. Kd2 b2 4. Kc2 b1=Q+ 5. Kxb1","caption":"Le roi est dans le carré : il rattrape le pion.","comments":[{"ply":0,"text":"Après b4, le carré du pion va de b4 à b1, puis de e1 à e4. Le roi blanc n'y est pas encore… mais il peut y entrer d'un pas."},{"ply":1,"text":"Le roi entre dans le carré. Désormais, il arrivera à temps."},{"ply":7,"text":"Pion rattrapé : nulle."}]},{"kind":"position","fen":"7k/8/8/1p6/6K1/8/8/8 b - - 0 1","claims":[{"kind":"manual","note":"Syzygy tablebase (tablebase.lichess.ovh), checked 2026-12-20: Black to move wins: the white king, one file further away, cannot enter the square of the b-pawn."}],"caption":"Même pion, mais le roi blanc est une colonne plus loin. Après b4, il ne peut plus entrer dans le carré : le pion fait dame."},{"kind":"exercise","fen":"k7/8/8/5K2/1p6/8/8/8 w - - 0 1","claims":[{"kind":"manual","note":"Syzygy tablebase (tablebase.lichess.ovh), checked 2026-12-20: Ke4 is the ONLY move that draws; the seven other moves lose."}],"solution":["f5e4"],"opponentReplies":[],"onlyMove":true,"task":"Un seul coup rattrape le pion.","hint":"Trace le carré du pion noir jusqu'à sa case de promotion. Il te faut un coup qui fasse entrer ton roi dedans.","orientation":"white"}]
draft: false
---

Un pion file vers la promotion et ton roi est loin. Inutile de compter les coups un par un : **trace un carré**.

Un côté du carré va **du pion jusqu'à sa case de promotion**. Le carré se construit sur ce côté, vers ton roi.

- **Si ton roi est dans le carré** — ou peut y entrer avec le coup qu'il va jouer — il rattrape le pion.
- **Sinon, le pion fait dame.**

Attention à un piège : un pion encore sur sa case de départ peut avancer de deux cases d'un coup. Trace alors le carré comme s'il était déjà sur la case suivante.

<!--board-->

<!--board-->

## Essaie toi-même

<!--board-->
