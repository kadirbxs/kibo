import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import type { TestResult } from '#lib/engine/types.ts';
import { getT, loadLocale } from '#lib/i18n/index.ts';

// tr sözlüğü tembel yüklenir; getT'den önce beklenmeli.
await loadLocale('tr');
import {
	displayUrl,
	modeLabel,
	percent,
	shareFilename,
	shareText,
	sparkline
} from '#lib/share/format.ts';

function makeResult(over: Partial<TestResult> = {}): TestResult {
	return {
		config: {
			mode: 'time',
			language: 'tr',
			wordlist: '200',
			time: 30,
			words: 25,
			quoteLength: 'all',
			punctuation: false,
			numbers: false,
			difficulty: 'normal',
			stopOnError: 'off',
			confidence: 'off',
			blind: false,
			asciiTolerant: false,
			seed: 1
		},
		wpm: 87.4,
		raw: 92.1,
		accuracy: 96.6,
		consistency: 78.2,
		duration: 30,
		charCounts: { correct: 200, incorrect: 5, extra: 1, missed: 0 },
		history: [
			{ second: 1, wpm: 60, raw: 70, errors: 0 },
			{ second: 2, wpm: 80, raw: 90, errors: 1 },
			{ second: 3, wpm: 90, raw: 100, errors: 0 }
		],
		keylog: [],
		wordsTyped: 45,
		correctWords: 44,
		failed: false,
		wordlistVersion: 1,
		generatorVersion: 1,
		timestamp: 0,
		...over
	};
}

const tr = getT('tr');
const en = getT('en');

describe('share/format', () => {
	it('percent dile göre biçimlenir', () => {
		expect(percent(96.6, tr)).toBe('%97');
		expect(percent(96.4, en)).toBe('96%');
	});

	it('modeLabel', () => {
		const r = makeResult();
		expect(modeLabel(r.config, tr)).toBe('süre 30 · turkish');
		expect(modeLabel({ ...r.config, wordlist: '1k' }, tr)).toBe('süre 30 · turkish 1k');
		expect(modeLabel({ ...r.config, mode: 'words', words: 50, language: 'en' }, en)).toBe(
			'words 50 · english'
		);
		expect(modeLabel({ ...r.config, mode: 'zen' }, en)).toBe('zen');
		expect(modeLabel({ ...r.config, mode: 'quote', quoteLength: 'short' }, tr)).toContain(
			tr.modes.quote
		);
		// alıntıda kelime listesi yok: yalnız dil adı
		expect(modeLabel({ ...r.config, mode: 'quote', quoteLength: 'short', wordlist: '1k' }, tr)).toContain(
			'Türkçe'
		);
		// bilinmeyen/yeni mod adı sözlükte yoksa çökmez
		expect(modeLabel({ ...r.config, mode: 'practice' }, en)).toMatch(/^\S+/);
	});

	it('shareText kısa ve URL içerir', () => {
		const url = 'https://kadirbxs.github.io/kibo/';
		const txt = shareText(makeResult(), tr, url);
		expect(txt).toContain('87 wpm');
		expect(txt).toContain('%97');
		expect(txt).toContain('süre 30');
		expect(txt).toContain(url);
		expect(txt.length).toBeLessThan(200);
		const enTxt = shareText(makeResult({ failed: true }), en, url);
		expect(enTxt).toContain('97%');
		expect(enTxt).toContain(en.share.failedBadge);
	});

	it('shareFilename', () => {
		expect(shareFilename(makeResult())).toBe('kibo-87wpm.png');
		expect(shareFilename(makeResult({ wpm: -3 }))).toBe('kibo-0wpm.png');
	});

	it('displayUrl', () => {
		expect(displayUrl('https://kadirbxs.github.io/kibo/en/')).toBe('kadirbxs.github.io/kibo/en');
		expect(displayUrl('http://localhost:5173/')).toBe('localhost:5173');
	});

	it('sparkline kutuya ölçekler', () => {
		const s = sparkline(makeResult().history, 300, 100);
		expect(s.max).toBe(100);
		expect(s.wpm).toEqual([
			[0, 40],
			[150, 20],
			[300, 10]
		]);
		expect(s.raw[2]).toEqual([300, 0]);
		expect(s.errors).toEqual([150]);
		expect(sparkline([], 10, 10).wpm).toEqual([]);
		const one = sparkline([{ second: 1, wpm: 50, raw: 50, errors: 0 }], 200, 50);
		expect(one.wpm).toEqual([
			[0, 0],
			[200, 0]
		]);
	});
});

describe('i18n share/pwa', () => {
	it('tr ve en aynı anahtarlara sahip', () => {
		expect(Object.keys(en.share).sort()).toEqual(Object.keys(tr.share).sort());
		expect(Object.keys(en.pwa).sort()).toEqual(Object.keys(tr.pwa).sort());
	});
});

describe('PWA manifest ve ikonlar', () => {
	const manifest = JSON.parse(readFileSync('static/manifest.webmanifest', 'utf8'));

	it('manifest göreli ve kurulabilir', () => {
		expect(manifest.name).toBe('Kibo');
		expect(manifest.start_url).toBe('./');
		expect(manifest.scope).toBe('./');
		expect(manifest.display).toBe('standalone');
		const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
		expect(sizes).toContain('192x192');
		expect(sizes).toContain('512x512');
		expect(manifest.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBe(true);
	});

	it('tüm ikon dosyaları var ve göreli', () => {
		for (const icon of manifest.icons as { src: string }[]) {
			expect(icon.src.startsWith('/')).toBe(false);
			expect(existsSync(`static/${icon.src}`)).toBe(true);
		}
		expect(existsSync('static/icons/apple-touch-icon.png')).toBe(true);
	});
});
