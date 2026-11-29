-- Kibo — 1/7: eklentiler, iç şema, yardımcılar, hız sınırı.
-- Tüm göçler tekrar çalıştırılabilir biçimde yazılır (if not exists / or replace / on conflict).
-- Güvenlik ilkesi: Supabase public şemadaki yeni tablo/fonksiyonlara anon+authenticated'a
-- varsayılan yetki verir; bu göçler her nesnede yetkiyi önce KALDIRIR, sonra en azını verir.

create extension if not exists citext with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- API'ye açılmayan (PostgREST yalnız `public`i sunar) iç yardımcılar.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to service_role;

-- Bundan sonra public'te oluşturulan fonksiyonlar varsayılan olarak herkese açık OLMASIN.
alter default privileges in schema public revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges in schema private revoke execute on functions from public;

-- ---------------------------------------------------------------- zaman / periyot (UTC)

create or replace function private.utc_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'utc')::date
$$;

-- 'all', 'day:YYYY-MM-DD', 'week:YYYY-Www' (ISO hafta) — src/lib/supabase/boards.ts periodKeys ile aynı.
create or replace function private.period_keys(ts timestamptz)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'all',
    'day:' || to_char(ts at time zone 'utc', 'YYYY-MM-DD'),
    'week:' || to_char(ts at time zone 'utc', 'IYYY-"W"IW')
  ]
$$;

-- ---------------------------------------------------------------- XP / seviye (boards.ts ile aynı)

create or replace function private.xp_for(duration numeric, accuracy numeric)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when duration is null or accuracy is null or duration <= 0 or accuracy <= 0 then 0
    else round(least(duration, 3600) * power(least(accuracy, 100) / 100.0, 2))::integer
  end
$$;

create or replace function private.level_for_xp(xp bigint)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case when xp is null or xp <= 0 then 1 else floor(sqrt(xp / 50.0))::integer + 1 end
$$;

-- ---------------------------------------------------------------- hız sınırı

create table if not exists public.rate_limits (
  key text not null check (char_length(key) <= 200),
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (key, window_start)
);
alter table public.rate_limits enable row level security;
revoke all on table public.rate_limits from anon, authenticated;

-- Sabit pencere sayacı: çağrıyı sayar, sınır içindeyse true. Atomik (upsert).
-- DİKKAT: çağıran işlem hata ile geri alınırsa sayaç da geri alınır → sınırlanan akışlar
-- hata fırlatmak yerine durum döndürmelidir (set_username gibi).
create or replace function public.rate_limit_hit(p_key text, p_window_seconds integer, p_max integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  w timestamptz;
  c integer;
begin
  if p_window_seconds is null or p_window_seconds <= 0 or p_max is null then
    raise exception 'bad rate limit arguments';
  end if;
  w := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.rate_limits as r (key, window_start, count)
  values (p_key, w, 1)
  on conflict (key, window_start) do update set count = r.count + 1
  returning r.count into c;
  return c <= p_max;
end
$$;
revoke execute on function public.rate_limit_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, integer, integer) to service_role;
