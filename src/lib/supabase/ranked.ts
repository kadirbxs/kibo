// Dereceli test ve liderlik arayüzünün saf yardımcıları (DOM/Svelte bağımsız, birim testli):
// hangi yapılandırma sunucuda doğrulanır, jeton önbelleği, liderlik filtresi → tahta/periyot,
// sıra/tarih biçimleme, PB kategorisi etiketi.
import type { TestConfig } from '../engine/types';
import { BOARD_MODES, boardKey, periodKeys, type BoardPlatform } from './boards';
import type { ResultStatus, StartTestResponse } from './contracts';

// ------------------------------------------------------------------ dereceli test

/**
 * Yapılandırma bir liderlik tahtasına girebilir mi → tahta anahtarı (doğruluk sonradan bilinir;
 * burada %100 varsayılır, eşik sunucuda uygulanır). Değilse null: test yerel kalır.
 */
export function rankedBoardFor(cfg: TestConfig, platform: BoardPlatform): string | null {
	if (cfg.mode !== 'time' && cfg.mode !== 'words') return null;
	return boardKey({
		mode: cfg.mode,
		mode2: String(cfg.mode === 'time' ? cfg.time : cfg.words),
		language: cfg.language,
		wordlist: cfg.wordlist,
		platform,
		punctuation: cfg.punctuation,
		numbers: cfg.numbers,
		asciiTolerant: cfg.asciiTolerant,
		accuracy: 100
	});
}

/** Jeton önbelleği anahtarı: sunucunun sabitlediği alanlar + platform (seed hariç). */
export function ticketKey(cfg: TestConfig, platform: string): string {
	return [
		cfg.mode,
		cfg.mode === 'time' ? cfg.time : cfg.words,
		cfg.language,
		cfg.wordlist,
		cfg.punctuation ? 1 : 0,
		cfg.numbers ? 1 : 0,
		cfg.asciiTolerant ? 1 : 0,
		cfg.difficulty,
		cfg.stopOnError,
		cfg.confidence,
		cfg.blind ? 1 : 0,
		platform
	].join('|');
}

/** Süresi bitmeye bu kadar kalan jeton kullanılmaz (test + gönderim payı). */
export const TICKET_MIN_TTL_MS = 10 * 60 * 1000;

/**
 * Önceden alınmış, kullanılmamış jetonlar (yeniden başlatmada beklemeden metin gelsin diye).
 * Anahtar başına tek jeton; süresi yaklaşan atılır.
 */
export class TicketCache {
	private map = new Map<string, StartTestResponse>();

	put(key: string, t: StartTestResponse): void {
		this.map.set(key, t);
	}

	take(key: string, now: number = Date.now()): StartTestResponse | null {
		const t = this.map.get(key);
		if (!t) return null;
		this.map.delete(key);
		const exp = Date.parse(t.expiresAt);
		return Number.isFinite(exp) && exp - now > TICKET_MIN_TTL_MS ? t : null;
	}

	has(key: string): boolean {
		return this.map.has(key);
	}

	clear(): void {
		this.map.clear();
	}
}

/** Söz `ms` içinde gelmezse 'timeout' hatasıyla reddeder (asıl istek iptal edilmez). */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
	return new Promise<T>((resolve, reject) => {
		const id = setTimeout(() => reject(new Error('timeout')), ms);
		p.then(
			(v) => {
				clearTimeout(id);
				resolve(v);
			},
			(e) => {
				clearTimeout(id);
				reject(e);
			}
		);
	});
}

/** Sonuç ekranındaki doğrulama durumu. */
export type VerifyState =
	{ kind: 'pending' } | { kind: 'done'; status: ResultStatus } | { kind: 'error'; code: string };

/** Hata kodu kullanıcıya gösterilecek ileti anahtarına (genel olanlar 'generic'). */
export function verifyErrorKey(
	code: string
): 'offline' | 'rateLimited' | 'stale' | 'expired' | 'generic' {
	if (code === 'rate_limited') return 'rateLimited';
	if (code === 'stale_client') return 'stale';
	if (code === 'token_expired' || code === 'token_used' || code === 'invalid_token')
		return 'expired';
	if (code === 'offline' || code === 'timeout' || code === 'network') return 'offline';
	return 'generic';
}

// ------------------------------------------------------------------ liderlik

export type LeaderboardPeriod = 'all' | 'day' | 'week';
export const LEADERBOARD_PERIODS: readonly LeaderboardPeriod[] = ['all', 'day', 'week'];

/** Liderlik mod seçenekleri: 'time15' | 'time60' | 'words25'. */
export const LEADERBOARD_MODES = BOARD_MODES.map((m) => `${m.mode}${m.mode2}`);

export interface LeaderboardFilters {
	period: LeaderboardPeriod;
	/** 'time15' | 'time60' | 'words25' */
	mode: string;
	language: string;
	wordlist: '200' | '1k';
	platform: BoardPlatform;
	/** ISO alfa-2 ya da null (tüm ülkeler) */
	country: string | null;
}

/** Filtreden tahta anahtarı (geçersiz filtrede null). */
export function leaderboardBoard(
	f: Pick<LeaderboardFilters, 'mode' | 'language' | 'wordlist' | 'platform'>
): string | null {
	const m = BOARD_MODES.find((b) => `${b.mode}${b.mode2}` === f.mode);
	if (!m) return null;
	return boardKey({
		mode: m.mode,
		mode2: m.mode2,
		language: f.language,
		wordlist: f.wordlist,
		platform: f.platform,
		accuracy: 100
	});
}

/** Sekmeden periyot anahtarı (UTC): 'all' | 'day:YYYY-MM-DD' | 'week:YYYY-Www'. */
export function leaderboardPeriod(p: LeaderboardPeriod, now: Date = new Date()): string {
	const k = periodKeys(now);
	return p === 'day' ? k.day : p === 'week' ? k.week : k.all;
}

/** Ayarlardan varsayılan filtre: dereceli bir moddaysa o, değilse time 60. */
export function defaultLeaderboardFilters(
	s: Pick<TestConfig, 'mode' | 'time' | 'words' | 'language' | 'wordlist'>,
	platform: BoardPlatform
): LeaderboardFilters {
	const key = s.mode === 'time' ? `time${s.time}` : s.mode === 'words' ? `words${s.words}` : '';
	return {
		period: 'all',
		mode: LEADERBOARD_MODES.includes(key) ? key : 'time60',
		language: /^[a-z]{2,3}$/.test(s.language) ? s.language : 'en',
		wordlist: s.wordlist === '1k' ? '1k' : '200',
		platform,
		country: null
	};
}

/** Filtreleri URL sorgusuna / sorgudan (paylaşılabilir liderlik linki). */
export function filtersToQuery(f: LeaderboardFilters): string {
	const q = new URLSearchParams();
	q.set('period', f.period);
	q.set('mode', f.mode);
	q.set('lang', f.language);
	q.set('list', f.wordlist);
	q.set('device', f.platform);
	if (f.country) q.set('country', f.country);
	return q.toString();
}

export function filtersFromQuery(
	q: URLSearchParams,
	fallback: LeaderboardFilters
): LeaderboardFilters {
	const period = q.get('period');
	const mode = q.get('mode');
	const lang = q.get('lang');
	const list = q.get('list');
	const device = q.get('device');
	const country = q.get('country');
	return {
		period: (LEADERBOARD_PERIODS as readonly string[]).includes(period ?? '')
			? (period as LeaderboardPeriod)
			: fallback.period,
		mode: mode && LEADERBOARD_MODES.includes(mode) ? mode : fallback.mode,
		language: lang && /^[a-z]{2,3}$/.test(lang) ? lang : fallback.language,
		wordlist: list === '200' || list === '1k' ? list : fallback.wordlist,
		platform: device === 'desktop' || device === 'mobile' ? device : fallback.platform,
		country:
			country && /^[A-Z]{2}$/.test(country) ? country : country === '' ? null : fallback.country
	};
}

/** Sıra: '#1.234' (yerel basamak ayırıcı). Geçersizse '—'. */
export function formatRank(rank: number | null | undefined, locale: string): string {
	if (rank == null || !Number.isFinite(rank) || rank < 1) return '—';
	return `#${new Intl.NumberFormat(locale).format(Math.floor(rank))}`;
}

/** Kısa tarih (yerel): '29 Kas 2026'. */
export function formatDate(iso: string, locale: string): string {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '';
	return new Intl.DateTimeFormat(locale, {
		day: 'numeric',
		month: 'short',
		year: 'numeric'
	}).format(d);
}

/** WPM / doğruluk: liderlikte bir ondalık yerine tam sayı + doğrulukta en çok 1 ondalık. */
export function formatWpm(wpm: number, locale: string): string {
	return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(wpm);
}

export function formatAccuracy(acc: number, locale: string): string {
	return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(acc)}%`;
}

// ------------------------------------------------------------------ PB kategorisi

export interface ParsedPbCategory {
	mode: string;
	mode2: string;
	language: string;
	/** '200' | '1k' | … | 'q' (alıntı) | '-' */
	list: string;
	punctuation: boolean;
	numbers: boolean;
	asciiTolerant: boolean;
	platform: string;
}

/** `time:60:tr:1k:pn:desktop` → parçalar (boards.ts pbCategory'nin tersi). */
export function parsePbCategory(cat: string): ParsedPbCategory | null {
	const p = cat.split(':');
	if (p.length !== 6) return null;
	const [mode, mode2, language, list, flags, platform] = p;
	if (!mode || !language) return null;
	return {
		mode,
		mode2,
		language,
		list,
		punctuation: flags.includes('p'),
		numbers: flags.includes('n'),
		asciiTolerant: flags.includes('a'),
		platform
	};
}

/** Seviye atladı mı (önceki bilinmiyorsa hayır). */
export function leveledUp(prev: number | null | undefined, next: number): boolean {
	return prev != null && next > prev;
}
