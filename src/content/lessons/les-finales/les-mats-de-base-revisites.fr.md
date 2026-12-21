---
course: "les-finales"
slug: "les-mats-de-base-revisites"
order: 6
lang: "fr"
title: "Les mats de base, en vitesse"
summary: "Tu sais mater avec une dame ou une tour. Maintenant, fais-le dans le moins de coups possible."
boards: [{"kind":"replay","pgn":"[SetUp \"1\"]\n[FEN \"8/8/8/4k3/8/8/8/K6Q w - - 0 1\"]\n\n1. Qf1 Ke4 2. Qf6 Ke3 3. Qh4 Ke2 4. Qg3 Kf1 5. Qh2 Ke1 6. Qg2 Kd1 7. Kb2 Ke1 8. Kc3 Kd1 9. Qf1#","caption":"Dame et roi : mat en 9 coups, le plus court possible.","comments":[{"ply":0,"text":"La dame ne donne pas échec : elle enferme. Le roi noir n'a plus qu'une partie de l'échiquier."},{"ply":10,"text":"Le roi noir est collé au bord. Attention au pat : laisse-lui toujours une case."},{"ply":12,"text":"Maintenant le roi blanc arrive. Sans lui, pas de mat."},{"ply":16,"text":"Mat."}]},{"kind":"replay","pgn":"[SetUp \"1\"]\n[FEN \"8/8/8/4k3/8/8/8/K6R w - - 0 1\"]\n\n1. Re1+ Kd4 2. Kb2 Kd3 3. Kb3 Kd2 4. Re4 Kd3 5. Rc4 Ke2 6. Rc3 Kd2 7. Kb2 Ke2 8. Kc1 Kf1 9. Rc2 Ke1 10. Ra2 Kf1 11. Kd1 Kg1 12. Ke1 Kh1 13. Kf2 Kh2 14. Ra3 Kh1 15. Rh3#","caption":"Tour et roi : mat en 15 coups contre la meilleure défense.","comments":[{"ply":0,"text":"La tour coupe le roi noir sur la colonne e."},{"ply":8,"text":"La tour resserre la cage, une rangée à la fois."},{"ply":16,"text":"Le roi noir est sur la dernière rangée. Il ne reste plus qu'à amener le roi blanc."},{"ply":26,"text":"Un coup d'attente : le roi noir doit revenir dans le coin."},{"ply":28,"text":"Mat."}]},{"kind":"exercise","fen":"4k3/8/3K4/3R4/8/8/8/8 w - - 0 1","claims":[{"kind":"manual","note":"Exhaustive search, checked 2026-12-20: there is no mate in one, and Rf5 is the ONLY move that forces mate in two (...Kd8, its only legal reply, Rf8#)."}],"solution":["d5f5"],"opponentReplies":[],"onlyMove":true,"task":"Le mat le plus rapide commence par un coup tranquille. Lequel ?","hint":"Aucun échec ne mate tout de suite. Ne laisse au roi noir qu'une seule case — celle où ta tour pourra le mater au coup suivant.","orientation":"white"}]
draft: false
---

Tu as appris à mater avec une dame et avec une tour dans le cours sur les mats élémentaires. Ici, on cherche **la méthode la plus rapide**.

Pourquoi c'est important ? À cause de la **règle des 50 coups** : si 50 coups passent sans prise ni coup de pion, la partie est nulle. Avec la tour, tu n'as pas de temps à perdre.

Trois idées pour aller vite :

- **Enfermer, pas poursuivre.** Un échec qui ne réduit pas l'espace du roi ne sert à rien.
- **Le roi doit venir tôt.** Ni la dame ni la tour ne matent seules.
- **Un coup d'attente vaut parfois mieux qu'un échec.** Le mat arrive quand c'est l'adversaire qui doit bouger.

Les deux parties ci-dessous sont **parfaites** : chaque coup blanc est le plus rapide, chaque coup noir la meilleure résistance.

<!--board-->

<!--board-->

## Essaie toi-même

<!--board-->
