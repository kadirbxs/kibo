// Liderlik tahtası, periyot, XP/seviye ve PB kategorisi kuralları — saf TS, bağımlılıksız.
// Hem tarayıcıda (src/lib/supabase/api.ts) hem Edge Function'larda
// (supabase/functions/_shared/*) kullanılır; içine başka modül import'u EKLEMEYİN
// (Deno göreli, uzantısız import'ları çözmez). SQL karşılıkları:
// supabase/migrations/*_core.sql (board/period CHECK'leri, private.level_for_xp, private.xp_for).

/** Dereceli tahtaya giren mod + değer çiftleri (seçili alt küme, PLAN "Liderlik kapsamı"). */
export const BOARD_MODES = [
	{ mode: 'time', mode2: '15' },
	{ mode: 'time', mode2: '60' },
	{ mode: 'words', mode2: '25' }
] as const;

/** Her dilin temel listesi ('200' = 'english') + 1k. */
export const BOARD_WORDLISTS = ['200', '1k'] as const;

export const PLATFORMS = ['desktop', 'mobile'] as const;
export type BoardPlatform = (typeof PLATFORMS)[number];

/** Liderliğe girmek için gereken en az doğrulanmış test. */
export const LEADERBOARD_MIN_VERIFIED = 10;
/** Liderliğe giren sonucun en düşük doğruluğu (%). */
export const LEADERBOARD_MIN_ACCURACY = 75;

/** SQL CHECK ile birebir aynı olmalı (leaderboard_entries.board). */
export const BOARD_KEY_RE =
	/^(?:(?:time15|time60|words25)-[a-z]{2,3}-(?:200|1k)-(?:desktop|mobile)|daily-[a-z]{2,3}-(?:desktop|mobile))$/;
/** SQL CHECK ile birebir aynı olmalı (leaderboard_entries.period). */
export const PERIOD_RE = /^(?:all|day:\d{4}-\d{2}-\d{2}|week:\d{4}-W\d{2})$/;

const LANG_RE = /^[a-z]{2,3}$/;

export interface BoardInput {
	mode: string;
	mode2: string;
	language: string;
	wordlist: string | null | undefined;
	platform: string;
	punctuation?: boolean;
	numbers?: boolean;
	asciiTolerant?: boolean;
	accuracy: number;
}

/**
 * Sonucun dereceli tahta anahtarı; tahtaya girmiyorsa null.
 * Noktalama/sayı/ASCII-tolere sonuçlar ve %75 altı doğruluk dereceli değildir.
 * Örnek: `time60-tr-1k-desktop`.
 */
export function boardKey(r: BoardInput): string | null {
	if (!LANG_RE.test(r.language)) return null;
	if (!(PLATFORMS as readonly string[]).includes(r.platform)) return null;
	if (r.punctuation || r.numbers || r.asciiTolerant) return null;
	if (!(r.accuracy >= LEADERBOARD_MIN_ACCURACY)) return null;
	if (!r.wordlist || !(BOARD_WORDLISTS as readonly string[]).includes(r.wordlist)) return null;
	const m = BOARD_MODES.find((b) => b.mode === r.mode && b.mode2 === r.mode2);
	if (!m) return null;
	return `${m.mode}${m.mode2}-${r.language}-${r.wordlist}-${r.platform}`;
}

/** Günlük meydan okuma tahtası: `daily-tr-desktop` (yalnız `day:<tarih>` periyodu). */
export function dailyBoardKey(language: string, platform: string): string | null {
	if (!LANG_RE.test(language) || !(PLATFORMS as readonly string[]).includes(platform)) return null;
	return `daily-${language}-${platform}`;
}

export interface ParsedBoard {
	kind: 'ranked' | 'daily';
	mode?: 'time' | 'words';
	mode2?: string;
	language: string;
	wordlist?: '200' | '1k';
	platform: BoardPlatform;
}

export function parseBoardKey(key: string): ParsedBoard | null {
	if (!BOARD_KEY_RE.test(key)) return null;
	const parts = key.split('-');
	if (parts[0] === 'daily') {
		return { kind: 'daily', language: parts[1], platform: parts[2] as BoardPlatform };
	}
	const mode = parts[0].startsWith('time') ? 'time' : 'words';
	return {
		kind: 'ranked',
		mode,
		mode2: parts[0].slice(mode.length),
		language: parts[1],
		wordlist: parts[2] as '200' | '1k',
		platform: parts[3] as BoardPlatform
	};
}

function pad(n: number, w = 2): string {
	return String(n).padStart(w, '0');
}

/** UTC gün anahtarı: 'YYYY-MM-DD'. */
export function utcDay(d: Date): string {
	return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** ISO-8601 hafta (UTC): 'YYYY-Www' — Postgres `to_char(ts at time zone 'utc', 'IYYY-"W"IW')` ile aynı. */
export function isoWeek(d: Date): string {
	const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
	const dow = t.getUTCDay() || 7; // Pazartesi = 1 … Pazar = 7
	t.setUTCDate(t.getUTCDate() + 4 - dow); // haftanın perşembesi ISO yılını belirler
	const year = t.getUTCFullYear();
	const jan1 = Date.UTC(year, 0, 1);
	const week = Math.ceil(((t.getTime() - jan1) / 86400000 + 1) / 7);
	return `${year}-W${pad(week)}`;
}

/** Bir an için periyot anahtarları: all, day:YYYY-MM-DD, week:YYYY-Www (UTC). */
export function periodKeys(d: Date): { all: 'all'; day: string; week: string } {
	return { all: 'all', day: `day:${utcDay(d)}`, week: `week:${isoWeek(d)}` };
}

export interface BoardEntryKey {
	board: string;
	period: string;
}

/**
 * Doğrulanmış bir sonucun yazılacağı (tahta, periyot) çiftleri.
 * Günlük meydan okuma yalnız kendi tahtasına `day:<dailyDate>` ile girer.
 */
export function boardEntries(
	r: BoardInput,
	createdAt: Date,
	dailyDate?: string | null
): BoardEntryKey[] {
	if (dailyDate) {
		const board = dailyBoardKey(r.language, r.platform);
		if (!board || !(r.accuracy >= LEADERBOARD_MIN_ACCURACY)) return [];
		return [{ board, period: `day:${dailyDate}` }];
	}
	const board = boardKey(r);
	if (!board) return [];
	const p = periodKeys(createdAt);
	return [p.all, p.day, p.week].map((period) => ({ board, period }));
}

// ------------------------------------------------------------------ XP / seviye

/** XP = süre (sn) × (doğruluk/100)²; SQL private.xp_for ile aynı. */
export function xpForResult(durationSec: number, accuracy: number): number {
	if (!(durationSec > 0) || !(accuracy > 0)) return 0;
	const a = Math.min(100, accuracy) / 100;
	return Math.round(Math.min(durationSec, 3600) * a * a);
}

/** Seviye = ⌊√(xp / 50)⌋ + 1; SQL private.level_for_xp ile aynı. */
export function levelForXp(xp: number): number {
	if (!(xp > 0)) return 1;
	return Math.floor(Math.sqrt(xp / 50)) + 1;
}

/** Seviyenin başladığı XP. */
export function xpForLevel(level: number): number {
	const l = Math.max(1, Math.floor(level));
	return 50 * (l - 1) * (l - 1);
}

/** Bir sonraki seviyeye ilerleme: { level, current, next, ratio }. */
export function levelProgress(xp: number): {
	level: number;
	current: number;
	next: number;
	ratio: number;
} {
	const level = levelForXp(xp);
	const current = xpForLevel(level);
	const next = xpForLevel(level + 1);
	const ratio = next > current ? (Math.max(0, xp) - current) / (next - current) : 0;
	return { level, current, next, ratio: Math.min(1, Math.max(0, ratio)) };
}

// ------------------------------------------------------------------ PB kategorisi

export interface PbInput {
	mode: string;
	mode2: string;
	language: string;
	wordlist: string | null | undefined;
	punctuation?: boolean;
	numbers?: boolean;
	asciiTolerant?: boolean;
	platform: string;
}

/**
 * Sunucu PB kategorisi: `time:60:tr:1k:pn:desktop` (bayraklar: p = noktalama, n = sayı,
 * a = ASCII-tolere; hiçbiri yoksa `-`). Alıntıda liste yok → `q`.
 */
export function pbCategory(r: PbInput): string {
	const flags =
		(r.punctuation ? 'p' : '') + (r.numbers ? 'n' : '') + (r.asciiTolerant ? 'a' : '') || '-';
	const list = r.mode === 'quote' ? 'q' : (r.wordlist ?? '-');
	return `${r.mode}:${r.mode2}:${r.language}:${list}:${flags}:${r.platform}`;
}
