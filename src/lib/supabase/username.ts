// Kullanıcı adı kuralları — saf TS, bağımlılıksız. Sunucudaki asıl denetimin
// (supabase/migrations/*_username_rules.sql: private.username_problem) istemci aynası;
// anlık geri bildirim içindir, güvenlik sınırı SQL'dedir. Listeler SQL ile birebir aynı
// tutulur (tests/unit/supabase/username.test.ts eşitliği denetler).

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

/** Tam eşleşmede yasak (normalize EDİLMEMİŞ, küçük harf). */
// sync:reserved:start
export const RESERVED_USERNAMES = [
	'about',
	'account',
	'admin',
	'administrator',
	'anonymous',
	'api',
	'app',
	'auth',
	'blog',
	'bot',
	'callback',
	'challenge',
	'challenges',
	'contact',
	'daily',
	'dashboard',
	'delete',
	'dev',
	'docs',
	'everyone',
	'friends',
	'guest',
	'help',
	'here',
	'home',
	'info',
	'learn',
	'leaderboard',
	'lessons',
	'login',
	'logout',
	'mail',
	'me',
	'mod',
	'moderator',
	'news',
	'null',
	'official',
	'owner',
	'privacy',
	'profile',
	'register',
	'report',
	'root',
	'security',
	'settings',
	'signin',
	'signup',
	'staff',
	'stats',
	'status',
	'support',
	'system',
	'team',
	'terms',
	'test',
	'undefined',
	'user',
	'users',
	'webmaster',
	'www'
];
// sync:reserved:end

/** Normalize edilmiş adın İÇİNDE geçerse ayrılmış sayılır (taklit önleme). */
// sync:reserved_parts:start
export const RESERVED_PARTS = ['admin', 'kibo', 'moderat', 'oficial'];
// sync:reserved_parts:end

/**
 * Normalize edilmiş adın içinde geçerse küfür sayılır (uzun, belirsiz olmayan kökler).
 * Değerler normalize EDİLMİŞ biçimdedir (tekrarlı harfler tekilleştirilmiş).
 */
// sync:profane_parts:start
export const PROFANE_PARTS = [
	'amcik',
	'bitch',
	'cunt',
	'fagot',
	'fuck',
	'gavat',
	'hitler',
	'ibne',
	'kahpe',
	'kaltak',
	'niga',
	'niger',
	'orospu',
	'pezevenk',
	'porn',
	'pusy',
	'retard',
	'shit',
	'sikis',
	'siktir',
	'slut',
	'surtuk',
	'vagina',
	'whore',
	'yarak',
	'yavsak'
];
// sync:profane_parts:end

/**
 * Normalize edilmiş adın tamamı buysa küfür; 3+ harfli olanlar `_`/rakam dışı ayırıcıyla
 * ayrılmış bir parça olarak da yakalanır (kısa kökler: 'i_am_bob' serbest, 'big_dick' değil).
 */
// sync:profane_words:start
export const PROFANE_WORDS = [
	'am',
	'amk',
	'anal',
	'as',
	'cock',
	'cum',
	'dick',
	'fag',
	'got',
	'nazi',
	'oc',
	'pic',
	'pis',
	'pust',
	'rape',
	'sex',
	'sik',
	'tits'
];
// sync:profane_words:end

/** Alt dize eşleşmesinden önce çıkarılan masum sözcükler (Scunthorpe sorunu). */
// sync:allow_parts:start
export const ALLOW_PARTS = ['nigeria', 'scunthorpe'];
// sync:allow_parts:end

const LEET_FROM = '013457@$!8|9';
const LEET_TO = 'oieastasibig';
const FOLD: Record<string, string> = {
	ş: 's',
	ğ: 'g',
	ü: 'u',
	ö: 'o',
	ç: 'c',
	â: 'a',
	î: 'i',
	û: 'u',
	é: 'e',
	è: 'e',
	á: 'a',
	à: 'a',
	ó: 'o',
	í: 'i',
	ú: 'u',
	ñ: 'n'
};

/**
 * Filtre için normalize: İ/I/ı → i, küçük harf, Türkçe/aksanlı harfleri ASCII'ye indir,
 * leetspeak (0→o, 1→i, 3→e, 4→a, 5→s, 7→t, @→a, $→s, !→i, 8→b, |→i, 9→g),
 * art arda tekrarlanan karakterleri tekilleştir. `_` korunur (parça ayırıcı).
 * SQL private.filter_normalize ile aynı.
 */
export function filterNormalize(s: string): string {
	let out = '';
	for (const ch of s.replace(/[İIı]/g, 'i').toLowerCase()) {
		const f = FOLD[ch] ?? ch;
		const li = LEET_FROM.indexOf(f);
		out += li >= 0 ? LEET_TO[li] : f;
	}
	return out.replace(/(.)\1+/g, '$1');
}

/** Metin küfür içeriyor mu (kullanıcı adı ve görünen ad için). */
export function isProfane(s: string): boolean {
	const n = filterNormalize(s);
	const tokens = n.split(/[^a-z]+/).filter(Boolean);
	const joined = tokens.join('');
	if (PROFANE_WORDS.includes(joined)) return true;
	if (tokens.some((t) => t.length >= 3 && PROFANE_WORDS.includes(t))) return true;
	let hay = joined;
	for (const a of ALLOW_PARTS) hay = hay.split(a).join('');
	return PROFANE_PARTS.some((p) => hay.includes(p));
}

export type UsernameProblem = 'format' | 'reserved' | 'profane';

/** Sorun yoksa null. Ad önce küçük harfe çevrilip kırpılmalı (normalizeUsername). */
export function usernameProblem(name: string): UsernameProblem | null {
	if (!USERNAME_RE.test(name)) return 'format';
	if (RESERVED_USERNAMES.includes(name)) return 'reserved';
	const n = filterNormalize(name).replace(/_/g, '');
	if (RESERVED_PARTS.some((p) => n.includes(p))) return 'reserved';
	if (isProfane(name)) return 'profane';
	return null;
}

/** Girdi → aday ad: kırp + küçük harf (Türkçe İ dahil güvenli). */
export function normalizeUsername(input: string): string {
	return input.trim().replace(/İ/g, 'i').replace(/I/g, 'i').toLowerCase();
}
