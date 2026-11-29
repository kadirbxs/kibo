-- Kibo — 3/7: tablolar ve dizinler. RLS + yetkiler 4. göçte.

-- ================================================================ profiller

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  -- onboarding'e kadar null; yalnız set_username RPC'si yazar
  username extensions.citext unique,
  display_name text,
  -- Storage nesnesi `<id>.webp` + isteğe bağlı önbellek kırıcı `?v=<ms>`
  avatar_path text,
  country text,
  keyboard_layout text,
  xp bigint not null default 0,
  level integer not null default 1,
  verified_tests integer not null default 0,
  is_admin boolean not null default false,
  banned boolean not null default false,
  username_changed_at timestamptz,
  created_at timestamptz not null default now(),
  -- citext üzerinde `~` büyük/küçük harfe duyarsızdır → text'e çevirerek denetle
  constraint profiles_username_format check (username is null or username::text ~ '^[a-z0-9_]{3,20}$'),
  constraint profiles_display_name_len check (display_name is null or char_length(display_name) between 1 and 32),
  constraint profiles_avatar_own check (
    avatar_path is null or avatar_path ~ ('^' || id::text || '\.webp(\?v=[0-9]{1,13})?$')
  ),
  constraint profiles_country_iso check (country is null or country ~ '^[A-Z]{2}$'),
  constraint profiles_layout_format check (keyboard_layout is null or keyboard_layout ~ '^[a-z0-9-]{1,16}$'),
  constraint profiles_xp_nonneg check (xp >= 0 and level >= 1 and verified_tests >= 0)
);

-- Fonksiyonlar search_path='' ile çalışır (citext operatörleri görünmez) → aramalar text üzerinden.
-- Adlar her zaman küçük harf saklandığından text eşitliği citext ile aynı sonucu verir.
create index if not exists profiles_username_text_idx on public.profiles ((username::text));

-- Görünen ad: kırp, kontrol karakterlerini at, küfürse reddet. Hem kayıt tetikleyicisinde hem
-- istemci güncellemesinde çalışır.
create or replace function private.profiles_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.display_name is not null then
    new.display_name := nullif(btrim(regexp_replace(new.display_name, '[[:cntrl:]]', '', 'g')), '');
    if new.display_name is not null and private.is_profane(new.display_name) then
      raise exception 'display_name_profane' using errcode = '22023';
    end if;
  end if;
  return new;
end
$$;

drop trigger if exists profiles_before_write on public.profiles;
create trigger profiles_before_write
  before insert or update of display_name on public.profiles
  for each row execute function private.profiles_before_write();

-- Kayıtta profil satırı (username null → onboarding). OAuth adı uygunsa görünen ad olur.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  dn text := left(nullif(btrim(coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    new.raw_user_meta_data ->> 'user_name',
    ''
  )), ''), 32);
begin
  if dn is not null and private.is_profane(dn) then
    dn := null;
  end if;
  insert into public.profiles (id, display_name) values (new.id, dn) on conflict (id) do nothing;
  return new;
end
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.is_admin and not p.banned from public.profiles p where p.id = auth.uid()), false)
$$;

-- ================================================================ sonuçlar

create table if not exists public.results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  mode text not null check (mode in ('time', 'words', 'quote')),
  -- time → saniye, words → kelime sayısı, quote → alıntı id
  mode2 text not null check (mode2 ~ '^[0-9a-z_-]{1,16}$'),
  language text not null check (language ~ '^[a-z]{2,3}$'),
  wordlist text check (wordlist in ('200', '1k', '5k', '10k')),
  -- punctuation, numbers, difficulty, stopOnError, confidence, blind, quoteLength
  flags jsonb not null default '{}'::jsonb check (jsonb_typeof(flags) = 'object'),
  platform text not null check (platform in ('desktop', 'mobile')),
  ascii_tolerant boolean not null default false,
  wpm numeric(6, 2) not null check (wpm >= 0 and wpm < 1000),
  raw numeric(6, 2) not null check (raw >= 0 and raw < 2000),
  accuracy numeric(5, 2) not null check (accuracy between 0 and 100),
  consistency numeric(5, 2) not null check (consistency between 0 and 100),
  -- { correct, incorrect, extra, missed }
  char_stats jsonb not null default '{}'::jsonb check (jsonb_typeof(char_stats) = 'object'),
  duration numeric(7, 2) not null check (duration > 0 and duration <= 3600),
  wordlist_version integer not null,
  generator_version integer not null,
  -- 32-bit işaretsiz tohum; istemciye yalnız sahibine export-data ile döner (sütun GRANT'ı yok)
  seed bigint not null check (seed between 0 and 4294967295),
  daily_date date,
  room_id text,
  status text not null default 'review' check (status in ('verified', 'flagged', 'review')),
  flag_reasons text[] not null default '{}',
  created_at timestamptz not null default now(),
  -- günlük meydan okumada kullanıcı başına tek sayılan deneme
  constraint results_one_daily unique (user_id, daily_date)
);
create index if not exists results_user_created_idx on public.results (user_id, created_at desc);
create index if not exists results_user_verified_idx on public.results (user_id, language) where status = 'verified';
create index if not exists results_review_idx on public.results (created_at desc) where status <> 'verified';
create index if not exists results_daily_idx on public.results (daily_date, language, wpm desc)
  where daily_date is not null and status = 'verified';

-- Tek kullanımlık başlangıç jetonları (start-test yazar, submit-result tüketir).
create table if not exists public.test_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  seed bigint not null check (seed between 0 and 4294967295),
  mode text not null,
  mode2 text not null,
  language text not null,
  wordlist text,
  -- tam ServerTestConfig (src/lib/supabase/contracts.ts)
  config jsonb not null,
  platform text not null default 'desktop' check (platform in ('desktop', 'mobile')),
  daily_date date,
  room_id text,
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '1 hour',
  used_at timestamptz
);
-- günlük meydan okumada kullanıcı başına TEK jeton (ikinci start-test reddedilir)
create unique index if not exists test_tokens_daily_once_idx on public.test_tokens (user_id, daily_date)
  where daily_date is not null;
create index if not exists test_tokens_expires_idx on public.test_tokens (expires_at);

-- Tuş günlükleri: yalnız PB, günlük ve incelemedeki sonuçlar; 90 gün saklama (biyometrik olabilir).
-- data = engine/keylog.ts encodeKeylog çıktısı ("1:...", kompakt metin).
create table if not exists public.keylogs (
  result_id uuid primary key references public.results (id) on delete cascade,
  data text not null check (octet_length(data) <= 262144),
  created_at timestamptz not null default now()
);
create index if not exists keylogs_created_idx on public.keylogs (created_at);

-- Kişisel rekorlar — kategori: boards.ts pbCategory ('time:60:tr:1k:-:desktop').
create table if not exists public.personal_bests (
  user_id uuid not null references public.profiles (id) on delete cascade,
  category text not null check (char_length(category) <= 64),
  result_id uuid not null references public.results (id) on delete cascade,
  wpm numeric(6, 2) not null,
  accuracy numeric(5, 2) not null,
  raw numeric(6, 2) not null,
  consistency numeric(5, 2) not null,
  created_at timestamptz not null default now(),
  primary key (user_id, category)
);

-- Liderlik: (tahta, periyot, kullanıcı) başına en iyi sonuç. Gerçek tablo (view değil).
create table if not exists public.leaderboard_entries (
  board text not null,
  period text not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  country text,
  wpm numeric(6, 2) not null,
  accuracy numeric(5, 2) not null,
  result_id uuid not null references public.results (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (board, period, user_id),
  -- src/lib/supabase/boards.ts BOARD_KEY_RE / PERIOD_RE ile aynı
  constraint leaderboard_board_format check (
    board ~ '^((time15|time60|words25)-[a-z]{2,3}-(200|1k)-(desktop|mobile)|daily-[a-z]{2,3}-(desktop|mobile))$'
  ),
  constraint leaderboard_period_format check (
    period ~ '^(all|day:[0-9]{4}-[0-9]{2}-[0-9]{2}|week:[0-9]{4}-W[0-9]{2})$'
  )
);
create index if not exists leaderboard_rank_idx
  on public.leaderboard_entries (board, period, wpm desc, accuracy desc, created_at);
create index if not exists leaderboard_country_idx
  on public.leaderboard_entries (board, period, country, wpm desc) where country is not null;
create index if not exists leaderboard_user_idx on public.leaderboard_entries (user_id);
create index if not exists leaderboard_result_idx on public.leaderboard_entries (result_id);

-- Günlük meydan okuma: tohum sunucuda rastgele, gün bitene (UTC) kadar okunamaz.
create table if not exists public.daily_challenges (
  date date not null,
  language text not null check (language ~ '^[a-z]{2,3}$'),
  seed bigint not null check (seed between 0 and 4294967295),
  config jsonb not null,
  created_at timestamptz not null default now(),
  primary key (date, language)
);

-- ================================================================ rozetler

create table if not exists public.badges (
  id text primary key check (id ~ '^[a-z0-9_]{2,32}$'),
  -- ad/açıklama i18n'de: badges.<id>.name / badges.<id>.desc
  icon text not null default 'star',
  sort integer not null default 0,
  created_at timestamptz not null default now()
);

insert into public.badges (id, icon, sort) values
  ('first_test', 'flag', 10),
  ('tests_100', 'stack', 20),
  ('wpm_100', 'bolt', 30),
  ('wpm_150', 'bolt', 31),
  ('wpm_200', 'bolt', 32),
  ('streak_7', 'flame', 40),
  ('polyglot_10', 'globe', 50),
  ('level_10', 'medal', 60),
  ('level_25', 'medal', 61),
  ('daily_top10', 'crown', 70),
  ('challenge_win', 'swords', 80)
on conflict (id) do nothing;

create table if not exists public.user_badges (
  user_id uuid not null references public.profiles (id) on delete cascade,
  badge_id text not null references public.badges (id) on delete cascade,
  result_id uuid references public.results (id) on delete set null,
  awarded_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);

-- ================================================================ sosyal

create table if not exists public.follows (
  follower uuid not null references public.profiles (id) on delete cascade,
  followee uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower, followee),
  constraint follows_not_self check (follower <> followee)
);
create index if not exists follows_followee_idx on public.follows (followee);

-- Takip sayısı üst sınırı (kötüye kullanım/kota).
create or replace function private.follows_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.follows f where f.follower = new.follower) >= 2000 then
    raise exception 'follow_limit' using errcode = '54000';
  end if;
  return new;
end
$$;
drop trigger if exists follows_limit on public.follows;
create trigger follows_limit before insert on public.follows
  for each row execute function private.follows_limit();

-- "Beni geç" meydan okuma linkleri. Hesapsız oluşturulabilir (creator null, verified false).
create table if not exists public.challenges (
  id text primary key check (id ~ '^[A-Za-z0-9]{8}$'),
  creator uuid references public.profiles (id) on delete cascade,
  config jsonb not null,
  seed bigint not null check (seed between 0 and 4294967295),
  -- deflate-raw + base64 (src/lib/supabase/compress.ts); 32 KB bayt ≈ 43 692 base64 karakter
  keylog text not null check (octet_length(keylog) <= 43692),
  wpm numeric(6, 2) not null check (wpm >= 0 and wpm < 1000),
  accuracy numeric(5, 2) not null check (accuracy between 0 and 100),
  verified boolean not null default false,
  result_id uuid references public.results (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);
create index if not exists challenges_expires_idx on public.challenges (expires_at);
create index if not exists challenges_creator_idx on public.challenges (creator) where creator is not null;

create table if not exists public.reports (
  id bigint generated always as identity primary key,
  target_type text not null check (target_type in ('profile', 'result', 'challenge', 'avatar', 'username')),
  target_id text not null check (char_length(target_id) between 1 and 64),
  reporter uuid references public.profiles (id) on delete set null default auth.uid(),
  reason text not null check (reason in ('cheating', 'offensive_name', 'offensive_avatar', 'spam', 'other')),
  details text check (details is null or char_length(details) <= 500),
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists reports_once_idx on public.reports (reporter, target_type, target_id)
  where reporter is not null;
create index if not exists reports_open_idx on public.reports (created_at) where status = 'open';

-- ================================================================ canlı yarış odaları

create table if not exists public.rooms (
  id text primary key check (id ~ '^[A-Z0-9]{6}$'),
  host uuid not null references public.profiles (id) on delete cascade,
  -- ServerTestConfig; yalnız time/words
  config jsonb not null,
  seed bigint not null check (seed between 0 and 4294967295),
  status text not null default 'lobby' check (status in ('lobby', 'countdown', 'running', 'finished')),
  max_players integer not null default 5 check (max_players between 2 and 5),
  created_at timestamptz not null default now(),
  started_at timestamptz
);
create index if not exists rooms_created_idx on public.rooms (created_at);

create table if not exists public.room_players (
  room_id text not null references public.rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  finished_at timestamptz,
  wpm numeric(6, 2),
  accuracy numeric(5, 2),
  result_id uuid references public.results (id) on delete set null,
  primary key (room_id, user_id)
);
create index if not exists room_players_user_idx on public.room_players (user_id);
