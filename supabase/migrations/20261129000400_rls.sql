-- Kibo — 4/7: RLS ve yetkiler. İlke: her tabloda RLS açık; anon/authenticated tablo yetkileri
-- önce TAMAMEN kaldırılır, sonra yalnız gereken sütun/işlem verilir (RLS'e ek savunma katmanı).
-- Sonuç/PB/liderlik/rozet/meydan okuma/oda/jeton yazmaları istemciden YOK: Edge Function'lar
-- service_role ile yazar (service_role RLS'i aşar), odalar SECURITY DEFINER RPC'lerle.

-- Politikalarda kullanılan iç yardımcılar anon/authenticated tarafından çağrılabilmeli.
grant usage on schema private to anon, authenticated;

create or replace function private.is_room_member(p_room text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.room_players rp where rp.room_id = p_room and rp.user_id = auth.uid()
  )
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'results', 'test_tokens', 'keylogs', 'personal_bests', 'leaderboard_entries',
    'daily_challenges', 'badges', 'user_badges', 'follows', 'challenges', 'reports', 'rate_limits',
    'rooms', 'room_players'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end
$$;
-- FORCE RLS kullanılmaz: tablo sahibi (postgres) RLS'e tabi değildir, böylece SECURITY DEFINER
-- fonksiyonlar (sahibi postgres) kendi denetimlerini yapıp yazabilir. service_role BYPASSRLS'lidir.

-- ---------------------------------------------------------------- profiles
-- Herkes okur (yasaklılar hariç; kendi satırı her zaman). Sahibi yalnız izinli sütunları günceller.
grant select on table public.profiles to anon, authenticated;
grant update (display_name, country, keyboard_layout, avatar_path) on table public.profiles to authenticated;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to anon, authenticated
  using (not banned or id = (select auth.uid()));

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid()) and not banned)
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------- results
-- Yalnız doğrulanmış satırlar (sahibi kendi işaretli/incelemedeki satırlarını da görür).
-- `seed` sütununa GRANT yok: bugünün günlük tohumu sızmasın (sahibi export-data ile alır).
grant select (
  id, user_id, mode, mode2, language, wordlist, flags, platform, ascii_tolerant, wpm, raw, accuracy,
  consistency, char_stats, duration, wordlist_version, generator_version, daily_date, room_id, status,
  created_at
) on table public.results to anon, authenticated;

drop policy if exists results_read on public.results;
create policy results_read on public.results for select to anon, authenticated
  using (status = 'verified' or user_id = (select auth.uid()) or (select private.is_admin()));

-- ---------------------------------------------------------------- test_tokens / rate_limits
-- İstemci erişimi yok (politika yok + yetki yok).

-- ---------------------------------------------------------------- keylogs
-- Sahibi her zaman; diğerleri yalnız doğrulanmış sonucun günlüğünü ve günlük meydan okumada
-- yalnız gün bittikten sonra (metin sızmasın).
grant select on table public.keylogs to anon, authenticated;

drop policy if exists keylogs_read on public.keylogs;
create policy keylogs_read on public.keylogs for select to anon, authenticated
  using (exists (
    select 1 from public.results r
    where r.id = keylogs.result_id
      and (
        r.user_id = (select auth.uid())
        or (select private.is_admin())
        or (r.status = 'verified' and (r.daily_date is null or r.daily_date < (select private.utc_today())))
      )
  ));

-- ---------------------------------------------------------------- personal_bests / leaderboard
grant select on table public.personal_bests to anon, authenticated;
drop policy if exists personal_bests_read on public.personal_bests;
create policy personal_bests_read on public.personal_bests for select to anon, authenticated
  using (true);

grant select on table public.leaderboard_entries to anon, authenticated;
drop policy if exists leaderboard_read on public.leaderboard_entries;
create policy leaderboard_read on public.leaderboard_entries for select to anon, authenticated
  using (true);

-- ---------------------------------------------------------------- daily_challenges
-- Tohum gün bitene (UTC) kadar gizli; geçmiş günler herkese açık (tekrar oynama/pratik).
grant select on table public.daily_challenges to anon, authenticated;
drop policy if exists daily_past_read on public.daily_challenges;
create policy daily_past_read on public.daily_challenges for select to anon, authenticated
  using (date < (select private.utc_today()));

-- ---------------------------------------------------------------- badges
grant select on table public.badges to anon, authenticated;
drop policy if exists badges_read on public.badges;
create policy badges_read on public.badges for select to anon, authenticated using (true);

grant select on table public.user_badges to anon, authenticated;
drop policy if exists user_badges_read on public.user_badges;
create policy user_badges_read on public.user_badges for select to anon, authenticated using (true);

-- ---------------------------------------------------------------- follows
grant select on table public.follows to anon, authenticated;
grant insert (follower, followee), delete on table public.follows to authenticated;

drop policy if exists follows_read on public.follows;
create policy follows_read on public.follows for select to anon, authenticated using (true);

drop policy if exists follows_insert_own on public.follows;
create policy follows_insert_own on public.follows for insert to authenticated
  with check (
    follower = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = followee and not p.banned and p.username is not null)
  );

drop policy if exists follows_delete_own on public.follows;
create policy follows_delete_own on public.follows for delete to authenticated
  using (follower = (select auth.uid()));

-- ---------------------------------------------------------------- challenges
-- Linki bilen herkes oynar (süresi dolmamışsa). Yazma yalnız create-challenge fonksiyonuyla.
grant select on table public.challenges to anon, authenticated;
drop policy if exists challenges_read on public.challenges;
create policy challenges_read on public.challenges for select to anon, authenticated
  using (expires_at > now());

-- ---------------------------------------------------------------- reports
-- Girişli kullanıcı bildirir (kendi adına, hız sınırlı); kendi bildirimlerini görür; admin hepsini
-- görür ve durumunu günceller.
grant insert (target_type, target_id, reporter, reason, details) on table public.reports to authenticated;
grant select on table public.reports to authenticated;
grant update (status, resolved_by, resolved_at) on table public.reports to authenticated;

drop policy if exists reports_insert_own on public.reports;
create policy reports_insert_own on public.reports for insert to authenticated
  with check (reporter = (select auth.uid()));

drop policy if exists reports_read on public.reports;
create policy reports_read on public.reports for select to authenticated
  using (reporter = (select auth.uid()) or (select private.is_admin()));

drop policy if exists reports_admin_update on public.reports;
create policy reports_admin_update on public.reports for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create or replace function private.reports_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.rate_limit_hit('report:' || auth.uid()::text, 3600, 20) then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  return new;
end
$$;
drop trigger if exists reports_rate_limit on public.reports;
create trigger reports_rate_limit before insert on public.reports
  for each row execute function private.reports_rate_limit();

-- ---------------------------------------------------------------- rooms
-- Oda ve oyuncu listesi yalnız odadakilere (tohum dahil). Yazma: create_room/join_room/... RPC'leri.
grant select on table public.rooms to authenticated;
drop policy if exists rooms_members_read on public.rooms;
create policy rooms_members_read on public.rooms for select to authenticated
  using ((select private.is_room_member(id)));

grant select on table public.room_players to authenticated;
drop policy if exists room_players_members_read on public.room_players;
create policy room_players_members_read on public.room_players for select to authenticated
  using ((select private.is_room_member(room_id)));
