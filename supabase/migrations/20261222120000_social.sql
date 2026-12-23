-- RunnX social: public cards, follows, invites, nudges, blocks, reports, photos and the weekly league.
--
-- Everything lives in the schema "social", which the API doesn't expose and signed-in runners have
-- no grants on. The app only reaches it through the public.social_* functions at the bottom, which
-- check who is asking. A runner's own data stays in runner_state: other runners only ever see what
-- social.view() returns, and it only returns what the owner chose to show.
--
-- Needs 20261221070000_runner_state.sql. pg_cron is switched on here when the project offers it.

create schema social;
revoke all on schema social from public, anon, authenticated;

-- ---------------------------------------------------------------- tables

create table social.cards (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  username text not null unique check (username ~ '^[a-z0-9_.]{3,20}$'),
  color text not null default '#FF6B2C' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  photo text,
  photo_hidden boolean not null default false,
  suspended boolean not null default false,
  joined_at timestamptz not null default now()
);

create table social.age_gate (
  id uuid primary key references auth.users (id) on delete cascade,
  birth_year integer not null
);

create table social.settings (
  id uuid primary key references social.cards (id) on delete cascade,
  birth_year integer not null,
  terms_at timestamptz not null default now(),
  utc_offset integer not null default 0 check (utc_offset between -720 and 840),
  findable boolean not null default true,
  by_email boolean not null default false,
  private boolean not null default false,
  show jsonb not null default '{}'
);

create table social.follows (
  follower uuid not null references social.cards (id) on delete cascade,
  followee uuid not null references social.cards (id) on delete cascade,
  accepted boolean not null,
  since timestamptz not null default now(),
  primary key (follower, followee),
  check (follower <> followee)
);
create index follows_followee on social.follows (followee);

create table social.blocks (
  blocker uuid not null references social.cards (id) on delete cascade,
  blocked uuid not null references social.cards (id) on delete cascade,
  at timestamptz not null default now(),
  primary key (blocker, blocked)
);
create index blocks_blocked on social.blocks (blocked);

create table social.reports (
  id bigint generated always as identity primary key,
  reporter uuid references social.cards (id) on delete set null,
  subject uuid not null references social.cards (id) on delete cascade,
  reason text not null check (reason in ('photo', 'name', 'harassment', 'off-topic', 'pretending', 'cheating', 'safety')),
  note text check (char_length(note) <= 300),
  at timestamptz not null default now(),
  handled_at timestamptz,
  outcome text
);
create index reports_subject on social.reports (subject);

create table social.invites (
  owner uuid primary key references social.cards (id) on delete cascade,
  code text not null unique,
  expires_at timestamptz not null
);

create table social.nudges (
  id bigint generated always as identity primary key,
  sender uuid not null references social.cards (id) on delete cascade,
  receiver uuid not null references social.cards (id) on delete cascade,
  message text not null check (message in ('fancy', 'cheer', 'easy', 'proud')),
  at timestamptz not null default now(),
  seen boolean not null default false
);
create index nudges_receiver on social.nudges (receiver, at);

create table social.dismissed (
  id uuid not null references social.cards (id) on delete cascade,
  other uuid not null references social.cards (id) on delete cascade,
  primary key (id, other)
);

create table social.contact_checks (
  id uuid not null references social.cards (id) on delete cascade,
  day date not null,
  used integer not null,
  primary key (id, day)
);

create table social.league_members (
  id uuid primary key references social.cards (id) on delete cascade,
  rank integer not null default 0 check (rank between 0 and 5),
  active boolean not null default true
);

create table social.league_groups (
  id bigint generated always as identity primary key,
  week date not null,
  closed boolean not null default false
);
create index league_groups_open on social.league_groups (week) where not closed;

create table social.league_entries (
  id uuid not null references social.cards (id) on delete cascade,
  week date not null,
  group_id bigint not null references social.league_groups (id) on delete cascade,
  target integer not null,
  utc_offset integer not null,
  place integer,
  result text check (result in ('up', 'stay', 'down', 'away')),
  rank_after integer,
  primary key (id, week)
);
create index league_entries_group on social.league_entries (group_id);

create table social.blocked_words (word text primary key, anywhere boolean not null);
insert into social.blocked_words (word, anywhere) values
  ('nigger', true), ('nigga', true), ('faggot', true), ('kike', false), ('chink', false), ('spic', false), ('tranny', true),
  ('retard', true), ('paki', false), ('coon', false), ('gook', false), ('wetback', true), ('fuck', true), ('shit', false),
  ('cunt', true), ('bitch', true), ('whore', true), ('slut', true), ('rapist', false), ('rape', false), ('hitler', true),
  ('nazi', false), ('kkk', false), ('porn', true), ('penis', true), ('vagina', true), ('cock', false), ('pussy', true), ('cum', false), ('anal', false), ('tits', false), ('pedo', false), ('pedophile', true),
  ('killyourself', true), ('kys', false), ('heroin', false), ('cocaine', true),
  ('admin', false), ('administrator', false), ('moderator', false), ('support', false), ('official', false), ('runnx', true);

do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'social' loop
    execute format('alter table social.%I enable row level security', t.tablename);
    execute format('revoke all on social.%I from public, anon, authenticated', t.tablename);
  end loop;
end $$;

-- ---------------------------------------------------------------- helpers

create function social.clock() returns timestamptz language sql stable set search_path = '' as 'select now()';

create function social.local_day(utc_offset integer) returns date language sql stable set search_path = '' as $$
  select ((social.clock() at time zone 'utc') + make_interval(mins => utc_offset))::date
$$;

/* Only the birth year is known, so a runner counts as 13 or 18 once they surely are. */
create function social.at_least(birth_year integer, age integer) returns boolean language sql stable set search_path = '' as $$
  select extract(year from social.clock())::integer - birth_year - 1 >= age
$$;

create function social.name_ok(value text) returns boolean language plpgsql stable set search_path = '' as $$
declare
  plain text := translate(lower(value), '013457@$!|', 'oieastasii');
  squashed text := regexp_replace(plain, '[^a-z]', '', 'g');
begin
  return value !~ '[[:cntrl:]<>]' and value !~* '(https?:|www\.|\.com)' and not exists (
    select 1 from social.blocked_words w
    where case when w.anywhere then position(w.word in squashed) > 0 or position(w.word in regexp_replace(squashed, '(.)\1+', '\1', 'g')) > 0
               else w.word = squashed or w.word = any (regexp_split_to_array(plain, '[^a-z]+')) end);
end $$;

/* The caller's id. Fails for anyone without a confirmed account or a social profile. */
create function social.me() returns uuid language plpgsql stable set search_path = '' as $$
declare gone boolean;
begin
  if not exists (select 1 from auth.users u where u.id = auth.uid() and not coalesce(u.is_anonymous, false)) then
    raise exception 'account_needed';
  end if;
  select suspended into gone from social.cards where id = auth.uid();
  if gone is null then raise exception 'not_joined'; end if;
  if gone then raise exception 'suspended'; end if;
  return auth.uid();
end $$;

create function social.blocked(a uuid, b uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from social.blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a))
$$;

create function social.follows_now(a uuid, b uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from social.follows where follower = a and followee = b and accepted)
$$;

create function social.friends(a uuid, b uuid) returns boolean language sql stable set search_path = '' as $$
  select social.follows_now(a, b) and social.follows_now(b, a)
$$;

/* The rules that count, with the under-18 protections applied on top of whatever was saved. */
create function social.rules(who uuid) returns table (teen boolean, private boolean, findable boolean, by_email boolean)
language sql stable set search_path = '' as $$
  select t.teen, s.private or t.teen, s.findable and not t.teen, s.by_email and not t.teen
  from social.settings s, lateral (select not social.at_least(s.birth_year, 18) as teen) t
  where s.id = who
$$;

/* Whether the viewer may see the owner's real name and photo. */
create function social.known(viewer uuid, owner uuid) returns boolean language sql stable set search_path = '' as $$
  select viewer = owner or not r.private or social.follows_now(viewer, owner) or social.follows_now(owner, viewer)
  from social.rules(owner) r
$$;

-- ---------------------------------------------------------------- reading a runner's training

/* Weeks so far, newest last, the way the app counts them. "ranked" are the runs the league counts:
   one a day, recorded rather than typed in, ten minutes or more, at a speed a person can run. */
create function social.weeks(who uuid) returns table (start date, target integer, done integer, ranked integer, km numeric, status text)
language plpgsql stable set search_path = '' as $$
declare
  s jsonb;
  today date;
  w record;
  protectors integer := 0;
  streak integer := 0;
  kept integer := 0;
begin
  select r.state, social.local_day(x.utc_offset) into s, today
  from public.runner_state r join social.settings x on x.id = r.user_id where r.user_id = who;
  if s is null then return; end if;
  for w in
    with runs as (
      select (r ->> 'date')::date as d, r ->> 'source' as source,
        coalesce((r ->> 'distanceKm')::numeric, 0) as km, coalesce((r ->> 'durationMin')::numeric, 0) as mins
      from jsonb_array_elements(s -> 'runs') r where not coalesce((r ->> 'demo')::boolean, false)
    )
    select p.*, count(r.d)::integer as done, coalesce(sum(r.km), 0) as km,
      count(distinct r.d) filter (where r.source <> 'manual' and r.mins >= 10 and r.km <= r.mins * 0.4)::integer as ranked
    from (
      select (e ->> 'startDate')::date as start, greatest(1, (e ->> 'targetRuns')::integer) as target,
        coalesce(s -> 'pausedWeeks' @> (e -> 'index'), false) or (
          coalesce((s #>> '{runner,injuryPaused}')::boolean, false)
          and (e ->> 'startDate')::date + 6 >= (s #>> '{runner,pausedSince}')::date) as paused
      from jsonb_array_elements(s #> '{plan,weeks}') e
    ) p left join runs r on r.d between p.start and p.start + 6 and r.d <= today
    where p.start <= today
    group by p.start, p.target, p.paused order by p.start
  loop
    start := w.start; target := w.target; done := w.done; ranked := least(w.ranked, w.target); km := w.km;
    if w.done >= w.target then
      status := 'kept';
      streak := streak + 1;
      kept := kept + 1;
      if kept % 4 = 0 then protectors := least(2, protectors + 1); end if;
    elsif w.paused then status := 'paused';
    elsif w.start + 6 >= today then status := 'open';
    elsif protectors > 0 and streak > 0 then
      protectors := protectors - 1;
      status := 'protected';
    else
      status := 'missed';
      streak := 0;
    end if;
    return next;
  end loop;
exception when others then
  return;
end $$;

create function social.step_down(value integer, steps integer[]) returns integer language sql immutable set search_path = '' as $$
  select coalesce(max(s), 0) from unnest(steps) s where s <= value
$$;

/* Everything a runner could choose to show. Never days, times, routes, heart rate or pauses. */
create function social.facts(who uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare
  s jsonb;
  today date;
  w record;
  streak integer := 0;
  best integer := 0;
  kept integer := 0;
  comeback boolean := false;
  missed boolean := false;
  this_week integer;
  block_start integer;
  runs jsonb;
  out jsonb;
begin
  select r.state, social.local_day(x.utc_offset) into s, today
  from public.runner_state r join social.settings x on x.id = r.user_id where r.user_id = who;
  if s is null then return '{}'; end if;

  for w in select * from social.weeks(who) loop
    if w.status = 'kept' then
      streak := streak + 1;
      kept := kept + 1;
      comeback := comeback or missed;
      best := greatest(best, streak);
    elsif w.status = 'missed' then
      missed := missed or kept > 0;
      streak := 0;
    end if;
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object('d', r ->> 'date', 'km', coalesce((r ->> 'distanceKm')::numeric, 0),
      'min', coalesce((r ->> 'durationMin')::numeric, 0), 'race', coalesce((r ->> 'isRace')::boolean, false))), '[]')
    into runs
  from jsonb_array_elements(s -> 'runs') r
  where not coalesce((r ->> 'demo')::boolean, false) and (r ->> 'date')::date <= today;

  out := jsonb_build_object(
    'streak', streak,
    'kept', kept,
    'level', floor((1 + sqrt(1 + greatest(0, coalesce((s #>> '{runner,xp}')::numeric, 0)) / 5)) / 2)::integer,
    'achievements', jsonb_build_object(
      'ran', jsonb_array_length(runs) > 0,
      'kept', social.step_down(kept, '{4,12,26,52}'),
      'best', social.step_down(best, '{4,8,12,26}'),
      'comeback', comeback),
    'totalKm', (select round(coalesce(sum((r ->> 'km')::numeric), 0), 1) from jsonb_array_elements(runs) r),
    'weeklyKm', (select round(avg(x.km), 1) from (
        select k.km from social.weeks(who) k where k.start + 6 < today order by k.start desc limit 4) x),
    'pbs', (select coalesce(jsonb_agg(jsonb_build_object('km', b.km, 'sec', b.sec) order by b.km), '[]') from (
        select d.km, round(min((r ->> 'min')::numeric * 60 * d.km / (r ->> 'km')::numeric)) as sec
        from unnest('{1.609,5,10,21.0975,42.195}'::numeric[]) as d(km), jsonb_array_elements(runs) r
        where (r ->> 'km')::numeric between d.km * 0.99 and d.km * 1.08 and (r ->> 'min')::numeric > 0
        group by d.km) b),
    'races', (select coalesce(jsonb_agg(x.o), '[]') from (
        select jsonb_build_object('km', (r ->> 'km')::numeric, 'sec', round((r ->> 'min')::numeric * 60), 'month', left(r ->> 'd', 7)) as o
        from jsonb_array_elements(runs) r where (r ->> 'race')::boolean order by r ->> 'd' desc limit 20) x));

  select (e ->> 'index')::integer into this_week from jsonb_array_elements(s #> '{plan,weeks}') e
  where today between (e ->> 'startDate')::date and (e ->> 'startDate')::date + 6;
  block_start := coalesce((s #>> '{plan,blockStart}')::integer, 0);
  return out || jsonb_build_object('plan', jsonb_build_object(
    'race', case when s #>> '{goal,race,distance}' in ('5k', '10k', 'half', 'marathon') then s #>> '{goal,race,distance}' end,
    'week', this_week - block_start + 1,
    'weeks', jsonb_array_length(s #> '{plan,weeks}') - block_start,
    'runs', (select coalesce(jsonb_agg(x.o), '[]') from (
        select jsonb_build_object('type', e ->> 'type', 'min', (e #>> '{range,min}')::numeric, 'max', (e #>> '{range,max}')::numeric,
          'unit', case when e #>> '{range,unit}' = 'km' then 'km' else 'min' end) as o
        from jsonb_array_elements(s #> '{plan,workouts}') e
        where (e ->> 'weekIndex')::integer = this_week and e ->> 'type' ~ '^[a-z0-9]{2,12}$'
        order by e ->> 'type', (e #>> '{range,min}')::numeric limit 10) x)));
exception when others then
  return '{}';
end $$;

/* Weeks in a row both friends kept, counted from the week they became friends. */
create function social.together(a uuid, b uuid) returns integer language plpgsql stable set search_path = '' as $$
declare
  w record;
  n integer := 0;
  from_day date;
begin
  select max(since)::date - 6 into from_day from social.follows where accepted and ((follower = a and followee = b) or (follower = b and followee = a));
  for w in
    select x.status as sa, y.status as sb from social.weeks(a) x join social.weeks(b) y using (start)
    where start >= from_day order by start desc
  loop
    if w.sa = 'kept' and w.sb = 'kept' then n := n + 1;
    elsif 'missed' in (w.sa, w.sb) then exit;
    end if;
  end loop;
  return n;
end $$;

/* What the owner lets this kind of viewer see. "as_seen_by" is friend, follower or anyone. */
create function social.items(owner uuid, as_seen_by text) returns jsonb language plpgsql stable set search_path = '' as $$
declare
  f jsonb := social.facts(owner);
  r record;
  chosen jsonb;
  item text;
  allowed text;
  out jsonb := '{}';
begin
  select * into r from social.rules(owner);
  select show into chosen from social.settings where id = owner;
  if r.private and as_seen_by <> 'friend' then return out; end if;
  f := f || jsonb_build_object('rank', (select rank from social.league_members where id = owner and active));
  foreach item in array '{streak,level,rank,achievements,pbs,totalKm,weeklyKm,plan,races}'::text[] loop
    allowed := coalesce(chosen ->> item, case when item in ('streak', 'level', 'rank', 'achievements') then 'everyone' else 'me' end);
    if r.teen and allowed = 'everyone' then allowed := 'friends'; end if;
    if (allowed = 'everyone' or (allowed = 'friends' and as_seen_by = 'friend')) and f ? item and f -> item <> 'null' then
      out := out || jsonb_build_object(item, f -> item);
      if item = 'streak' then out := out || jsonb_build_object('kept', f -> 'kept'); end if;
    end if;
  end loop;
  return out;
end $$;

/* The few details used in lists. Private runners show as an initial to people they don't know. */
create function social.brief(viewer uuid, owner uuid) returns jsonb language sql stable set search_path = '' as $$
  select case when social.known(viewer, owner)
    then jsonb_build_object('id', c.id, 'name', c.name, 'username', c.username, 'color', c.color,
      'photo', case when not c.photo_hidden or viewer = owner then c.photo end, 'masked', false)
    else jsonb_build_object('id', c.id, 'name', upper(left(c.name, 1)) || '.', 'color', c.color, 'masked', true) end
  from social.cards c where c.id = owner
$$;

create function social.view(viewer uuid, owner uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare
  friend boolean := social.friends(viewer, owner);
  follows boolean := social.follows_now(viewer, owner);
  r record;
  this record;
begin
  if not exists (select 1 from social.cards where id = owner and not suspended) or social.blocked(viewer, owner) then
    raise exception 'not_found';
  end if;
  select * into r from social.rules(owner);
  select * into this from social.weeks(owner) w where friend order by w.start desc limit 1;
  return social.brief(viewer, owner) || jsonb_build_object(
    'private', r.private,
    'inviteOnly', r.private and not r.findable and not social.follows_now(owner, viewer),
    'joined', (select to_char(joined_at, 'YYYY-MM') from social.cards where id = owner),
    'following', (select count(*) from social.follows where follower = owner and accepted),
    'followers', (select count(*) from social.follows where followee = owner and accepted),
    'iFollow', case when follows then 'yes' when exists (select 1 from social.follows where follower = viewer and followee = owner) then 'asked' else 'no' end,
    'followsMe', social.follows_now(owner, viewer),
    'friends', friend,
    'items', social.items(owner, case when friend then 'friend' when follows then 'follower' else 'anyone' end)
  ) || case when friend then jsonb_build_object(
    'done', this.done, 'target', this.target, 'together', social.together(viewer, owner),
    'nudged', exists (select 1 from social.nudges where sender = viewer and receiver = owner and at > social.clock() - interval '20 hours')
  ) else '{}' end;
end $$;

-- ---------------------------------------------------------------- league

create function social.run_days(who uuid) returns integer language plpgsql stable set search_path = '' as $$
begin
  return (select count(distinct r ->> 'date') from public.runner_state s, jsonb_array_elements(s.state -> 'runs') r
    where s.user_id = who and not coalesce((r ->> 'demo')::boolean, false));
exception when others then
  return 0;
end $$;

/* How a group stands: share of the locked target done, then weeks kept in the last four. Equal runners share a place. */
create function social.standings(g bigint) returns table (id uuid, done integer, target integer, kept boolean, away boolean, kept4 integer, place integer, from_last integer)
language sql stable set search_path = '' as $$
  with rows as (
    select e.id, least(coalesce(w.ranked, 0), e.target) as done, e.target,
      coalesce(w.status = 'kept', false) as kept, coalesce(w.status = 'paused', false) as away,
      (select count(*) from (select p.status from social.weeks(e.id) p where p.start < e.week order by p.start desc limit 4) l where l.status = 'kept')::integer as kept4
    from social.league_entries e
    join social.cards c on c.id = e.id and not c.suspended
    left join lateral (select * from social.weeks(e.id) x where x.start = e.week) w on true
    where e.group_id = g
  )
  select r.*, rank() over (partition by r.away order by r.done::numeric / r.target desc, r.kept4 desc)::integer,
    rank() over (partition by r.away order by r.done::numeric / r.target, r.kept4)::integer
  from rows r
$$;

/* Closes finished weeks and gives every active member a group for the week they are in. Safe to run at any time. */
create function social.league_tick() returns void language plpgsql set search_path = '' as $$
declare
  wk date;
  g bigint;
  e record;
  n integer;
  groups integer;
  waiting uuid[];
begin
  if not pg_try_advisory_xact_lock(hashtext('runnx-league')) then return; end if;

  -- A week closes four hours after its last member's Sunday ends, so late syncs still count.
  for wk in
    select lg.week from social.league_groups lg left join social.league_entries x on x.group_id = lg.id where not lg.closed group by lg.week
    having (social.clock() at time zone 'utc') >= lg.week + 7 + interval '4 hours' - make_interval(mins => coalesce(min(x.utc_offset), 0))
  loop
    for g in select id from social.league_groups where week = wk and not closed loop
      update social.league_entries le set
        place = case when not s.away then s.place end,
        result = case
          when s.away then 'away'
          when s.done >= s.target and s.place <= 3 and m.rank < 5 then 'up'
          when not s.kept and s.done < s.target and s.from_last <= 3 and m.rank > 0 then 'down'
          else 'stay' end
      from social.standings(g) s join social.league_members m on m.id = s.id
      where le.group_id = g and le.id = s.id;
      update social.league_members m set rank = m.rank + case le.result when 'up' then 1 when 'down' then -1 else 0 end
      from social.league_entries le where le.group_id = g and le.id = m.id and m.active;
      update social.league_entries le set rank_after = m.rank from social.league_members m where le.group_id = g and m.id = le.id;
      update social.league_groups set closed = true where id = g;
    end loop;
  end loop;

  -- Members who are paused, or haven't run for three weeks, sit out until they are back.
  create temp table if not exists league_waiting (id uuid, week date, rank integer, target integer, utc_offset integer) on commit drop;
  truncate pg_temp.league_waiting;
  insert into pg_temp.league_waiting
  select m.id, w.start, m.rank, w.target, s.utc_offset
  from social.league_members m
  join social.settings s on s.id = m.id
  join social.cards c on c.id = m.id and not c.suspended
  cross join lateral (select * from social.weeks(m.id) x order by x.start desc limit 1) w
  where m.active and w.status <> 'paused' and w.start + 6 >= social.local_day(s.utc_offset)
    and (select sum(x.done) from social.weeks(m.id) x where x.start >= w.start - 21) > 0
    and not exists (select 1 from social.league_entries x where x.id = m.id and x.week = w.start);

  for wk, n in select week, count(*) from pg_temp.league_waiting group by week loop
    if n >= 8 then
      groups := greatest(1, round(n / 10.0));
      for i in 1..groups loop
        insert into social.league_groups (week) values (wk) returning id into g;
        insert into social.league_entries (id, week, group_id, target, utc_offset)
        select o.id, wk, g, o.target, o.utc_offset from (
          select l.*, ntile(groups) over (order by l.rank, l.target, l.utc_offset, l.id) as part from pg_temp.league_waiting l where l.week = wk
        ) o where o.part = i;
      end loop;
    else
      for e in select * from pg_temp.league_waiting where week = wk order by rank, target loop
        g := null;
        select lg.id into g from social.league_groups lg
          join social.league_entries x on x.group_id = lg.id join social.league_members m on m.id = x.id
        where lg.week = wk and not lg.closed group by lg.id having count(*) < 12
        order by abs(avg(m.rank) - e.rank), count(*) limit 1;
        if g is null then insert into social.league_groups (week) values (wk) returning id into g; end if;
        insert into social.league_entries (id, week, group_id, target, utc_offset) values (e.id, wk, g, e.target, e.utc_offset);
      end loop;
    end if;
  end loop;
end $$;

create function social.league(who uuid) returns jsonb language plpgsql set search_path = '' as $$
declare
  m record;
  mine record;
  last record;
begin
  select * into m from social.league_members where id = who;
  if m is null or not m.active then
    return jsonb_build_object('joined', false, 'days', social.run_days(who), 'rank', coalesce(m.rank, 0));
  end if;
  perform social.league_tick();
  select * into m from social.league_members where id = who;
  select e.week, e.group_id into mine from social.league_entries e join social.settings s on s.id = e.id
  where e.id = who and e.week + 6 >= social.local_day(s.utc_offset) order by e.week desc limit 1;
  select e.week, e.place, e.result, e.rank_after into last from social.league_entries e
  where e.id = who and e.result is not null order by e.week desc limit 1;
  return jsonb_build_object(
    'joined', true, 'rank', m.rank, 'week', mine.week,
    'away', coalesce((select s.away from social.standings(mine.group_id) s where s.id = who), true),
    'last', case when last.week is not null then jsonb_build_object('week', last.week, 'place', last.place, 'result', last.result, 'rank', last.rank_after) end,
    'rows', coalesce((
      select jsonb_agg(social.brief(who, s.id) || jsonb_build_object('done', s.done, 'target', s.target, 'kept', s.kept or s.done >= s.target,
          'kept4', s.kept4, 'place', s.place, 'rank', x.rank, 'me', s.id = who) order by s.place, s.id = who desc, s.id)
      from social.standings(mine.group_id) s join social.league_members x on x.id = s.id
      where (not s.away and x.active or s.id = who) and not social.blocked(who, s.id)), '[]'));
end $$;

-- ---------------------------------------------------------------- moderation (dashboard only)

create view social.report_queue as
select r.id, r.at, r.reason, r.note, c.id as subject, c.name, c.username, c.photo, c.photo_hidden, c.suspended,
  (select count(distinct o.reporter) from social.reports o where o.subject = r.subject) as people_reporting
from social.reports r join social.cards c on c.id = r.subject
where r.handled_at is null order by r.at;
revoke all on social.report_queue from public, anon, authenticated;

/* select social.moderate(12, 'remove photo');  Outcomes: dismiss, remove photo, reset name, suspend. */
create function social.moderate(report bigint, decision text) returns void language plpgsql set search_path = '' as $$
declare who uuid;
begin
  select subject into who from social.reports where id = report;
  if who is null then raise exception 'No report %', report; end if;
  if decision = 'dismiss' then update social.cards set photo_hidden = false where id = who;
  elsif decision = 'remove photo' then update social.cards set photo = null, photo_hidden = false where id = who;
  elsif decision = 'reset name' then
    update social.cards set name = 'Runner', username = 'runner_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8) where id = who;
  elsif decision = 'suspend' then update social.cards set suspended = true where id = who;
  else raise exception 'Unknown decision %', decision;
  end if;
  update social.reports set handled_at = now(), outcome = decision where subject = who and handled_at is null;
end $$;

-- ---------------------------------------------------------------- what the app calls

create function public.social_age(p_year integer default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  who uuid := auth.uid();
  born integer;
begin
  if not exists (select 1 from auth.users u where u.id = who and not coalesce(u.is_anonymous, false)) then raise exception 'account_needed'; end if;
  if p_year is not null then
    if p_year < 1900 or p_year > extract(year from social.clock()) then raise exception 'birth_year'; end if;
    insert into social.age_gate (id, birth_year) values (who, p_year) on conflict do nothing;
  end if;
  select birth_year into born from social.age_gate where id = who;
  return jsonb_build_object('saved', born is not null, 'opensIn', case when born is not null and not social.at_least(born, 13) then born + 14 end);
end $$;

create function public.social_join(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  who uuid := auth.uid();
  nm text := btrim(regexp_replace(p ->> 'name', '\s+', ' ', 'g'));
  un text := lower(btrim(p ->> 'username'));
  born integer;
begin
  if not exists (select 1 from auth.users u where u.id = who and not coalesce(u.is_anonymous, false)) then raise exception 'account_needed'; end if;
  perform public.social_age((p ->> 'birthYear')::integer);
  select birth_year into born from social.age_gate where id = who;
  if born is null or born < 1900 or not social.at_least(born, 13) then raise exception 'too_young'; end if;
  if not coalesce((p ->> 'terms')::boolean, false) then raise exception 'terms_needed'; end if;
  if exists (select 1 from social.cards where id = who) then return; end if;
  if nm is null or char_length(nm) not between 1 and 30 or not social.name_ok(nm) then raise exception 'name_not_ok'; end if;
  if un is null or un !~ '^[a-z0-9_.]{3,20}$' or not social.name_ok(un) then raise exception 'username_not_ok'; end if;
  insert into social.cards (id, name, username) values (who, nm, un);
  insert into social.settings (id, birth_year) values (who, born);
  perform public.social_update(p - 'name' - 'username' - 'photo');
exception when unique_violation then
  raise exception 'username_taken';
end $$;

create function public.social_update(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  who uuid := social.me();
  nm text := btrim(regexp_replace(p ->> 'name', '\s+', ' ', 'g'));
  un text := lower(btrim(p ->> 'username'));
  k text;
  v text;
begin
  if p ? 'name' then
    if nm is null or char_length(nm) not between 1 and 30 or not social.name_ok(nm) then raise exception 'name_not_ok'; end if;
    update social.cards set name = nm where id = who;
  end if;
  if p ? 'username' then
    if un is null or un !~ '^[a-z0-9_.]{3,20}$' or not social.name_ok(un) then raise exception 'username_not_ok'; end if;
    update social.cards set username = un where id = who;
  end if;
  if p ? 'color' then update social.cards set color = p ->> 'color' where id = who; end if;
  if p ? 'photo' then
    if p ->> 'photo' is not null and p ->> 'photo' !~ ('^' || who::text || '/[a-z0-9]+\.jpg$') then raise exception 'photo_not_ok'; end if;
    update social.cards set photo = p ->> 'photo' where id = who;
  end if;
  update social.settings set
    findable = coalesce((p ->> 'findable')::boolean, findable),
    by_email = coalesce((p ->> 'byEmail')::boolean, by_email),
    private = coalesce((p ->> 'private')::boolean, private),
    utc_offset = coalesce(greatest(-720, least(840, (p ->> 'utcOffset')::integer)), utc_offset)
  where id = who;
  for k, v in select * from jsonb_each_text(coalesce(p -> 'show', '{}')) loop
    if k not in ('streak', 'level', 'rank', 'achievements', 'pbs', 'totalKm', 'weeklyKm', 'plan', 'races') or v not in ('everyone', 'friends', 'me') then
      raise exception 'setting_not_ok';
    end if;
    update social.settings set show = show || jsonb_build_object(k, v) where id = who;
  end loop;
exception when unique_violation then
  raise exception 'username_taken';
end $$;

/* Everything the Social and Profile tabs need in one call. Null until the runner has joined. */
create function public.social_home() returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  who uuid := auth.uid();
  league jsonb;
begin
  if not exists (select 1 from social.cards where id = who) then return null; end if;
  who := social.me();
  league := social.league(who);
  return jsonb_build_object(
    'me', (select social.brief(who, who) || jsonb_build_object('photoHidden', c.photo_hidden, 'teen', r.teen, 'private', r.private, 'findable', r.findable,
        'byEmail', r.by_email, 'show', s.show, 'joined', to_char(c.joined_at, 'YYYY-MM'),
        'following', (select count(*) from social.follows where follower = who and accepted),
        'followers', (select count(*) from social.follows where followee = who and accepted))
      from social.cards c join social.settings s on s.id = c.id cross join social.rules(who) r where c.id = who),
    'league', league,
    'friends', (select coalesce(jsonb_agg(x.o order by (x.o ->> 'together')::integer desc, x.o ->> 'name'), '[]') from (
        select social.view(who, f.followee) - 'items' as o from social.follows f join social.cards c on c.id = f.followee and not c.suspended
        where f.follower = who and social.friends(who, f.followee) limit 100) x),
    'requests', (select coalesce(jsonb_agg(social.brief(f.followee, f.follower) || jsonb_build_object(
          'name', c.name, 'username', c.username) order by f.since), '[]')
        from social.follows f join social.cards c on c.id = f.follower and not c.suspended where f.followee = who and not f.accepted),
    'suggestions', (select coalesce(jsonb_agg(social.brief(who, x.id) || jsonb_build_object('followsMe', x.follows_me, 'mutual', x.mutual)
          order by x.follows_me desc, x.mutual desc), '[]') from (
        select c.id, social.follows_now(c.id, who) as follows_me,
          (select count(*) from social.follows f where f.follower = who and social.friends(who, f.followee) and social.friends(f.followee, c.id)) as mutual
        from social.cards c cross join lateral social.rules(c.id) r
        where c.id <> who and not c.suspended and not social.blocked(who, c.id)
          and not exists (select 1 from social.follows f where f.follower = who and f.followee = c.id)
          and not exists (select 1 from social.dismissed d where d.id = who and d.other = c.id)
          and (social.follows_now(c.id, who) or (r.findable and not r.private and exists (
            select 1 from social.follows a join social.follows b on b.follower = a.followee
            where a.follower = who and b.followee = c.id and social.friends(who, a.followee) and social.friends(a.followee, c.id))))
        limit 20) x),
    'nudges', (select coalesce(jsonb_agg(social.brief(who, n.sender) || jsonb_build_object('message', n.message) order by n.at desc), '[]')
        from social.nudges n where n.receiver = who and not n.seen and n.at > social.clock() - interval '7 days' and social.friends(who, n.sender)));
end $$;

create function public.social_profile(p_id uuid) returns jsonb language sql security definer set search_path = '' as $$
  select social.view(social.me(), p_id)
$$;

/* The caller's own profile as friends or strangers get it. */
create function public.social_preview(p_as text) returns jsonb language sql security definer set search_path = '' as $$
  select social.items(social.me(), case when p_as = 'friend' then 'friend' else 'anyone' end)
$$;

create function public.social_people(p_kind text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare who uuid := social.me();
begin
  if p_kind = 'blocked' then
    return (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'username', c.username, 'color', c.color, 'masked', false) order by c.name), '[]')
      from social.blocks b join social.cards c on c.id = b.blocked where b.blocker = who);
  end if;
  return (select coalesce(jsonb_agg(social.brief(who, x.other) || jsonb_build_object('iFollow',
        case when social.follows_now(who, x.other) then 'yes' when exists (select 1 from social.follows a where a.follower = who and a.followee = x.other) then 'asked' else 'no' end,
        'followsMe', social.follows_now(x.other, who)) order by x.since desc), '[]')
    from (select case when p_kind = 'followers' then f.follower else f.followee end as other, f.since from social.follows f
      where case when p_kind = 'followers' then f.followee = who and f.accepted else f.follower = who end limit 500) x
    join social.cards c on c.id = x.other and not c.suspended);
end $$;

create function public.social_search(p_query text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  who uuid := social.me();
  q text := lower(btrim(p_query, ' @'));
begin
  if q !~ '^[a-z0-9_.]{3,20}$' then return '[]'; end if;
  return (select coalesce(jsonb_agg(social.brief(who, x.id) || jsonb_build_object('username', x.username, 'iFollow',
        case when social.follows_now(who, x.id) then 'yes' when exists (select 1 from social.follows a where a.follower = who and a.followee = x.id) then 'asked' else 'no' end,
        'followsMe', social.follows_now(x.id, who)) order by x.username <> q, x.username), '[]')
    from (select c.id, c.username from social.cards c cross join lateral social.rules(c.id) r
      where starts_with(c.username, q) and c.id <> who and r.findable and not c.suspended and not social.blocked(who, c.id)
      order by c.username <> q, c.username limit 20) x);
end $$;

create function public.social_follow(p_id uuid) returns text language plpgsql security definer set search_path = '' as $$
declare
  who uuid := social.me();
  r record;
  ok boolean;
begin
  if who = p_id or social.blocked(who, p_id) or not exists (select 1 from social.cards where id = p_id and not suspended) then raise exception 'not_found'; end if;
  if (select count(*) from social.follows where follower = who) >= 1000 then raise exception 'too_many'; end if;
  select * into r from social.rules(p_id);
  if r.private and not r.findable and not social.follows_now(p_id, who) then raise exception 'invite_only'; end if;
  insert into social.follows (follower, followee, accepted) values (who, p_id, not r.private) on conflict do nothing;
  select accepted into ok from social.follows where follower = who and followee = p_id;
  return case when ok then 'yes' else 'asked' end;
end $$;

create function public.social_unfollow(p_id uuid) returns void language sql security definer set search_path = '' as $$
  delete from social.follows where follower = social.me() and followee = p_id
$$;

create function public.social_remove_follower(p_id uuid) returns void language sql security definer set search_path = '' as $$
  delete from social.follows where follower = p_id and followee = social.me()
$$;

create function public.social_accept(p_id uuid) returns void language sql security definer set search_path = '' as $$
  update social.follows set accepted = true, since = social.clock() where follower = p_id and followee = social.me() and not accepted
$$;

create function public.social_dismiss(p_id uuid) returns void language sql security definer set search_path = '' as $$
  insert into social.dismissed (id, other) values (social.me(), p_id) on conflict do nothing
$$;

/* The runner's invite code. Asking for a new one makes the old link stop working. */
create function public.social_invite(p_new boolean) returns text language plpgsql security definer set search_path = '' as $$
declare
  who uuid := social.me();
  c text;
begin
  select code into c from social.invites where owner = who and expires_at > social.clock() + interval '3 days';
  if c is not null and not p_new then return c; end if;
  c := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
  insert into social.invites (owner, code, expires_at) values (who, c, social.clock() + interval '30 days')
  on conflict (owner) do update set code = excluded.code, expires_at = excluded.expires_at;
  return c;
end $$;

/* Opening an invite makes both runners friends: one sent the link, the other tapped accept. */
create function public.social_accept_invite(p_code text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  who uuid := social.me();
  host uuid;
begin
  select i.owner into host from social.invites i join social.cards c on c.id = i.owner and not c.suspended where i.code = p_code and i.expires_at > social.clock();
  if host is null or social.blocked(who, host) then raise exception 'invite_expired'; end if;
  if host = who then raise exception 'own_invite'; end if;
  insert into social.follows (follower, followee, accepted) values (who, host, true), (host, who, true)
  on conflict (follower, followee) do update set accepted = true, since = case when social.follows.accepted then social.follows.since else excluded.since end;
  return social.brief(who, host);
end $$;

create function public.social_nudge(p_id uuid, p_message text) returns void language plpgsql security definer set search_path = '' as $$
declare who uuid := social.me();
begin
  if not social.friends(who, p_id) then raise exception 'friends_only'; end if;
  if exists (select 1 from social.nudges where sender = who and receiver = p_id and at > social.clock() - interval '20 hours') then raise exception 'already_nudged'; end if;
  insert into social.nudges (sender, receiver, message, at, seen)
  values (who, p_id, p_message, social.clock(), coalesce((select w.status = 'paused' from social.weeks(p_id) w order by w.start desc limit 1), false));
end $$;

create function public.social_nudges_seen() returns void language sql security definer set search_path = '' as $$
  update social.nudges set seen = true where receiver = social.me() and not seen
$$;

create function public.social_block(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare who uuid := social.me();
begin
  if who = p_id then raise exception 'not_found'; end if;
  insert into social.blocks (blocker, blocked) values (who, p_id) on conflict do nothing;
  delete from social.follows where (follower = who and followee = p_id) or (follower = p_id and followee = who);
end $$;

create function public.social_unblock(p_id uuid) returns void language sql security definer set search_path = '' as $$
  delete from social.blocks where blocker = social.me() and blocked = p_id
$$;

/* Three people reporting the same photo hides it until someone has looked at it. */
create function public.social_report(p_id uuid, p_reason text, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare who uuid := social.me();
begin
  if who = p_id then raise exception 'not_found'; end if;
  if (select count(*) from social.reports where reporter = who and at > social.clock() - interval '1 day') >= 20 then raise exception 'too_many'; end if;
  insert into social.reports (reporter, subject, reason, note) values (who, p_id, p_reason, nullif(btrim(left(p_note, 300)), ''));
  if (select count(distinct reporter) from social.reports where subject = p_id and reason = 'photo' and handled_at is null) >= 3 then
    update social.cards set photo_hidden = true where id = p_id;
  end if;
end $$;

/* Finds runners from scrambled email addresses. Only a daily count is written down, never the addresses. */
create function public.social_match_contacts(p_hashes text[]) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  who uuid := social.me();
  n integer := coalesce(array_length(p_hashes, 1), 0);
begin
  if n = 0 then return '[]'; end if;
  insert into social.contact_checks (id, day, used) values (who, current_date, n)
  on conflict (id, day) do update set used = social.contact_checks.used + n;
  if (select used from social.contact_checks where id = who and day = current_date) > 3000 then raise exception 'too_many'; end if;
  return (select coalesce(jsonb_agg(social.brief(who, c.id) || jsonb_build_object('iFollow',
        case when social.follows_now(who, c.id) then 'yes' when exists (select 1 from social.follows a where a.follower = who and a.followee = c.id) then 'asked' else 'no' end,
        'followsMe', social.follows_now(c.id, who)) order by c.name), '[]')
    from social.settings s join social.cards c on c.id = s.id and not c.suspended join auth.users u on u.id = s.id
    cross join lateral social.rules(s.id) r
    where s.id <> who and r.by_email and u.email_confirmed_at is not null and not social.blocked(who, s.id)
      and encode(sha256(convert_to(lower(u.email), 'utf8')), 'hex') = any (p_hashes));
end $$;

create function public.social_league_join() returns void language plpgsql security definer set search_path = '' as $$
declare who uuid := social.me();
begin
  if social.run_days(who) < 3 then raise exception 'league_locked'; end if;
  insert into social.league_members (id) values (who) on conflict (id) do update set active = true;
  perform social.league_tick();
end $$;

create function public.social_league_leave() returns void language sql security definer set search_path = '' as $$
  update social.league_members set active = false where id = social.me()
$$;

/* Leaves the social side only. Runs, plan and streak stay. */
create function public.social_leave() returns void language sql security definer set search_path = '' as $$
  delete from social.cards where id = auth.uid() and not suspended
$$;

/* Deletes the account and everything stored for it. The app removes the photo file first. */
create function public.social_delete_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'account_needed'; end if;
  delete from auth.users where id = auth.uid();
end $$;

/* Used by the storage policy below. */
create function public.social_can_see_photo(p_path text) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  owner uuid;
  hidden boolean;
begin
  if auth.uid() is null then return false; end if;
  if split_part(p_path, '/', 1) = auth.uid()::text then return true; end if;
  select c.id, c.photo_hidden into owner, hidden from social.cards c where c.photo = p_path and not c.suspended;
  return owner is not null and not hidden
    and exists (select 1 from social.cards where id = auth.uid() and not suspended)
    and not social.blocked(auth.uid(), owner) and social.known(auth.uid(), owner);
end $$;

-- ---------------------------------------------------------------- grants

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'social' or (n.nspname = 'public' and p.proname like 'social\_%') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- photos

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 200000, '{image/jpeg}')
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "Runners see photos they are allowed to" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.social_can_see_photo(name));
create policy "Runners add their own photo" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Runners remove their own photo" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------- schedule

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('runnx-league', '7 * * * *', 'select social.league_tick()');
  else
    raise notice 'pg_cron is not available: league weeks close when a member next opens the league.';
  end if;
end $$;
