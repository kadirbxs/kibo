import { describe, expect, it } from 'vitest';
import {
	TYPING_LANGUAGES,
	WORDLIST_SIZES,
	caseLocale,
	getTypingLanguage,
	hasKeyboardLayouts,
	hasWordlist,
	isTypingLang,
	typingLanguageId,
	typingLanguageName
} from '#lib/data/languages.ts';
import { defaultLayoutFor, resolveLayout } from '#lib/engine/layout.ts';
import { capitalize } from '#lib/engine/generator.ts';
import {
	SETTING_OPTIONS,
	initialTypingLanguage,
	sanitizeSettings
} from '#lib/stores/settings.svelte.ts';
import { isResultShape } from '#lib/stores/history.ts';

describe('test dili kaydı', () => {
	it('tr ve en kayıtlı, kodlar benzersiz', () => {
		const codes = TYPING_LANGUAGES.map((l) => l.code);
		expect(codes).toContain('tr');
		expect(codes).toContain('en');
		expect(new Set(codes).size).toBe(codes.length);
		for (const l of TYPING_LANGUAGES) {
			expect(l.sizes.length).toBeGreaterThan(0);
			expect(l.sizes).toContain('200');
			for (const s of l.sizes) expect(WORDLIST_SIZES).toContain(s);
		}
	});

	it('isTypingLang / getTypingLanguage', () => {
		expect(isTypingLang('tr')).toBe(true);
		expect(isTypingLang('xx')).toBe(false);
		expect(isTypingLang(3)).toBe(false);
		expect(getTypingLanguage('tr')?.nativeName).toBe('Türkçe');
		expect(getTypingLanguage('xx')).toBeUndefined();
	});

	it('typingLanguageId monkeytype tarzı', () => {
		expect(typingLanguageId('tr', '200')).toBe('turkish');
		expect(typingLanguageId('tr', '1k')).toBe('turkish_1k');
		expect(typingLanguageId('en', '10k')).toBe('english_10k');
		expect(typingLanguageId('xx', '5k')).toBe('xx_5k');
	});

	it('hasWordlist, caseLocale, ad', () => {
		expect(hasWordlist('tr', '1k')).toBe(true);
		expect(hasWordlist('tr', '10k')).toBe(false);
		expect(hasWordlist('xx', '200')).toBe(false);
		expect(caseLocale('tr')).toBe('tr');
		expect(caseLocale('en')).toBe('en');
		expect(caseLocale(undefined)).toBe('en');
		expect(typingLanguageName('en')).toBe('English');
		expect(typingLanguageName('xx')).toBe('xx');
		expect(capitalize('istanbul', 'tr')).toBe('İstanbul');
	});

	it('klavye düzeni: tr/en aynı davranış, diğerleri us + düzensiz', () => {
		expect(defaultLayoutFor('tr')).toBe('tr-q');
		expect(defaultLayoutFor('en')).toBe('us');
		expect(defaultLayoutFor('xx')).toBe('us');
		expect(resolveLayout('auto', null, 'xx')).toBe('us');
		expect(hasKeyboardLayouts('tr')).toBe(true);
		expect(hasKeyboardLayouts('xx')).toBe(false);
	});
});

describe('ayarlar ve geçmiş kayıtla uyumlu', () => {
	it('seçenekler kayıttan', () => {
		expect([...SETTING_OPTIONS.language]).toEqual(TYPING_LANGUAGES.map((l) => l.code));
		expect(SETTING_OPTIONS.wordlist).toContain('200');
		expect(SETTING_OPTIONS.wordlist).toContain('1k');
	});

	it('dilde olmayan liste boyutu 200e döner, kayıtsız dil reddedilir', () => {
		expect(sanitizeSettings({ language: 'tr', wordlist: '1k' }).wordlist).toBe('1k');
		expect(sanitizeSettings({ language: 'tr', wordlist: '10k' }).wordlist).toBe('200');
		expect(sanitizeSettings({ language: 'xx' }).language).toBe('en');
	});

	it('ilk ziyaret test dili arayüz dilinden', () => {
		expect(initialTypingLanguage('tr')).toBe('tr');
		expect(initialTypingLanguage('en')).toBe('en');
		expect(initialTypingLanguage('de')).toBe('en');
	});

	it('eski tr/en geçmiş kayıtları geçerli kalır', () => {
		const r = {
			config: { mode: 'time', language: 'tr', wordlist: '1k' },
			charCounts: {},
			wpm: 50,
			raw: 55,
			accuracy: 97,
			duration: 30,
			timestamp: 1,
			history: [],
			keylog: [],
			failed: false
		};
		expect(isResultShape(r)).toBe(true);
		expect(isResultShape({ ...r, config: { ...r.config, language: 'en' } })).toBe(true);
		expect(isResultShape({ ...r, config: { ...r.config, language: 'zz' } })).toBe(false);
	});
});
