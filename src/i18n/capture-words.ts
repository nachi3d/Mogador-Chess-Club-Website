/**
 * The words the captured rows' screen-reader sentence is built from, resolved
 * on the SERVER for one locale.
 *
 * One definition for both boards that draw the rows — `/jouer/`
 * (`PlayBoard.astro`) and the lesson and trap replayer (`ReplayBoard.astro`).
 * Two copies of this list would drift the first time a piece name changed.
 *
 * Server-only: the islands receive the resolved strings and never import the
 * i18n layer (see the header of `ReplayView.tsx`).
 */
import type { CaptureWords } from '@lib/chess/captures';
import type { UIKey } from './ui';

export function captureWords(t: (key: UIKey) => string): CaptureWords {
  return {
    whiteTook: t('play.captures.white'),
    blackTook: t('play.captures.black'),
    whiteNone: t('play.captures.whiteNone'),
    blackNone: t('play.captures.blackNone'),
    ahead: t('play.captures.ahead'),
    names: {
      q: { one: t('piece.queen.one'), many: t('piece.queen.many') },
      r: { one: t('piece.rook.one'), many: t('piece.rook.many') },
      b: { one: t('piece.bishop.one'), many: t('piece.bishop.many') },
      n: { one: t('piece.knight.one'), many: t('piece.knight.many') },
      p: { one: t('piece.pawn.one'), many: t('piece.pawn.many') },
    },
    numbers: [
      '',
      '',
      t('number.2'),
      t('number.3'),
      t('number.4'),
      t('number.5'),
      t('number.6'),
      t('number.7'),
      t('number.8'),
    ],
  };
}
