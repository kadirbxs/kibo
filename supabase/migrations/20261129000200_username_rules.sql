-- Kibo — 2/7: kullanıcı adı kuralları (biçim, ayrılmış adlar, TR+EN küfür filtresi).
-- İstemci aynası: src/lib/supabase/username.ts — listeler birebir aynı olmalı
-- (tests/unit/supabase/username.test.ts `sync:` işaretleri arasını karşılaştırır).

-- İ/I/ı → i, küçük harf, Türkçe/aksanlı harfler → ASCII, leetspeak, tekrarlı harf tekilleştirme.
create or replace function private.filter_normalize(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(
    translate(
      translate(
        lower(translate(coalesce(p, ''), 'İIı', 'iii')),
        'şğüöçâîûéèáàóíúñ', 'sguocaiueeaaoiun'
      ),
      '013457@$!8|9', 'oieastasibig'
    ),
    '(.)\1+', '\1', 'g'
  )
$$;

create or replace function private.reserved_usernames()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    -- sync:reserved:start
    'about', 'account', 'admin', 'administrator', 'anonymous', 'api', 'app', 'auth', 'blog', 'bot',
    'callback', 'challenge', 'challenges', 'contact', 'daily', 'dashboard', 'delete', 'dev', 'docs',
    'everyone', 'friends', 'guest', 'help', 'here', 'home', 'info', 'learn', 'leaderboard', 'lessons',
    'login', 'logout', 'mail', 'me', 'mod', 'moderator', 'news', 'null', 'official', 'owner', 'privacy',
    'profile', 'register', 'report', 'root', 'security', 'settings', 'signin', 'signup', 'staff', 'stats',
    'status', 'support', 'system', 'team', 'terms', 'test', 'undefined', 'user', 'users', 'webmaster', 'www'
    -- sync:reserved:end
  ]::text[]
$$;

create or replace function private.reserved_parts()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    -- sync:reserved_parts:start
    'admin', 'kibo', 'moderat', 'oficial'
    -- sync:reserved_parts:end
  ]::text[]
$$;

-- Normalize edilmiş metnin İÇİNDE geçerse küfür (uzun, belirsiz olmayan kökler).
create or replace function private.profane_parts()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    -- sync:profane_parts:start
    'amcik', 'bitch', 'cunt', 'fagot', 'fuck', 'gavat', 'hitler', 'ibne', 'kahpe', 'kaltak', 'niga',
    'niger', 'orospu', 'pezevenk', 'porn', 'pusy', 'retard', 'shit', 'sikis', 'siktir', 'slut', 'surtuk',
    'vagina', 'whore', 'yarak', 'yavsak'
    -- sync:profane_parts:end
  ]::text[]
$$;

-- Metnin tamamı buysa (3+ harfliler ayrı parça olarak da) küfür — kısa kökler.
create or replace function private.profane_words()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    -- sync:profane_words:start
    'am', 'amk', 'anal', 'as', 'cock', 'cum', 'dick', 'fag', 'got', 'nazi', 'oc', 'pic', 'pis', 'pust',
    'rape', 'sex', 'sik', 'tits'
    -- sync:profane_words:end
  ]::text[]
$$;

-- Alt dize eşleşmesinden önce çıkarılan masum sözcükler.
create or replace function private.allow_parts()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    -- sync:allow_parts:start
    'nigeria', 'scunthorpe'
    -- sync:allow_parts:end
  ]::text[]
$$;

create or replace function private.is_profane(p text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  n text := private.filter_normalize(p);
  tokens text[];
  joined text;
  hay text;
  a text;
begin
  tokens := array(select t from unnest(regexp_split_to_array(n, '[^a-z]+')) as t where t <> '');
  joined := array_to_string(tokens, '');
  if joined = any (private.profane_words()) then
    return true;
  end if;
  if exists (
    select 1 from unnest(tokens) as t where char_length(t) >= 3 and t = any (private.profane_words())
  ) then
    return true;
  end if;
  hay := joined;
  foreach a in array private.allow_parts() loop
    hay := replace(hay, a, '');
  end loop;
  return exists (select 1 from unnest(private.profane_parts()) as w where position(w in hay) > 0);
end
$$;

-- null = uygun; aksi halde 'format' | 'reserved' | 'profane'. Ad küçük harfe çevrilmiş olmalı.
create or replace function private.username_problem(p_name text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  n text;
begin
  if p_name is null or p_name !~ '^[a-z0-9_]{3,20}$' then
    return 'format';
  end if;
  if p_name = any (private.reserved_usernames()) then
    return 'reserved';
  end if;
  n := replace(private.filter_normalize(p_name), '_', '');
  if exists (select 1 from unnest(private.reserved_parts()) as r where position(r in n) > 0) then
    return 'reserved';
  end if;
  if private.is_profane(p_name) then
    return 'profane';
  end if;
  return null;
end
$$;
