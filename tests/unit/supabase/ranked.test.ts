// Dereceli test + liderlik arayüzünün saf yardımcıları, ülke listesi, auth yönlendirme kuralları.
import { describe, expect, it, vi } from 'vitest';
import type { TestConfig } from '../../../src/lib/engine/types';
import type { StartTestResponse } from '../../../src/lib/supabase/contracts';
import {
	TICKET_MIN_TTL_MS,
	TicketCache,
	defaultLeaderboardFilters,
	filtersFromQuery,
	filtersToQuery,
	formatAccuracy,
	formatRank,
	leaderboardBoard,
	leaderboardPeriod,
	leveledUp,
	parsePbCategory,
	rankedBoardFor,
	ticketKey,
	verifyErrorKey,
	withTimeout
} from '../../../src/lib/supabase/ranked';
import { pbCategory } from '../../../src/lib/supabase/boards';
import {
	COUNTRY_CODES,
	countryFlag,
	countryName,
	countryOptions,
	foldSearch,
	isCountryCode,
	searchCountries
} from '../../../src/lib/supabase/countries';
import { callbackUrl, safeReturnPath } from '../../../src/lib/supabase/auth';
import { testConfigFromServer } from '../../../src/lib/supabase/api';

function cfg(over: Partial<TestConfig> = {}): TestConfig {
	return {
		mode: 'time',
		language: 'tr',
		wordlist: '1k',
		time: 60,
		words: 25,
		quoteLength: 'medium',
		punctuation: false,
		numbers: false,
		difficulty: 'normal',
		stopOnError: 'off',
		confidence: 'off',
		blind: false,
		asciiTolerant: false,
		seed: 1,
		...over
	};
}

function ticket(expiresInMs: number, now = 1_000_000): StartTestResponse {
	return {
		token: 'tok',
		seed: 42,
		config: {
			mode: 'time',
			language: 'tr',
			wordlist: '1k',
			time: 60,
			words: 25,
			quoteLength: 'medium',
			punctuation: false,
			numbers: false,
			difficulty: 'normal',
			stopOnError: 'off',
			confidence: 'off',
			blind: false,
			asciiTolerant: false
		},
		issuedAt: new Date(now).toISOString(),
		expiresAt: new Date(now + expiresInMs).toISOString()
	};
}

describe('rankedBoardFor', () => {
	it('dereceli alt kümeyi tanır', () => {
		expect(rankedBoardFor(cfg(), 'desktop')).toBe('time60-tr-1k-desktop');
		expect(rankedBoardFor(cfg({ mode: 'words', words: 25, wordlist: '200' }), 'mobile')).toBe(
			'words25-tr-200-mobile'
		);
	});
	it('dereceli olmayanlar null', () => {
		expect(rankedBoardFor(cfg({ time: 30 }), 'desktop')).toBeNull();
		expect(rankedBoardFor(cfg({ punctuation: true }), 'desktop')).toBeNull();
		expect(rankedBoardFor(cfg({ wordlist: '5k' }), 'desktop')).toBeNull();
		expect(rankedBoardFor(cfg({ mode: 'quote' }), 'desktop')).toBeNull();
		expect(rankedBoardFor(cfg({ mode: 'zen' }), 'desktop')).toBeNull();
		expect(rankedBoardFor(cfg({ asciiTolerant: true }), 'desktop')).toBeNull();
	});
});

describe('jeton önbelleği', () => {
	it('ticketKey seed içermez, sabitlenen alanları içerir', () => {
		expect(ticketKey(cfg({ seed: 1 }), 'desktop')).toBe(ticketKey(cfg({ seed: 2 }), 'desktop'));
		expect(ticketKey(cfg(), 'desktop')).not.toBe(ticketKey(cfg(), 'mobile'));
		expect(ticketKey(cfg(), 'desktop')).not.toBe(ticketKey(cfg({ blind: true }), 'desktop'));
	});

	it('take bir kez verir; süresi yaklaşanı atar', () => {
		const c = new TicketCache();
		const now = 1_000_000;
		c.put('k', ticket(TICKET_MIN_TTL_MS + 60_000, now));
		expect(c.has('k')).toBe(true);
		expect(c.take('k', now)?.token).toBe('tok');
		expect(c.take('k', now)).toBeNull();
		c.put('k', ticket(TICKET_MIN_TTL_MS - 1, now));
		expect(c.take('k', now)).toBeNull();
		c.put('k', ticket(3_600_000, now));
		c.clear();
		expect(c.has('k')).toBe(false);
	});

	it('testConfigFromServer seed ve yapılandırmayı sunucudan alır', () => {
		const t = ticket(3_600_000);
		const out = testConfigFromServer(cfg({ seed: 7, wordlist: '200' }), t);
		expect(out.seed).toBe(42);
		expect(out.wordlist).toBe('1k');
	});
});

describe('withTimeout / hata eşleme', () => {
	it('zamanında çözülen söz geçer, geç kalan timeout olur', async () => {
		vi.useFakeTimers();
		const ok = withTimeout(Promise.resolve(5), 100);
		await expect(ok).resolves.toBe(5);
		const slow = withTimeout(new Promise((r) => setTimeout(() => r(1), 500)), 100);
		const assertion = expect(slow).rejects.toThrow('timeout');
		await vi.advanceTimersByTimeAsync(150);
		await assertion;
		vi.useRealTimers();
	});

	it('verifyErrorKey', () => {
		expect(verifyErrorKey('rate_limited')).toBe('rateLimited');
		expect(verifyErrorKey('stale_client')).toBe('stale');
		expect(verifyErrorKey('token_used')).toBe('expired');
		expect(verifyErrorKey('timeout')).toBe('offline');
		expect(verifyErrorKey('implausible')).toBe('generic');
	});
});

describe('liderlik filtreleri', () => {
	it('filtreden tahta ve periyot', () => {
		expect(
			leaderboardBoard({ mode: 'time15', language: 'en', wordlist: '200', platform: 'mobile' })
		).toBe('time15-en-200-mobile');
		expect(
			leaderboardBoard({ mode: 'time30', language: 'en', wordlist: '200', platform: 'desktop' })
		).toBeNull();
		const d = new Date(Date.UTC(2026, 10, 29, 12));
		expect(leaderboardPeriod('all', d)).toBe('all');
		expect(leaderboardPeriod('day', d)).toBe('day:2026-11-29');
		expect(leaderboardPeriod('week', d)).toBe('week:2026-W48');
	});

	it('varsayılan filtre ayarlardan; dereceli değilse time60', () => {
		expect(
			defaultLeaderboardFilters(
				{ mode: 'words', time: 30, words: 25, language: 'tr', wordlist: '1k' },
				'desktop'
			).mode
		).toBe('words25');
		const f = defaultLeaderboardFilters(
			{ mode: 'quote', time: 30, words: 10, language: 'tr', wordlist: '5k' },
			'mobile'
		);
		expect(f).toMatchObject({
			mode: 'time60',
			wordlist: '200',
			platform: 'mobile',
			period: 'all',
			country: null
		});
	});

	it('sorgu gidiş-dönüş; geçersiz değerler yedeğe düşer', () => {
		const f = defaultLeaderboardFilters(
			{ mode: 'time', time: 15, words: 25, language: 'en', wordlist: '200' },
			'desktop'
		);
		const g = { ...f, period: 'week' as const, country: 'TR', wordlist: '1k' as const };
		expect(filtersFromQuery(new URLSearchParams(filtersToQuery(g)), f)).toEqual(g);
		const bad = new URLSearchParams(
			'period=year&mode=time99&lang=EN!&list=5k&device=tv&country=tr'
		);
		expect(filtersFromQuery(bad, f)).toEqual(f);
	});

	it('biçimleme', () => {
		expect(formatRank(1234, 'tr')).toBe('#1.234');
		expect(formatRank(0, 'en')).toBe('—');
		expect(formatRank(null, 'en')).toBe('—');
		expect(formatAccuracy(97.25, 'en')).toBe('97.3%');
		expect(leveledUp(3, 4)).toBe(true);
		expect(leveledUp(null, 4)).toBe(false);
		expect(leveledUp(4, 4)).toBe(false);
	});

	it('parsePbCategory, pbCategory ile ters', () => {
		const cat = pbCategory({
			mode: 'time',
			mode2: '60',
			language: 'tr',
			wordlist: '1k',
			punctuation: true,
			numbers: true,
			platform: 'mobile'
		});
		expect(parsePbCategory(cat)).toEqual({
			mode: 'time',
			mode2: '60',
			language: 'tr',
			list: '1k',
			punctuation: true,
			numbers: true,
			asciiTolerant: false,
			platform: 'mobile'
		});
		expect(parsePbCategory('bozuk')).toBeNull();
	});
});

describe('ülkeler', () => {
	it('kodlar geçerli ve benzersiz', () => {
		expect(new Set(COUNTRY_CODES).size).toBe(COUNTRY_CODES.length);
		expect(COUNTRY_CODES.every((c) => /^[A-Z]{2}$/.test(c))).toBe(true);
		expect(isCountryCode('TR')).toBe(true);
		expect(isCountryCode('tr')).toBe(false);
		expect(isCountryCode('ZZ')).toBe(false);
	});

	it('bayrak emojisi', () => {
		expect(countryFlag('TR')).toBe('\u{1F1F9}\u{1F1F7}');
		expect(countryFlag('tr')).toBe('');
		expect(countryFlag(null)).toBe('');
	});

	it('yerel ad ve sıralama', () => {
		expect(countryName('DE', 'tr')).toBe('Almanya');
		expect(countryName('DE', 'en')).toBe('Germany');
		const opts = countryOptions('tr');
		expect(opts).toHaveLength(COUNTRY_CODES.length);
		const names = opts.map((o) => o.name);
		expect([...names].sort(new Intl.Collator('tr').compare)).toEqual(names);
	});

	it('arama: yerel ad, İngilizce ad, kod; önek önce', () => {
		const tr = countryOptions('tr');
		expect(searchCountries(tr, 'alm', 'tr')[0].code).toBe('DE');
		expect(searchCountries(tr, 'germ', 'tr')[0].code).toBe('DE');
		expect(searchCountries(tr, 'tr', 'tr')[0].code).toBe('TR');
		expect(searchCountries(tr, 'turkiye', 'tr')[0].code).toBe('TR');
		expect(searchCountries(tr, '', 'tr')).toBe(tr);
		expect(searchCountries(tr, 'qqqq', 'tr')).toEqual([]);
		expect(foldSearch('  İSTANBUL Çay ')).toBe('istanbul cay');
	});
});

describe('auth yönlendirme', () => {
	it('callbackUrl dil önekiyle', () => {
		expect(callbackUrl('https://kadirbxs.github.io', '/kibo', 'tr')).toBe(
			'https://kadirbxs.github.io/kibo/tr/auth/callback/'
		);
		expect(callbackUrl('https://kadirbxs.github.io/', '/kibo/', null)).toBe(
			'https://kadirbxs.github.io/kibo/auth/callback/'
		);
		expect(callbackUrl('http://localhost:5173', '', '../x')).toBe(
			'http://localhost:5173/auth/callback/'
		);
	});

	it('safeReturnPath base dışını ve callback döngüsünü reddeder', () => {
		expect(safeReturnPath('/kibo/leaderboard/?mode=time15', '/kibo')).toBe(
			'/kibo/leaderboard/?mode=time15'
		);
		expect(safeReturnPath('/other-repo/', '/kibo')).toBe('/kibo/');
		expect(safeReturnPath('/kibo/auth/callback/?code=x', '/kibo')).toBe('/kibo/');
		expect(safeReturnPath('/kibo/tr/auth/callback/', '/kibo')).toBe('/kibo/');
		expect(safeReturnPath('/kibo\u0000/x', '/kibo')).toBe('/kibo/');
		expect(safeReturnPath('/u/?name=ada', '')).toBe('/u/?name=ada');
	});
});
