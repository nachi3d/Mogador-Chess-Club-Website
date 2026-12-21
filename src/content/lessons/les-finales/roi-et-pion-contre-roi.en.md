---
course: "les-finales"
slug: "roi-et-pion-contre-roi"
order: 2
lang: "en"
title: "King and pawn against king"
summary: "The key squares: three squares in front of the pawn. If your king reaches one, the pawn will queen."
boards: [{"kind":"position","fen":"8/8/2k5/8/2K5/8/2P5/8 w - - 0 1","claims":[{"kind":"manual","note":"Syzygy tablebase (tablebase.lichess.ovh), checked 2026-12-20: White wins (the king already stands on c4, a key square of the c2 pawn)."}],"caption":"The key squares of the c2 pawn are b4, c4 and d4. Your king is already on c4: it is won, even with the black king right in front."},{"kind":"replay","pgn":"[SetUp \"1\"]\n[FEN \"8/8/2k5/8/2K5/8/2P5/8 w - - 0 1\"]\n\n1. c3 Kb6 2. Kd5 Kc7 3. Kc5 Kb7 4. Kd6 Kb6 5. c4 Kb7 6. c5 Kc8 7. Kc6 Kd8 8. Kb7 Kd7 9. c6+ Kd6 10. c7 Kc5 11. c8=Q+","caption":"King in front, pawn behind.","comments":[{"ply":0,"text":"The pawn takes a small step. Later it could serve as a waiting move."},{"ply":2,"text":"The king moves up again and stays in front of its pawn."},{"ply":6,"text":"The king reaches the sixth rank: now nothing can stop the pawn."},{"ply":14,"text":"The king holds c8, the promotion square. The pawn just walks forward."},{"ply":20,"text":"A new queen."}]},{"kind":"exercise","fen":"8/8/1k6/8/2K5/8/1P6/8 w - - 0 1","claims":[{"kind":"manual","note":"Syzygy tablebase (tablebase.lichess.ovh), checked 2026-12-20: Kb4 is the ONLY winning move; the seven other moves draw."}],"solution":["c4b4"],"opponentReplies":[],"onlyMove":true,"task":"Only one move wins. Which one?","hint":"Find the three key squares of your pawn, two ranks in front of it. Can your king step onto one of them right now?","orientation":"white"}]
draft: false
---

A king and a pawn against a lone king: does the pawn queen? It depends almost entirely on **where your king stands**.

Every pawn has **key squares**. For a pawn that has not yet crossed the middle of the board, they are the three squares **two ranks in front of it**: for a pawn on c2, c3 or c4, that means b4, c4 and d4 — and they move up with the pawn.

**If your king reaches a key square, the pawn will queen, whatever your opponent does.** No calculation needed: you just have to know where to go.

One exception to remember: with a pawn on the a- or h-file, the defending king often hides in the corner, and it is a draw.

<!--board-->

<!--board-->

## Try it yourself

<!--board-->
