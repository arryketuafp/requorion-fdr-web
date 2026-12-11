-- RFAS Fase 1 — fondasi: peran administrator, audit log, daftar negara anggota.
-- Jalankan di Supabase → SQL Editor. Aman dijalankan ulang.

-- 1. Peran administrator ------------------------------------------------------
create table if not exists public.admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin','economic_admin','news_editor')),
  display_name text not null default '',
  created_at timestamptz not null default now()
);
alter table public.admin_roles enable row level security;

-- Fungsi bantu (security definer agar tidak memicu rekursi RLS)
create or replace function public.rfas_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.admin_roles where user_id = auth.uid()
$$;

create or replace function public.rfas_has_role(variadic roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.rfas_role() = any(roles), false)
$$;

drop policy if exists admin_roles_select on public.admin_roles;
create policy admin_roles_select on public.admin_roles for select to authenticated
  using (user_id = auth.uid() or public.rfas_has_role('super_admin'));

drop policy if exists admin_roles_write on public.admin_roles;
create policy admin_roles_write on public.admin_roles for all to authenticated
  using (public.rfas_has_role('super_admin'))
  with check (public.rfas_has_role('super_admin'));

-- 2. Audit log ----------------------------------------------------------------
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  actor_name text,
  action text not null,
  table_name text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb
);
alter table public.audit_log enable row level security;

-- Hanya admin yang boleh membaca. Tidak ada policy tulis: log hanya diisi trigger.
drop policy if exists audit_select on public.audit_log;
create policy audit_select on public.audit_log for select to authenticated
  using (public.rfas_has_role('super_admin','economic_admin','news_editor'));

create or replace function public.rfas_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare rid text; nm text;
begin
  select display_name into nm from public.admin_roles where user_id = auth.uid();
  if tg_op = 'DELETE' then
    rid := coalesce(to_jsonb(old)->>'key', to_jsonb(old)->>'id');
  else
    rid := coalesce(to_jsonb(new)->>'key', to_jsonb(new)->>'id');
  end if;
  insert into public.audit_log(actor, actor_name, action, table_name, record_id, old_data, new_data)
  values (
    auth.uid(), nm, tg_op, tg_table_name, rid,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end
  );
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create or replace function public.rfas_touch() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

-- 3. Negara anggota -----------------------------------------------------------
-- key = slug halaman negara (sama dengan Slug.of di assets/js/util.js); nama yang sama boleh ada di divisi berbeda (mis. USSR)
create table if not exists public.member_states (
  key text primary key,
  name text not null,
  division text not null check (division in ('alnitak','alnilam','mintaka')),
  leader text not null default '',
  race text not null default '',
  population bigint,          -- populasi dasar seperti di data.json (pertumbuhan per tahun dihitung situs)
  population_note text,       -- dipakai bila populasi di data.json bukan angka
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Untuk yang sudah menjalankan versi lama: ganti unik(name) menjadi unik(name, division).
alter table public.member_states drop constraint if exists member_states_name_key;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'member_states_name_division_key') then
    alter table public.member_states add constraint member_states_name_division_key unique (name, division);
  end if;
end $$;
alter table public.member_states enable row level security;

-- Daftar negara bersifat publik (sama dengan data.json); hanya admin yang boleh mengubah.
drop policy if exists member_states_read on public.member_states;
create policy member_states_read on public.member_states for select to anon, authenticated
  using (true);

drop policy if exists member_states_write on public.member_states;
create policy member_states_write on public.member_states for all to authenticated
  using (public.rfas_has_role('super_admin','economic_admin'))
  with check (public.rfas_has_role('super_admin','economic_admin'));

drop trigger if exists rfas_touch_member_states on public.member_states;
create trigger rfas_touch_member_states before update on public.member_states
  for each row execute function public.rfas_touch();

drop trigger if exists rfas_audit_member_states on public.member_states;
create trigger rfas_audit_member_states after insert or update or delete on public.member_states
  for each row execute function public.rfas_audit();

drop trigger if exists rfas_audit_admin_roles on public.admin_roles;
create trigger rfas_audit_admin_roles after insert or update or delete on public.admin_roles
  for each row execute function public.rfas_audit();

-- 4. Hak akses tabel (RLS tetap menjadi penjaga utama) -------------------------
revoke all on public.admin_roles, public.audit_log, public.member_states from anon, authenticated;
grant select on public.member_states to anon, authenticated;
grant insert, update, delete on public.member_states to authenticated;
grant select, insert, update, delete on public.admin_roles to authenticated;
grant select on public.audit_log to authenticated;
