alter table public.profiles add column paused_weeks integer[] not null default '{}';
