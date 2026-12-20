---
course: "les-finales"
slug: "tour-et-pion"
order: 5
lang: "fr"
title: "Tour et pion : couper le roi"
summary: "Ta tour fait un mur entre le roi adverse et ton pion. Derrière ce mur, ton roi et ton pion avancent tranquillement."
boards: [{"kind":"position","fen":"1k6/7r/8/8/4K3/4P3/8/3R4 w - - 0 1","claims":[{"kind":"manual","note":"Syzygy tablebase (tablebase.lichess.ovh), checked 2026-12-20: White wins: the rook on d1 keeps the black king off the d-file."}],"caption":"La tour d1 coupe le roi noir : il ne peut pas traverser la colonne d pour venir se placer devant le pion e."},{"kind":"replay","pgn":"[SetUp \"1\"]\n[FEN \"1k6/7r/8/8/4K3/4P3/8/3R4 w - - 0 1\"]\n\n1. Kf5 Rh5+ 2. Kg4 Re5 3. Kf4 Re8 4. e4 Kc8 5. Rd2 Rf8+ 6. Kg5 Re8 7. Rd4 Rg8+ 8. Kf6 Rf8+ 9. Ke7 Rf4 10. Rd8+ Kc7 11. e5","caption":"Le mur tient, le pion avance.","comments":[{"ply":1,"text":"La tour noire donne des échecs sur le côté : c'est tout ce qu'elle peut faire."},{"ply":7,"text":"Le roi noir aimerait aider, mais la colonne d est fermée."},{"ply":8,"text":"La tour blanche bouge, mais reste sur la colonne d : le mur tient toujours."},{"ply":16,"text":"Le roi blanc est arrivé devant son pion."},{"ply":20,"text":"Le pion avance, protégé par son roi. La victoire n'est plus qu'une question de technique."}]},{"kind":"exercise","fen":"8/5k2/7r/8/8/2PK4/R7/8 w - - 0 1","claims":[{"kind":"manual","note":"Syzygy tablebase (tablebase.lichess.ovh), checked 2026-12-20: Re2 is the ONLY winning move; the 21 other moves draw."}],"solution":["a2e2"],"opponentReplies":[],"onlyMove":true,"task":"Coupe le roi noir. Un seul coup gagne.","hint":"Le roi noir veut revenir vers ton pion. Pose ta tour sur une colonne entre lui et le pion : il ne pourra plus la traverser.","orientation":"white"}]
draft: false
---

Les finales de tours sont les plus fréquentes de toutes. Avec une tour et un pion contre une tour, l'idée qui gagne le plus souvent tient en un mot : **couper**.

Ta tour se place sur une colonne (ou une rangée) **entre le roi adverse et ton pion**. Le roi ne peut pas traverser cette ligne : il est coupé de l'action.

Pendant ce temps, **ton roi passe devant ton pion** et l'escorte, comme dans la leçon sur les cases clés. La tour adverse peut donner des échecs, mais seule, elle ne peut pas arrêter un roi et un pion qui avancent ensemble.

Plus le roi adverse est coupé loin, plus c'est facile.

<!--board-->

<!--board-->

## Essaie toi-même

<!--board-->
