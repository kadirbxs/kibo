-- İnceleme düzeltmeleri.

-- ---------------------------------------------------------------- challenges
-- Tablo artık doğrudan okunamaz (tümünü listelemek = herkesin tohum/tuş günlüğü). Link sahibi
-- yalnız kimlikle tek satır okur: public.get_challenge(id).
revoke select on table public.challenges from anon, authenticated;
drop policy if exists challenges_read on public.challenges;

create or replace function public.get_challenge(p_id text)
returns table (
  id text,
  creator uuid,
  config jsonb,
  seed bigint,
  keylog text,
  wpm numeric,
  accuracy numeric,
  verified boolean,
  created_at timestamptz,
  expires_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.creator, c.config, c.seed, c.keylog, c.wpm, c.accuracy, c.verified, c.created_at, c.expires_at
  from public.challenges c
  where c.id = p_id
    and p_id ~ '^[A-Za-z0-9]{8}$'
    and c.expires_at > now()
$$;
revoke execute on function public.get_challenge(text) from public;
grant execute on function public.get_challenge(text) to anon, authenticated;

-- Savunma katmanı: bitmemiş (bugün/gelecek, UTC) bir günlüğün tohumuyla meydan okuma yazılamaz.
create or replace function private.challenges_no_live_daily_seed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.daily_challenges d
    where d.seed = new.seed and d.date >= private.utc_today()
  ) then
    raise exception 'daily_seed_secret' using errcode = '42501';
  end if;
  return new;
end
$$;
revoke execute on function private.challenges_no_live_daily_seed() from public, anon, authenticated;
drop trigger if exists challenges_no_live_daily_seed on public.challenges;
create trigger challenges_no_live_daily_seed before insert on public.challenges
  for each row execute function private.challenges_no_live_daily_seed();

-- ---------------------------------------------------------------- rooms
-- Tohum lobide üyelere görünmemeli; yalnız geri sayımdan sonra start-test jetonuyla verilir.
revoke select on table public.rooms from authenticated;
grant select (id, host, config, status, max_players, created_at, started_at) on table public.rooms to authenticated;

-- ---------------------------------------------------------------- test_tokens
-- Oda başına kullanıcıya TEK jeton (tek sonuç). Eski kopyalar varsa en yenisi kalır.
delete from public.test_tokens t
using public.test_tokens n
where t.room_id is not null
  and n.room_id = t.room_id
  and n.user_id = t.user_id
  and (n.issued_at, n.id) > (t.issued_at, t.id);
create unique index if not exists test_tokens_room_once_idx on public.test_tokens (user_id, room_id)
  where room_id is not null;
