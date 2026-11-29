import { describe, expect, it } from 'vitest';
import {
	DEFAULT_SETTINGS,
	parseSettings,
	sanitizeSettings,
	testConfigFrom
} from '#lib/stores/settings.svelte.ts';

describe('ayarlar', () => {
	it('null / boş → varsayılan', () => {
		expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
		expect(parseSettings('')).toEqual(DEFAULT_SETTINGS);
	});

	it('bozuk JSON → varsayılan', () => {
		expect(parseSettings('{bozuk')).toEqual(DEFAULT_SETTINGS);
		expect(parseSettings('null')).toEqual(DEFAULT_SETTINGS);
		expect(parseSettings('[1,2]')).toEqual(DEFAULT_SETTINGS);
		expect(parseSettings('"metin"')).toEqual(DEFAULT_SETTINGS);
	});

	it('geçersiz alanlar tek tek varsayılana döner, geçerliler korunur', () => {
		const s = parseSettings(
			JSON.stringify({
				mode: 'words',
				words: 50,
				time: 'otuz',
				punctuation: 'evet',
				caretStyle: 'yıldız',
				theme: 'lale',
				fontSize: 99,
				sound: 'soft',
				bilinmeyen: 1
			})
		);
		expect(s.mode).toBe('words');
		expect(s.words).toBe(50);
		expect(s.time).toBe(DEFAULT_SETTINGS.time);
		expect(s.punctuation).toBe(false);
		expect(s.caretStyle).toBe(DEFAULT_SETTINGS.caretStyle);
		expect(s.theme).toBe('lale');
		expect(s.fontSize).toBe(3);
		expect(s.sound).toBe('soft');
		expect('bilinmeyen' in s).toBe(false);
	});

	it('NaN / Infinity reddedilir', () => {
		expect(sanitizeSettings({ time: NaN, words: Infinity }).time).toBe(DEFAULT_SETTINGS.time);
		expect(sanitizeSettings({ words: Infinity }).words).toBe(DEFAULT_SETTINGS.words);
	});

	it('varsayılan nesne değişmez', () => {
		const s = parseSettings(null);
		s.mode = 'zen';
		expect(DEFAULT_SETTINGS.mode).toBe('time');
	});

	it('testConfigFrom tüm motor alanlarını taşır', () => {
		const cfg = testConfigFrom({ ...DEFAULT_SETTINGS, customText: 'merhaba dünya' }, 42);
		expect(cfg).toEqual({
			mode: 'time',
			language: 'en',
			wordlist: '200',
			time: 30,
			words: 25,
			quoteLength: 'medium',
			punctuation: false,
			numbers: false,
			difficulty: 'normal',
			stopOnError: 'off',
			confidence: 'off',
			blind: false,
			asciiTolerant: false,
			seed: 42
		});
	});

	it('testConfigFrom custom modunda metni taşır', () => {
		const cfg = testConfigFrom(
			{ ...DEFAULT_SETTINGS, mode: 'custom', customText: 'İğne ıslak' },
			7
		);
		expect(cfg.customText).toBe('İğne ıslak');
		expect(cfg.seed).toBe(7);
	});
});

describe('ayar taşıma (v2)', () => {
	it("sürümsüz kayıtta eski varsayılan 'gece' teması 'grafit' olur", async () => {
		const { migrateSettings, SETTINGS_VERSION } = await import('#lib/stores/settings.svelte.ts');
		expect(parseSettings(JSON.stringify({ theme: 'gece', mode: 'words' })).theme).toBe('grafit');
		expect(parseSettings(JSON.stringify({ theme: 'gece', mode: 'words' })).mode).toBe('words');
		expect(migrateSettings({ theme: 'gece' })).toEqual({ theme: 'grafit', v: SETTINGS_VERSION });
	});

	it('sürümlü kayıtta kullanıcının seçtiği gece teması korunur', () => {
		expect(parseSettings(JSON.stringify({ theme: 'gece', v: 2 })).theme).toBe('gece');
	});

	it('sürümsüz kayıtta başka temalar korunur', () => {
		expect(parseSettings(JSON.stringify({ theme: 'lale' })).theme).toBe('lale');
	});

	it('kaydedilen metin sürümü içerir ve geri okununca aynı ayarları verir', async () => {
		const { serializeSettings, SETTINGS_VERSION } = await import('#lib/stores/settings.svelte.ts');
		const s = { ...DEFAULT_SETTINGS, theme: 'gece' };
		const raw = serializeSettings(s as never);
		expect(JSON.parse(raw).v).toBe(SETTINGS_VERSION);
		expect(parseSettings(raw)).toEqual(s);
	});
});
