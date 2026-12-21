-- One row per runner: the RunnX app state, synced from the app.
-- Applied to the Supabase project "runnx" (kafpwwqibfzakfzkfgmc) on 2026-12-21.
create table public.runner_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null,
  version int not null default 1,
  updated_at timestamptz not null default now()
);

comment on table public.runner_state is 'One row per runner: the RunnX app state (runner, goal, plan, runs, quests), synced from the app.';

alter table public.runner_state enable row level security;

create policy "Runners read their own state" on public.runner_state
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Runners insert their own state" on public.runner_state
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Runners update their own state" on public.runner_state
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Runners delete their own state" on public.runner_state
  for delete to authenticated using ((select auth.uid()) = user_id);

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger runner_state_touch before update on public.runner_state
  for each row execute function public.touch_updated_at();
