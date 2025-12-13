-- Study session logging schema for Supabase
-- Applies the same structure used by the app and local dev (db/init.sql).

create extension if not exists "uuid-ossp";

create table if not exists public.study_sessions (
  id uuid primary key default uuid_generate_v4(),
  user_id text not null default 'demo-user',
  start_time timestamptz not null default now(),
  end_time timestamptz,
  duration_min integer,
  focus integer check (focus between 1 and 5),
  created_at timestamptz not null default now(),
  -- DB-level guard to keep only one active session per user (end_time null)
  constraint one_active_session_per_user unique (user_id, end_time) deferrable initially immediate
);

alter table public.study_sessions enable row level security;

create policy "anon can read own study_sessions"
  on public.study_sessions
  for select
  using (auth.role() = 'anon');

create policy "anon can insert study_sessions"
  on public.study_sessions
  for insert
  with check (auth.role() = 'anon');

create policy "anon can update study_sessions"
  on public.study_sessions
  for update
  using (auth.role() = 'anon');

-- Optional: fix the user_id to a single demo user (uncomment to enforce)
-- alter table public.study_sessions add constraint study_sessions_demo_user_only check (user_id = 'demo-user');

-- Break sessions: start when a study session ends, end when the next study session starts.
create table if not exists public.break_sessions (
  id uuid primary key default uuid_generate_v4(),
  user_id text not null default 'demo-user',
  start_time timestamptz not null default now(),
  end_time timestamptz,
  duration_min integer,
  created_at timestamptz not null default now(),
  constraint one_active_break_per_user unique (user_id, end_time) deferrable initially immediate
);

alter table public.break_sessions enable row level security;

create policy "anon can read own break_sessions"
  on public.break_sessions
  for select
  using (auth.role() = 'anon');

create policy "anon can insert break_sessions"
  on public.break_sessions
  for insert
  with check (auth.role() = 'anon');

create policy "anon can update break_sessions"
  on public.break_sessions
  for update
  using (auth.role() = 'anon');

-- Daily aggregates (view): per-user per-day totals from study and break logs.
create or replace view public.daily_activity_totals as
with study as (
  select
    user_id,
    date(start_time) as day,
    sum(
      coalesce(
        duration_min,
        greatest(
          0,
          round(extract(epoch from coalesce(end_time, now()) - start_time) / 60)
        )
      )
    )::int as study_minutes,
    count(*) as study_sessions
  from public.study_sessions
  group by 1, 2
),
breaks as (
  select
    user_id,
    date(start_time) as day,
    sum(
      coalesce(
        duration_min,
        greatest(
          0,
          round(extract(epoch from coalesce(end_time, now()) - start_time) / 60)
        )
      )
    )::int as break_minutes,
    count(*) as break_sessions
  from public.break_sessions
  group by 1, 2
)
select
  coalesce(s.user_id, b.user_id) as user_id,
  coalesce(s.day, b.day) as day,
  coalesce(s.study_minutes, 0) as study_minutes,
  coalesce(b.break_minutes, 0) as break_minutes,
  coalesce(s.study_sessions, 0) as study_sessions,
  coalesce(b.break_sessions, 0) as break_sessions
from study s
full outer join breaks b
  on s.user_id = b.user_id and s.day = b.day;
