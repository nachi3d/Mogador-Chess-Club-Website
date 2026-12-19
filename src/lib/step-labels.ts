/**
 * "Capitaine, Fou" for every one of the thirty steps (v0.39), keyed
 * `<grade>:<piece>` — the shape `computeLedger()` answers in (`grade`,
 * `rank`). Built at BUILD time from the translations and shipped as JSON to
 * the pages whose scripts print a step (family cards, admin), so no script
 * carries a label or assembles a phrase from parts.
 */
import { GRADES, PIECES } from '@lib/points';

type Translate = (key: never) => string;

export function stepLabels(t: Translate): Record<string, string> {
  const tr = t as unknown as (key: string) => string;
  const out: Record<string, string> = {};
  for (const grade of GRADES) {
    for (const piece of PIECES) {
      out[`${grade}:${piece}`] = tr('score.step')
        .replace('%s', tr(`score.grade.${grade}`))
        .replace('%s', tr(`score.rank.${piece}`));
    }
  }
  return out;
}

/** The label for one ledger answer, falling back to the raw ids. */
export function stepLabel(
  labels: Readonly<Record<string, string>>,
  grade: string | null | undefined,
  piece: string | null | undefined,
): string {
  if (!piece) return '';
  return labels[`${grade ?? 'fantassin'}:${piece}`] ?? piece;
}
