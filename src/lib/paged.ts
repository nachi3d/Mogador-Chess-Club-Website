/**
 * Read EVERY row of a PostgREST select, a page at a time.
 *
 * ═════════════════════════════════════════════════════════════════════════
 * ⚠️ A BARE `.select()` IS NOT "ALL THE ROWS". PostgREST caps a response at
 * the project's `max_rows` — 1000 on a hosted Supabase project unless somebody
 * changed it in the dashboard, which is not in this repository — and returns
 * the first 1000 IN NO PARTICULAR ORDER, with no error. The prof's class list,
 * a student's page and the family cards read whole tables that way, so past
 * roughly a dozen active students every total there was silently wrong and
 * could change between two reloads. (v0.34.0 audit.)
 *
 * ⚠️ IT STOPS ON AN EMPTY PAGE, NOT ON A SHORT ONE. Stopping when a page comes
 * back shorter than requested is the usual idiom and is wrong here: a project
 * whose cap is BELOW the page size answers every page short, and the loop
 * would stop after the first one — the exact bug, one level down. One extra
 * request is the price of not having to know the cap.
 *
 * ⚠️ THE CALLER MUST ORDER THE QUERY on a unique key. Ranges over an unordered
 * select can skip or repeat rows between pages.
 *
 * Pure: it takes a function that builds the ranged query, so it imports no
 * client and is safe from every surface, `FamilySection` included.
 * ═════════════════════════════════════════════════════════════════════════
 */

export const PAGE_ROWS = 1000;

/** A hard stop, so a misbehaving server can never loop a page forever. */
const MAX_PAGES = 200;

export async function selectAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<{ data: T[]; error: unknown }> {
  const out: T[] = [];
  for (let n = 0; n < MAX_PAGES; n += 1) {
    const from = out.length;
    const { data, error } = await page(from, from + PAGE_ROWS - 1);
    if (error) return { data: out, error };
    if (!data || data.length === 0) break;
    out.push(...data);
  }
  return { data: out, error: null };
}
