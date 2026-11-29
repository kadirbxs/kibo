// Hesap arayüzünün saf yardımcıları (DOM/Svelte bağımsız, birim testli): kullanıcı adı alan
// durumu, görünen ad denetimi, avatar dosyası ön denetimi, baş harf, rozet sırası.
import type { Dict } from '../../i18n/dicts/en';
import { typingLanguageName } from '../../data/languages';
import { isProfane, normalizeUsername, usernameProblem } from '../../supabase/username';

/** Kullanıcı adı alanının anlık durumu (sunucu sonucu ayrı: taken/cooldown/...). */
export type UsernameFieldState =
	'empty' | 'tooShort' | 'tooLong' | 'chars' | 'reserved' | 'profane' | 'ok';

/**
 * Girdiyi src/lib/supabase/username.ts kurallarıyla değerlendirir; 'format' hatası kullanıcıya
 * daha açık üç nedene ayrılır (kısa, uzun, geçersiz karakter).
 */
export function usernameFieldState(input: string): { name: string; state: UsernameFieldState } {
	const name = normalizeUsername(input);
	if (!name) return { name, state: 'empty' };
	const p = usernameProblem(name);
	if (!p) return { name, state: 'ok' };
	if (p === 'format') {
		if (/[^a-z0-9_]/.test(name)) return { name, state: 'chars' };
		if (name.length < 3) return { name, state: 'tooShort' };
		return { name, state: 'tooLong' };
	}
	return { name, state: p };
}

/** Görünen ad: boş (= yok) serbest; 1–32 karakter; küfür yok. Sunucu da denetler. */
export function displayNameProblem(input: string): 'tooLong' | 'profane' | null {
	const v = cleanDisplayName(input);
	if (!v) return null;
	if ([...v].length > 32) return 'tooLong';
	if (isProfane(v)) return 'profane';
	return null;
}

/** Kontrol karakterlerini atar, kırpar; boşsa null (sütun null). */
export function cleanDisplayName(input: string): string | null {
	const v = input.replace(/[\u0000-\u001f\u007f]/g, '').trim();
	return v ? v : null;
}

/** Avatar dosyası tarayıcıda işlenmeden önce: görsel mi, makul boyutta mı. */
export const AVATAR_INPUT_MAX_BYTES = 10 * 1024 * 1024;

export function avatarFileProblem(file: { type: string; size: number }): 'type' | 'size' | null {
	if (!/^image\//.test(file.type)) return 'type';
	if (file.size > AVATAR_INPUT_MAX_BYTES) return 'size';
	return null;
}

/** Avatar yedeği için baş harf (grafem; yoksa '?'). */
export function initialOf(name: string | null | undefined): string {
	const s = (name ?? '').trim();
	if (!s) return '?';
	const first = [...s][0];
	return first.toLocaleUpperCase();
}

/** Ada göre sabit bir ton (0–359): yedek avatarın arka planı her kullanıcıda aynı kalır. */
export function hueOf(name: string | null | undefined): number {
	let h = 0;
	for (const ch of name ?? '') h = (h * 31 + ch.codePointAt(0)!) % 360;
	return h;
}

/** Sunucu rozet kimlikleri (supabase/migrations/*_core.sql), gösterim sırası. */
export const BADGE_IDS = [
	'first_test',
	'tests_100',
	'wpm_100',
	'wpm_150',
	'wpm_200',
	'streak_7',
	'polyglot_10',
	'level_10',
	'level_25',
	'daily_top10',
	'challenge_win'
] as const;
export type BadgeId = (typeof BADGE_IDS)[number];

export function isBadgeId(id: string): id is BadgeId {
	return (BADGE_IDS as readonly string[]).includes(id);
}

/** Silme onayı: sunucu kullanıcı adını (yoksa 'DELETE') büyük/küçük harf duyarsız karşılaştırır. */
export function deleteConfirmMatches(input: string, username: string | null | undefined): boolean {
	const expected = username || 'DELETE';
	return input.trim().toLowerCase() === expected.toLowerCase();
}

/** Dışa aktarma dosya adı: kibo-<ad>-YYYY-MM-DD.json */
export function exportFileName(
	username: string | null | undefined,
	now: Date = new Date()
): string {
	const d = now.toISOString().slice(0, 10);
	const u = username && /^[a-z0-9_]{1,20}$/.test(username) ? `-${username}` : '';
	return `kibo${u}-${d}.json`;
}

/** Test türü etiketi (PB kategorisi / son sonuç): 'time 60 · Türkçe 1k · mobil'. */
export function categoryLabel(
	c: {
		mode: string;
		mode2: string;
		language: string;
		list?: string | null;
		punctuation?: boolean;
		numbers?: boolean;
		platform?: string;
	},
	t: Dict
): string {
	const parts: string[] = [];
	const modeName = (t.modes as Record<string, string>)[c.mode] ?? c.mode;
	parts.push(c.mode === 'quote' ? modeName : `${modeName} ${c.mode2}`);
	const lang = typingLanguageName(c.language);
	parts.push(
		c.list && c.list !== '-' && c.list !== 'q' && c.list !== '200' ? `${lang} ${c.list}` : lang
	);
	if (c.punctuation) parts.push(t.modeBar.punctuation);
	if (c.numbers) parts.push(t.modeBar.numbers);
	if (c.platform === 'mobile') parts.push(t.leaderboard.devices.mobile);
	return parts.join(' · ');
}
