-- RFAS (Requorion Federal Administration System) — backend v2
-- Jalankan SELURUH file ini di Supabase → SQL Editor. Aman dijalankan ulang (data tidak dihapus).
--
-- Cara kerja keamanan:
--  * Tabel TIDAK bisa dibaca/ditulis langsung dari internet (RLS aktif tanpa policy, hak akses dicabut).
--  * Semua akses lewat fungsi (RPC). Publik hanya boleh membaca data ekonomi dan berita yang sudah terbit.
--  * Admin masuk dengan ID Admin + kata sandi → mendapat token sesi 8 jam. Setiap perubahan wajib membawa token.
--  * Kata sandi disimpan sebagai hash bcrypt. 5 kali salah → akun terkunci 15 menit.
--  * Setiap perubahan tercatat di rfas_audit (siapa, kapan, apa).

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- Bersihkan rancangan Fase 1 lama (login Supabase Auth). Aman: tabel-tabel itu hanya contoh dan belum dipakai situs.
drop table if exists public.member_states cascade;
drop table if exists public.audit_log cascade;
drop table if exists public.admin_roles cascade;
drop function if exists public.rfas_has_role(text[]);
drop function if exists public.rfas_role();
drop function if exists public.rfas_audit();
drop function if exists public.rfas_touch();

-- 1. Tabel ---------------------------------------------------------------------
create table if not exists public.rfas_admins (
  admin_key text primary key check (admin_key ~ '^RQ-[A-Z0-9]{3}-[0-9]{4}\(A\)$'),
  admin_id text not null,
  display_name text not null default '',
  pass_hash text,                          -- null = kata sandi belum diatur, belum bisa masuk
  failed int not null default 0,
  locked_until timestamptz,
  active boolean not null default true,
  last_login timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.rfas_sessions (
  token_hash text primary key,
  admin_key text not null references public.rfas_admins(admin_key) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.rfas_settings (
  id int primary key default 1 check (id = 1),
  base_income numeric check (base_income is null or base_income > 0),
  provisional_base numeric not null default 25000 check (provisional_base > 0),
  infl_on boolean not null default false,
  infl_rate numeric not null default 0 check (infl_rate >= 0 and infl_rate <= 10000),
  updated_label text not null default '',
  model jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.rfas_settings (id, model) values (1, '{
  "indicators": [
    {"id":"industry","good":15,"bad":-10},{"id":"trade","good":12,"bad":-10},{"id":"infra","good":10,"bad":-8},
    {"id":"hr","good":8,"bad":-7},{"id":"stability","good":5,"bad":-10},{"id":"external","good":10,"bad":-15}],
  "health": {"base":70,"adjWeight":0.5,"inflationWeight":0.5},
  "bands": [
    {"min":80,"id":"prosperity","color":"#2FBF71"},{"min":60,"id":"stable","color":"#9AD14F"},
    {"min":40,"id":"warning","color":"#E6C229"},{"min":20,"id":"recession","color":"#F28C28"},
    {"min":0,"id":"depression","color":"#D63B3B"}]
}'::jsonb) on conflict (id) do nothing;

create table if not exists public.rfas_inflation_history (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  date_label text not null default '',
  infl_on boolean not null,
  rate numeric not null,
  note text not null default '',
  actor text
);

create table if not exists public.rfas_assessments (
  country_id text primary key check (country_id ~ '^RQ-[A-Z0-9]{3}-[0-9]{4}$'),
  industry text not null default 'normal' check (industry in ('good','normal','bad')),
  trade text not null default 'normal' check (trade in ('good','normal','bad')),
  infra text not null default 'normal' check (infra in ('good','normal','bad')),
  hr text not null default 'normal' check (hr in ('good','normal','bad')),
  stability text not null default 'normal' check (stability in ('good','normal','bad')),
  ext text not null default 'normal' check (ext in ('good','normal','bad')),
  note text not null default '' check (length(note) <= 500),
  satisfaction smallint check (satisfaction between 0 and 100),   -- Indeks Kepuasan Federasi (0-100), null = belum dinilai
  updated_at timestamptz not null default now(),
  updated_by text
);

create table if not exists public.rfas_news (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'draft' check (status in ('draft','published')),
  featured boolean not null default false,
  cat text not null check (cat in ('announcement','government','science','diplomacy','civilization','statenews','statearchive','doctrine','economy')),
  country text not null default '' check (length(country) <= 120),
  date_label text not null default '' check (length(date_label) <= 40),
  title_id text not null default '' check (length(title_id) <= 300),
  sub_id text not null default '' check (length(sub_id) <= 400),
  body_id text not null default '' check (length(body_id) <= 40000),
  title_en text not null default '' check (length(title_en) <= 300),
  sub_en text not null default '' check (length(sub_en) <= 400),
  body_en text not null default '' check (length(body_en) <= 40000),
  author text not null default '' check (length(author) <= 120),
  image_url text not null default '' check (length(image_url) <= 600),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  created_by text,
  updated_by text
);

create table if not exists public.rfas_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  admin_id text,
  action text not null,
  target text,
  detail jsonb
);

-- 2. Kunci semua tabel dari akses langsung ---------------------------------------
do $$
declare t text;
begin
  foreach t in array array['rfas_admins','rfas_sessions','rfas_settings','rfas_inflation_history','rfas_assessments','rfas_news','rfas_audit'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- 3. Fungsi internal ---------------------------------------------------------------
create or replace function public.rfas_norm(p text) returns text
language sql immutable as $$ select upper(regexp_replace(coalesce(p,''), '\s+', '', 'g')) $$;

create or replace function public.rfas_pretty(p_key text) returns text
language sql immutable as $$ select regexp_replace(p_key, '\(A\)$', ' (A)') $$;

create or replace function public.rfas_log(p_key text, p_action text, p_target text, p_detail jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.rfas_audit(admin_id, action, target, detail)
  values (public.rfas_pretty(p_key), p_action, p_target, p_detail)
$$;

create or replace function public.rfas_auth(p_token text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare k text;
begin
  select s.admin_key into k
  from public.rfas_sessions s join public.rfas_admins a on a.admin_key = s.admin_key
  where s.token_hash = encode(digest(coalesce(p_token,''), 'sha256'), 'hex')
    and s.expires_at > now() and a.active;
  if k is null then raise exception 'SESSION_INVALID' using errcode = '28000'; end if;
  return k;
end $$;

create or replace function public.rfas_body(p_sub text, p_body text, p_author text) returns text
language sql immutable as $$
  select case when coalesce(p_sub,'') <> '' then '*' || replace(p_sub, '*', '') || E'*\n\n' else '' end
         || coalesce(p_body,'')
         || case when coalesce(p_author,'') <> '' then E'\n\n— ' || p_author else '' end
$$;

-- 4. Pengelolaan akun admin (dijalankan pemilik di SQL Editor; TIDAK bisa dipanggil dari internet) ----
create or replace function public.rfas_admin_upsert(p_id text, p_name text, p_pass text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare k text := public.rfas_norm(p_id);
begin
  if k !~ '^RQ-[A-Z0-9]{3}-[0-9]{4}\(A\)$' then raise exception 'Format ID Admin tidak valid: %', p_id; end if;
  if length(coalesce(p_pass,'')) < 10 then raise exception 'Kata sandi minimal 10 karakter'; end if;
  insert into public.rfas_admins(admin_key, admin_id, display_name, pass_hash)
  values (k, public.rfas_pretty(k), coalesce(p_name,''), crypt(p_pass, gen_salt('bf', 10)))
  on conflict (admin_key) do update
    set pass_hash = excluded.pass_hash, display_name = excluded.display_name,
        failed = 0, locked_until = null, active = true;
end $$;

-- 5. API publik (boleh dipanggil siapa saja) -----------------------------------------
create or replace function public.rfas_public_economy() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'currency', 'Tael Emas',
    'updated', s.updated_label,
    'baseIncome', s.base_income,
    'provisionalBaseIncome', s.provisional_base,
    'inflation', jsonb_build_object('on', s.infl_on, 'rate', s.infl_rate),
    'inflationHistory', coalesce((select jsonb_agg(jsonb_build_object('date', h.date_label, 'on', h.infl_on, 'rate', h.rate, 'note', h.note) order by h.id)
                                  from public.rfas_inflation_history h), '[]'::jsonb),
    'model', s.model,
    'assessments', coalesce((select jsonb_object_agg(a.country_id, jsonb_build_object(
        'industry', a.industry, 'trade', a.trade, 'infra', a.infra, 'hr', a.hr, 'stability', a.stability,
        'external', a.ext, 'note', a.note, 'sat', a.satisfaction)) from public.rfas_assessments a), '{}'::jsonb))
  from public.rfas_settings s where s.id = 1
$$;

create or replace function public.rfas_public_news() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'cats', jsonb_build_array(n.cat), 'country', n.country, 'date', n.date_label, 'hot', n.featured,
    'id', jsonb_build_array(n.title_id, public.rfas_body(n.sub_id, n.body_id, n.author)),
    'en', jsonb_build_array(
        coalesce(nullif(n.title_en, ''), n.title_id),
        case when n.body_en <> '' then public.rfas_body(n.sub_en, n.body_en, n.author)
             else public.rfas_body(n.sub_id, n.body_id, n.author) end),
    'img', n.image_url, 'dbid', n.id
  ) order by coalesce(n.published_at, n.created_at), n.created_at), '[]'::jsonb)
  from public.rfas_news n where n.status = 'published'
$$;

-- 6. Login / sesi -----------------------------------------------------------------------
-- Kegagalan login dikembalikan sebagai hasil (bukan exception) agar hitungan percobaan gagal tetap tersimpan.
create or replace function public.rfas_login(p_id text, p_pass text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare k text := public.rfas_norm(p_id); a public.rfas_admins%rowtype; tok text;
begin
  select * into a from public.rfas_admins where admin_key = k for update;
  if not found or not a.active or a.pass_hash is null then
    perform crypt(coalesce(p_pass,''), gen_salt('bf', 10));           -- samakan waktu respons
    return jsonb_build_object('ok', false, 'error', 'LOGIN_FAILED');
  end if;
  if a.locked_until is not null and a.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'LOCKED', 'until', a.locked_until);
  end if;
  if a.pass_hash <> crypt(coalesce(p_pass,''), a.pass_hash) then
    if a.failed + 1 >= 5 then
      update public.rfas_admins set failed = 0, locked_until = now() + interval '15 minutes' where admin_key = k;
      perform public.rfas_log(k, 'login_locked', null, null);
      return jsonb_build_object('ok', false, 'error', 'LOCKED', 'until', now() + interval '15 minutes');
    end if;
    update public.rfas_admins set failed = failed + 1 where admin_key = k;
    return jsonb_build_object('ok', false, 'error', 'LOGIN_FAILED');
  end if;
  delete from public.rfas_sessions where expires_at < now();
  tok := encode(gen_random_bytes(32), 'hex');
  insert into public.rfas_sessions(token_hash, admin_key, expires_at)
  values (encode(digest(tok, 'sha256'), 'hex'), k, now() + interval '8 hours');
  update public.rfas_admins set failed = 0, locked_until = null, last_login = now() where admin_key = k;
  perform public.rfas_log(k, 'login', null, null);
  return jsonb_build_object('ok', true, 'token', tok, 'admin_id', a.admin_id, 'name', a.display_name);
end $$;

create or replace function public.rfas_logout(p_token text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  delete from public.rfas_sessions where token_hash = encode(digest(coalesce(p_token,''), 'sha256'), 'hex');
end $$;

create or replace function public.rfas_change_password(p_token text, p_old text, p_new text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare k text := public.rfas_auth(p_token); a public.rfas_admins%rowtype;
begin
  select * into a from public.rfas_admins where admin_key = k;
  if a.pass_hash <> crypt(coalesce(p_old,''), a.pass_hash) then
    return jsonb_build_object('ok', false, 'error', 'WRONG_PASSWORD');
  end if;
  if length(coalesce(p_new,'')) < 10 then return jsonb_build_object('ok', false, 'error', 'TOO_SHORT'); end if;
  update public.rfas_admins set pass_hash = crypt(p_new, gen_salt('bf', 10)) where admin_key = k;
  -- sesi lain dicabut; sesi ini tetap hidup
  delete from public.rfas_sessions where admin_key = k and token_hash <> encode(digest(p_token, 'sha256'), 'hex');
  perform public.rfas_log(k, 'password_change', null, null);
  return jsonb_build_object('ok', true);
end $$;

-- 7. API admin (wajib token) ----------------------------------------------------------------
create or replace function public.rfas_admin_load(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare k text := public.rfas_auth(p_token);
begin
  return jsonb_build_object(
    'me', (select jsonb_build_object('admin_id', admin_id, 'name', display_name) from public.rfas_admins where admin_key = k),
    'economy', public.rfas_public_economy(),
    'news', coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at) from public.rfas_news n), '[]'::jsonb),
    'audit', coalesce((select jsonb_agg(to_jsonb(x) order by x.id desc) from (select * from public.rfas_audit order by id desc limit 40) x), '[]'::jsonb)
  );
end $$;

create or replace function public.rfas_set_inflation(p_token text, p_on boolean, p_rate numeric, p_date text, p_note text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare k text := public.rfas_auth(p_token); s public.rfas_settings%rowtype; changed boolean;
begin
  if p_on is null or p_rate is null or p_rate < 0 or p_rate > 10000 then raise exception 'INVALID_INFLATION'; end if;
  if length(coalesce(p_date,'')) > 40 or length(coalesce(p_note,'')) > 300 then raise exception 'TOO_LONG'; end if;
  select * into s from public.rfas_settings where id = 1 for update;
  changed := s.infl_on <> p_on or s.infl_rate <> p_rate;
  update public.rfas_settings set infl_on = p_on, infl_rate = p_rate,
         updated_label = coalesce(nullif(p_date,''), updated_label), updated_at = now() where id = 1;
  if changed then
    insert into public.rfas_inflation_history(date_label, infl_on, rate, note, actor)
    values (coalesce(p_date,''), p_on, p_rate, coalesce(p_note,''), public.rfas_pretty(k));
    perform public.rfas_log(k, 'inflation', null,
      jsonb_build_object('from', jsonb_build_object('on', s.infl_on, 'rate', s.infl_rate), 'to', jsonb_build_object('on', p_on, 'rate', p_rate), 'note', p_note));
  end if;
  return jsonb_build_object('changed', changed);
end $$;

create or replace function public.rfas_set_base_income(p_token text, p_value numeric) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare k text := public.rfas_auth(p_token); old numeric;
begin
  if p_value is not null and (p_value <= 0 or p_value > 1000000000) then raise exception 'INVALID_BASE_INCOME'; end if;
  select base_income into old from public.rfas_settings where id = 1 for update;
  update public.rfas_settings set base_income = p_value, updated_at = now() where id = 1;
  perform public.rfas_log(k, 'base_income', null, jsonb_build_object('from', old, 'to', p_value));
end $$;

create or replace function public.rfas_set_model(p_token text, p_model jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare k text := public.rfas_auth(p_token); i jsonb; b jsonb; n int;
begin
  if jsonb_typeof(p_model->'indicators') <> 'array' or jsonb_array_length(p_model->'indicators') <> 6 then raise exception 'INVALID_MODEL'; end if;
  for i in select * from jsonb_array_elements(p_model->'indicators') loop
    if (i->>'id') not in ('industry','trade','infra','hr','stability','external')
       or jsonb_typeof(i->'good') <> 'number' or jsonb_typeof(i->'bad') <> 'number'
       or (i->>'good')::numeric < 0 or (i->>'good')::numeric > 100 or (i->>'bad')::numeric > 0 or (i->>'bad')::numeric < -100 then
      raise exception 'INVALID_MODEL';
    end if;
  end loop;
  if jsonb_typeof(p_model->'health'->'base') <> 'number' or jsonb_typeof(p_model->'health'->'adjWeight') <> 'number'
     or jsonb_typeof(p_model->'health'->'inflationWeight') <> 'number' then raise exception 'INVALID_MODEL'; end if;
  if jsonb_typeof(p_model->'bands') <> 'array' or jsonb_array_length(p_model->'bands') <> 5 then raise exception 'INVALID_MODEL'; end if;
  for b in select * from jsonb_array_elements(p_model->'bands') loop
    if (b->>'id') not in ('prosperity','stable','warning','recession','depression') or jsonb_typeof(b->'min') <> 'number'
       or (b->>'color') !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'INVALID_MODEL'; end if;
  end loop;
  update public.rfas_settings set model = jsonb_build_object('indicators', p_model->'indicators', 'health', p_model->'health', 'bands', p_model->'bands'),
         updated_at = now() where id = 1;
  perform public.rfas_log(k, 'model', null, null);
end $$;

create or replace function public.rfas_set_assessment(p_token text, p_country text, p_ind jsonb, p_note text, p_sat int) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare k text := public.rfas_auth(p_token); c text := upper(trim(coalesce(p_country,''))); v text[]; old jsonb;
begin
  if c !~ '^RQ-[A-Z0-9]{3}-[0-9]{4}$' then raise exception 'INVALID_COUNTRY'; end if;
  if p_sat is not null and (p_sat < 0 or p_sat > 100) then raise exception 'INVALID_SATISFACTION'; end if;
  v := array(select coalesce(p_ind->>x, 'normal') from unnest(array['industry','trade','infra','hr','stability','external']) x);
  if exists (select 1 from unnest(v) y where y not in ('good','normal','bad')) then raise exception 'INVALID_INDICATOR'; end if;
  select to_jsonb(a) into old from public.rfas_assessments a where a.country_id = c;
  insert into public.rfas_assessments(country_id, industry, trade, infra, hr, stability, ext, note, satisfaction, updated_by)
  values (c, v[1], v[2], v[3], v[4], v[5], v[6], coalesce(left(p_note, 500), ''), p_sat, public.rfas_pretty(k))
  on conflict (country_id) do update set industry = excluded.industry, trade = excluded.trade, infra = excluded.infra,
    hr = excluded.hr, stability = excluded.stability, ext = excluded.ext, note = excluded.note,
    satisfaction = excluded.satisfaction, updated_by = excluded.updated_by, updated_at = now();
  perform public.rfas_log(k, 'assessment', c, jsonb_build_object('from', old, 'to', jsonb_build_object('ind', v, 'sat', p_sat)));
end $$;

create or replace function public.rfas_news_save(p_token text, p_news jsonb) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare k text := public.rfas_auth(p_token); nid uuid; st text := coalesce(p_news->>'status', 'draft'); me text := public.rfas_pretty(k);
begin
  if (p_news->>'cat') is null then raise exception 'INVALID_CATEGORY'; end if;
  if st not in ('draft','published') then raise exception 'INVALID_STATUS'; end if;
  if st = 'published' and coalesce(btrim(p_news->>'title_id'), '') = '' then raise exception 'TITLE_REQUIRED'; end if;
  if nullif(p_news->>'id', '') is null then
    insert into public.rfas_news(status, featured, cat, country, date_label, title_id, sub_id, body_id, title_en, sub_en, body_en, author, image_url,
                                 published_at, created_by, updated_by)
    values (st, coalesce((p_news->>'featured')::boolean, false), p_news->>'cat', coalesce(p_news->>'country', ''), coalesce(p_news->>'date_label', ''),
            coalesce(p_news->>'title_id', ''), coalesce(p_news->>'sub_id', ''), coalesce(p_news->>'body_id', ''),
            coalesce(p_news->>'title_en', ''), coalesce(p_news->>'sub_en', ''), coalesce(p_news->>'body_en', ''),
            coalesce(p_news->>'author', ''), coalesce(p_news->>'image_url', ''),
            case when st = 'published' then now() end, me, me)
    returning id into nid;
    perform public.rfas_log(k, 'news_create', nid::text, jsonb_build_object('status', st, 'title', p_news->>'title_id'));
  else
    nid := (p_news->>'id')::uuid;
    update public.rfas_news set status = st, featured = coalesce((p_news->>'featured')::boolean, false), cat = p_news->>'cat',
      country = coalesce(p_news->>'country', ''), date_label = coalesce(p_news->>'date_label', ''),
      title_id = coalesce(p_news->>'title_id', ''), sub_id = coalesce(p_news->>'sub_id', ''), body_id = coalesce(p_news->>'body_id', ''),
      title_en = coalesce(p_news->>'title_en', ''), sub_en = coalesce(p_news->>'sub_en', ''), body_en = coalesce(p_news->>'body_en', ''),
      author = coalesce(p_news->>'author', ''), image_url = coalesce(p_news->>'image_url', ''),
      published_at = case when st = 'published' then coalesce(published_at, now()) else null end,
      updated_at = now(), updated_by = me
    where id = nid;
    if not found then raise exception 'NEWS_NOT_FOUND'; end if;
    perform public.rfas_log(k, 'news_update', nid::text, jsonb_build_object('status', st, 'title', p_news->>'title_id'));
  end if;
  return nid;
end $$;

create or replace function public.rfas_news_set(p_token text, p_id uuid, p_status text, p_featured boolean) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare k text := public.rfas_auth(p_token);
begin
  if p_status not in ('draft','published') then raise exception 'INVALID_STATUS'; end if;
  update public.rfas_news set status = p_status, featured = coalesce(p_featured, featured),
         published_at = case when p_status = 'published' then coalesce(published_at, now()) else null end,
         updated_at = now(), updated_by = public.rfas_pretty(k)
  where id = p_id;
  if not found then raise exception 'NEWS_NOT_FOUND'; end if;
  perform public.rfas_log(k, 'news_status', p_id::text, jsonb_build_object('status', p_status, 'featured', p_featured));
end $$;

create or replace function public.rfas_news_delete(p_token text, p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare k text := public.rfas_auth(p_token); t text;
begin
  select title_id into t from public.rfas_news where id = p_id;
  delete from public.rfas_news where id = p_id;
  if not found then raise exception 'NEWS_NOT_FOUND'; end if;
  perform public.rfas_log(k, 'news_delete', p_id::text, jsonb_build_object('title', t));
end $$;

-- 8. Hak eksekusi: cabut semua dulu, lalu buka hanya yang memang untuk publik/admin ---------
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'rfas\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

grant execute on function
  public.rfas_public_economy(), public.rfas_public_news(),
  public.rfas_login(text, text), public.rfas_logout(text), public.rfas_change_password(text, text, text),
  public.rfas_admin_load(text),
  public.rfas_set_inflation(text, boolean, numeric, text, text), public.rfas_set_base_income(text, numeric),
  public.rfas_set_model(text, jsonb), public.rfas_set_assessment(text, text, jsonb, text, int),
  public.rfas_news_save(text, jsonb), public.rfas_news_set(text, uuid, text, boolean), public.rfas_news_delete(text, uuid)
to anon, authenticated;
