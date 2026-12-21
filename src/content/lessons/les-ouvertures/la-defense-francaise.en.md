---
course: "les-ouvertures"
slug: "la-defense-francaise"
order: 4
lang: "en"
title: "The French Defence"
summary: "A wall of pawns, a bishop stuck behind it, and one rule: attack the chain at its base."
boards: [{"kind":"replay","pgn":"1. e4 e6 2. d4 d5 3. e5 c5 4. c3 Nc6 5. Nf3 Qb6 6. a3 Nh6 7. b4 cxd4 8. cxd4 Nf5","caption":"The Advance Variation: everything revolves around the d4 pawn.","comments":[{"ply":1,"text":"A modest move that prepares d5. Its price: the bishop on c8 is shut in."},{"ply":4,"text":"White closes the centre and gains space."},{"ply":5,"text":"The reply to remember. d4 holds up e5, so d4 is the pawn to attack."},{"ply":9,"text":"One more attacker against d4, with an eye on b2."},{"ply":15,"text":"Count them: the queen and both knights aim at d4. White will have to watch it for a long time."}]},{"kind":"replay","pgn":"1. e4 e6 2. d4 d5 3. e5 c5 4. c3 Nc6 5. Nf3 Qb6 6. Bd3 cxd4 7. cxd4 Nxd4 8. Nxd4 Qxd4 9. Bb5+","caption":"The mistake: thinking d4 is a free pawn.","comments":[{"ply":10,"text":"The bishop steps in front of the white queen. d4 looks poorly defended…"},{"ply":13,"text":"Black grabs it."},{"ply":15,"text":"A pawn won? Look who is hiding behind the bishop on d3."},{"ply":16,"text":"Check, and the white queen suddenly sees the black one. The check must be answered, so the black queen is lost."}]},{"kind":"exercise","opponentReplies":[],"fen":"rnbqkbnr/ppp2ppp/4p3/3pP3/3P4/8/PPP2PPP/RNBQKBNR b KQkq - 0 3","solution":["c7c5"],"onlyMove":false,"claims":[{"kind":"manual","note":"Stockfish (the vendored engine), MultiPV, depth 18, checked 2026-12-21: ...c5 is the best move, level with ...Bd7 (which prepares it), hence onlyMove: false."}],"task":"White has just closed the centre. Attack the pawn chain where it is weakest.","hint":"A chain hangs on its bottom pawn. Which pawn can attack it from the side?","orientation":"black"}]
draft: false
---

The **French** is solid. Black accepts a slightly cramped start and gets a counter-attack ready.

**What White wants:** to keep the extra space, then attack on the kingside, where the pawns are pointing.

**What Black wants:** to break White's centre with the c-pawn, and to find a way out one day for the bishop on c8.

<!--board-->

The pawns on d4 and e5 form a **chain**: the first holds up the second. You don't hit the front link, which is well protected. You hit **the base**.

## The classic mistake

That same pressure on d4 can turn into a trap for Black, if Black grabs too soon.

<!--board-->

The cure is simple: `Bd7` first, which takes away the check, and only then is d4 really in danger. The pattern is called [the discovered attack](/en/cours/les-motifs-tactiques/lattaque-a-la-decouverte/).

## Your turn

<!--board-->
