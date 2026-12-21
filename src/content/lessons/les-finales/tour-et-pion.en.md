---
course: "les-finales"
slug: "tour-et-pion"
order: 5
lang: "en"
title: "Rook and pawn: cut the king off"
summary: "Your rook builds a wall between the enemy king and your pawn. Behind that wall, your king and pawn walk forward in peace."
boards: [{"kind":"position","fen":"1k6/7r/8/8/4K3/4P3/8/3R4 w - - 0 1","claims":[{"kind":"manual","note":"Syzygy tablebase (tablebase.lichess.ovh), checked 2026-12-20: White wins: the rook on d1 keeps the black king off the d-file."}],"caption":"The rook on d1 cuts the black king off: it cannot cross the d-file to get in front of the e-pawn."},{"kind":"replay","pgn":"[SetUp \"1\"]\n[FEN \"1k6/7r/8/8/4K3/4P3/8/3R4 w - - 0 1\"]\n\n1. Kf5 Rh5+ 2. Kg4 Re5 3. Kf4 Re8 4. e4 Kc8 5. Rd2 Rf8+ 6. Kg5 Re8 7. Rd4 Rg8+ 8. Kf6 Rf8+ 9. Ke7 Rf4 10. Rd8+ Kc7 11. e5","caption":"The wall holds; the pawn moves up.","comments":[{"ply":1,"text":"The black rook checks from the side: that is all it can do."},{"ply":7,"text":"The black king would like to help, but the d-file is closed."},{"ply":8,"text":"The white rook moves but stays on the d-file: the wall still holds."},{"ply":16,"text":"The white king has got in front of its pawn."},{"ply":20,"text":"The pawn moves on, protected by its king. Winning is now a matter of technique."}]},{"kind":"exercise","fen":"8/5k2/7r/8/8/2PK4/R7/8 w - - 0 1","claims":[{"kind":"manual","note":"Syzygy tablebase (tablebase.lichess.ovh), checked 2026-12-20: Re2 is the ONLY winning move; the 21 other moves draw."}],"solution":["a2e2"],"opponentReplies":[],"onlyMove":true,"task":"Cut the black king off. Only one move wins.","hint":"The black king wants to come back towards your pawn. Put your rook on a file between them: the king will not be able to cross it.","orientation":"white"}]
draft: false
---

Rook endgames are the most common endgames of all. With a rook and pawn against a rook, the idea that wins most often fits in one word: **cut**.

Your rook stands on a file (or a rank) **between the enemy king and your pawn**. The king cannot cross that line: it is cut off from the action.

Meanwhile **your king gets in front of your pawn** and escorts it, just as in the lesson on key squares. The enemy rook can give checks, but on its own it cannot stop a king and a pawn moving up together.

The further away the enemy king is cut off, the easier it gets.

<!--board-->

<!--board-->

## Try it yourself

<!--board-->
