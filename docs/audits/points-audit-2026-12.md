# Points audit, December 2026: measuring the damage already in production

**Read when:** deciding whether production needs a clean-up for the two sync
defects fixed in v0.34.0. **Every query here is read-only** (`select` only). It
is safe to run in the Supabase SQL editor against production, and it changes
nothing. **No clean-up is planned.** Seàn decided on 2026-12-07 to measure only.

## What happened

1. **Phantom game rows.** Every `/compte/` visit ran the sign-in merge, which
   turned *all* of the device's game counters into `legacy:<level>:<outcome>:<n>`
   ids. A game played signed in already had its own row under a random id, so it
   came back as an extra `legacy:` row on each visit, without end. Points count
   at most 2 wins per level, so a child's total could be inflated by at most
   **60** (2×5 + 2×15 + 2×40, minus what they genuinely earned). The row count,
   and the losses and draws, could grow without limit.
2. **Merged learners.** The merge folded the device's single store into whichever
   child was active. Siblings switching on "Qui joue ?", or two students signing
   in one after the other on a club tablet, ended up with the *union* of each
   other's work, in the cloud as well as on the device.

Neither can be undone automatically. A phantom `legacy:` row looks exactly like
a genuine one, and a merged exercise row looks exactly like one the child
solved. These queries find the **candidates**; a person decides.

## 1. Phantom game rows

A genuine `legacy:` row comes from a device's first import. More than one
import batch for the same child, or `legacy:` rows created after the child's
first signed-in game (a random-id row), is the signature of the bug.

```sql
-- Per child: signed-in rows vs legacy rows, and how many import batches made them.
with g as (
  select child_id,
         id,
         level,
         outcome,
         created_at,
         id like 'legacy:%' as is_legacy
  from public.game_results
),
first_signed_in as (
  select child_id, min(created_at) as at
  from g where not is_legacy
  group by child_id
)
select c.id                                                    as child_id,
       c.display_name,
       count(*) filter (where not g.is_legacy)                 as signed_in_rows,
       count(*) filter (where g.is_legacy)                     as legacy_rows,
       count(distinct date_trunc('second', g.created_at))
         filter (where g.is_legacy)                            as legacy_batches,
       count(*) filter (where g.is_legacy and g.created_at > f.at)
                                                               as legacy_after_first_signed_in
from g
join public.child_profiles c on c.id = g.child_id
left join first_signed_in f on f.child_id = g.child_id
group by c.id, c.display_name
having count(*) filter (where g.is_legacy) > 0
order by legacy_after_first_signed_in desc, legacy_rows desc;
```

```sql
-- Upper bound on the POINTS each child gained from phantom rows: the win award
-- with all rows counted, minus the win award with signed-in rows only (each
-- capped at 2 wins per level). Genuine legacy wins make this an OVER-estimate.
with wins as (
  select child_id,
         level,
         count(*) filter (where outcome = 'win')                              as all_wins,
         count(*) filter (where outcome = 'win' and id not like 'legacy:%')    as signed_in_wins
  from public.game_results
  group by child_id, level
),
award(level, pts) as (values ('debutant', 5), ('intermediaire', 15), ('avance', 40))
select w.child_id,
       c.display_name,
       sum(least(w.all_wins, 2) * a.pts)                                as points_counted_today,
       sum(least(w.signed_in_wins, 2) * a.pts)                          as points_signed_in_only,
       sum(least(w.all_wins, 2) * a.pts) - sum(least(w.signed_in_wins, 2) * a.pts)
                                                                        as max_inflation
from wins w
join award a on a.level = w.level
join public.child_profiles c on c.id = w.child_id
group by w.child_id, c.display_name
having sum(least(w.all_wins, 2) * a.pts) > sum(least(w.signed_in_wins, 2) * a.pts)
order by max_inflation desc;
```

## 2. Learners with suspiciously identical records

```sql
-- Siblings (same account) whose solved sets are identical or nearly so.
with solved as (
  select child_id, exercise_slug
  from public.exercise_progress
  where solved
),
sets as (
  select c.account_id, c.id as child_id, c.display_name,
         array_agg(s.exercise_slug order by s.exercise_slug) as slugs,
         count(*) as n
  from public.child_profiles c
  join solved s on s.child_id = c.id
  group by c.account_id, c.id, c.display_name
)
select a.account_id,
       a.display_name as child_a, b.display_name as child_b,
       a.n as solved_a, b.n as solved_b,
       cardinality(array(select unnest(a.slugs) intersect select unnest(b.slugs))) as shared,
       a.slugs = b.slugs as identical
from sets a
join sets b on a.account_id = b.account_id and a.child_id < b.child_id
where cardinality(array(select unnest(a.slugs) intersect select unnest(b.slugs)))
      >= 0.9 * greatest(a.n, b.n)
  and greatest(a.n, b.n) >= 3
order by identical desc, shared desc;
```

```sql
-- Across ACCOUNTS (a shared club tablet): identical solved sets of 5 or more.
-- Weaker evidence: two students who did the same five exercises in the same
-- order is plausible. Compare the solved_at times before concluding anything.
with sets as (
  select child_id,
         array_agg(exercise_slug order by exercise_slug) as slugs,
         count(*) as n,
         min(solved_at) as first_solved
  from public.exercise_progress
  where solved
  group by child_id
)
select a.child_id as child_a, b.child_id as child_b, a.n,
       a.first_solved as first_a, b.first_solved as first_b
from sets a
join sets b on a.slugs = b.slugs and a.child_id < b.child_id
join public.child_profiles ca on ca.id = a.child_id
join public.child_profiles cb on cb.id = b.child_id
where ca.account_id <> cb.account_id
  and a.n >= 5
order by a.n desc;
```

⚠️ **A merged exercise row carries the `solved_at` of the learner who really
solved it.** That is the earliest-wins rule of the merge. Two children with the
same slug set *and the same `solved_at` to the second* almost certainly
received each other's work. Different timestamps mean they probably both did it.
