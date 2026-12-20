---
course: "les-finales"
slug: "les-mats-de-base-revisites"
order: 6
lang: "en"
title: "The basic mates, at speed"
summary: "You know how to mate with a queen or a rook. Now do it in as few moves as possible."
boards: [{"kind":"replay","pgn":"[SetUp \"1\"]\n[FEN \"8/8/8/4k3/8/8/8/K6Q w - - 0 1\"]\n\n1. Qf1 Ke4 2. Qf6 Ke3 3. Qh4 Ke2 4. Qg3 Kf1 5. Qh2 Ke1 6. Qg2 Kd1 7. Kb2 Ke1 8. Kc3 Kd1 9. Qf1#","caption":"Queen and king: mate in 9 moves, the fastest possible.","comments":[{"ply":0,"text":"The queen does not check: she boxes the king in. The black king has only part of the board left."},{"ply":10,"text":"The black king is pinned to the edge. Beware of stalemate: always leave it a square."},{"ply":12,"text":"Now the white king comes up. Without it there is no mate."},{"ply":16,"text":"Mate."}]},{"kind":"replay","pgn":"[SetUp \"1\"]\n[FEN \"8/8/8/4k3/8/8/8/K6R w - - 0 1\"]\n\n1. Re1+ Kd4 2. Kb2 Kd3 3. Kb3 Kd2 4. Re4 Kd3 5. Rc4 Ke2 6. Rc3 Kd2 7. Kb2 Ke2 8. Kc1 Kf1 9. Rc2 Ke1 10. Ra2 Kf1 11. Kd1 Kg1 12. Ke1 Kh1 13. Kf2 Kh2 14. Ra3 Kh1 15. Rh3#","caption":"Rook and king: mate in 15 moves against the best defence.","comments":[{"ply":0,"text":"The rook cuts the black king off on the e-file."},{"ply":8,"text":"The rook tightens the cage, one rank at a time."},{"ply":16,"text":"The black king is on the last rank. All that is left is to bring the white king over."},{"ply":26,"text":"A waiting move: the black king has to go back into the corner."},{"ply":28,"text":"Mate."}]},{"kind":"exercise","fen":"4k3/8/3K4/3R4/8/8/8/8 w - - 0 1","claims":[{"kind":"manual","note":"Exhaustive search, checked 2026-12-20: there is no mate in one, and Rf5 is the ONLY move that forces mate in two (...Kd8, its only legal reply, Rf8#)."}],"solution":["d5f5"],"opponentReplies":[],"onlyMove":true,"task":"The fastest mate starts with a quiet move. Which one?","hint":"No check mates straight away. Leave the black king a single square — the one where your rook can mate it next move.","orientation":"white"}]
draft: false
---

You learned to mate with a queen and with a rook in the course on basic checkmates. Here we look for **the fastest method**.

Why does it matter? Because of the **fifty-move rule**: if fifty moves go by with no capture and no pawn move, the game is a draw. With the rook, you have no time to waste.

Three ideas to go fast:

- **Box in, don't chase.** A check that does not shrink the king's space is useless.
- **Bring your king early.** Neither the queen nor the rook can mate alone.
- **A waiting move is sometimes better than a check.** Mate comes when it is your opponent who has to move.

The two games below are **perfect**: every white move is the fastest, every black move the toughest defence.

<!--board-->

<!--board-->

## Try it yourself

<!--board-->
