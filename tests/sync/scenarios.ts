/**
 * The sync scenarios run by `scripts/check-sync.mjs`, against the REAL
 * `src/lib/progress.ts`, `progress-sync.ts`, `child.ts` and `admin.ts`, with
 * `@lib/supabase` swapped for `./fake-supabase.ts`. No network, no browser, no
 * test project — so a paused Supabase cannot hide a sync regression.
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ EACH SCENARIO RUNS IN ITS OWN NODE PROCESS. The libraries hold module
 * state (the active child, the in-flight flush, the bound store), and a
 * scenario that inherited the previous one's would prove nothing.
 *
 * ⚠️ EVERY SCENARIO WAS WATCHED TO FAIL against the code it guards — the
 * first nine against v0.33.0, the held-store ones against the tree before
 * the held stores were released. A scenario that has never failed is a claim,
 * not a check. Add a new one the same way: break the code, watch it fail,
 * restore it.
 *
 * ⚠️ THE E2E SPECS ARE NOT REPLACED. `progress-sync.spec.ts` drives a real
 * browser against real PostgREST and RLS; this proves the LOGIC without
 * either, which is the half that must not depend on a free-tier project
 * being awake.
 * ═════════════════════════════════════════════════════════════════════════
 */
import { fakeDb, type Row } from './fake-supabase';

/* ── A browser, as far as these libraries can tell ──────────────────────── */

const memory = new Map<string, string>();
const storage = {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, String(v)),
  removeItem: (k: string) => void memory.delete(k),
};
const scope = globalThis as unknown as Record<string, unknown>;
scope['localStorage'] = storage;
scope['sessionStorage'] = { getItem: () => null, setItem() {}, removeItem() {} };
scope['window'] = Object.assign(new EventTarget(), {
  localStorage: storage,
  sessionStorage: scope['sessionStorage'],
});

const db = fakeDb();
const T = (name: string): Row[] => (db.tables[name] ??= []);
const P = 'mcc:progress:v1';
const QUEUE = 'mcc:sync:v1';

interface Stored {
  exercises: Record<string, { hintUsed?: boolean }>;
  games: Record<string, unknown>;
  guest?: { games: Record<string, unknown> };
  owner?: string | null;
}
const read = (): Stored => JSON.parse(storage.getItem(P) ?? '{}') as Stored;
const write = (value: unknown) => storage.setItem(P, JSON.stringify(value));
const queued = (): { c?: string | null }[] =>
  (JSON.parse(storage.getItem(QUEUE) ?? '{}') as { queue?: { c?: string | null }[] }).queue ?? [];

const SOLVED = { solved: true, attempts: 0, hintUsed: false, solvedAt: '2026-01-01T00:00:00.000Z' };
const child = (id: string, account = 'acct-1', created = id) => ({
  id,
  account_id: account,
  display_name: id,
  is_self: false,
  created_at: created,
});
const rowsOf = (tableName: string, childId: string) => T(tableName).filter((r) => r['child_id'] === childId);

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

/* ── The scenarios ──────────────────────────────────────────────────────── */

const progressLib = () => import('@lib/progress');
const syncLib = () => import('@lib/progress-sync');
const childLib = () => import('@lib/child');
const homeworkUi = () => import('@lib/homework-ui');

/* 0019's fixtures: one homework, a catalogue of one lesson and two exercises. */
const HOMEWORK = {
  id: 'hw-1',
  lesson: 'les-finales/l-opposition',
  exercises: ['mat-du-couloir', 'gone-slug', 'fourchette-royale'],
  note: 'Pour samedi',
  due_at: '2099-01-01T00:00:00Z',
  set_at: '2026-12-20T10:00:00Z',
  updated_at: '2026-12-20T10:00:00Z',
  withdrawn_at: null,
  replaced_at: null,
};
const BOOK = async () => ({
  e: {
    'mat-du-couloir': { t: ['Mat du couloir', 'Back-rank mate'] as [string, string], l: 'debutant' },
    'fourchette-royale': { t: ['Fourchette royale', 'Royal fork'] as [string, string], l: 'debutant' },
  },
  l: {
    'les-finales/l-opposition': {
      t: ['L’opposition', 'The opposition'] as [string, string],
      l: 'intermediaire',
      c: ['Les finales', 'Endgames'] as [string, string],
      k: ['lesson:les-finales:l-opposition:1'],
    },
  },
});
const done = (found: { items: readonly { id: string; keys: readonly string[] }[]; solved: ReadonlySet<string> } | null): string[] =>
  found ? found.items.filter((i) => i.keys.every((k) => found.solved.has(k))).map((i) => i.id) : [];

const SCENARIOS: Record<string, () => Promise<void>> = {
  /* v0.34.0 fix 2 — a signed-in game is never re-created by the import. */
  async phantom() {
    const progress = await progressLib();
    T('child_profiles').push(child('kid-a'));
    T('game_results').push({ child_id: 'kid-a', id: 'uuid-1', level: 'avance', outcome: 'win' });
    write({ exercises: {}, games: { avance: { wins: 1, draws: 0, losses: 0 } }, guest: { batch: '', games: {} }, owner: null, announced: [], log: [] });
    await progress.importFromCloud();
    check('first import: one row for one signed-in win', T('game_results').length === 1, `rows=${T('game_results').length}`);
    T('game_results').push({ child_id: 'kid-a', id: 'uuid-2', level: 'avance', outcome: 'loss' });
    const s = read() as Stored & { games: { avance: { losses: number } } };
    s.games.avance.losses += 1;
    write(s);
    await progress.importFromCloud();
    await progress.importFromCloud();
    check('two more visits: one row per game', T('game_results').length === 2, `rows=${T('game_results').length}`);
    check('counters match rows', JSON.stringify(read().games['avance']) === '{"wins":1,"draws":0,"losses":1}', JSON.stringify(read().games['avance']));
  },

  /* v0.34.0 fix 2 — a guest's games are carried up once. */
  async 'guest-games'() {
    const progress = await progressLib();
    T('child_profiles').push(child('kid-a'));
    const g = { intermediaire: { wins: 1, draws: 1, losses: 0 } };
    write({ exercises: {}, games: g, guest: { batch: 'b1', games: g }, owner: null, announced: [], log: [] });
    await progress.importFromCloud();
    await progress.importFromCloud();
    check('guest games carried up once', T('game_results').length === 2, `rows=${T('game_results').length}`);
    check('guest record cleared', JSON.stringify(read().guest?.games) === '{}', JSON.stringify(read().guest));
  },

  /* A pre-v0.34.0 store: its counters are guest games, carried up exactly once. */
  async 'legacy-store'() {
    const progress = await progressLib();
    T('child_profiles').push(child('kid-a'));
    write({ exercises: { x: SOLVED }, games: { debutant: { wins: 2, draws: 0, losses: 1 } }, announced: [] });
    await progress.importFromCloud();
    await progress.importFromCloud();
    check('legacy guest counters carried up exactly once', T('game_results').length === 3, `rows=${T('game_results').length}`);
  },

  /* v0.34.0 fix 1 — choosing a sibling never merges the other one's work. */
  async siblings() {
    const progress = await progressLib();
    T('child_profiles').push(child('aya', 'acct-1', '1'), child('badr', 'acct-1', '2'));
    T('exercise_progress').push({ child_id: 'aya', exercise_slug: 'mat-du-couloir', solved: true, attempts: 0, hint_used: false, solved_at: '2026-01-01T00:00:00Z' });
    storage.setItem('mcc:child:v1', JSON.stringify({ chosen: { 'acct-1': { id: 'badr', name: 'badr', isSelf: false } } }));
    write({ exercises: { 'mat-du-couloir': SOLVED, 'tutorial:la-tour': SOLVED }, games: {}, guest: { batch: '', games: {} }, owner: 'aya', announced: [], log: [] });
    await progress.importFromCloud();
    check("Badr receives none of Aya's rows", rowsOf('exercise_progress', 'badr').length === 0, `badr rows=${rowsOf('exercise_progress', 'badr').length}`);
    check("the device now shows Badr's (empty) store", Object.keys(read().exercises).length === 0 && read().owner === 'badr', JSON.stringify(read().exercises));
    (await childLib()).chooseChild('acct-1', { id: 'aya', name: 'aya', isSelf: false });
    await (await syncLib()).flush();
    const aya = rowsOf('exercise_progress', 'aya').map((r) => String(r['exercise_slug'])).sort();
    check("Aya's work is hers again", JSON.stringify(aya) === '["mat-du-couloir","tutorial:la-tour"]' && read().owner === 'aya', JSON.stringify(aya));
  },

  /* Sign-out empties the device once the work is confirmed. */
  async signout() {
    const progress = await progressLib();
    T('child_profiles').push(child('kid-a'));
    write({ exercises: { 'mat-du-couloir': SOLVED }, games: {}, announced: [] });
    const r = await progress.releaseDevice();
    check('release confirms and clears', r === 'cleared' && Object.keys(read().exercises ?? {}).length === 0, `result=${r}`);
    check('the work is in the cloud first', T('exercise_progress').length === 1);
  },

  /* …and keeps it, tagged, when it cannot confirm. */
  async 'signout-offline'() {
    const progress = await progressLib();
    T('child_profiles').push(child('kid-a'));
    write({ exercises: { 'mat-du-couloir': SOLVED }, games: {}, announced: [] });
    await progress.importFromCloud();
    const s = read();
    s.exercises['tutorial:la-dame'] = SOLVED;
    write(s);
    db.fail = true;
    const r = await progress.releaseDevice();
    check('an unconfirmed release keeps the store, tagged', r === 'kept' && read().owner === 'kid-a' && Object.keys(read().exercises).length === 2, `result=${r} owner=${read().owner}`);
  },

  /* Several children, none chosen: the kept store is the ACCOUNT's, never the next reader's. */
  async unchosen() {
    const progress = await progressLib();
    T('child_profiles').push(child('k1', 'acct-1', '1'), child('k2', 'acct-1', '2'));
    write({ exercises: { 'mat-du-couloir': SOLVED }, games: {}, guest: { batch: '', games: {} }, owner: null, announced: [], log: [] });
    const r = await progress.releaseDevice();
    check('no child chosen: kept, tagged with the account', r === 'kept' && read().owner === 'account:acct-1', `owner=${read().owner}`);
    db.user = { id: 'acct-2' };
    T('child_profiles').push(child('other', 'acct-2', '3'));
    await progress.importFromCloud();
    const leaked = rowsOf('exercise_progress', 'other').length;
    check('the next account receives none of it', leaked === 0 && Object.keys(read().exercises).length === 0, `leaked=${leaked}`);
  },

  /* v0.38 — a game where a move was taken back is history, never score: no
     counter, no queue, no cloud row, signed in or not; the history keeps it. */
  async 'takeback-unscored'() {
    const progress = await progressLib();
    T('child_profiles').push(child('kid-a'));
    write({ exercises: {}, games: {}, guest: { batch: '', games: {} }, owner: 'kid-a', announced: [], log: [] });
    progress.recordGame('debutant', 'win', { takenBack: true });
    check('signed in: no counter', JSON.stringify(read().games) === '{}', JSON.stringify(read().games));
    check('signed in: no win for the ledger', (progress.winsByLevel()['debutant'] ?? 0) === 0);
    check('signed in: nothing queued', queued().length === 0, `queued=${queued().length}`);
    const log = progress.gameLog();
    check('signed in: listed, marked', log.length === 1 && log[0]?.takenBack === true && log[0]?.outcome === 'win', JSON.stringify(log));
    await progress.importFromCloud();
    await (await syncLib()).flush();
    check('no cloud row, after a merge and a flush', T('game_results').length === 0, `rows=${T('game_results').length}`);
    check('the mark survives the merge', progress.takenBackGames().length === 1, JSON.stringify(progress.gameLog()));
    progress.recordGame('debutant', 'win');
    await (await syncLib()).flush();
    check('an ordinary win still scores beside it', T('game_results').length === 1 && progress.winsByLevel()['debutant'] === 1, `rows=${T('game_results').length}`);

    storage.removeItem('mcc:auth:v1');
    write({ exercises: {}, games: {}, guest: { batch: '', games: {} }, owner: null, announced: [], log: [] });
    progress.recordGame('avance', 'win', { takenBack: true });
    check('guest: not in the guest batch the import uploads', JSON.stringify(read().guest?.games) === '{}', JSON.stringify(read().guest));
    check('guest: no counter', JSON.stringify(read().games) === '{}');
  },

  /* v0.38 — sign-out takes every saved game off the device, confirmed or not. */
  async 'signout-clears-game'() {
    const progress = await progressLib();
    T('child_profiles').push(child('kid-a'));
    const saved = JSON.stringify({ games: { 'o:kid-a': { id: 'g', owner: 'kid-a', colour: 'white', level: 'debutant', moves: ['e2e4'], takenBack: false } }, finished: [] });
    write({ exercises: {}, games: {}, announced: [] });
    storage.setItem('mcc:play:v1', saved);
    check('cleared release: the saved game goes', (await progress.releaseDevice()) === 'cleared' && storage.getItem('mcc:play:v1') === null);
    storage.setItem('mcc:play:v1', saved);
    write({ exercises: { 'mat-du-couloir': SOLVED }, games: {}, announced: [] });
    db.fail = true;
    check('kept release: the saved game goes all the same', (await progress.releaseDevice()) === 'kept' && storage.getItem('mcc:play:v1') === null);
  },

  /* v0.34.0 fix 3 — staff reads page past the row cap. */
  async paging() {
    const admin = await import('@lib/admin');
    for (let i = 0; i < 1001; i += 1) {
      T('exercise_progress').push({ child_id: 'bulk', exercise_slug: `f-${String(i).padStart(4, '0')}`, solved: true });
    }
    T('exercise_progress').push({ child_id: 'zineb', exercise_slug: 'mat-du-couloir', solved: true });
    const rows = await admin.listProgress();
    check('listProgress returns every row past the cap', rows.length === 1002, `rows=${rows.length}`);
  },

  /* v0.34.0 rule — a hint after solving costs nothing. */
  async hint() {
    const progress = await progressLib();
    write({ exercises: { 'mat-du-couloir': SOLVED }, games: {}, announced: [] });
    progress.recordHintUsed('mat-du-couloir');
    check('a hint after solving is not recorded', read().exercises['mat-du-couloir']?.hintUsed === false);
    progress.recordHintUsed('other');
    check('a hint before solving is recorded', read().exercises['other']?.hintUsed === true);
  },

  /* ── Held stores are released once their upload is confirmed ─────────── */

  /* A sibling's held store, its queued work uploaded, is cleared from the
     device — and comes back whole from the cloud. */
  async 'held-released'() {
    const progress = await progressLib();
    const childApi = await childLib();
    const sync = await syncLib();
    T('child_profiles').push(child('aya', 'acct-1', '1'), child('badr', 'acct-1', '2'));
    childApi.chooseChild('acct-1', { id: 'aya', name: 'aya', isSelf: false });
    await progress.importFromCloud();
    /* Aya solves one while the network is down: it waits in the queue. */
    db.fail = true;
    progress.recordSolved('mat-du-couloir');
    await sync.flush();
    check('setup: Aya has queued work', queued().some((q) => q.c === 'aya'), JSON.stringify(queued()));
    db.fail = false;
    childApi.chooseChild('acct-1', { id: 'badr', name: 'badr', isSelf: false });
    await sync.flush();
    check("Aya's queued work reached HER rows", rowsOf('exercise_progress', 'aya').length === 1, `aya rows=${rowsOf('exercise_progress', 'aya').length}`);
    check("none of it reached Badr's", rowsOf('exercise_progress', 'badr').length === 0);
    check("Aya's held copy is cleared from the device", !progress.heldOwners().includes('aya'), `held=${progress.heldOwners().join(',')}`);
    childApi.chooseChild('acct-1', { id: 'aya', name: 'aya', isSelf: false });
    await sync.flush();
    check('and Aya gets it back from the cloud', read().owner === 'aya' && read().exercises['mat-du-couloir'] !== undefined, JSON.stringify(read().exercises));
  },

  /* Another ACCOUNT's held store cannot be uploaded from here — RLS says no —
     so it is never cleared, and nothing of it lands anywhere. */
  async 'held-kept-foreign-account'() {
    /* The device as an offline sign-out leaves it (see 'signout-offline'):
       kid-a's store, tagged, with kid-a's solve still queued. A different
       account, acct-2, now signs in on this device. */
    T('child_profiles').push(child('kid-a', 'acct-1', '1'), child('kid-z', 'acct-2', '2'));
    write({ exercises: { 'mat-du-couloir': SOLVED }, games: {}, guest: { batch: '', games: {} }, owner: 'kid-a', announced: [], log: [] });
    storage.setItem(QUEUE, JSON.stringify({ queue: [{ t: 'exercise', slug: 'mat-du-couloir', p: SOLVED, c: 'kid-a' }], imported: ['kid-a'] }));
    db.user = { id: 'acct-2' };
    const progress = await progressLib();
    const sync = await syncLib();
    await progress.importFromCloud();
    await sync.flush();
    check("kid-a's store is still held on the device", progress.heldOwners().includes('kid-a'), `held=${progress.heldOwners().join(',')}`);
    check("nothing of kid-a's reached anybody", rowsOf('exercise_progress', 'kid-z').length === 0 && rowsOf('exercise_progress', 'kid-a').length === 0);
  },

  /* A held store with guest games still to carry up is not confirmed. */
  async 'held-kept-guest-games'() {
    const progress = await progressLib();
    const childApi = await childLib();
    const sync = await syncLib();
    T('child_profiles').push(child('aya', 'acct-1', '1'), child('badr', 'acct-1', '2'));
    write({ exercises: {}, games: { debutant: { wins: 1, draws: 0, losses: 0 } }, guest: { batch: 'g1', games: { debutant: { wins: 1, draws: 0, losses: 0 } } }, owner: 'aya', announced: [], log: [] });
    childApi.chooseChild('acct-1', { id: 'badr', name: 'badr', isSelf: false });
    await sync.flush();
    check('a held store with un-uploaded guest games stays', progress.heldOwners().includes('aya'), `held=${progress.heldOwners().join(',')}`);
  },


  /* A choice made WHILE a flush is in flight must not be lost. Found by the
     e2e sibling test on its first run against real Supabase: the click on
     "Aya" joined a flush that had already decided the store was Badr's. */
  async 'switch-during-flush'() {
    const progress = await progressLib();
    const childApi = await childLib();
    const sync = await syncLib();
    T('child_profiles').push(child('aya', 'acct-1', '1'), child('badr', 'acct-1', '2'));
    /* Badr's store is live; Aya's is held with a step the cloud never got,
       so it cannot be released and the empty flush has work to do. */
    storage.setItem('mcc:progress-held:v1', JSON.stringify({ aya: { exercises: { 'tutorial:la-tour': SOLVED }, games: {}, guest: { batch: '', games: {} }, owner: 'aya', announced: [], log: [] } }));
    childApi.chooseChild('acct-1', { id: 'badr', name: 'badr', isSelf: false });
    await progress.importFromCloud();
    check('setup: the device is Badr\'s', read().owner === 'badr');
    const inFlight = sync.flush();
    childApi.chooseChild('acct-1', { id: 'aya', name: 'aya', isSelf: false });
    await sync.flush();
    await inFlight;
    check('the switch to Aya took effect', read().owner === 'aya', `owner=${read().owner}`);
    check("and her held step came back to her", read().exercises['tutorial:la-tour'] !== undefined, JSON.stringify(read().exercises));
  },

  /* A flush with nothing to do finished SYNCHRONOUSLY, before \`flushing\` was
     even assigned — so its own \`finally\` cleared nothing and every later
     flush on that page was swallowed. Writes then waited for a reload. */
  async 'flush-after-idle-flush'() {
    const progress = await progressLib();
    const childApi = await childLib();
    const sync = await syncLib();
    T('child_profiles').push(child('kid-a'));
    childApi.chooseChild('acct-1', { id: 'kid-a', name: 'kid-a', isSelf: false });
    await progress.importFromCloud();
    await sync.flush();
    progress.recordSolved('mat-du-couloir');
    await sync.flush();
    check('a solve after an idle flush still reaches the cloud', rowsOf('exercise_progress', 'kid-a').length === 1, `rows=${rowsOf('exercise_progress', 'kid-a').length}`);
  },

  /* ── The award mirror (jetons) ─────────────────────────────────────────── */

  /* /progres/ refreshes the jetons without the full merge. */
  async 'awards-refresh'() {
    const progress = await progressLib();
    T('child_profiles').push(child('kid-a'));
    await progress.importFromCloud();
    let fired = 0;
    window.addEventListener(progress.AWARDS_EVENT, () => (fired += 1));
    T('point_awards').push({ id: 'aw-1', child_id: 'kid-a', points: 5, reason: 'Présent', awarded_at: '2026-12-01T10:00:00Z' });
    const changed = await progress.refreshAwards();
    check('a new award reaches the mirror', changed && progress.awards().length === 1 && progress.awards()[0]?.points === 5, JSON.stringify(progress.awards()));
    check('and the page is told', fired === 1, `fired=${fired}`);
    check('nothing changed: no write, no event', (await progress.refreshAwards()) === false && fired === 1);
  },

  /* …but never into somebody else's store. */
  async 'awards-refresh-foreign-store'() {
    T('child_profiles').push(child('kid-a'));
    T('point_awards').push({ id: 'aw-1', child_id: 'kid-a', points: 5, reason: 'Présent', awarded_at: '2026-12-01T10:00:00Z' });
    write({ exercises: {}, games: {}, guest: { batch: '', games: {} }, owner: 'somebody-else', announced: [], log: [], awards: [] });
    const progress = await progressLib();
    await progress.refreshAwards();
    const held = JSON.parse(storage.getItem('mcc:progress-held:v1') ?? '{}') as Record<string, { awards?: unknown[] }>;
    check("the other learner's store is held, and none of kid-a's awards went into it", held['somebody-else']?.awards?.length === 0, JSON.stringify(held['somebody-else']?.awards));
    check("kid-a's awards land in kid-a's own store, adopted by the merge", read().owner === 'kid-a' && progress.awards().length === 1, `owner=${read().owner} awards=${progress.awards().length}`);
  },

  /* Left /compte/ before the merge finished: /progres/ adopts and shows the jetons. */
  async 'awards-refresh-unadopted'() {
    T('child_profiles').push(child('kid-a'));
    T('point_awards').push({ id: 'aw-1', child_id: 'kid-a', points: 7, reason: 'Belle partie', awarded_at: '2026-12-01T10:00:00Z' });
    write({ exercises: {}, games: {}, announced: [] });
    const progress = await progressLib();
    let fired = 0;
    window.addEventListener(progress.AWARDS_EVENT, () => (fired += 1));
    const changed = await progress.refreshAwards();
    check('an un-adopted store is adopted, and the jetons appear', changed && read().owner === 'kid-a' && progress.awards()[0]?.points === 7, `owner=${read().owner}`);
    check('and the page is told', fired === 1, `fired=${fired}`);
  },

  /* v0.35.0 — the history on /progres/ and the counters are the SAME rows of
     the SAME child: every cloud row (paged past the cap), plus what waits to
     upload, and nothing of a sibling's. A switch switches both. */
  async 'history-agrees'() {
    const progress = await progressLib();
    const childApi = await childLib();
    T('child_profiles').push(child('aya', 'acct-1', '1'), child('badr', 'acct-1', '2'));
    /* 1,002 rows for Aya — over the 1,000-row cap — including a loss and two
       counter-derived rows whose played_at is only an upload time. */
    for (let i = 0; i < 1000; i++) {
      T('game_results').push({
        child_id: 'aya', id: `uuid-${String(i).padStart(4, '0')}`, level: 'debutant',
        outcome: i % 3 === 0 ? 'loss' : 'win',
        played_at: new Date(Date.UTC(2026, 0, 1) + i * 60_000).toISOString(),
      });
    }
    T('game_results').push(
      { child_id: 'aya', id: 'legacy:avance:loss:0', level: 'avance', outcome: 'loss', played_at: '2026-12-01T09:00:00Z' },
      { child_id: 'aya', id: 'guest:b1:avance:draw:0', level: 'avance', outcome: 'draw', played_at: '2026-12-01T09:00:00Z' },
      { child_id: 'badr', id: 'uuid-b1', level: 'intermediaire', outcome: 'win', played_at: '2026-11-02T10:00:00Z' },
      { child_id: 'badr', id: 'uuid-b2', level: 'intermediaire', outcome: 'loss', played_at: '2026-11-03T10:00:00Z' },
    );
    /* Aya's device: stale counters (3 games — the bug report) and one game
       still queued, played at the club; one queued game is Badr's. */
    write({ exercises: {}, games: { debutant: { wins: 2, draws: 0, losses: 1 } }, guest: { batch: '', games: {} }, owner: 'aya', announced: [], log: [] });
    storage.setItem(QUEUE, JSON.stringify({
      queue: [
        { t: 'game', id: 'q-aya', level: 'avance', o: 'win', c: 'aya', a: '2026-12-08T17:00:00.000Z' },
        { t: 'game', id: 'q-badr', level: 'avance', o: 'win', c: 'badr', a: '2026-12-08T16:00:00.000Z' },
      ],
      imported: ['aya'],
    }));
    childApi.chooseChild('acct-1', { id: 'aya', name: 'aya', isSelf: false });

    const tally = (rows: readonly { level: string; outcome: string }[]) => {
      const out: Record<string, { wins: number; draws: number; losses: number }> = {};
      for (const g of [...rows].sort((a, b) => a.level.localeCompare(b.level))) {
        const b = (out[g.level] ??= { wins: 0, draws: 0, losses: 0 });
        if (g.outcome === 'win') b.wins += 1;
        else if (g.outcome === 'draw') b.draws += 1;
        else b.losses += 1;
      }
      return JSON.stringify(out);
    };
    const sorted = (games: Record<string, unknown>) =>
      JSON.stringify(Object.fromEntries(Object.entries(games).sort(([a], [b]) => a.localeCompare(b))));

    const aya = await progress.loadGameHistory();
    check('Aya: a history is returned', aya !== null);
    const list = aya ?? [];
    check('Aya: every cloud row, paged past 1,000, plus her queued game', list.length === 1003, `listed=${list.length}`);
    check('Aya: none of Badr’s', !list.some((g) => g.id.startsWith('uuid-b') || g.id === 'q-badr'));
    check('Aya: the counters count exactly the listed games', sorted(read().games) === tally(list), `${sorted(read().games)} vs ${tally(list)}`);
    const truth = [...rowsOf('game_results', 'aya').map((r) => ({ level: String(r['level']), outcome: String(r['outcome']) })), { level: 'avance', outcome: 'win' }];
    check('Aya: and those are her rows', tally(list) === tally(truth));
    check('Aya: the queued game is first, pending, with its club date', list[0]?.id === 'q-aya' && list[0].pending && list[0].at === '2026-12-08T17:00:00.000Z', JSON.stringify(list[0]));
    const undated = list.filter((g) => g.at === null).map((g) => g.id).sort();
    check('Aya: counter-derived rows carry no date, and come last', JSON.stringify(undated) === '["guest:b1:avance:draw:0","legacy:avance:loss:0"]' && list.slice(-2).every((g) => g.at === null), JSON.stringify(undated));

    childApi.chooseChild('acct-1', { id: 'badr', name: 'badr', isSelf: false });
    const badr = (await progress.loadGameHistory()) ?? [];
    check('Badr: his two rows and his queued game, nothing of Aya’s', JSON.stringify(badr.map((g) => g.id)) === '["q-badr","uuid-b2","uuid-b1"]', `${badr.length} listed: ${JSON.stringify(badr.slice(0, 5).map((g) => g.id))}`);
    check('Badr: the counters switched with the list', read().owner === 'badr' && sorted(read().games) === tally(badr), sorted(read().games));
  },

  /* ══ v0.39 — attendance points and the grade ladder ══════════════════════
     Every scenario below was watched to fail against a broken copy of the code
     it guards (see the CHANGELOG's v0.39 checks). */

  /* The thirty thresholds are the decided table, and the ledger walks them. */
  async ladder() {
    const { LADDER, RANKS, stepAt, AWARD_ATTENDANCE } = await import('@lib/points');
    const { computeLedger, pointLines } = await import('@lib/ledger');
    const table = [
      [0, 75, 200, 790, 1380],
      [1600, 2000, 2400, 2800, 3200],
      [3600, 4000, 4400, 4800, 5200],
      [5600, 6000, 6400, 6800, 7200],
      [7600, 8000, 8400, 8800, 9200],
      [9600, 10000, 10400, 10800, 11200],
    ].flat();
    check('thirty steps, exactly the decided table', JSON.stringify(LADDER.map((x) => x.min)) === JSON.stringify(table), JSON.stringify(LADDER.map((x) => x.min)));
    check('Fantassin is today\'s ladder, unchanged', JSON.stringify(RANKS.map((r) => [r.grade, r.id, r.min])) === JSON.stringify([['fantassin', 'pion', 0], ['fantassin', 'cavalier', 75], ['fantassin', 'fou', 200], ['fantassin', 'tour', 790], ['fantassin', 'dame', 1380]]));
    check('grades in order, five pieces each', LADDER.map((x) => x.grade).join(',') === ['fantassin', 'ecuyer', 'capitaine', 'commandant', 'stratege', 'general'].flatMap((g) => Array(5).fill(g)).join(',') && LADDER.every((x, i) => x.id === ['pion', 'cavalier', 'fou', 'tour', 'dame'][i % 5]));
    check('everything on today\'s site (1575) is still Fantassin, Dame', stepAt(1575).step.grade === 'fantassin' && stepAt(1575).step.id === 'dame');
    check('Écuyer, Pion at 1600; Général, Dame at 11200 and beyond', stepAt(1600).step.grade === 'ecuyer' && stepAt(1599).step.grade === 'fantassin' && stepAt(99999).step.id === 'dame' && stepAt(99999).next === null);
    check('25 points a session', AWARD_ATTENDANCE === 25);

    const catalogue = { entries: [{ k: ['x'], p: 40, h: 24, s: 'exercises' as const }], wins: { debutant: 5 }, winCap: 2, ranks: LADDER.map((x) => ({ id: x.id, g: x.grade, min: x.min })), attendance: AWARD_ATTENDANCE };
    const l = computeLedger(catalogue, { exercises: { x: { solved: true } }, games: { debutant: { wins: 3 } }, attendance: 64 });
    check('the ledger adds attendance to the one total', l.points === 40 + 10 + 64 * 25 && l.sources.attendance === 1600, JSON.stringify(l.sources));
    check('and answers grade and piece', l.grade === 'ecuyer' && l.rank === 'pion' && l.next === 'cavalier' && l.nextGrade === 'ecuyer' && l.remaining === 2000 - l.points, JSON.stringify(l));
    check('three plain lines', JSON.stringify(pointLines(l.sources)) === JSON.stringify({ learning: 40, games: 10, attendance: 1600 }));
    const none = computeLedger(catalogue, { exercises: {}, games: {} });
    check('no attendance given is none, never NaN', none.points === 0 && none.sources.attendance === 0 && none.grade === 'fantassin');
    const junk = computeLedger(catalogue, { exercises: {}, games: {}, attendance: -3 });
    check('a negative count is none', junk.sources.attendance === 0);
  },

  /* "Promus cette semaine": the same ledger, now against before Monday. */
  async promotions() {
    const { LADDER, AWARD_ATTENDANCE } = await import('@lib/points');
    const { promotionsSince } = await import('@lib/promotions');
    const catalogue = { entries: [{ k: ['x'], p: 80, h: 48, s: 'exercises' as const }], wins: {}, winCap: 2, ranks: LADDER.map((x) => ({ id: x.id, g: x.grade, min: x.min })), attendance: AWARD_ATTENDANCE };
    const since = Date.parse('2026-12-14T00:00:00Z');
    const old = '2026-12-01T10:00:00Z';
    const fresh = '2026-12-16T10:00:00Z';
    const sessions = (child: string, n: number, at: string | null, from = 0) => Array.from({ length: n }, (_, i) => ({ childId: child, sessionId: `s${from + i}`, at }));
    const result = promotionsSince(catalogue, ['aya', 'badr', 'chama', 'dina'], {
      exercises: [{ childId: 'badr', slug: 'x', solved: true, hintUsed: false, solvedAt: fresh }],
      games: [],
      presence: [
        ...sessions('aya', 63, old), ...sessions('aya', 1, fresh, 63), // 1575 → 1600: a new grade
        ...sessions('badr', 2, old), // 50 → 130 by an exercise this week: Fantassin, Cavalier
        ...sessions('chama', 5, null), // undated: old, never "this week"
        ...sessions('dina', 1, old), ...sessions('dina', 1, fresh, 1), // 25 → 50: no step
      ],
    }, since);
    const by = Object.fromEntries(result.map((r) => [r.childId, r]));
    check('a session marked this week can be a new grade', by['aya']?.to.grade === 'ecuyer' && by['aya']?.newGrade === true, JSON.stringify(by['aya']));
    check('a piece inside a grade is a promotion too, not a new grade', by['badr']?.to.rank === 'cavalier' && by['badr']?.newGrade === false, JSON.stringify(by['badr']));
    check('undated rows are history, never this week', !by['chama']);
    check('points without a step are not a promotion', !by['dina']);
  },

  /* Two devices: each mirrors the register; neither counts a session twice. */
  async 'attendance-two-devices'() {
    const progress = await progressLib();
    const { attendance } = progress;
    T('child_profiles').push(child('kid-a'));
    T('attendance').push(
      { session_id: 's1', child_id: 'kid-a', status: 'present' },
      { session_id: 's2', child_id: 'kid-a', status: 'present' },
      { session_id: 's3', child_id: 'kid-a', status: 'excuse' },
      { session_id: 's4', child_id: 'kid-a', status: 'absent' },
    );
    const register = JSON.stringify(T('attendance'));
    await progress.importFromCloud();
    check('device A: the two PRESENT sessions, not excusé, not absent', attendance().length === 2, JSON.stringify(attendance()));
    await progress.importFromCloud();
    check('device A again: still two', attendance().length === 2);
    /* Device B: the same child, a fresh browser. */
    memory.clear();
    storage.setItem('mcc:auth:v1', '1');
    await progress.importFromCloud();
    check('device B: the same two, from the same rows', attendance().length === 2 && read().owner === 'kid-a', JSON.stringify(attendance()));
    T('attendance').push({ session_id: 's5', child_id: 'kid-a', status: 'present' });
    check('a session marked later arrives on refresh', (await progress.refreshAwards()) === true && attendance().length === 3);
    check('nothing on either device wrote to the register', JSON.stringify(T('attendance').slice(0, 4)) === register && T('attendance').length === 5);
  },

  /* A sibling never sees, or is credited with, the other's register. */
  async 'attendance-sibling'() {
    const progress = await progressLib();
    const { attendance } = progress;
    T('child_profiles').push(child('aya', 'acct-1', '1'), child('badr', 'acct-1', '2'));
    T('attendance').push(
      { session_id: 's1', child_id: 'aya', status: 'present' },
      { session_id: 's2', child_id: 'aya', status: 'present' },
      { session_id: 's3', child_id: 'aya', status: 'present' },
    );
    storage.setItem('mcc:child:v1', JSON.stringify({ chosen: { 'acct-1': { id: 'aya', name: 'aya', isSelf: false } } }));
    await progress.importFromCloud();
    check('Aya: her three sessions', attendance().length === 3 && read().owner === 'aya');
    (await childLib()).chooseChild('acct-1', { id: 'badr', name: 'badr', isSelf: false });
    await progress.importFromCloud();
    check("Badr: none of Aya's sessions", read().owner === 'badr' && attendance().length === 0, JSON.stringify(attendance()));
    check('and the refresh for Badr adds none either', (await progress.refreshAwards()) === false && attendance().length === 0);
    (await childLib()).chooseChild('acct-1', { id: 'aya', name: 'aya', isSelf: false });
    await progress.importFromCloud();
    check('Aya again: her three', read().owner === 'aya' && attendance().length === 3);
  },

  /* Sign-out: the register mirror never outlives the account on the device. */
  async 'attendance-signout'() {
    const progress = await progressLib();
    T('child_profiles').push(child('kid-a'));
    T('attendance').push({ session_id: 's1', child_id: 'kid-a', status: 'present' });
    await progress.importFromCloud();
    check('setup: one session mirrored', progress.attendance().length === 1);
    check('a confirmed sign-out leaves none', (await progress.releaseDevice()) === 'cleared' && progress.attendance().length === 0);
    await progress.importFromCloud();
    check('setup again: one session mirrored', progress.attendance().length === 1);
    db.fail = true;
    const r = await progress.releaseDevice();
    check('an unconfirmed sign-out keeps the work but drops the register', r === 'kept' && read().owner === 'kid-a' && progress.attendance().length === 0, `result=${r} attendance=${progress.attendance().length}`);
  },

  /* A failed register read keeps the line a learner was shown. */
  async 'attendance-failed-read'() {
    const progress = await progressLib();
    T('child_profiles').push(child('kid-a'));
    T('attendance').push({ session_id: 's1', child_id: 'kid-a', status: 'present' });
    await progress.importFromCloud();
    db.failTables = ['attendance'];
    await progress.importFromCloud();
    check('the merge keeps the mirror when the register read fails', progress.attendance().length === 1);
    check('and so does the refresh', (await progress.refreshAwards()) === false && progress.attendance().length === 1);
  },

  /* A failed award read must not wipe the jetons a student was shown. */
  async 'awards-failed-read'() {
    const progress = await progressLib();
    T('child_profiles').push(child('kid-a'));
    T('point_awards').push({ id: 'aw-1', child_id: 'kid-a', points: 5, reason: 'Présent', awarded_at: '2026-12-01T10:00:00Z' });
    await progress.importFromCloud();
    check('setup: one award mirrored', progress.awards().length === 1);
    db.failTables = ['point_awards'];
    await progress.importFromCloud();
    check('the merge keeps the mirror when the award read fails', progress.awards().length === 1, JSON.stringify(progress.awards()));
    check('and so does the refresh', (await progress.refreshAwards()) === false && progress.awards().length === 1);
  },

  /* v0.43 — several children, none chosen on this device: the « choices »
     event fires ONCE per change, never on every resolution. Every listener
     (/compte/'s family section, the sync, the homework card) re-resolves on
     it, so re-firing it each time was an endless loop and the picker never
     painted on a new device. */
  async 'choices-once'() {
    const children = await childLib();
    T('child_profiles').push(child('aya', 'acct-1', '1'), child('badr', 'acct-1', '2'));
    let fired = 0;
    window.addEventListener(children.CHILD_EVENT, () => {
      fired += 1;
      /* After an await, as /compte/ does (`await import(...)` first). */
      if (fired < 50) setTimeout(() => void children.resolveChild(), 0);
    });
    await children.resolveChild();
    for (let i = 0; i < 20; i += 1) await new Promise((r) => setTimeout(r, 5));
    check('the choices event fired once, not in a loop', fired === 1, `fired=${fired}`);
    check('and the picker still has both to offer', children.pendingChoices().length === 2);
    T('child_profiles').push(child('chama', 'acct-1', '3'));
    await children.resolveChild();
    for (let i = 0; i < 20; i += 1) await new Promise((r) => setTimeout(r, 5));
    check('a new sibling is news: it fires again, once', fired === 2, `fired=${fired}`);
  },

  /* 0019 — « Devoirs de la semaine »: done is DERIVED, per child, from the
     cloud rows plus this device's own store — two devices, then a sibling. */
  async 'homework-devices'() {
    const progress = await progressLib();
    const { homeworkFor } = await homeworkUi();
    T('child_profiles').push(child('aya', 'acct-1', '1'), child('badr', 'acct-1', '2'));
    T('homework').push(HOMEWORK);
    /* Solved on 1 November — six weeks before the homework was set. */
    T('exercise_progress').push({ child_id: 'aya', exercise_slug: 'mat-du-couloir', solved: true, attempts: 1, hint_used: false, solved_at: '2026-11-01T00:00:00Z' });

    /* Device A: Aya plays, solves one more, not uploaded yet. */
    storage.setItem('mcc:child:v1', JSON.stringify({ chosen: { 'acct-1': { id: 'aya', name: 'aya', isSelf: false } } }));
    write({ exercises: {}, games: {}, guest: { batch: '', games: {} }, owner: 'aya', announced: [], log: [] });
    progress.recordSolved('fourchette-royale');
    const a = await homeworkFor('aya', BOOK, 'fr');
    check('a slug gone from the catalogue is skipped, silently', a?.items.map((i) => i.id).join(',') === 'les-finales/l-opposition,mat-du-couloir,fourchette-royale', a?.items.map((i) => i.id).join(','));
    check('device A: solved before the homework was set counts', done(a).includes('mat-du-couloir'), done(a).join(','));
    check('device A: the solve not yet uploaded counts', done(a).includes('fourchette-royale'), done(a).join(','));
    check('device A: the lesson is not done (its board is not solved)', !done(a).includes('les-finales/l-opposition'));

    await (await syncLib()).flush();
    check('setup: the new solve reached the database', rowsOf('exercise_progress', 'aya').some((r) => r['exercise_slug'] === 'fourchette-royale'));

    /* Device B: a phone that has never held Aya's store. */
    write({ exercises: {}, games: {}, guest: { batch: '', games: {} }, owner: null, announced: [], log: [] });
    const b = await homeworkFor('aya', BOOK, 'fr');
    check('device B: both ticks arrive from the database', done(b).join(',') === 'mat-du-couloir,fourchette-royale', done(b).join(','));
    T('exercise_progress').push({ child_id: 'aya', exercise_slug: 'lesson:les-finales:l-opposition:1', solved: true, attempts: 1, hint_used: false, solved_at: '2026-12-21T00:00:00Z' });
    const b2 = await homeworkFor('aya', BOOK, 'fr');
    check('a lesson is done when every board of it is solved', done(b2).includes('les-finales/l-opposition'), done(b2).join(','));

    /* The sibling, on device A — whose store still holds Aya's solves. */
    write({ exercises: { 'fourchette-royale': SOLVED, 'mat-du-couloir': SOLVED }, games: {}, guest: { batch: '', games: {} }, owner: 'aya', announced: [], log: [] });
    const c = await homeworkFor('badr', BOOK, 'fr');
    check("Badr's card: none of Aya's ticks, from the store or the database", c !== null && done(c).length === 0, done(c).join(','));
    (await childLib()).chooseChild('acct-1', { id: 'badr', name: 'badr', isSelf: false });
    await (await syncLib()).flush();
    const c2 = await homeworkFor('badr', BOOK, 'fr');
    check('after « Qui joue ? » chooses Badr, still none', c2 !== null && done(c2).length === 0 && read().owner === 'badr', done(c2).join(','));
    check("and Aya's ticks were never written to Badr", rowsOf('exercise_progress', 'badr').length === 0);
  },

  /* 0019 — what shows no card, and a failed progress read never over-ticks. */
  async 'homework-edges'() {
    const { homeworkFor } = await homeworkUi();
    T('child_profiles').push(child('kid-a'));
    write({ exercises: { 'mat-du-couloir': SOLVED }, games: {}, guest: { batch: '', games: {} }, owner: 'kid-a', announced: [], log: [] });
    T('homework').push({ ...HOMEWORK, id: 'hw-old', withdrawn_at: '2026-12-21T00:00:00Z' });
    check('a withdrawn homework shows no card', (await homeworkFor('kid-a', BOOK, 'fr')) === null);
    T('homework').push({ ...HOMEWORK, id: 'hw-past', due_at: '2026-12-01T00:00:00Z', set_at: '2026-11-20T00:00:00Z' });
    check('a homework past its due date shows no card', (await homeworkFor('kid-a', BOOK, 'fr')) === null);
    T('homework').push({ ...HOMEWORK, id: 'hw-gone', lesson: null, exercises: ['gone-slug'] });
    check('a homework whose every item left the catalogue shows no card', (await homeworkFor('kid-a', BOOK, 'fr')) === null);
    T('homework').push({ ...HOMEWORK, id: 'hw-live', set_at: '2026-12-22T00:00:00Z' });
    const live = await homeworkFor('kid-a', BOOK, 'en');
    check('the newest open one is current, in English', live?.homework.id === 'hw-live' && live.items[1]?.href === '/en/exercices/mat-du-couloir/', live?.items[1]?.href);
    db.failTables = ['exercise_progress'];
    const offline = await homeworkFor('kid-a', BOOK, 'fr');
    check('a failed progress read falls back to the device: ticks what it holds, nothing more', done(offline).join(',') === 'mat-du-couloir', done(offline).join(','));
    db.failTables = ['homework'];
    check('a failed homework read is no card', (await homeworkFor('kid-a', BOOK, 'fr')) === null);
  },
};

/* ── Runner ─────────────────────────────────────────────────────────────── */

const name = process.argv[2] ?? '';
if (name === '--list') {
  console.log(Object.keys(SCENARIOS).join('\n'));
} else {
  const run = SCENARIOS[name];
  if (!run) {
    console.log(`ERROR unknown scenario "${name}"`);
    process.exitCode = 2;
  } else {
    storage.setItem('mcc:auth:v1', '1');
    db.user = { id: 'acct-1' };
    run().then(
      () => {
        process.exitCode = failures > 0 ? 1 : 0;
      },
      (error: unknown) => {
        console.log(`ERROR ${error instanceof Error ? error.message : String(error)}`);
        process.exitCode = 2;
      },
    );
  }
}
