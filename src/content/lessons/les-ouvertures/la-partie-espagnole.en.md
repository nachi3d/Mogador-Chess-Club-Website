---
course: "les-ouvertures"
slug: "la-partie-espagnole"
order: 2
lang: "en"
title: "The Ruy Lopez"
summary: "The bishop goes one step further than in the Italian, with a very different idea: pressure on e5."
boards: [{"kind":"replay","pgn":"1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O","caption":"The Closed Ruy Lopez: plenty of tension, and not one piece traded.","comments":[{"ply":4,"text":"The bishop goes for the knight on c6, the one defending e5."},{"ply":5,"text":"A question for the bishop: take, or step back?"},{"ply":8,"text":"White leaves e4 hanging in order to castle. If that pawn goes, the e-file opens and the rook gets there fast."},{"ply":10,"text":"e4 is protected. That makes the threat real: take on c6, then on e5."},{"ply":11,"text":"Black has seen it and chases the bishop in time."},{"ply":14,"text":"The same idea as in the Italian: preparing d4. It also gives the bishop a square on c2."}]},{"kind":"replay","pgn":"1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 O-O 7. Bxc6 dxc6 8. Nxe5","caption":"The mistake: castling one move too early.","comments":[{"ply":11,"text":"Castling is nearly always good… unless your opponent is threatening something."},{"ply":12,"text":"The defender of e5 is gone."},{"ply":14,"text":"Black is a pawn down. Before you castle, always ask what your opponent's last move wants."}]},{"kind":"exercise","opponentReplies":[],"fen":"r1bqkbnr/1pp2ppp/p1p5/4N3/4P3/8/PPPP1PPP/RNBQK2R b KQkq - 0 5","solution":["d8d4"],"onlyMove":false,"claims":[{"kind":"fork","after":["d8d4"],"from":"d4","targets":["e5","e4"]},{"kind":"manual","note":"Stockfish (the vendored engine), MultiPV, depth 18, checked 2026-12-21: ...Qd4 is the best move and wins the pawn back. Other queen moves (...Qe7, ...Qg5) are playable too, hence onlyMove: false."}],"task":"White has taken on e5 too early: the e4 pawn has no protection. Attack two targets with one move.","hint":"Your most mobile piece has an open file in front of it. From where would it see the knight and the pawn at once?","orientation":"black"}]
draft: false
---

A single square separates the **Ruy Lopez** from the Italian: the bishop goes to b5 instead of c4. The idea, though, is completely different.

**What White wants:** to bother the knight that defends e5, and to keep up that pressure for a long time.

**What Black wants:** to chase the bishop away with pawns, then develop without ever forgetting e5.

<!--board-->

The threat to take on e5 is there, but not straight away. It depends on a single question: **is the e4 pawn protected?**

## The classic mistake

<!--board-->

White's bishop can also get locked in by the pawns that chase it: that is [the Noah's Ark Trap](/en/pieges/arche-de-noe/).

## Your turn

Here White takes on e5 while e4 is unprotected. Show them the difference.

<!--board-->
