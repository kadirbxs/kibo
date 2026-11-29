-- Kibo — 5/7: RPC'ler. İstemciye açık: set_username, leaderboard, profile_by_username,
-- create_room/join_room/leave_room/start_room. Yalnız service_role: consume_test_token,
-- apply_verified_result, award_daily_top10 (Edge Function'lar ve pg_cron çağırır).

-- ================================================================ kullanıcı adı

-- Sonuç: {"ok":true,"username":"..."} ya da {"ok":false,"error":"format|reserved|profane|taken|
-- cooldown|rate_limited|not_authenticated"}. Hata FIRLATMAZ: hız sınırı sayacı geri alınmasın.
create or replace function public.set_username(p_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  n text := lower(btrim(coalesce(p_name, '')));
  problem text;
  cur text;
  changed timestamptz;
begin
  if uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if not public.rate_limit_hit('set_username:' || uid::text, 3600, 10) then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  problem := private.username_problem(n);
  if problem is not null then
    return jsonb_build_object('ok', false, 'error', problem);
  end if;
  select p.username::text, p.username_changed_at into cur, changed
  from public.profiles p where p.id = uid and not p.banned for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if cur = n then
    return jsonb_build_object('ok', true, 'username', n);
  end if;
  -- ilk seçim serbest; sonraki değişiklikler 30 günde bir
  if cur is not null and changed is not null and changed > now() - interval '30 days' then
    return jsonb_build_object('ok', false, 'error', 'cooldown');
  end if;
  if exists (select 1 from public.profiles p where p.username::text = n and p.id <> uid) then
    return jsonb_build_object('ok', false, 'error', 'taken');
  end if;
  begin
    update public.profiles set username = n, username_changed_at = now() where id = uid;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'taken');
  end;
  return jsonb_build_object('ok', true, 'username', n);
end
$$;

-- ================================================================ liderlik

-- Sayfa satırları + (sayfada değilse) çağıranın kendi satırı; is_self ile işaretli.
-- Sıra: wpm ↓, doğruluk ↓, önce yapan önde. Yasaklılar ve kullanıcı adsızlar sayılmaz.
create or replace function public.leaderboard(
  p_board text,
  p_period text default 'all',
  p_country text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  rank bigint,
  user_id uuid,
  username text,
  display_name text,
  avatar_path text,
  country text,
  level integer,
  wpm numeric,
  accuracy numeric,
  result_id uuid,
  created_at timestamptz,
  is_self boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select
      least(greatest(coalesce(p_limit, 50), 1), 100) as lim,
      greatest(coalesce(p_offset, 0), 0) as off,
      upper(nullif(btrim(p_country), '')) as ctry
  ),
  ranked as (
    select
      row_number() over (order by e.wpm desc, e.accuracy desc, e.created_at asc) as rnk,
      e.user_id as uid, p.username::text as uname, p.display_name as dname, p.avatar_path as apath,
      e.country as ctry, p.level as lvl, e.wpm as w, e.accuracy as acc, e.result_id as rid,
      e.created_at as cat
    from public.leaderboard_entries e
    join public.profiles p on p.id = e.user_id
    cross join params
    where e.board = p_board
      and e.period = p_period
      and (params.ctry is null or e.country = params.ctry)
      and not p.banned
      and p.username is not null
  )
  select r.rnk, r.uid, r.uname, r.dname, r.apath, r.ctry, r.lvl, r.w, r.acc, r.rid, r.cat,
         coalesce(r.uid = auth.uid(), false)
  from ranked r cross join params
  where (r.rnk > params.off and r.rnk <= params.off + params.lim) or r.uid = auth.uid()
  order by r.rnk
$$;

-- ================================================================ profil

create or replace function public.profile_by_username(p_username text)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'username', p.username::text,
    'display_name', p.display_name,
    'avatar_path', p.avatar_path,
    'country', p.country,
    'keyboard_layout', p.keyboard_layout,
    'xp', p.xp,
    'level', p.level,
    'verified_tests', p.verified_tests,
    'created_at', p.created_at,
    'followers', (select count(*) from public.follows f where f.followee = p.id),
    'following', (select count(*) from public.follows f where f.follower = p.id),
    'is_following', exists (
      select 1 from public.follows f where f.follower = auth.uid() and f.followee = p.id
    ),
    'personal_bests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'category', pb.category, 'wpm', pb.wpm, 'accuracy', pb.accuracy, 'raw', pb.raw,
        'consistency', pb.consistency, 'result_id', pb.result_id, 'created_at', pb.created_at
      ) order by pb.wpm desc)
      from public.personal_bests pb where pb.user_id = p.id
    ), '[]'::jsonb),
    'badges', coalesce((
      select jsonb_agg(jsonb_build_object('badge_id', ub.badge_id, 'awarded_at', ub.awarded_at)
        order by ub.awarded_at)
      from public.user_badges ub where ub.user_id = p.id
    ), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc)
      from (
        select r.id, r.mode, r.mode2, r.language, r.wordlist, r.wpm, r.accuracy, r.created_at
        from public.results r
        where r.user_id = p.id and r.status = 'verified'
        order by r.created_at desc
        limit 10
      ) x
    ), '[]'::jsonb)
  )
  from public.profiles p
  where p.username::text = lower(btrim(p_username)) and not p.banned
$$;

-- ================================================================ jeton tüketimi (service_role)

-- Atomik tek kullanım: yalnız ilk çağrı satırı döndürür; tekrar/süresi dolmuş → boş.
create or replace function public.consume_test_token(p_token_id uuid, p_user uuid)
returns setof public.test_tokens
language sql
security definer
set search_path = ''
as $$
  update public.test_tokens t
  set used_at = now()
  where t.id = p_token_id and t.user_id = p_user and t.used_at is null and t.expires_at > now()
  returning t.*
$$;

-- ================================================================ doğrulanmış sonucu uygula

-- submit-result doğrulanmış sonucu ekledikten sonra çağırır: XP/seviye, doğrulanmış test sayısı,
-- PB, (≥ 10 doğrulanmış test ise) liderlik girişleri ve rozetler — tek işlemde.
-- p_entries: [{"board": "...", "period": "..."}] (boards.ts boardEntries).
create or replace function public.apply_verified_result(
  p_result_id uuid,
  p_entries jsonb,
  p_pb_category text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.results%rowtype;
  prof public.profiles%rowtype;
  gained integer;
  prev_pb numeric;
  is_pb boolean := false;
  eligible boolean := false;
  e jsonb;
  boards text[] := '{}';
  new_badges text[] := '{}';
  langs integer := 0;
  days integer := 0;
begin
  select * into r from public.results where id = p_result_id for update;
  if not found then
    raise exception 'result_not_found';
  end if;
  if r.status <> 'verified' then
    select * into prof from public.profiles where id = r.user_id;
    return jsonb_build_object(
      'is_pb', false, 'xp_gained', 0, 'xp', prof.xp, 'level', prof.level,
      'verified_tests', prof.verified_tests, 'eligible', false, 'boards', '[]'::jsonb,
      'new_badges', '[]'::jsonb
    );
  end if;

  gained := private.xp_for(r.duration, r.accuracy);
  update public.profiles p
  set verified_tests = p.verified_tests + 1,
      xp = p.xp + gained,
      level = private.level_for_xp(p.xp + gained)
  where p.id = r.user_id
  returning * into prof;

  -- PB
  select pb.wpm into prev_pb from public.personal_bests pb
  where pb.user_id = r.user_id and pb.category = p_pb_category
  for update;
  if prev_pb is null or r.wpm > prev_pb then
    insert into public.personal_bests as pb (user_id, category, result_id, wpm, accuracy, raw, consistency, created_at)
    values (r.user_id, p_pb_category, r.id, r.wpm, r.accuracy, r.raw, r.consistency, r.created_at)
    on conflict (user_id, category) do update
      set result_id = excluded.result_id, wpm = excluded.wpm, accuracy = excluded.accuracy,
          raw = excluded.raw, consistency = excluded.consistency, created_at = excluded.created_at
      where excluded.wpm > pb.wpm;
    is_pb := true;
  end if;

  -- Liderlik (en az 10 doğrulanmış test, kullanıcı adı seçilmiş, yasaklı değil)
  eligible := prof.verified_tests >= 10 and not prof.banned and prof.username is not null;
  if eligible and jsonb_typeof(p_entries) = 'array' then
    for e in select value from jsonb_array_elements(p_entries) loop
      insert into public.leaderboard_entries as le
        (board, period, user_id, country, wpm, accuracy, result_id, created_at)
      values (e ->> 'board', e ->> 'period', r.user_id, prof.country, r.wpm, r.accuracy, r.id, r.created_at)
      on conflict (board, period, user_id) do update
        set wpm = excluded.wpm, accuracy = excluded.accuracy, result_id = excluded.result_id,
            created_at = excluded.created_at, country = excluded.country
        where excluded.wpm > le.wpm or (excluded.wpm = le.wpm and excluded.accuracy > le.accuracy);
      if not (e ->> 'board') = any (boards) then
        boards := array_append(boards, e ->> 'board');
      end if;
    end loop;
  end if;

  -- Rozetler
  if not exists (select 1 from public.user_badges ub where ub.user_id = r.user_id and ub.badge_id = 'polyglot_10') then
    select count(distinct x.language) into langs from public.results x
    where x.user_id = r.user_id and x.status = 'verified';
  end if;
  if not exists (select 1 from public.user_badges ub where ub.user_id = r.user_id and ub.badge_id = 'streak_7') then
    select count(distinct (x.created_at at time zone 'utc')::date) into days from public.results x
    where x.user_id = r.user_id and x.status = 'verified'
      and x.created_at >= ((private.utc_today() - 6)::timestamp at time zone 'utc');
  end if;

  with cand as (
    select unnest(array_remove(array[
      case when prof.verified_tests >= 1 then 'first_test' end,
      case when prof.verified_tests >= 100 then 'tests_100' end,
      case when r.wpm >= 100 then 'wpm_100' end,
      case when r.wpm >= 150 then 'wpm_150' end,
      case when r.wpm >= 200 then 'wpm_200' end,
      case when days >= 7 then 'streak_7' end,
      case when langs >= 10 then 'polyglot_10' end,
      case when prof.level >= 10 then 'level_10' end,
      case when prof.level >= 25 then 'level_25' end
    ]::text[], null)) as b
  ),
  ins as (
    insert into public.user_badges (user_id, badge_id, result_id)
    select r.user_id, cand.b, r.id from cand
    on conflict (user_id, badge_id) do nothing
    returning badge_id
  )
  select coalesce(array_agg(badge_id), '{}') into new_badges from ins;

  return jsonb_build_object(
    'is_pb', is_pb,
    'xp_gained', gained,
    'xp', prof.xp,
    'level', prof.level,
    'verified_tests', prof.verified_tests,
    'eligible', eligible,
    'boards', to_jsonb(boards),
    'new_badges', to_jsonb(new_badges)
  );
end
$$;

-- Günün ilk 10'u rozeti (pg_cron her gün dünü işler).
create or replace function public.award_daily_top10(p_date date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  insert into public.user_badges (user_id, badge_id, result_id)
  select x.user_id, 'daily_top10', x.result_id
  from (
    select le.user_id, le.result_id,
           row_number() over (partition by le.board order by le.wpm desc, le.accuracy desc, le.created_at) as rn
    from public.leaderboard_entries le
    join public.profiles p on p.id = le.user_id and not p.banned
    where le.board like 'daily-%' and le.period = 'day:' || to_char(p_date, 'YYYY-MM-DD')
  ) x
  where x.rn <= 10
  on conflict (user_id, badge_id) do nothing;
  get diagnostics n = row_count;
  return n;
end
$$;

-- ================================================================ canlı yarış odaları

-- 32-bit işaretsiz kripto tohum.
create or replace function private.random_seed()
returns bigint
language sql
volatile
set search_path = ''
as $$
  select ('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint
$$;

create or replace function private.valid_room_config(c jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(c) = 'object'
    and c ->> 'mode' in ('time', 'words')
    and coalesce(c ->> 'language', '') ~ '^[a-z]{2,3}$'
    and coalesce(c ->> 'wordlist', '') in ('200', '1k', '5k', '10k')
    and (c ->> 'mode' <> 'time' or coalesce(c ->> 'time', '') ~ '^(15|30|60|120)$')
    and (c ->> 'mode' <> 'words' or coalesce(c ->> 'words', '') ~ '^(10|25|50|100)$')
$$;

create or replace function public.create_room(p_config jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  code text;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea;
  i integer;
  tries integer := 0;
begin
  if uid is null or not exists (
    select 1 from public.profiles p where p.id = uid and not p.banned and p.username is not null
  ) then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  if not private.valid_room_config(p_config) then
    return jsonb_build_object('ok', false, 'error', 'bad_config');
  end if;
  if not public.rate_limit_hit('create_room:' || uid::text, 3600, 20) then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  loop
    tries := tries + 1;
    b := extensions.gen_random_bytes(6);
    code := '';
    for i in 0..5 loop
      code := code || substr(alphabet, (get_byte(b, i) % 32) + 1, 1);
    end loop;
    insert into public.rooms (id, host, config, seed)
    values (code, uid, p_config, private.random_seed())
    on conflict (id) do nothing;
    exit when found;
    if tries >= 5 then
      return jsonb_build_object('ok', false, 'error', 'server_error');
    end if;
  end loop;
  insert into public.room_players (room_id, user_id) values (code, uid);
  return jsonb_build_object('ok', true, 'id', code);
end
$$;

create or replace function public.join_room(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  rm public.rooms%rowtype;
  n integer;
begin
  if uid is null or not exists (
    select 1 from public.profiles p where p.id = uid and not p.banned and p.username is not null
  ) then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  select * into rm from public.rooms where id = upper(btrim(p_code)) for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if exists (select 1 from public.room_players rp where rp.room_id = rm.id and rp.user_id = uid) then
    return jsonb_build_object('ok', true, 'id', rm.id);
  end if;
  if rm.status <> 'lobby' then
    return jsonb_build_object('ok', false, 'error', 'room_unavailable');
  end if;
  select count(*) into n from public.room_players rp where rp.room_id = rm.id;
  if n >= rm.max_players then
    return jsonb_build_object('ok', false, 'error', 'room_full');
  end if;
  insert into public.room_players (room_id, user_id) values (rm.id, uid) on conflict do nothing;
  return jsonb_build_object('ok', true, 'id', rm.id);
end
$$;

create or replace function public.leave_room(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  rm public.rooms%rowtype;
  next_host uuid;
begin
  select * into rm from public.rooms where id = upper(btrim(p_code)) for update;
  if not found or uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  delete from public.room_players where room_id = rm.id and user_id = uid;
  select rp.user_id into next_host from public.room_players rp
  where rp.room_id = rm.id order by rp.joined_at limit 1;
  if next_host is null then
    delete from public.rooms where id = rm.id;
  elsif rm.host = uid then
    update public.rooms set host = next_host where id = rm.id;
  end if;
  return jsonb_build_object('ok', true);
end
$$;

-- Yalnız ev sahibi; 5 sn geri sayım (started_at = başlama anı). Jetonlar bu andan sonra verilir.
create or replace function public.start_room(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  rm public.rooms%rowtype;
begin
  select * into rm from public.rooms where id = upper(btrim(p_code)) for update;
  if not found or uid is null or rm.host <> uid then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if rm.status <> 'lobby' then
    return jsonb_build_object('ok', false, 'error', 'room_unavailable');
  end if;
  update public.rooms set status = 'countdown', started_at = now() + interval '5 seconds' where id = rm.id;
  return jsonb_build_object('ok', true, 'started_at', now() + interval '5 seconds');
end
$$;

-- ================================================================ yetkiler

revoke execute on all functions in schema private from public;
grant execute on function private.is_admin() to anon, authenticated;
grant execute on function private.utc_today() to anon, authenticated;
grant execute on function private.is_room_member(text) to anon, authenticated;

revoke execute on function public.set_username(text) from public, anon;
grant execute on function public.set_username(text) to authenticated;

revoke execute on function public.leaderboard(text, text, text, integer, integer) from public;
grant execute on function public.leaderboard(text, text, text, integer, integer) to anon, authenticated;

revoke execute on function public.profile_by_username(text) from public;
grant execute on function public.profile_by_username(text) to anon, authenticated;

revoke execute on function public.create_room(jsonb) from public, anon;
revoke execute on function public.join_room(text) from public, anon;
revoke execute on function public.leave_room(text) from public, anon;
revoke execute on function public.start_room(text) from public, anon;
grant execute on function public.create_room(jsonb) to authenticated;
grant execute on function public.join_room(text) to authenticated;
grant execute on function public.leave_room(text) to authenticated;
grant execute on function public.start_room(text) to authenticated;

revoke execute on function public.consume_test_token(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.apply_verified_result(uuid, jsonb, text) from public, anon, authenticated;
revoke execute on function public.award_daily_top10(date) from public, anon, authenticated;
grant execute on function public.consume_test_token(uuid, uuid) to service_role;
grant execute on function public.apply_verified_result(uuid, jsonb, text) to service_role;
grant execute on function public.award_daily_top10(date) to service_role;
