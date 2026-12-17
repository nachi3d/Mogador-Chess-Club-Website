/**
 * One side's captured pieces, beside the board — never on it.
 *
 * Presentational only: `PlayView` derives the material from the move history
 * (`@lib/chess/captures`) on every render and hands it in. Nothing here keeps
 * state, so the row cannot disagree with the game.
 *
 * ONE COMPONENT, TWO BOARDS. The lesson and trap replayer (`ReplayView`) draws
 * these same rows at its cursor, from the same rule (`materialAt`). Not the
 * exercise board: a row that appeared after the right move would confirm the
 * answer before the student committed to it. Its rules are in `captured.css`.
 *
 * ── The pieces are the CURRENT SET, drawn by the theme's own stylesheet ────
 * `scripts/build-pieces.mjs` emits every rule twice: once for Chessground's
 * `.cg-wrap piece.<role>.<colour>`, once for `.mcc-captured-piece`. So a
 * captured knight is the same drawing as the knight on the board, in all four
 * themes, and costs no extra request.
 *
 * ── Legibility is INHERITED from an audited pair, not hoped for ────────────
 * The pieces stand on a tray painted `--mcc-board-light`: the board's own
 * light square, against which `check-contrast.mjs` already proves each
 * theme's set. On the bare page a black merida piece would vanish into a dark
 * mode surface. The "+3" is text on the page in `--mcc-text-secondary`, a
 * pair that is audited in every theme and mode.
 *
 * ── Screen readers get a sentence, not a row of glyphs ─────────────────────
 * "Les blancs ont pris : dame, deux pions." The glyphs and the "+3" are
 * `aria-hidden`; the sentence carries both. Not a live region: it changes on
 * every capture, and announcing that would talk over the move itself, which
 * the status region already reports.
 */

import {
  describeCaptures,
  groupRoles,
  type CaptureWords,
  type CapturedRole,
  type Material,
} from '@lib/chess/captures';
import './captured.css';

const ROLE_CLASS: Readonly<Record<CapturedRole, string>> = {
  q: 'queen',
  r: 'rook',
  b: 'bishop',
  n: 'knight',
  p: 'pawn',
};

export interface CapturedRowProps {
  /** The side whose captures this row shows. */
  readonly side: 'white' | 'black';
  readonly material: Material;
  readonly words: CaptureWords;
  /** Above the board or below it — for styling only. */
  readonly position: 'top' | 'bottom';
}

export default function CapturedRow({ side, material, words, position }: CapturedRowProps) {
  const roles = side === 'white' ? material.white : material.black;
  /* The pieces a side has taken are the OTHER colour's. */
  const victim = side === 'white' ? 'black' : 'white';
  const lead = side === 'white' ? material.diff : -material.diff;

  return (
    <div
      class={`mcc-captured mcc-captured-${position}`}
      data-testid={`captured-${side}`}
      data-side={side}
      data-lead={lead > 0 ? String(lead) : '0'}
    >
      {roles.length > 0 && (
        <span class="mcc-captured-tray" aria-hidden="true">
          {groupRoles(roles).map(({ role, count }) => (
            <span key={role} class="mcc-captured-group">
              {Array.from({ length: count }, (_, i) => (
                <span key={i} class={`mcc-captured-piece ${ROLE_CLASS[role]} ${victim}`} />
              ))}
            </span>
          ))}
        </span>
      )}
      {lead > 0 && (
        <span class="mcc-captured-lead" aria-hidden="true" data-testid={`captured-${side}-lead`}>
          {`+${lead}`}
        </span>
      )}
      <span class="sr-only" data-testid={`captured-${side}-text`}>
        {describeCaptures(side, material, words)}
      </span>
    </div>
  );
}
