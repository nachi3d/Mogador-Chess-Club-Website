/**
 * An in-memory stand-in for `@lib/supabase`, for `scripts/check-sync.mjs`.
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ IT IMITATES THE TWO THINGS THE SYNC BUGS DEPENDED ON, AND NOTHING ELSE:
 *   - PostgREST's silent `max_rows` cap — a bare select returns at most
 *     `maxRows` rows, in no promised order, with no error;
 *   - row ownership — a write naming a child that is not one of the signed-in
 *     account's children is REFUSED, the way RLS refuses it, so a scenario can
 *     prove that one account's work never lands on another's child.
 * ⚠️ READS ARE NOT FILTERED BY OWNERSHIP — `paging` reads as staff, who may
 * read every row. A scenario that depends on a read being refused must say
 * so and assert it some other way.
 * Everything else is the simplest thing that answers the calls the sync code
 * makes. It is not a Supabase emulator and must not grow into one: a behaviour
 * the real service has and this lacks is a reason to add a SPEC, not a branch.
 * ═════════════════════════════════════════════════════════════════════════
 */

export type Row = Record<string, unknown>;

export interface FakeDb {
  tables: Record<string, Row[]>;
  user: { id: string } | null;
  /** Every request fails, as if offline. */
  fail: boolean;
  /** Requests to these tables fail; every other table answers. */
  failTables: string[];
  maxRows: number;
}

interface Result {
  data: Row[] | null;
  error: { message: string; code?: string } | null;
}

const holder = globalThis as unknown as { __syncDb?: FakeDb };

export function fakeDb(): FakeDb {
  holder.__syncDb ??= { tables: {}, user: null, fail: false, failTables: [], maxRows: 1000 };
  return holder.__syncDb;
}

function table(name: string): Row[] {
  const db = fakeDb();
  return (db.tables[name] ??= []);
}

/** The children the signed-in account owns — what RLS would allow it to write. */
function ownedChildren(): Set<string> {
  const user = fakeDb().user;
  if (!user) return new Set();
  return new Set(
    table('child_profiles')
      .filter((c) => c['account_id'] === user.id)
      .map((c) => String(c['id'])),
  );
}

type Mode = 'select' | 'upsert' | 'insert';

class Query implements PromiseLike<Result> {
  private readonly filters: [string, unknown][] = [];
  private readonly sets: [string, Set<unknown>][] = [];
  private readonly orders: string[] = [];
  private rng: [number, number] | null = null;

  constructor(
    private readonly name: string,
    private readonly mode: Mode,
    private readonly payload?: Row | Row[],
    private readonly opts?: { onConflict?: string; ignoreDuplicates?: boolean },
  ) {}

  select(_columns?: string): this {
    return this;
  }
  eq(column: string, value: unknown): this {
    this.filters.push([column, value]);
    return this;
  }
  in(column: string, values: readonly unknown[]): this {
    this.sets.push([column, new Set(values)]);
    return this;
  }
  order(column: string, _opts?: unknown): this {
    this.orders.push(column);
    return this;
  }
  range(from: number, to: number): this {
    this.rng = [from, to];
    return this;
  }
  async maybeSingle(): Promise<{ data: Row | null; error: Result['error'] }> {
    const r = await this.run();
    return { data: r.data?.[0] ?? null, error: r.error };
  }
  then<A = Result, B = never>(
    onfulfilled?: ((value: Result) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return this.run().then(onfulfilled, onrejected);
  }

  private async run(): Promise<Result> {
    const db = fakeDb();
    if (db.fail || db.failTables.includes(this.name)) return { data: null, error: { message: 'network' } };
    const rows = table(this.name);

    if (this.mode === 'select') {
      let out = rows.filter(
        (r) => this.filters.every(([c, v]) => r[c] === v) && this.sets.every(([c, v]) => v.has(r[c])),
      );
      if (this.orders.length > 0) {
        out = [...out].sort((a, b) => {
          for (const c of this.orders) {
            const x = String(a[c]);
            const y = String(b[c]);
            if (x !== y) return x < y ? -1 : 1;
          }
          return 0;
        });
      }
      if (this.rng) out = out.slice(this.rng[0], this.rng[1] + 1);
      return { data: out.slice(0, db.maxRows).map((r) => ({ ...r })), error: null };
    }

    const list = Array.isArray(this.payload) ? this.payload : this.payload ? [this.payload] : [];
    /* RLS: the whole statement is refused if any row names a child this
       account does not own — the way PostgREST answers a policy violation. */
    if (this.name !== 'child_profiles') {
      const owned = ownedChildren();
      if (list.some((r) => 'child_id' in r && !owned.has(String(r['child_id'])))) {
        return { data: null, error: { message: 'row-level security', code: '42501' } };
      }
    }
    const inserted: Row[] = [];
    for (const r of list) {
      const keys = this.opts?.onConflict ? this.opts.onConflict.split(',') : [];
      const hit = keys.length > 0 ? rows.find((x) => keys.every((k) => x[k] === r[k])) : undefined;
      if (hit) {
        if (!this.opts?.ignoreDuplicates) Object.assign(hit, r);
        continue;
      }
      const row: Row = {
        id: r['id'] ?? `row-${rows.length + 1}`,
        created_at: new Date(Date.now() + rows.length).toISOString(),
        ...r,
      };
      rows.push(row);
      inserted.push(row);
    }
    return { data: inserted, error: null };
  }
}

const client = {
  from: (name: string) => ({
    select: (_columns?: string) => new Query(name, 'select'),
    upsert: (payload: Row | Row[], opts?: { onConflict?: string; ignoreDuplicates?: boolean }) =>
      new Query(name, 'upsert', payload, opts),
    insert: (payload: Row | Row[]) => new Query(name, 'insert', payload),
  }),
};

export async function getSupabase() {
  return client;
}
export async function getUser() {
  return fakeDb().user;
}
export async function getProfile() {
  return null;
}
