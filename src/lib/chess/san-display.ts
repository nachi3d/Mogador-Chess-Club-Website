/**
 * A move as the reader's page prints it.
 *
 * THIS MODULE IS PURE and chess-free: it rewrites a SAN string chess.js
 * already produced, so the replayer can call it at build time and the play
 * and exercise islands can call it on every render without loading anything.
 *
 * The French page writes moves with French piece letters (R roi, D dame,
 * T tour, F fou, C cavalier), as the lessons' prose does and as the move field
 * accepts. Every move LIST must agree with them: a beginner who reads `Cf3` in
 * the lesson and types `Cf3` in the field must not see `Nf3` printed next to
 * the board. The English page keeps standard SAN.
 *
 * Why one pass over the uppercase letters is safe: in SAN the only uppercase
 * letters are the moving piece, the promotion piece and the `O` of castling.
 * Files are lowercase, so `F` for fou never touches the f-file, and mapping
 * K→R and R→T in a single pass never maps a letter twice.
 *
 * The rule's round trip — what is printed here is what the move field reads
 * back as the same move — is checked by check-captures (tests/captures).
 */

const FRENCH_LETTERS: Readonly<Record<string, string>> = {
  K: 'R', // roi
  Q: 'D', // dame
  R: 'T', // tour
  B: 'F', // fou
  N: 'C', // cavalier
};

/** Standard SAN → the SAN the page in `locale` prints. */
export function displaySan(san: string, locale: 'fr' | 'en'): string {
  if (locale === 'en') return san;
  return san.replace(/[KQRBN]/g, (letter) => FRENCH_LETTERS[letter] ?? letter);
}
