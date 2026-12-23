-- Reminders: which devices to nudge, what each runner chose, and what was sent.
-- Sending happens in the send-reminders Edge Function. See its README for the schedule.

create table public.push_devices (
  endpoint text primary key check (endpoint like 'https://%' and length(endpoint) < 2048),
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null check (length(p256dh) < 200),
  auth text not null check (length(auth) < 100),
  created_at timestamptz not null default now()
);
create index push_devices_user on public.push_devices (user_id);

create table public.reminder_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  time_zone text not null check (length(time_zone) < 64),
  run_day boolean not null default true,
  streak boolean not null default true,
  -- Minutes after midnight. Nothing is sent before it, or after 9pm.
  quiet_until smallint not null default 390 check (quiet_until between 390 and 720),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- One row a day at most: the primary key is what stops a second nudge.
create table public.reminder_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('run', 'beginner', 'streak', 'quiet')),
  line text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, date)
);

-- When the sender last ran, so the app only says reminders are on while something is sending them.
create table public.reminder_sender (
  id boolean primary key default true check (id),
  last_run_at timestamptz not null
);

alter table public.push_devices enable row level security;
alter table public.reminder_settings enable row level security;
alter table public.reminder_log enable row level security;
alter table public.reminder_sender enable row level security;

create policy "Runners see their own devices" on public.push_devices
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Runners remove their own devices" on public.push_devices
  for delete to authenticated using ((select auth.uid()) = user_id);
create policy "own reminder settings" on public.reminder_settings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Runners see what was sent to them" on public.reminder_log
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Runners see that the sender is alive" on public.reminder_sender
  for select to authenticated using (true);

-- A phone keeps its push address when someone else signs in on it. Knowing the
-- address proves it's this phone, so it moves to whoever is signed in now.
create function public.save_push_device(device_endpoint text, device_p256dh text, device_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  insert into public.push_devices (endpoint, user_id, p256dh, auth)
  values (device_endpoint, auth.uid(), device_p256dh, device_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;
revoke execute on function public.save_push_device(text, text, text) from public, anon;
grant execute on function public.save_push_device(text, text, text) to authenticated;
