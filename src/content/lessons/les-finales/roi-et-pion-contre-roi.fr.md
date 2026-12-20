---
course: "les-finales"
slug: "roi-et-pion-contre-roi"
order: 2
lang: "fr"
title: "Roi et pion contre roi"
summary: "Les cases clés : trois cases devant le pion. Si ton roi y arrive, le pion fera dame."
boards: [{"kind":"position","fen":"8/8/2k5/8/2K5/8/2P5/8 w - - 0 1","claims":[{"kind":"manual","note":"Syzygy tablebase (tablebase.lichess.ovh), checked 2026-12-20: White wins (the king already stands on c4, a key square of the c2 pawn)."}],"caption":"Les cases clés du pion c2 sont b4, c4 et d4. Ton roi est déjà en c4 : c'est gagné, même avec le roi noir juste en face."},{"kind":"replay","pgn":"[SetUp \"1\"]\n[FEN \"8/8/2k5/8/2K5/8/2P5/8 w - - 0 1\"]\n\n1. c3 Kb6 2. Kd5 Kc7 3. Kc5 Kb7 4. Kd6 Kb6 5. c4 Kb7 6. c5 Kc8 7. Kc6 Kd8 8. Kb7 Kd7 9. c6+ Kd6 10. c7 Kc5 11. c8=Q+","caption":"Le roi devant, le pion derrière.","comments":[{"ply":0,"text":"Le pion fait un petit pas. Il pourra servir plus tard de coup d'attente."},{"ply":2,"text":"Le roi avance encore et reste devant son pion."},{"ply":6,"text":"Le roi atteint la 6e rangée : maintenant, plus rien ne peut arrêter le pion."},{"ply":14,"text":"Le roi tient c8, la case de promotion. Le pion n'a plus qu'à avancer."},{"ply":20,"text":"Dame."}]},{"kind":"exercise","fen":"8/8/1k6/8/2K5/8/1P6/8 w - - 0 1","claims":[{"kind":"manual","note":"Syzygy tablebase (tablebase.lichess.ovh), checked 2026-12-20: Kb4 is the ONLY winning move; the seven other moves draw."}],"solution":["c4b4"],"opponentReplies":[],"onlyMove":true,"task":"Un seul coup gagne. Lequel ?","hint":"Repère les trois cases clés de ton pion, deux rangées devant lui. Ton roi peut-il en occuper une tout de suite ?","orientation":"white"}]
draft: false
---

Un roi et un pion contre un roi seul : est-ce que le pion fait dame ? Ça dépend presque uniquement de **la place de ton roi**.

Chaque pion a des **cases clés**. Pour un pion qui n'a pas encore passé le milieu de l'échiquier, ce sont les trois cases situées **deux rangées devant lui** : pour un pion en c2, c3 ou c4, ce sont b4, c4 et d4… puis elles avancent avec le pion.

**Si ton roi atteint une case clé, le pion fera dame, quoi que fasse l'adversaire.** Pas besoin de calculer : il suffit de savoir où aller.

Une exception à retenir : avec un pion de la colonne a ou h, le roi adverse se réfugie souvent dans le coin, et c'est nul.

<!--board-->

<!--board-->

## Essaie toi-même

<!--board-->
