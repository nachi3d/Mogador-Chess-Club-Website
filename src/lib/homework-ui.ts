/**
 * « Devoirs de la semaine » — the learner's card: reading and painting (0019).
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ A GUEST MAKES NO REQUEST. `hasStoredSession()` reads `localStorage` and
 * imports nothing; the Supabase client and the catalogue are fetched only
 * when a token exists — and the catalogue only when there IS a homework.
 *
 * ⚠️ FOR THE CHILD WHO IS PLAYING ON THIS DEVICE (« Qui joue ? »), like the
 * grade notice. Each child has their own ticks; choosing another child
 * re-reads the card.
 *
 * ⚠️ DONE = THE CHILD'S SOLVED ROWS IN THE DATABASE ∪ THE DEVICE'S OWN STORE
 * (only when that store IS this child's — CF88). The cloud half is why a
 * solve on the club tablet ticks the parent's phone: the device store is
 * imported from the cloud on `/compte/` only, so reading it alone would leave
 * the second device unticked for days. The local half covers a solve made a
 * moment ago that has not uploaded yet. A failed cloud read falls back to
 * the local half — it can under-tick, never over-tick.
 * ═════════════════════════════════════════════════════════════════════════
 */
import { hasStoredSession } from '@lib/booking';
import {
  HOMEWORK_COLUMNS,
  asHomework,
  currentHomework,
  homeworkItems,
  homeworkKeys,
  itemDone,
  type Homework,
  type HomeworkCatalogue,
  type HomeworkItem,
  type HomeworkLocale,
} from '@lib/homework';

export interface LearnerHomework {
  readonly childId: string;
  readonly homework: Homework;
  readonly items: readonly HomeworkItem[];
  readonly solved: ReadonlySet<string>;
}

/**
 * What the card shows for ONE child — or null when there is nothing to show
 * (no current homework, a failed read, or every item gone from the catalogue).
 * No DOM and no fetch: `check-sync` drives it with the fake database.
 */
export async function homeworkFor(
  childId: string,
  catalogue: () => Promise<HomeworkCatalogue | null>,
  locale: HomeworkLocale,
  now: Date = new Date(),
): Promise<LearnerHomework | null> {
  const { getSupabase } = await import('@lib/supabase');
  const supabase = await getSupabase();
  const { data, error } = await supabase.from('homework').select(HOMEWORK_COLUMNS).order('set_at');
  /* ⚠️ A FAILED READ IS NO CARD — and a database without 0019 fails here. */
  if (error || !Array.isArray(data)) return null;
  const rows = (data as Record<string, unknown>[]).map(asHomework).filter((h): h is Homework => h !== null);
  const homework = currentHomework(rows, now);
  if (!homework) return null;

  const book = await catalogue();
  if (!book) return null;
  const items = homeworkItems(homework, book, locale);
  if (items.length === 0) return null;
  const keys = homeworkKeys(items);

  const solved = new Set<string>();
  const { readProgress } = await import('@lib/progress');
  const store = readProgress();
  if (store.owner === childId) {
    for (const k of keys) if (store.exercises[k]?.solved) solved.add(k);
  }
  const cloud = await supabase
    .from('exercise_progress')
    .select('exercise_slug,solved')
    .eq('child_id', childId)
    .eq('solved', true)
    .in('exercise_slug', keys);
  if (!cloud.error && Array.isArray(cloud.data)) {
    for (const row of cloud.data as Record<string, unknown>[]) {
      if (row['solved'] === true) solved.add(String(row['exercise_slug']));
    }
  }
  return { childId, homework, items, solved };
}

/* ── Painting ──────────────────────────────────────────────────────────── */

let strings: Record<string, string> = {};
const s = (key: string, vars: Record<string, string | number> = {}): string => {
  let out = strings[key] ?? '';
  for (const [k, v] of Object.entries(vars)) out = out.replace(`{${k}}`, String(v));
  return out;
};

let catalogueOnce: Promise<HomeworkCatalogue | null> | null = null;
function loadCatalogue(): Promise<HomeworkCatalogue | null> {
  catalogueOnce ??= fetch('/devoirs.json', { credentials: 'same-origin' })
    .then((r) => (r.ok ? (r.json() as Promise<HomeworkCatalogue>) : null))
    .catch(() => null);
  return catalogueOnce;
}

let generation = 0;

function paint(root: HTMLElement, found: LearnerHomework, locale: HomeworkLocale, tz: string): void {
  const note = root.querySelector<HTMLElement>('[data-homework-note]');
  const due = root.querySelector<HTMLElement>('[data-homework-due]');
  const list = root.querySelector<HTMLElement>('[data-homework-list]');
  const status = root.querySelector<HTMLElement>('[data-homework-status]');
  const review = root.querySelector<HTMLDetailsElement>('[data-homework-review]');
  const open = root.querySelector<HTMLElement>('[data-homework-open]');
  if (!list || !due || !status || !review || !open) return;

  if (note) {
    note.textContent = found.homework.note ?? '';
    note.hidden = !found.homework.note;
  }
  /* The due day is the club day the stored instant closes (0019). */
  const dayFmt = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: tz,
  });
  due.textContent = s('homework.due', { date: dayFmt.format(new Date(Date.parse(found.homework.dueAt) - 1)) });

  const rows = found.items.map((item) => {
    const done = itemDone(item, found.solved);
    const li = document.createElement('li');
    li.className = 'homework-item';
    li.dataset['testid'] = 'homework-item';
    li.dataset['kind'] = item.kind;
    li.dataset['id'] = item.id;
    if (done) li.dataset['done'] = 'true';
    const a = document.createElement('a');
    a.className = 'homework-link';
    a.href = item.href;
    const tick = document.createElement('span');
    tick.className = 'homework-tick';
    tick.setAttribute('aria-hidden', 'true');
    tick.textContent = done ? '✓' : '';
    const text = document.createElement('span');
    text.className = 'homework-text';
    const kind = document.createElement('span');
    kind.className = 'homework-kind';
    kind.textContent = s(item.kind === 'lesson' ? 'homework.lesson' : 'homework.exercise');
    const title = document.createElement('span');
    title.className = 'homework-name';
    title.textContent = item.title;
    const state = document.createElement('span');
    state.className = 'sr-only';
    state.textContent = ` — ${s(done ? 'homework.done' : 'homework.todo')}`;
    text.append(kind, title, state);
    a.append(tick, text);
    li.append(a);
    return li;
  });
  list.replaceChildren(...rows);

  const doneCount = found.items.filter((item) => itemDone(item, found.solved)).length;
  const complete = doneCount === found.items.length;
  status.textContent = complete
    ? s('homework.complete')
    : s('homework.progress', { done: doneCount, total: found.items.length });

  /* ⚠️ WHEN EVERYTHING IS DONE THE CARD STEPS BACK: the list folds into a
     `<details>` and the card loses its weight — still there, still true,
     no longer the first thing asking for attention. */
  const target = complete ? review.querySelector('[data-homework-review-body]') : open;
  if (target && list.parentElement !== target) target.append(list);
  review.hidden = !complete;
  if (!complete) review.open = false;
  root.dataset['state'] = complete ? 'complete' : 'shown';
  root.hidden = false;
}

export async function renderHomeworkCard(): Promise<void> {
  const root = document.querySelector<HTMLElement>('[data-homework]');
  if (!root) return;
  try {
    const bag = root.querySelector('[data-homework-strings]');
    strings = (JSON.parse(bag?.textContent || '{}') as Record<string, string>) ?? {};
  } catch {
    return;
  }
  const locale: HomeworkLocale = root.dataset['locale'] === 'en' ? 'en' : 'fr';
  const tz = root.dataset['tz'] || 'Africa/Casablanca';

  const hide = () => {
    root.hidden = true;
    root.dataset['state'] = 'absent';
  };

  const run = async () => {
    const mine = ++generation;
    if (!hasStoredSession()) return hide();
    let found: LearnerHomework | null = null;
    try {
      const { resolveChild } = await import('@lib/child');
      const child = await resolveChild();
      if (child) found = await homeworkFor(child.id, loadCatalogue, locale);
    } catch {
      found = null;
    }
    /* A child chosen while this read was out: the newer read answers. */
    if (mine !== generation) return;
    if (!found) return hide();
    paint(root, found, locale, tz);
  };

  /* A guest stops here: nothing imported, nothing asked. */
  if (!hasStoredSession()) return hide();
  try {
    const { CHILD_EVENT } = await import('@lib/child');
    window.addEventListener(CHILD_EVENT, () => void run());
  } catch {
    /* No re-read on a child change; the next visit still answers. */
  }
  await run();
}
