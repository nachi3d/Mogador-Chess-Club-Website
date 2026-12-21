---
course: "les-ouvertures"
slug: "la-defense-francaise"
order: 4
lang: "fr"
title: "La défense française"
summary: "Un mur de pions, un fou coincé derrière, et une règle : attaquer la chaîne à sa base."
boards: [{"kind":"replay","pgn":"1. e4 e6 2. d4 d5 3. e5 c5 4. c3 Nc6 5. Nf3 Qb6 6. a3 Nh6 7. b4 cxd4 8. cxd4 Nf5","caption":"La variante d'avance : tout tourne autour du pion d4.","comments":[{"ply":1,"text":"Un coup modeste, qui prépare d5. Son prix : le fou de c8 est enfermé."},{"ply":4,"text":"Les blancs ferment le centre et gagnent de l'espace."},{"ply":5,"text":"La réponse à retenir. Le pion e5 est tenu par d4 : c'est donc d4 qu'on attaque."},{"ply":9,"text":"Encore un attaquant contre d4, et un œil sur b2."},{"ply":15,"text":"Compte : la dame et les deux cavaliers visent d4. Les blancs devront le surveiller longtemps."}]},{"kind":"replay","pgn":"1. e4 e6 2. d4 d5 3. e5 c5 4. c3 Nc6 5. Nf3 Qb6 6. Bd3 cxd4 7. cxd4 Nxd4 8. Nxd4 Qxd4 9. Bb5+","caption":"L'erreur : croire que d4 est un pion gratuit.","comments":[{"ply":10,"text":"Le fou se met devant la dame blanche. d4 a l'air mal défendu…"},{"ply":13,"text":"Les noirs se servent."},{"ply":15,"text":"Un pion de gagné ? Regarde qui se cache derrière le fou de d3."},{"ply":16,"text":"Échec, et la dame blanche voit soudain la dame noire. Il faut parer l'échec : la dame noire est perdue."}]},{"kind":"exercise","opponentReplies":[],"fen":"rnbqkbnr/ppp2ppp/4p3/3pP3/3P4/8/PPP2PPP/RNBQKBNR b KQkq - 0 3","solution":["c7c5"],"onlyMove":false,"claims":[{"kind":"manual","note":"Stockfish (the vendored engine), MultiPV, depth 18, checked 2026-12-21: ...c5 is the best move, level with ...Bd7 (which prepares it), hence onlyMove: false."}],"task":"Les blancs viennent de fermer le centre. Attaque leur chaîne de pions là où elle est fragile.","hint":"Une chaîne tient par le pion du bas. Quel pion peut l'attaquer de côté ?","orientation":"black"}]
draft: false
---

La **française** est solide. Les noirs acceptent d'être un peu serrés au début, et préparent leur contre-attaque.

**Ce que veulent les blancs :** garder leur espace, puis attaquer du côté du roi, là où leurs pions pointent.

**Ce que veulent les noirs :** casser le centre blanc avec le pion c, et trouver un jour une sortie pour leur fou de c8.

<!--board-->

Les pions d4 et e5 forment une **chaîne** : le premier tient le second. On ne tape pas sur le maillon de devant, bien protégé. On tape **à la base**.

## L'erreur classique

La même pression sur d4 peut devenir un piège pour les noirs, s'ils prennent trop vite.

<!--board-->

La parade est simple : d'abord `Fd7`, qui supprime l'échec, et ensuite seulement on menace vraiment d4. Le motif s'appelle [l'attaque à la découverte](/cours/les-motifs-tactiques/lattaque-a-la-decouverte/).

## À toi de jouer

<!--board-->
