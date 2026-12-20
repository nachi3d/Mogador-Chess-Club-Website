---
course: "les-finales"
slug: "la-regle-du-carre"
order: 4
lang: "en"
title: "The rule of the square"
summary: "Can your king catch that pawn? Draw a square and you know, without calculating."
boards: [{"kind":"replay","pgn":"[SetUp \"1\"]\n[FEN \"7k/8/8/1p6/5K2/8/8/8 b - - 0 1\"]\n\n1... b4 2. Ke3 b3 3. Kd2 b2 4. Kc2 b1=Q+ 5. Kxb1","caption":"The king is inside the square: it catches the pawn.","comments":[{"ply":0,"text":"After b4, the pawn's square runs from b4 to b1, then from e1 to e4. The white king is not in it yet — but it can step in."},{"ply":1,"text":"The king steps into the square. From now on it will arrive in time."},{"ply":7,"text":"Pawn caught: a draw."}]},{"kind":"position","fen":"7k/8/8/1p6/6K1/8/8/8 b - - 0 1","claims":[{"kind":"manual","note":"Syzygy tablebase (tablebase.lichess.ovh), checked 2026-12-20: Black to move wins: the white king, one file further away, cannot enter the square of the b-pawn."}],"caption":"Same pawn, but the white king is one file further away. After b4 it can no longer get into the square: the pawn queens."},{"kind":"exercise","fen":"k7/8/8/5K2/1p6/8/8/8 w - - 0 1","claims":[{"kind":"manual","note":"Syzygy tablebase (tablebase.lichess.ovh), checked 2026-12-20: Ke4 is the ONLY move that draws; the seven other moves lose."}],"solution":["f5e4"],"opponentReplies":[],"onlyMove":true,"task":"Only one move catches the pawn.","hint":"Draw the square of the black pawn down to its promotion square. You need a move that puts your king inside it.","orientation":"white"}]
draft: false
---

A pawn is running for promotion and your king is far away. No need to count the moves one by one: **draw a square**.

One side of the square runs **from the pawn to its promotion square**. Build the square on that side, towards your king.

- **If your king is inside the square** — or can step into it with the move it is about to play — it catches the pawn.
- **If not, the pawn queens.**

Watch for one trap: a pawn still on its starting square can move two squares at once. Draw the square as if it were already one square further.

<!--board-->

<!--board-->

## Try it yourself

<!--board-->
