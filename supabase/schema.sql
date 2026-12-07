-- Empathix users + usage tracking (admin screen). Applied to the Supabase project "empathix".
--
-- Security model: RLS is on for every table with no policies, so the public (anon) key cannot read
-- or write any table directly. The server (FRONT/server) calls only the three SECURITY DEFINER functions below:
--   track_register / track_event — write-only, validated, metadata only (no transcripts/recordings)
--   admin_data(password)         — returns users + events only for the right admin password
-- The admin password is stored only as a bcrypt hash in admin_config (set it with:
--   insert into admin_config(id, password_hash) values (1, extensions.crypt('<password>', extensions.gen_salt('bf')))
--   on conflict (id) do update set password_hash = excluded.password_hash;
-- ) and failed attempts are throttled.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  lang text not null default 'he',
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create table if not exists public.events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  type text not null,
  created_at timestamptz not null default now(),
  data jsonb
);
create index if not exists events_user_id_idx on public.events(user_id);
create index if not exists events_created_at_idx on public.events(created_at desc);

create table if not exists public.admin_config (
  id int primary key check (id = 1),
  password_hash text not null
);

create table if not exists public.admin_attempts (
  id bigint generated always as identity primary key,
  at timestamptz not null default now()
);

alter table public.users enable row level security;
alter table public.events enable row level security;
alter table public.admin_config enable row level security;
alter table public.admin_attempts enable row level security;

-- Register (or re-register) by email. Returns the user id.
create or replace function public.track_register(p_name text, p_email text, p_lang text)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  p_name := left(btrim(coalesce(p_name, '')), 80);
  p_email := left(lower(btrim(coalesce(p_email, ''))), 160);
  if length(p_name) < 2 or p_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'bad_registration';
  end if;
  if p_lang not in ('he', 'en', 'fr') then p_lang := 'he'; end if;
  insert into users(name, email, lang) values (p_name, p_email, p_lang)
  on conflict (email) do update set name = excluded.name, lang = excluded.lang, last_seen = now()
  returning id into uid;
  insert into events(user_id, type) values (uid, 'register');
  return uid;
end $$;

-- Record one usage event. Returns false when the user does not exist.
create or replace function public.track_event(p_user uuid, p_type text, p_data jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if p_type not in ('visit', 'sim_start', 'sim_end', 'feedback') then raise exception 'bad_event'; end if;
  if not exists (select 1 from users where id = p_user) then return false; end if;
  if p_data is not null and length(p_data::text) > 2000 then p_data := null; end if;
  insert into events(user_id, type, data) values (p_user, p_type, p_data);
  update users set last_seen = now() where id = p_user;
  return true;
end $$;

-- Admin data, only for the right password. Max 20 failed attempts per 15 minutes (all callers).
create or replace function public.admin_data(p_password text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare h text;
begin
  if (select count(*) from admin_attempts where at > now() - interval '15 minutes') >= 20 then
    raise exception 'too_many_attempts';
  end if;
  select password_hash into h from admin_config where id = 1;
  if h is null or p_password is null or extensions.crypt(p_password, h) <> h then
    insert into admin_attempts default values;
    return null;
  end if;
  delete from admin_attempts where at < now() - interval '1 day';
  return jsonb_build_object(
    'users', coalesce((select jsonb_agg(to_jsonb(u) order by u.created_at desc) from users u), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(to_jsonb(e) order by e.created_at desc)
                        from (select * from events order by created_at desc limit 20000) e), '[]'::jsonb)
  );
end $$;

revoke all on function public.track_register(text, text, text) from public;
revoke all on function public.track_event(uuid, text, jsonb) from public;
revoke all on function public.admin_data(text) from public;
grant execute on function public.track_register(text, text, text) to anon, service_role;
grant execute on function public.track_event(uuid, text, jsonb) to anon, service_role;
grant execute on function public.admin_data(text) to anon, service_role;
