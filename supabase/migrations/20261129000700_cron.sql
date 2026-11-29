-- Kibo — 7/7: bakım işleri (pg_cron, Supabase ücretsiz katmanda mevcut).
-- pg_cron yoksa işler kurulmaz; aynı temizlik `private.maintenance()` ile elle/başka zamanlayıcıyla
-- (ör. GitHub Actions + service_role RPC) çalıştırılabilir — docs/supabase.md "Bakım".

create or replace function private.maintenance()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  k integer;
  c integer;
  t integer;
  rl integer;
  lb integer;
  rm integer;
begin
  -- Tuş günlükleri 90 gün (biyometrik veri olabilir, PLAN §7)
  delete from public.keylogs where created_at < now() - interval '90 days';
  get diagnostics k = row_count;
  -- Süresi dolan meydan okumalar (30 gün)
  delete from public.challenges where expires_at < now();
  get diagnostics c = row_count;
  -- Jetonlar: normal → 2 gün sonra; günlük → gün bittikten 2 gün sonra (tek-jeton kuralı o gün
  -- boyunca korunur; sonrasında results_one_daily kısıtı yeterli)
  delete from public.test_tokens
  where (daily_date is null and expires_at < now() - interval '2 days')
     or (daily_date is not null and daily_date < private.utc_today() - 2);
  get diagnostics t = row_count;
  -- Hız sınırı pencereleri
  delete from public.rate_limits where window_start < now() - interval '2 days';
  get diagnostics rl = row_count;
  -- Eski günlük (60 gün) / haftalık (1 yıl) liderlik periyotları
  delete from public.leaderboard_entries
  where (period like 'day:%' and to_date(substr(period, 5), 'YYYY-MM-DD') < private.utc_today() - 60)
     or (period like 'week:%' and created_at < now() - interval '400 days');
  get diagnostics lb = row_count;
  -- Terk edilmiş odalar
  delete from public.rooms where created_at < now() - interval '1 day';
  get diagnostics rm = row_count;
  return jsonb_build_object('keylogs', k, 'challenges', c, 'tokens', t, 'rate_limits', rl,
                            'leaderboard', lb, 'rooms', rm);
end
$$;
revoke execute on function private.maintenance() from public, anon, authenticated;

-- service_role'ün REST'ten çağırabilmesi için ince public sarmalayıcı (pg_cron yoksa yedek yol).
create or replace function public.run_maintenance()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.maintenance() || jsonb_build_object(
    'daily_top10', public.award_daily_top10(private.utc_today() - 1)
  )
$$;
revoke execute on function public.run_maintenance() from public, anon, authenticated;
grant execute on function public.run_maintenance() to service_role;

do $$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    raise notice 'pg_cron yok — bakım işleri kurulmadı (public.run_maintenance elle çağrılmalı)';
    return;
  end if;
  create extension if not exists pg_cron;
  -- Aynı adla schedule çağrısı mevcut işi günceller (tekrar çalıştırılabilir).
  perform cron.schedule('kibo-maintenance', '17 3 * * *', 'select private.maintenance()');
  perform cron.schedule(
    'kibo-daily-top10', '5 0 * * *',
    'select public.award_daily_top10(((now() at time zone ''utc'')::date) - 1)'
  );
end
$$;
