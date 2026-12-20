/**
 * The grade notice — painting and the read cursor (v0.39, 0018).
 *
 * ⚠️ IT DECIDES NOTHING ABOUT GRADES. The grade is `window.MCC_SCORE.gradeIndex`
 * (0 Fantassin … 5 Général), computed by the inline resolver from the
 * learner's records. This module compares it with what has already been
 * announced and moves that bookmark forward when the reader says "Compris".
 *
 * ⚠️ A GUEST MAKES NO REQUEST. `hasStoredSession()` reads `localStorage` and
 * imports nothing; the Supabase client is built only when a token exists.
 */
import { hasStoredSession } from '@lib/booking';
import { readScore, refreshScore, type ScoreState } from '@lib/score';

let strings: Record<string, string> = {};

function s(key: string, vars: Record<string, string> = {}): string {
  let out = strings[key] ?? '';
  for (const [k, v] of Object.entries(vars)) out = out.replace(`{${k}}`, v);
  return out;
}

function score(): ScoreState | null {
  const current = readScore();
  return current && typeof current.gradeIndex === 'number' ? current : null;
}

/** What to say, and what "Compris" does — or null when there is no news. */
async function news(): Promise<{ body: string; seen: () => Promise<boolean> } | null> {
  if (!hasStoredSession()) {
    const { readProgress, markAnnounced } = await import('@lib/progress');
    const store = readProgress();
    /* Somebody else's kept store is not a guest's news. */
    if (store.owner) return null;
    const now = score();
    if (!now || now.gradeIndex < 1) return null;
    const id = `grade:${now.grade}`;
    if (store.announced.includes(id)) return null;
    return {
      body: s('grade.body.guest', { grade: now.gradeLabel }),
      seen: async () => {
        markAnnounced([id]);
        return true;
      },
    };
  }

  const { readProgress, refreshAwards } = await import('@lib/progress');
  const { resolveChild } = await import('@lib/child');
  const child = await resolveChild();
  if (!child) return null;
  /* The register (and the jetons) are mirrored before the grade is read —
     an attendance point marked since the last visit can be the promotion. */
  if (await refreshAwards()) refreshScore();
  /* Only for the learner whose store this is: a store not yet adopted
     belongs to somebody, and its grade is not this child's news. */
  if (readProgress().owner !== child.id) return null;
  const now = score();
  if (!now || now.gradeIndex < 1) return null;

  const { getSupabase } = await import('@lib/supabase');
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from('child_profiles')
    .select('grade_seen')
    .eq('id', child.id)
    .maybeSingle();
  /* ⚠️ A FAILED READ IS NOT NEWS — and a database without 0018 fails here,
     which is how the notice stays silent until the migration is applied. */
  if (error || !data) return null;
  const seenIndex = Number((data as Record<string, unknown>)['grade_seen'] ?? 0);
  if (!Number.isFinite(seenIndex) || now.gradeIndex <= seenIndex) return null;

  const reached = now.gradeIndex;
  return {
    body: s('grade.body', { name: child.name, grade: now.gradeLabel }),
    seen: async () => {
      const { data: rows, error: rpcError } = await supabase.rpc('mark_grade_seen', {
        child: child.id,
        grade: reached,
      });
      const row = Array.isArray(rows) ? (rows[0] as Record<string, unknown> | undefined) : undefined;
      return !rpcError && row?.['ok'] === true;
    },
  };
}

export async function renderGradeNotice(): Promise<void> {
  const root = document.querySelector<HTMLElement>('[data-grade-notice]');
  if (!root) return;
  try {
    const bag = document.querySelector('[data-grade-notice-data]');
    strings = (JSON.parse(bag?.textContent || '{}') as { strings: Record<string, string> }).strings ?? {};
  } catch {
    return;
  }

  let found: Awaited<ReturnType<typeof news>>;
  try {
    found = await news();
  } catch {
    return;
  }
  if (!found) return;

  const body = root.querySelector('[data-grade-body]');
  const button = root.querySelector<HTMLButtonElement>('[data-grade-read]');
  const message = root.querySelector('[data-grade-message]');
  if (!body || !button) return;
  body.textContent = found.body;
  button.setAttribute('aria-label', s('grade.read.aria'));
  const seen = found.seen;
  button.addEventListener('click', async () => {
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = s('grade.saving');
    const ok = await seen().catch(() => false);
    if (!ok) {
      /* ⚠️ A WRITE FAILS LOUDLY: the notice stays and the reader is told. */
      button.disabled = false;
      button.textContent = s('grade.read');
      if (message) message.textContent = s('grade.failed');
      return;
    }
    root.hidden = true;
  });
  root.hidden = false;
  root.dataset['ready'] = 'true';
}
