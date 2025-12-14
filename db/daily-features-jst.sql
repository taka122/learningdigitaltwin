-- daily_features table and JST-based aggregation view for ML
create extension if not exists "uuid-ossp";

-- Raw table (optional manual inserts). day defaults to JST midnight.
create table if not exists public.daily_features (
  id uuid primary key default uuid_generate_v4(),
  user_id text not null default 'demo-user',
  day date not null default (timezone('Asia/Tokyo', now()))::date,
  total_study_min integer not null default 0 check (total_study_min >= 0),
  study_sessions integer not null default 0 check (study_sessions >= 0),
  break_count integer not null default 0 check (break_count >= 0),
  longest_break_min integer not null default 0 check (longest_break_min >= 0),
  end_of_day_fail boolean generated always as (
    study_sessions <= 0 or total_study_min < 120
  ) stored,
  created_at timestamptz not null default now(),
  constraint daily_features_user_day_jst unique (user_id, day)
);

-- JST-based aggregate view from study_sessions / break_sessions.
-- Uses date(start_time at time zone 'Asia/Tokyo') so日付の区切りが日本時間になる。
create or replace view public.daily_features_jst as
with study as (
  select
    user_id,
    date(start_time at time zone 'Asia/Tokyo') as day,
    sum(
      coalesce(
        duration_min,
        greatest(
          0,
          round(extract(epoch from coalesce(end_time, now()) - start_time) / 60)
        )
      )
    )::int as total_study_min,
    count(*) as study_sessions
  from public.study_sessions
  group by 1, 2
),
breaks as (
  select
    user_id,
    date(start_time at time zone 'Asia/Tokyo') as day,
    count(*) as break_count,
    max(
      coalesce(
        duration_min,
        greatest(
          0,
          round(extract(epoch from coalesce(end_time, now()) - start_time) / 60)
        )
      )
    )::int as longest_break_min
  from public.break_sessions
  group by 1, 2
)
select
  coalesce(s.user_id, b.user_id) as user_id,
  coalesce(s.day, b.day) as day, -- JST base
  coalesce(s.total_study_min, 0) as total_study_min,
  coalesce(s.study_sessions, 0) as study_sessions,
  coalesce(b.break_count, 0) as break_count,
  coalesce(b.longest_break_min, 0) as longest_break_min,
  (coalesce(s.study_sessions, 0) <= 0 or coalesce(s.total_study_min, 0) < 120) as end_of_day_fail
from study s
full outer join breaks b
  on s.user_id = b.user_id and s.day = b.day;
