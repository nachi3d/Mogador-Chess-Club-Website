---
course: "les-finales"
slug: "l-opposition"
order: 3
lang: "fr"
title: "L'opposition"
summary: "Deux rois face à face, une case entre eux : celui qui doit jouer recule. Savoir qui a l'opposition, c'est savoir qui gagne."
boards: [{"kind":"position","fen":"8/4k3/8/4K3/4P3/8/8/8 b - - 0 1","claims":[{"kind":"manual","note":"Syzygy tablebase (tablebase.lichess.ovh), checked 2026-12-20: with Black to move White wins; the same position with White to move is a draw. That difference is the whole lesson."}],"caption":"Les rois se font face, une case entre eux. C'est aux noirs de jouer : leur roi doit céder le passage, et les blancs gagnent. Si c'était aux blancs, ce serait nul."},{"kind":"replay","pgn":"[SetUp \"1\"]\n[FEN \"8/4k3/8/4K3/4P3/8/8/8 b - - 0 1\"]\n\n1... Kd7 2. Kf6 Kd8 3. Kf7 Kc7 4. e5 Kb6 5. e6 Kb5 6. e7 Kc4 7. e8=Q","caption":"Les noirs doivent jouer : ils perdent.","comments":[{"ply":0,"text":"Le roi noir doit bouger, donc il s'écarte."},{"ply":1,"text":"Le roi blanc passe à côté — on dit qu'il déborde."},{"ply":3,"text":"e7 et e8 sont tenues par le roi blanc : le pion est libre."},{"ply":11,"text":"Dame."}]},{"kind":"replay","pgn":"[SetUp \"1\"]\n[FEN \"8/4k3/8/4K3/4P3/8/8/8 w - - 0 1\"]\n\n1. Kd5 Kd7 2. e5 Ke7 3. e6 Ke8 4. Kd6 Kd8 5. e7+ Ke8 6. Ke6","caption":"Les blancs doivent jouer : nulle.","comments":[{"ply":1,"text":"Le roi noir se replace face au roi blanc : c'est lui qui a l'opposition."},{"ply":5,"text":"Le seul coup. Quand le pion arrive en 6e rangée, le roi recule tout droit."},{"ply":10,"text":"Pat : les noirs n'ont plus aucun coup et ne sont pas en échec. Nulle."}]},{"kind":"exercise","fen":"8/8/3k4/8/4K3/2P5/8/8 w - - 0 1","claims":[{"kind":"manual","note":"Syzygy tablebase (tablebase.lichess.ovh), checked 2026-12-20: Kd4 is the ONLY winning move; the six other moves draw."}],"solution":["e4d4"],"opponentReplies":[],"onlyMove":true,"task":"Prends l'opposition. Un seul coup gagne.","hint":"Place ton roi face au roi noir, avec une case entre les deux. Ce sera à lui de céder.","orientation":"white"}]
draft: false
---

Deux rois ne peuvent jamais se toucher. Quand ils se font face avec **une seule case entre eux**, aucun des deux ne peut avancer — et **celui qui doit jouer est obligé de reculer ou de s'écarter**.

On dit qu'on **a l'opposition** quand c'est l'adversaire qui doit jouer dans cette position.

Dans les finales de pions, c'est souvent la seule chose qui compte. La même position peut être gagnée ou nulle selon qui a le trait :

<!--board-->

<!--board-->

<!--board-->

## Essaie toi-même

<!--board-->
