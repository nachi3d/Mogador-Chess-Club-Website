-- ════════════════════════════════════════════════════════════════════════════
-- 0018 — announcing a promotion to a new grade, once per child
--
-- ⚠️ MIGRATIONS ARE NUMBERED AND NEVER EDITED AFTER MERGE. A fix is 0019.
--
-- v0.39 adds six grades above the five pieces (Fantassin … Général). A
-- promotion to a new grade is announced once, "like the jeton notice, read
-- state per child" — and, like that notice, the device is the wrong owner of
-- "already told": a child reads it on the club tablet and again on a parent's
-- phone, and must not be told twice.
--
-- ═══ ⚠️ WHAT THIS STORES, AND WHAT IT DOES NOT ══════════════════════════════
--
--   A READ CURSOR, PER CHILD PROFILE: the highest grade (0 = Fantassin …
--   5 = Général) this child has been shown. Nothing else.
--
--   It is NOT the grade. The grade is DERIVED from the child's records by
--   `computeLedger()` (Critical Feature 33) and is never stored anywhere; this
--   column only says how far the announcements have got. It feeds no total,
--   no rank and no shop, so it needs no protection beyond "only forward".
--
--   Default 0: every existing child has been "told" about Fantassin, which is
--   true — it is the ladder they have been on. A child whose records already
--   put them past Fantassin on launch day (attendance counts from the first
--   session marked) is announced that grade once, which is real news.
--
-- ═══ ⚠️ NO TABLE, SO THE ADD-A-TABLE CHECKLIST DOES NOT APPLY ═════════════════
--
--   One column on `child_profiles` and one function. The column inherits
--   0005's grants and policies; the function grants are stated below.
-- ════════════════════════════════════════════════════════════════════════════

alter table public.child_profiles
  add column if not exists grade_seen smallint not null default 0
    constraint child_profiles_grade_seen_range check (grade_seen between 0 and 5);

comment on column public.child_profiles.grade_seen is
  'Read cursor for grade promotions: the highest grade (0 Fantassin … 5 '
  'Général) this child has been announced. Moved only forward, by '
  'mark_grade_seen(). Never the grade itself — that is derived (0018).';

-- ⚠️ THE OWNER CAN ALREADY WRITE THIS COLUMN DIRECTLY — `child_profiles_own`
-- is `for all` and the table grant is not per-column (0005). Accepted, exactly
-- as for `awards_seen_at` (0017): the only thing a family can do with it is
-- hide or re-show its OWN announcement. `mark_grade_seen()` is the path the
-- site uses because it is the one that cannot move the cursor backwards.

-- ────────────────────────────────────────────────────────────────────────────
-- mark_grade_seen — move one child's cursor forward
--
-- ⚠️ OWNER ACCOUNT ONLY, staff included (no exemption): a prof does not
-- acknowledge a child's announcement for them. Returns a code, never raises,
-- like every other RPC the site calls (Critical Feature 74).
-- ────────────────────────────────────────────────────────────────────────────
create or replace function public.mark_grade_seen(child uuid, grade smallint)
returns table (ok boolean, code text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if grade is null or grade < 0 or grade > 5 then
    return query select false, 'bad_grade'::text;
    return;
  end if;
  if child is null or not exists (
    select 1 from public.child_profiles c where c.id = child and c.account_id = auth.uid()
  ) then
    return query select false, 'forbidden'::text;
    return;
  end if;
  update public.child_profiles
     set grade_seen = greatest(grade_seen, grade)
   where id = child;
  return query select true, 'ok'::text;
end;
$$;

comment on function public.mark_grade_seen(uuid, smallint) is
  'Moves one child''s grade-announcement cursor forward to `grade` (0–5). '
  'Owner account only; never backwards; returns a code (0018).';

revoke all on function public.mark_grade_seen(uuid, smallint) from public, anon;
grant execute on function public.mark_grade_seen(uuid, smallint) to authenticated;
grant execute on function public.mark_grade_seen(uuid, smallint) to service_role;
