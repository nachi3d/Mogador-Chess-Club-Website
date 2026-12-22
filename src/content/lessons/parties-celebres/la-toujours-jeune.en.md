---
course: "parties-celebres"
slug: "la-toujours-jeune"
order: 3
lang: "en"
title: "The Evergreen Game"
summary: "Black threatens mate in one. White doesn't defend: White mates first."
boards: [{"kind":"replay","pgn":"1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 Bxb4 5. c3 Ba5 6. d4 exd4 7. O-O d3 8. Qb3 Qf6 9. e5 Qg6 10. Re1 Nge7 11. Ba3 b5 12. Qxb5 Rb8 13. Qa4 Bb6 14. Nbd2 Bb7 15. Ne4 Qf5 16. Bxd3 Qh5 17. Nf6+ gxf6 18. exf6 Rg8 19. Rad1 Qxf3 20. Rxe7+ Nxe7 21. Qxd7+ Kxd7 22. Bf5+ Ke8 23. Bd7+ Kf8 24. Bxe7#","caption":"Anderssen – Dufresne, Berlin, 1852. 1-0","comments":[{"ply":6,"text":"The Evans Gambit: a pawn to drag the bishop away and gain time in the centre."},{"ply":14,"text":"Queen and bishop both aim at f7. You know that square."},{"ply":32,"text":"A knight to open the e-file. After the trade, the rook on e1 looks straight towards the black king."},{"ply":36,"text":"A quiet move in the middle of the storm. The last piece joins the attack."},{"ply":37,"text":"Black takes a knight and threatens mate on g2. In Anderssen's seat, would you have been scared?"},{"ply":40,"text":"The answer: never give Black time to play that move. Check, check, check."},{"ply":42,"text":"Double check: bishop and rook at once. The king has no choice but to move."},{"ply":46,"text":"Two bishops and a pawn. The black queen was one move away from mate."}]},{"kind":"exercise","opponentReplies":[],"fen":"1r2k1r1/pbppnp1p/1b3P2/8/Q7/B1PB1q2/P4PPP/3R2K1 w - - 0 21","solution":["a4d7"],"onlyMove":true,"claims":[{"kind":"line","moves":["a4d7","e8d7","d3f5","d7e8","f5d7","e8f8","a3e7"],"ends":"mate"},{"kind":"manual","note":"Stockfish (the vendored engine), MultiPV, depth 18, checked 2026-12-21: this is the ONLY move that forces mate (in 4). Score checked against Steinitz in The Field, 1879, and Chess Sparks, 1895."}],"task":"Black threatens mate on g2. Get there first: mate in four, and only one move does it.","hint":"You have to give check, or you lose. Which check draws the king onto your rook's file?","orientation":"white"}]
draft: false
---

A year after the Immortal Game, **Anderssen** does it again, this time against **Jean Dufresne**. The game was published in 1852, and it is known as the **Evergreen Game**.

This time Black is attacking too. It all comes down to a single move.

<!--board-->

The lesson fits in one sentence: when both sides are attacking, **the one giving check is in charge**.

The double check at the end is a [discovered attack](/en/cours/les-motifs-tactiques/lattaque-a-la-decouverte/), and the queen sacrifice is a [decoy](/en/cours/les-motifs-tactiques/lattraction/): the king is dragged onto the wrong file.

## Your turn

<!--board-->
