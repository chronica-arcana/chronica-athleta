-- Keep-Alive: Aktivität auf Auth, Datenbank (lesen/schreiben), Speicher und Echtzeit, damit das kostenlose Projekt nicht pausiert wird.
-- Idempotent: kann mehrfach im SQL Editor ausgeführt werden.

-- 1) Schreibtabelle für den Ping-Benutzer ---------------------------------------------------
create table if not exists public.keepalive_activity (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists keepalive_activity_owner_idx on public.keepalive_activity (owner_id);
alter table public.keepalive_activity enable row level security;

drop policy if exists keepalive_activity_own on public.keepalive_activity;
create policy keepalive_activity_own on public.keepalive_activity for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

revoke all on public.keepalive_activity from anon;
revoke all on public.keepalive_activity from authenticated;
grant select, insert, update, delete on public.keepalive_activity to authenticated;
grant all on public.keepalive_activity to service_role;

drop trigger if exists keepalive_activity_touch on public.keepalive_activity;
create trigger keepalive_activity_touch before update on public.keepalive_activity for each row execute function public.touch_updated_at();

-- 2) Privater Speicher-Bucket "keepalive": jeder Benutzer nur in seinem eigenen Ordner -------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('keepalive', 'keepalive', false, 10240, array['text/plain'])
on conflict (id) do update set public = false, file_size_limit = 10240, allowed_mime_types = array['text/plain'];

drop policy if exists keepalive_select on storage.objects;
create policy keepalive_select on storage.objects for select to authenticated
  using (bucket_id = 'keepalive' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists keepalive_insert on storage.objects;
create policy keepalive_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'keepalive' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists keepalive_update on storage.objects;
create policy keepalive_update on storage.objects for update to authenticated
  using (bucket_id = 'keepalive' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'keepalive' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists keepalive_delete on storage.objects;
create policy keepalive_delete on storage.objects for delete to authenticated
  using (bucket_id = 'keepalive' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 3) Zustand der Funktion keepalive(): genau eine Zeile, für Benutzer nicht zugänglich ----------------
create table if not exists public.keepalive_state (
  id smallint primary key check (id = 1),
  last_ping timestamptz not null default now(),
  ping_count bigint not null default 0,
  rows_seen bigint not null default 0
);
alter table public.keepalive_state enable row level security;
revoke all on public.keepalive_state from anon;
revoke all on public.keepalive_state from authenticated;
grant all on public.keepalive_state to service_role;

-- 4) keepalive(): liest eine echte Anwendungstabelle, schreibt Zeitstempel + Zähler, gibt den Zeitstempel zurück ---
create or replace function public.keepalive() returns timestamptz
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_rows bigint;
begin
  select count(*) into v_rows from public.profiles;
  insert into public.keepalive_state (id, last_ping, ping_count, rows_seen) values (1, v_now, 1, v_rows)
  on conflict (id) do update set last_ping = excluded.last_ping, ping_count = public.keepalive_state.ping_count + 1, rows_seen = excluded.rows_seen;
  return v_now;
end $$;
revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
