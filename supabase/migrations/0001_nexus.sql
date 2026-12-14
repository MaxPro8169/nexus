-- Nexus: Datenbank, Zugriffsschutz (RLS), Push-Abos und Zeitplan für Mitteilungen
create extension if not exists pgcrypto;

-- Alle Einträge (Aufgaben, Termine, Notizen, Einstellungen …) im selben Format wie in der App
create table if not exists public.items (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null,
  k text not null,
  data jsonb not null default '{}'::jsonb,
  upd bigint not null,
  del boolean not null default false,
  srv timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);
create index if not exists items_srv on public.items (user_id, srv);
create index if not exists items_k on public.items (user_id, k);

-- srv = Serverzeit jeder Änderung (für den Abgleich zwischen Geräten)
create or replace function public.nexus_touch() returns trigger language plpgsql as $$
begin new.srv := clock_timestamp(); return new; end $$;
drop trigger if exists items_touch on public.items;
create trigger items_touch before insert or update on public.items for each row execute function public.nexus_touch();

alter table public.items enable row level security;
drop policy if exists items_own on public.items;
create policy items_own on public.items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Push-Abos (ein Eintrag pro Gerät)
create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  sub jsonb not null,
  device text,
  created_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
drop policy if exists push_own on public.push_subs;
create policy push_own on public.push_subs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Interne Konfiguration: nur für den Server lesbar (RLS an, keine Regel = niemand von außen)
create table if not exists public.app_config (key text primary key, value text not null);
alter table public.app_config enable row level security;
insert into public.app_config (key, value) values ('cron_key', encode(gen_random_bytes(32), 'hex')) on conflict (key) do nothing;

-- Der erste angemeldete Nutzer wird Besitzer (nur er darf Jarvis benutzen)
create or replace function public.nexus_claim_owner() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.app_config (key, value) values ('owner', new.id::text) on conflict (key) do nothing;
  return new;
end $$;
drop trigger if exists nexus_owner on auth.users;
create trigger nexus_owner after insert on auth.users for each row execute function public.nexus_claim_owner();
insert into public.app_config (key, value) select 'owner', id::text from auth.users order by created_at limit 1 on conflict (key) do nothing;

create or replace function public.nexus_is_owner() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_config where key = 'owner' and value = auth.uid()::text);
$$;
revoke all on function public.nexus_is_owner() from public, anon;
grant execute on function public.nexus_is_owner() to authenticated;

-- Live-Updates zwischen Geräten
do $$ begin
  begin alter publication supabase_realtime add table public.items; exception when others then null; end;
end $$;
