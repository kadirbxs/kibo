-- Kibo — güvenlik denetimleri (RLS, sütun yetkileri, jeton, günlük, Storage).
-- STAGING projesinde, göçlerden sonra çalıştırın (prod'da DEĞİL; yine de her şey geri alınır):
--   psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls.sql
-- Başarısız denetim `RAISE EXCEPTION 'FAIL: ...'` ile durur; sonunda "ALL RLS CHECKS PASSED".
-- Rol taklidi: `set local role anon|authenticated` + `request.jwt.claims` (auth.uid() bunu okur).
-- Not: "400 wpm → flagged" ve sahte günlük denetimleri TS doğrulayıcıdadır
-- (tests/unit/supabase/verify.test.ts); burada veritabanı sınırları denetlenir.

begin;

-- ------------------------------------------------------------------ hazırlık (postgres olarak)
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data)
values
  ('11111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@test.invalid', '{"full_name":"Alice"}'),
  ('22222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@test.invalid', '{"full_name":"fuck you"}');

do $$
begin
  if not exists (select 1 from public.profiles where id = '11111111-1111-4111-8111-111111111111' and display_name = 'Alice') then
    raise exception 'FAIL: signup trigger did not create profile';
  end if;
  if (select display_name from public.profiles where id = '22222222-2222-4222-8222-222222222222') is not null then
    raise exception 'FAIL: profane OAuth display name was kept';
  end if;
end $$;

update public.profiles set username = 'alice_t' where id = '11111111-1111-4111-8111-111111111111';
update public.profiles set username = 'bob_t' where id = '22222222-2222-4222-8222-222222222222';

insert into public.results (id, user_id, mode, mode2, language, wordlist, platform, wpm, raw, accuracy, consistency, duration, wordlist_version, generator_version, seed, status)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'time', '60', 'en', '200', 'desktop', 80, 85, 97, 70, 60, 1, 1, 123, 'verified'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'time', '15', 'en', '200', 'desktop', 400, 400, 99, 90, 15, 1, 1, 456, 'flagged');

insert into public.daily_challenges (date, language, seed, config)
values ((now() at time zone 'utc')::date, 'en', 777, '{}'), ((now() at time zone 'utc')::date - 1, 'en', 778, '{}');

-- ------------------------------------------------------------------ anon
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

do $$
begin
  begin
    insert into public.results (user_id, mode, mode2, language, platform, wpm, raw, accuracy, consistency, duration, wordlist_version, generator_version, seed)
    values ('11111111-1111-4111-8111-111111111111', 'time', '60', 'en', 'desktop', 250, 250, 100, 100, 60, 1, 1, 1);
    raise exception 'FAIL: anon inserted a result';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.profiles set is_admin = true;
    raise exception 'FAIL: anon updated is_admin';
  exception when insufficient_privilege then null;
  end;

  begin
    perform seed from public.results limit 1;
    raise exception 'FAIL: anon can read results.seed';
  exception when insufficient_privilege then null;
  end;

  if (select count(*) from public.results) <> 1 then
    raise exception 'FAIL: anon sees non-verified results';
  end if;

  if exists (select 1 from public.daily_challenges where date = (now() at time zone 'utc')::date) then
    raise exception 'FAIL: today''s daily seed is readable';
  end if;
  if not exists (select 1 from public.daily_challenges where date = (now() at time zone 'utc')::date - 1) then
    raise exception 'FAIL: yesterday''s daily should be public';
  end if;

  begin
    perform 1 from public.test_tokens;
    raise exception 'FAIL: anon can read test_tokens';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.consume_test_token(gen_random_uuid(), gen_random_uuid());
    raise exception 'FAIL: anon can call consume_test_token';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.apply_verified_result('aaaaaaaa-0000-4000-8000-000000000001', '[]', 'x');
    raise exception 'FAIL: anon can call apply_verified_result';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.rate_limit_hit('x', 60, 1);
    raise exception 'FAIL: anon can call rate_limit_hit';
  exception when insufficient_privilege then null;
  end;

  -- liderlik okunabilir
  perform * from public.leaderboard('time60-en-200-desktop', 'all', null, 10, 0);
end $$;

reset role;

-- ------------------------------------------------------------------ authenticated (Bob)
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}';

do $$
declare
  n integer;
begin
  begin
    update public.profiles set is_admin = true where id = auth.uid();
    raise exception 'FAIL: user updated own is_admin';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.profiles set xp = 999999 where id = auth.uid();
    raise exception 'FAIL: user updated own xp';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.profiles set username = 'admin' where id = auth.uid();
    raise exception 'FAIL: user updated username directly';
  exception when insufficient_privilege then null;
  end;

  update public.profiles set display_name = 'Bobby', country = 'TR' where id = auth.uid();
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: user cannot update own display_name'; end if;

  update public.profiles set display_name = 'hacked' where id = '11111111-1111-4111-8111-111111111111';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: user updated someone else''s profile'; end if;

  begin
    update public.profiles set display_name = 'sh1t head' where id = auth.uid();
    raise exception 'FAIL: profane display name accepted';
  exception when invalid_parameter_value then null;
  end;

  begin
    update public.profiles set avatar_path = '11111111-1111-4111-8111-111111111111.webp' where id = auth.uid();
    raise exception 'FAIL: avatar_path pointing to another user accepted';
  exception when check_violation then null;
  end;

  begin
    insert into public.results (user_id, mode, mode2, language, platform, wpm, raw, accuracy, consistency, duration, wordlist_version, generator_version, seed)
    values (auth.uid(), 'time', '60', 'en', 'desktop', 250, 250, 100, 100, 60, 1, 1, 1);
    raise exception 'FAIL: user inserted a result';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.leaderboard_entries (board, period, user_id, wpm, accuracy, result_id)
    values ('time60-en-200-desktop', 'all', auth.uid(), 300, 100, 'aaaaaaaa-0000-4000-8000-000000000001');
    raise exception 'FAIL: user inserted a leaderboard entry';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.user_badges (user_id, badge_id) values (auth.uid(), 'wpm_200');
    raise exception 'FAIL: user awarded a badge';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.challenges (id, config, seed, keylog, wpm, accuracy, verified)
    values ('AAAAAAAA', '{}', 1, 'x', 200, 100, true);
    raise exception 'FAIL: user inserted a challenge';
  exception when insufficient_privilege then null;
  end;

  if exists (select 1 from public.results where id = 'aaaaaaaa-0000-4000-8000-000000000002') then
    raise exception 'FAIL: other user''s flagged result visible';
  end if;

  -- takip: kendi adına evet, başkası adına hayır
  insert into public.follows (follower, followee) values (auth.uid(), '11111111-1111-4111-8111-111111111111');
  begin
    insert into public.follows (follower, followee) values ('11111111-1111-4111-8111-111111111111', auth.uid());
    raise exception 'FAIL: follow inserted for another user';
  exception when insufficient_privilege then null;
  end;

  -- bildirim: kendi adına
  insert into public.reports (target_type, target_id, reporter, reason)
  values ('result', 'aaaaaaaa-0000-4000-8000-000000000001', auth.uid(), 'cheating');
  begin
    insert into public.reports (target_type, target_id, reporter, reason)
    values ('profile', 'x', '11111111-1111-4111-8111-111111111111', 'spam');
    raise exception 'FAIL: report inserted as another user';
  exception when insufficient_privilege then null;
  end;

  -- set_username RPC kuralları
  if (public.set_username('admin') ->> 'error') <> 'reserved' then raise exception 'FAIL: reserved name accepted'; end if;
  if (public.set_username('0r0spu') ->> 'error') <> 'profane' then raise exception 'FAIL: profane name accepted'; end if;
  if (public.set_username('alice_t') ->> 'error') <> 'taken' then raise exception 'FAIL: taken name accepted'; end if;

  -- Storage: başkasının avatarını yazamaz
  if to_regclass('storage.objects') is not null then
    begin
      insert into storage.objects (bucket_id, name, owner) values ('avatars', '11111111-1111-4111-8111-111111111111.webp', auth.uid());
      raise exception 'FAIL: wrote someone else''s avatar';
    exception when insufficient_privilege then null;
    end;
    begin
      insert into storage.objects (bucket_id, name, owner) values ('avatars', 'evil/' || auth.uid()::text || '.webp', auth.uid());
      raise exception 'FAIL: wrote avatar outside own path';
    exception when insufficient_privilege then null;
    end;
  end if;

  -- Oda: üye olmayan oda tohumunu göremez
  if exists (select 1 from public.rooms) then
    raise exception 'FAIL: non-member sees rooms';
  end if;
end $$;

reset role;

-- ------------------------------------------------------------------ jeton tek kullanım + günlük tek deneme
do $$
declare
  tid uuid;
  n integer;
begin
  insert into public.test_tokens (user_id, seed, mode, mode2, language, wordlist, config)
  values ('11111111-1111-4111-8111-111111111111', 1, 'time', '60', 'en', '200', '{}')
  returning id into tid;

  select count(*) into n from public.consume_test_token(tid, '22222222-2222-4222-8222-222222222222');
  if n <> 0 then raise exception 'FAIL: token consumed by another user'; end if;
  select count(*) into n from public.consume_test_token(tid, '11111111-1111-4111-8111-111111111111');
  if n <> 1 then raise exception 'FAIL: fresh token not consumable'; end if;
  select count(*) into n from public.consume_test_token(tid, '11111111-1111-4111-8111-111111111111');
  if n <> 0 then raise exception 'FAIL: token reuse accepted'; end if;

  insert into public.test_tokens (user_id, seed, mode, mode2, language, wordlist, config, expires_at)
  values ('11111111-1111-4111-8111-111111111111', 1, 'time', '60', 'en', '200', '{}', now() - interval '1 minute')
  returning id into tid;
  select count(*) into n from public.consume_test_token(tid, '11111111-1111-4111-8111-111111111111');
  if n <> 0 then raise exception 'FAIL: expired token accepted'; end if;

  insert into public.test_tokens (user_id, seed, mode, mode2, language, wordlist, config, daily_date)
  values ('11111111-1111-4111-8111-111111111111', 1, 'time', '60', 'en', '1k', '{}', (now() at time zone 'utc')::date);
  begin
    insert into public.test_tokens (user_id, seed, mode, mode2, language, wordlist, config, daily_date)
    values ('11111111-1111-4111-8111-111111111111', 2, 'time', '60', 'en', '1k', '{}', (now() at time zone 'utc')::date);
    raise exception 'FAIL: second daily token issued';
  exception when unique_violation then null;
  end;

  insert into public.results (user_id, mode, mode2, language, wordlist, platform, wpm, raw, accuracy, consistency, duration, wordlist_version, generator_version, seed, status, daily_date)
  values ('11111111-1111-4111-8111-111111111111', 'time', '60', 'en', '1k', 'desktop', 70, 75, 96, 70, 60, 1, 1, 9, 'verified', (now() at time zone 'utc')::date);
  begin
    insert into public.results (user_id, mode, mode2, language, wordlist, platform, wpm, raw, accuracy, consistency, duration, wordlist_version, generator_version, seed, status, daily_date)
    values ('11111111-1111-4111-8111-111111111111', 'time', '60', 'en', '1k', 'desktop', 90, 95, 98, 70, 60, 1, 1, 9, 'verified', (now() at time zone 'utc')::date);
    raise exception 'FAIL: second daily result accepted';
  exception when unique_violation then null;
  end;

  -- apply_verified_result: 10 doğrulanmış testten önce liderliğe yazmaz; flagged sonuç XP vermez
  if (public.apply_verified_result('aaaaaaaa-0000-4000-8000-000000000001',
        '[{"board":"time60-en-200-desktop","period":"all"}]', 'time:60:en:200:-:desktop') ->> 'eligible')::boolean then
    raise exception 'FAIL: leaderboard eligibility before 10 verified tests';
  end if;
  if exists (select 1 from public.leaderboard_entries where user_id = '11111111-1111-4111-8111-111111111111') then
    raise exception 'FAIL: leaderboard entry written before eligibility';
  end if;
  if (public.apply_verified_result('aaaaaaaa-0000-4000-8000-000000000002', '[]', 'time:15:en:200:-:desktop') ->> 'xp_gained')::int <> 0 then
    raise exception 'FAIL: flagged result granted XP';
  end if;
end $$;

select 'ALL RLS CHECKS PASSED' as result;

rollback;
