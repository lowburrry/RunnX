-- RunnX core schema. Every row belongs to one signed-in user (anonymous at first).
-- IDs of plans, workouts and runs are made on the device (text), so they are unique per user.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  mode text not null check (mode in ('beginner', 'improver', 'self-planner')),
  experience text not null check (experience in ('none', 'some', 'lots')),
  can_jog10 boolean not null default false,
  xp integer not null default 0,
  protectors integer not null default 0,
  watches text[] not null default '{}',
  reminders jsonb,
  injury_paused boolean not null default false,
  goal jsonb not null,
  quests jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.plans (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  source text not null,
  start_date date not null,
  phases jsonb not null,
  weeks jsonb not null,
  is_current boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table public.planned_workouts (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  plan_id text not null,
  week_index integer not null,
  date date not null,
  type text not null,
  title text not null,
  purpose text not null default '',
  range jsonb not null,
  steps jsonb not null,
  sync_status text not null default 'local',
  finished_run_id text,
  moved_from date,
  swapped_from text,
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, plan_id) references public.plans (user_id, id) on delete cascade
);
create index planned_workouts_user_date on public.planned_workouts (user_id, date);
create index planned_workouts_plan on public.planned_workouts (user_id, plan_id);

create table public.runs (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  source text not null check (source in ('watch', 'app', 'manual')),
  date date not null,
  distance_km numeric(6, 2) not null,
  duration_min numeric(6, 1) not null,
  avg_pace_sec_per_km integer not null,
  avg_hr integer,
  effort smallint,
  planned_workout_id text,
  xp integer not null default 0,
  demo boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index runs_user_date on public.runs (user_id, date);

-- Row-level security: each user sees and changes only their own rows.
alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.planned_workouts enable row level security;
alter table public.runs enable row level security;

create policy "own profile" on public.profiles for all to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "own plans" on public.plans for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own planned workouts" on public.planned_workouts for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own runs" on public.runs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Keep updated_at fresh.
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger plans_touch before update on public.plans for each row execute function public.touch_updated_at();
create trigger planned_workouts_touch before update on public.planned_workouts for each row execute function public.touch_updated_at();
