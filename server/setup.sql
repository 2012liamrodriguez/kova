-- KOVA Mobile: what the server keeps. Paste all of this in Supabase > SQL Editor and press Run.
-- It only keeps how many messages and pictures each person used today and whether they have Premium.
-- The chats never leave the phones.

-- Messages sent each day (the day is UTC, the same for everybody)
create table if not exists public.usage (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  used int not null default 0,
  primary key (user_id, day)
);

-- Who has Premium. Only the kova-premium function writes here, after asking Polar.
create table if not exists public.premium (
  user_id uuid primary key references auth.users on delete cascade,
  active boolean not null default false,
  until timestamptz,
  updated_at timestamptz not null default now()
);

-- Each person can only read their own rows, and nobody can change them from the app
alter table public.usage enable row level security;
alter table public.premium enable row level security;
drop policy if exists "read my usage" on public.usage;
drop policy if exists "read my premium" on public.premium;
create policy "read my usage" on public.usage for select using ((select auth.uid()) = user_id);
create policy "read my premium" on public.premium for select using ((select auth.uid()) = user_id);

-- How many free messages a day. Change the 30 here and in config.js together.
create or replace function public.kova_free_messages() returns int language sql immutable set search_path = '' as $$ select 30 $$;

create or replace function public.kova_has_premium(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.active and (p.until is null or p.until > now())
                   from public.premium p where p.user_id = person), false)
$$;

-- What the app shows: your plan and how many messages you used today
create or replace function public.kova_status() returns json
language plpgsql stable security definer set search_path = '' as $$
declare
  person uuid := auth.uid();
  premium boolean;
  until timestamptz;
  used int;
  pictures int;
begin
  if person is null then raise exception 'Sign in first'; end if;
  premium := public.kova_has_premium(person);
  select p.until into until from public.premium p where p.user_id = person;
  select u.used into used from public.usage u where u.user_id = person and u.day = (now() at time zone 'utc')::date;
  select p.made into pictures from public.pictures p where p.user_id = person and p.day = (now() at time zone 'utc')::date;
  return json_build_object('premium', premium, 'until', until, 'used', coalesce(used, 0),
                           'limit', public.kova_free_messages(),
                           'pictures', coalesce(pictures, 0), 'picture_limit', public.kova_picture_limit(premium));
end $$;

-- Pictures made each day. Free accounts get 3 a day; Premium has no limit (they are still counted).
-- The picture maker (Cloudflare) is free up to about 170 pictures a day for the whole app.
-- Change 3 in kova_picture_limit below.
create table if not exists public.pictures (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  made int not null default 0,
  primary key (user_id, day)
);
alter table public.pictures enable row level security;
drop policy if exists "read my pictures" on public.pictures;
create policy "read my pictures" on public.pictures for select using ((select auth.uid()) = user_id);

-- The Online brain (Cloudflare) answers for phones that can't run KOVA's brain inside.
-- Every call to it counts here, so nobody can use it without limit. Change 180 and 600 here.
create table if not exists public.cloud (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  calls int not null default 0,
  primary key (user_id, day)
);
alter table public.cloud enable row level security;
drop policy if exists "read my cloud" on public.cloud;
create policy "read my cloud" on public.cloud for select using ((select auth.uid()) = user_id);

-- Pictures a day: 3 for free accounts, and null (no limit) for Premium
create or replace function public.kova_picture_limit(premium boolean) returns int
language sql immutable set search_path = '' as $$ select case when premium then null else 3 end $$;

-- Old days are not needed: this keeps the last 40 days
create or replace function public.kova_forget_old_days() returns void language sql security definer set search_path = '' as $$
  delete from public.usage where day < (now() at time zone 'utc')::date - 40;
  delete from public.pictures where day < (now() at time zone 'utc')::date - 40;
  delete from public.cloud where day < (now() at time zone 'utc')::date - 40;
$$;
revoke all on function public.kova_forget_old_days() from public, anon, authenticated;

-- Counts one message, if there is one left today (or always, with Premium)
create or replace function public.use_message() returns json
language plpgsql volatile security definer set search_path = '' as $$
declare
  person uuid := auth.uid();
  today date := (now() at time zone 'utc')::date;
  free int := public.kova_free_messages();
  now_used int;
begin
  if person is null then raise exception 'Sign in first'; end if;
  if public.kova_has_premium(person) then
    return json_build_object('premium', true, 'allowed', true, 'used', 0, 'limit', free,
                             'until', (select p.until from public.premium p where p.user_id = person));
  end if;
  if random() < 0.01 then perform public.kova_forget_old_days(); end if;  -- tidy up now and then
  insert into public.usage (user_id, day, used) values (person, today, 0) on conflict do nothing;
  update public.usage set used = used + 1
    where user_id = person and day = today and used < free
    returning used into now_used;
  if now_used is null then  -- no messages left today
    select u.used into now_used from public.usage u where u.user_id = person and u.day = today;
    return json_build_object('premium', false, 'allowed', false, 'used', now_used, 'limit', free);
  end if;
  return json_build_object('premium', false, 'allowed', true, 'used', now_used, 'limit', free);
end $$;

-- One picture, if there is one left today (always, with Premium). Only the kova-premium function calls these.
create or replace function public.use_picture(person uuid) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'utc')::date;
  most int := public.kova_picture_limit(public.kova_has_premium(person));  -- null: no limit (Premium)
  now_made int;
begin
  insert into public.pictures (user_id, day, made) values (person, today, 0) on conflict do nothing;
  update public.pictures set made = made + 1
    where user_id = person and day = today and (most is null or made < most)
    returning made into now_made;
  if now_made is null then
    return json_build_object('allowed', false, 'made', most, 'limit', most);
  end if;
  return json_build_object('allowed', true, 'made', now_made, 'limit', most);
end $$;

-- When the picture maker fails, the picture doesn't count
create or replace function public.give_back_picture(person uuid) returns void
language sql volatile security definer set search_path = '' as $$
  update public.pictures set made = greatest(made - 1, 0)
    where user_id = person and day = (now() at time zone 'utc')::date
$$;
revoke all on function public.use_picture(uuid) from public, anon, authenticated;
revoke all on function public.give_back_picture(uuid) from public, anon, authenticated;
grant execute on function public.use_picture(uuid) to service_role;
grant execute on function public.give_back_picture(uuid) to service_role;

-- Only people who signed in can use these, and only for themselves
revoke all on function public.kova_status() from public, anon;
revoke all on function public.use_message() from public, anon;
revoke all on function public.kova_has_premium(uuid) from public, anon, authenticated;
grant execute on function public.kova_status() to authenticated;
grant execute on function public.use_message() to authenticated;


-- One call to the Online brain. answer = true for an answer the person sees (it needs a free message left)
create or replace function public.use_cloud(person uuid, answer boolean) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'utc')::date;
  premium boolean := public.kova_has_premium(person);
  most int := case when premium then 600 else 180 end;
  used int;
  now_calls int;
begin
  if answer and not premium then
    select u.used into used from public.usage u where u.user_id = person and u.day = today;
    if coalesce(used, 0) >= public.kova_free_messages() then
      return json_build_object('allowed', false, 'why', 'messages');
    end if;
  end if;
  insert into public.cloud (user_id, day, calls) values (person, today, 0) on conflict do nothing;
  update public.cloud set calls = calls + 1
    where user_id = person and day = today and calls < most
    returning calls into now_calls;
  if now_calls is null then
    return json_build_object('allowed', false, 'why', 'calls');
  end if;
  return json_build_object('allowed', true, 'calls', now_calls, 'limit', most);
end $$;
revoke all on function public.use_cloud(uuid, boolean) from public, anon, authenticated;
grant execute on function public.use_cloud(uuid, boolean) to service_role;
