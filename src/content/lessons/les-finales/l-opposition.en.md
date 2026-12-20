---
course: "les-finales"
slug: "l-opposition"
order: 3
lang: "en"
title: "The opposition"
summary: "Two kings face to face with one square between them: whoever must move gives way. Knowing who has the opposition means knowing who wins."
boards: [{"kind":"position","fen":"8/4k3/8/4K3/4P3/8/8/8 b - - 0 1","claims":[{"kind":"manual","note":"Syzygy tablebase (tablebase.lichess.ovh), checked 2026-12-20: with Black to move White wins; the same position with White to move is a draw. That difference is the whole lesson."}],"caption":"The kings face each other with one square between them. It is Black to move, so the black king must give way and White wins. With White to move, it would be a draw."},{"kind":"replay","pgn":"[SetUp \"1\"]\n[FEN \"8/4k3/8/4K3/4P3/8/8/8 b - - 0 1\"]\n\n1... Kd7 2. Kf6 Kd8 3. Kf7 Kc7 4. e5 Kb6 5. e6 Kb5 6. e7 Kc4 7. e8=Q","caption":"Black has to move, and loses.","comments":[{"ply":0,"text":"The black king has to move, so it steps aside."},{"ply":1,"text":"The white king slips past it — this is called outflanking."},{"ply":3,"text":"The white king holds e7 and e8: the pawn is free."},{"ply":11,"text":"A new queen."}]},{"kind":"replay","pgn":"[SetUp \"1\"]\n[FEN \"8/4k3/8/4K3/4P3/8/8/8 w - - 0 1\"]\n\n1. Kd5 Kd7 2. e5 Ke7 3. e6 Ke8 4. Kd6 Kd8 5. e7+ Ke8 6. Ke6","caption":"White has to move: a draw.","comments":[{"ply":1,"text":"The black king steps back in front of the white king: Black has the opposition."},{"ply":5,"text":"The only move. When the pawn reaches the sixth rank, the king goes straight back."},{"ply":10,"text":"Stalemate: Black has no move and is not in check. A draw."}]},{"kind":"exercise","fen":"8/8/3k4/8/4K3/2P5/8/8 w - - 0 1","claims":[{"kind":"manual","note":"Syzygy tablebase (tablebase.lichess.ovh), checked 2026-12-20: Kd4 is the ONLY winning move; the six other moves draw."}],"solution":["e4d4"],"opponentReplies":[],"onlyMove":true,"task":"Take the opposition. Only one move wins.","hint":"Put your king face to face with the black king, one square apart. Then it is Black who has to give way.","orientation":"white"}]
draft: false
---

Two kings can never touch. When they face each other with **just one square between them**, neither can move forward — and **whoever has to move must step back or aside**.

You **have the opposition** when it is your opponent who has to move in that position.

In pawn endgames it is often the only thing that matters. The very same position can be won or drawn depending on who is to move:

<!--board-->

<!--board-->

<!--board-->

## Try it yourself

<!--board-->
