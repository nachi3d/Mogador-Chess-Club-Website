-- ════════════════════════════════════════════════════════════════════════════
-- 0019 — « Devoirs de la semaine »: a prof sets homework, learners see it
--
-- ⚠️ MIGRATIONS ARE NUMBERED AND NEVER EDITED AFTER MERGE. A fix is 0020.
--
-- After a session a prof picks at most one lesson and up to five exercises
-- from the catalogue, an optional one-line note and a due date. Learners see
-- it at the top of their home page until the due date passes.
--
-- ═══ ⚠️ WHAT THIS STORES, AND WHAT IT DOES NOT ══════════════════════════════
--
--   THE ASSIGNMENT, AND NOTHING ABOUT WHO DID IT. "Done" is DERIVED from each
--   learner's own `exercise_progress` rows (the same rows points come from),
--   so nothing here can disagree with them. There is no per-child table, no
--   tick, no completion count and no score: an item solved before the
--   homework was set counts as done because the row says it is solved, and a
--   homework earns nothing on top of what its items already earn.
--
--   ⚠️ SLUGS ARE FREE TEXT, NOT FOREIGN KEYS (the rule since 0001). Content
--   lives in git; a renamed exercise must not make a write fail in
--   production. Both surfaces skip a slug the catalogue no longer has.
--   A lesson is stored as `<course>/<lesson>`.
--
-- ═══ ⚠️ ONE OPEN HOMEWORK FOR THE WHOLE CLUB — HELD BY THE DATABASE ═════════
--
--   "Open" = neither withdrawn nor replaced. Setting a new one REPLACES the
--   open one (the trigger below stamps `replaced_at`), and a partial unique
--   index makes a second open row impossible, whatever a client does. The
--   trigger takes an advisory lock first, so two profs pressing at the same
--   moment are served one after the other rather than one getting a 23505.
--
--   An open homework whose due time has passed is simply over: learners stop
--   seeing it (policy below) and nobody can edit it. Nothing is deleted —
--   past homework stays listed for staff.
--
-- ═══ ⚠️ THE DUE DATE IS AN INSTANT, AND THE CLIENT COMPUTES IT ══════════════
--
--   `due_at` is the END of the chosen club day (midnight that follows it, on
--   `site.timezone`). Storing the instant keeps the club's time zone out of
--   SQL — the same reason `site.timezone` is an IANA name read in one place —
--   and makes "until its due date" a plain `now() < due_at`.
--
-- ═══ ⚠️ IT MUST NOT FIRE THE AGENDA REBUILD (0011) ══════════════════════════
--
--   The rebuild trigger hangs on `sessions` only. Nothing here writes to
--   `sessions` or calls `request_site_rebuild()`, and `homework.spec.ts`
--   checks the rebuild log for a firing in the same transaction as each
--   homework write (same `now()`), which another run cannot produce.
-- ════════════════════════════════════════════════════════════════════════════

-- ────────────────────────────────────────────────────────────────────────────
-- 0. ⚠️ FIRST — a Supabase project grants anon/authenticated everything on
--    `create table` by default privileges. Seven tables shipped that way.
--    (Repeated after the create below: on a fresh run the table does not yet
--    exist here, so this line only matters on a re-run.)
-- ────────────────────────────────────────────────────────────────────────────
do $$
begin
  if to_regclass('public.homework') is not null then
    execute 'revoke all on public.homework from anon, authenticated';
  end if;
end
$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 1. The table
-- ────────────────────────────────────────────────────────────────────────────
create table if not exists public.homework (
  id uuid primary key default gen_random_uuid(),
  -- `<course>/<lesson>`, or null: a homework may be exercises only.
  lesson text
    constraint homework_lesson_shape check (lesson is null or lesson ~ '^[a-z0-9-]+/[a-z0-9-]+$'),
  exercises text[] not null default '{}'
    constraint homework_exercises_cap check (cardinality(exercises) <= 5),
  -- ONE line, short: a prof's phone, a child's home card.
  note text
    constraint homework_note_line check (
      note is null or (char_length(note) between 1 and 140 and note !~ '[\r\n]')
    ),
  due_at timestamptz not null,
  set_at timestamptz not null default now(),
  set_by uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  replaced_at timestamptz,
  constraint homework_has_an_item check (lesson is not null or cardinality(exercises) > 0),
  constraint homework_due_after_set check (due_at > set_at)
);

comment on table public.homework is
  'Homework a prof sets for the whole club (0019). The ASSIGNMENT only: who '
  'has done it is derived from exercise_progress, never stored here. At most '
  'one open row (not withdrawn, not replaced) — a unique index holds it.';
comment on column public.homework.lesson is
  'Free text <course>/<lesson>, not a foreign key: content lives in git.';
comment on column public.homework.due_at is
  'End of the chosen club day, computed by the client on site.timezone. '
  'Learners see the homework while now() < due_at; staff may edit it until then.';
comment on column public.homework.replaced_at is
  'Stamped by homework_replace_open() when a newer homework is set. Never '
  'written by a client.';

-- ⚠️ AT MOST ONE OPEN HOMEWORK. Due-ness is not in the predicate (it depends
-- on the clock), which is why the trigger closes every open row, past-due
-- ones included, before a new one goes in.
create unique index if not exists homework_one_open
  on public.homework ((true))
  where withdrawn_at is null and replaced_at is null;

create index if not exists homework_set_at_idx on public.homework (set_at desc);

revoke all on public.homework from anon, authenticated;   -- ⚠️ step 0, for real

-- ────────────────────────────────────────────────────────────────────────────
-- 2. Functions — the replacement, the edit stamp, and learner activity
-- ────────────────────────────────────────────────────────────────────────────

-- ⚠️ SECURITY DEFINER because it must close rows the caller may not update:
-- a past-due open row is outside the staff UPDATE policy (and `replaced_at`
-- is outside the column grant). It runs only inside an INSERT that RLS has
-- already allowed — i.e. for staff — and touches nothing but `replaced_at`.
create or replace function public.homework_replace_open()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform pg_advisory_xact_lock(hashtext('public.homework.one_open'));
  update public.homework
     set replaced_at = now()
   where withdrawn_at is null
     and replaced_at is null
     and id <> new.id;
  new.replaced_at := null;
  new.withdrawn_at := null;
  new.set_at := now();
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.homework_replace_open() from public, anon, authenticated;

drop trigger if exists homework_replace_open on public.homework;
create trigger homework_replace_open
  before insert on public.homework
  for each row execute function public.homework_replace_open();

-- `updated_at` is the database's clock, never the browser's. It is also what
-- the spec matches the rebuild log against: same transaction, same now().
create or replace function public.homework_touch()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  -- A withdrawal is stamped on the database's clock too, whatever was sent.
  if new.withdrawn_at is not null and old.withdrawn_at is null then
    new.withdrawn_at := now();
  end if;
  return new;
end;
$$;

revoke all on function public.homework_touch() from public, anon, authenticated;

drop trigger if exists homework_touch on public.homework;
create trigger homework_touch
  before update on public.homework
  for each row execute function public.homework_touch();

-- ────────────────────────────────────────────────────────────────────────────
-- learner_activity() — "has anything of this child's ever reached the
-- database?", for the prof's view of who has done what.
--
-- ⚠️ SECURITY INVOKER: it answers through the caller's own RLS. Staff see
-- every child (the `*_select_staff` policies); a family sees its own; anon is
-- not granted at all. It returns a timestamp and nothing else — no slug, no
-- score — so the prof screen can say « rien d'enregistré » instead of 0 / 6.
-- ────────────────────────────────────────────────────────────────────────────
create or replace function public.learner_activity()
returns table (child_id uuid, last_activity timestamptz)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select c.id,
         greatest(
           (select max(p.updated_at) from public.exercise_progress p where p.child_id = c.id),
           (select max(g.played_at) from public.game_results g where g.child_id = c.id)
         )
  from public.child_profiles c;
$$;

comment on function public.learner_activity() is
  'Per visible child: the latest synced progress or game, or NULL when nothing '
  'has ever reached the database. SECURITY INVOKER — RLS decides which children (0019).';

revoke all on function public.learner_activity() from public, anon;
grant execute on function public.learner_activity() to authenticated;
grant execute on function public.learner_activity() to service_role;

-- ────────────────────────────────────────────────────────────────────────────
-- 3. RLS and the grants
-- ────────────────────────────────────────────────────────────────────────────
alter table public.homework enable row level security;

-- Staff read everything, past homework included.
drop policy if exists homework_select_staff on public.homework;
create policy homework_select_staff on public.homework
  for select to authenticated
  using (public.is_staff());

-- ⚠️ A SIGNED-IN MEMBER READS THE OPEN, NOT-YET-DUE HOMEWORK ONLY — not the
-- history, not a withdrawn one. Anon has no grant at all (below), so a guest
-- gets 42501 rather than an empty list.
drop policy if exists homework_select_member on public.homework;
create policy homework_select_member on public.homework
  for select to authenticated
  using (withdrawn_at is null and replaced_at is null and now() < due_at);

-- Staff set homework, as themselves.
drop policy if exists homework_insert_staff on public.homework;
create policy homework_insert_staff on public.homework
  for insert to authenticated
  with check (public.is_staff() and set_by is not distinct from auth.uid());

-- ⚠️ "EDITING OR WITHDRAWING IS POSSIBLE UNTIL ITS DUE DATE" — and only while
-- it is the open one. A past, replaced or withdrawn homework is history.
drop policy if exists homework_update_staff on public.homework;
create policy homework_update_staff on public.homework
  for update to authenticated
  using (public.is_staff() and withdrawn_at is null and replaced_at is null and now() < due_at)
  with check (public.is_staff() and replaced_at is null);

-- ⚠️ NO DELETE POLICY AND NO DELETE GRANT for authenticated: withdrawing is a
-- STATE (withdrawn_at), like a cancelled session (Critical Feature 46). The
-- history stays listed.

grant select, insert on public.homework to authenticated;
-- ⚠️ COLUMN-LEVEL: a prof edits the content and withdraws. `set_by`,
-- `set_at` and `replaced_at` are not theirs to write.
grant update (lesson, exercises, note, due_at, withdrawn_at) on public.homework to authenticated;
-- ⚠️ STEP 4 — forgotten twice (0002 exists to repair it; 0003 repeated it).
grant select, insert, update, delete on public.homework to service_role;
