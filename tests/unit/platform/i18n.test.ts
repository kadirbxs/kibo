import { describe, expect, it } from 'vitest';
import { en } from '#lib/i18n/dicts/en.ts';
import { tr } from '#lib/i18n/dicts/tr.ts';
import {
	DEFAULT_LOCALE,
	PREFIXED_LOCALES,
	UI_LOCALES,
	fmt,
	getT,
	isLocaleLoaded,
	langFromParam,
	loadLocale,
	localeEntries,
	localeFromPath,
	localizedHref,
	matchUiLocale,
	stripLocale
} from '#lib/i18n/index.ts';
import { suggestLocale } from '#lib/i18n/preference.ts';
import { lang as langMatcher } from '../../../src/params/lang.ts';

function shape(obj: unknown, prefix = ''): string[] {
	if (typeof obj !== 'object' || obj === null) return [prefix];
	if (Array.isArray(obj)) return [`${prefix}[]`];
	return Object.entries(obj).flatMap(([k, v]) => shape(v, prefix ? `${prefix}.${k}` : k));
}

function leaves(obj: unknown): string[] {
	if (typeof obj === 'string') return [obj];
	if (Array.isArray(obj)) return obj.flatMap(leaves);
	if (typeof obj === 'object' && obj !== null) return Object.values(obj).flatMap(leaves);
	return [];
}

describe('i18n sözlükleri', () => {
	it('tr ve en aynı anahtarlara sahip', () => {
		expect(shape(en).sort()).toEqual(shape(tr).sort());
	});

	it('boş metin yok', () => {
		for (const s of [...leaves(tr), ...leaves(en)]) expect(s.trim()).not.toBe('');
	});

	it('yer tutucular iki dilde aynı', () => {
		const a = shape(tr);
		const get = (o: unknown, path: string) =>
			path.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown>)?.[k], o);
		for (const key of a) {
			if (key.endsWith('[]')) continue;
			const ph = (s: unknown) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
			expect(ph(get(en, key)), key).toEqual(ph(get(tr, key)));
		}
	});

	it('Türkçe karakterler doğru', () => {
		expect(tr.result.accuracy).toBe('doğruluk');
		expect(tr.result.consistency).toBe('tutarlılık');
		expect(getT('en').result.wpm).toBe('wpm');
	});

	it('tembel yükleme: en hep hazır, tr loadLocale sonrası', async () => {
		expect(isLocaleLoaded('en')).toBe(true);
		expect(getT('xx')).toBe(en);
		expect(await loadLocale('tr')).toEqual(tr);
		expect(isLocaleLoaded('tr')).toBe(true);
		expect(getT('tr').result.accuracy).toBe('doğruluk');
		expect(await loadLocale('xx')).toBe(en);
	});

	it('her arayüz dilinin sözlüğü var', async () => {
		for (const { code } of UI_LOCALES) {
			const d = await loadLocale(code);
			expect(shape(d).sort(), code).toEqual(shape(en).sort());
		}
	});
});

describe('i18n yolları (EN kökte, diğerleri önekli)', () => {
	it('varsayılan dil en, önekli diller listeden', () => {
		expect(DEFAULT_LOCALE).toBe('en');
		expect(PREFIXED_LOCALES).toEqual(UI_LOCALES.map((l) => l.code).filter((c) => c !== 'en'));
		expect(PREFIXED_LOCALES).toContain('tr');
	});

	it('localeFromPath', () => {
		expect(localeFromPath('/')).toBe('en');
		expect(localeFromPath('/settings/')).toBe('en');
		expect(localeFromPath('/tr/')).toBe('tr');
		expect(localeFromPath('/tr')).toBe('tr');
		expect(localeFromPath('/tr/about/')).toBe('tr');
		expect(localeFromPath('/tr?x=1')).toBe('tr');
		expect(localeFromPath('/en/')).toBe('en');
		expect(localeFromPath('/turkish/')).toBe('en');
		expect(localeFromPath('/trx/')).toBe('en');
	});

	it('localeFromPath base yolu ile', () => {
		expect(localeFromPath('/kibo/tr/settings/', '/kibo')).toBe('tr');
		expect(localeFromPath('/kibo/tr', '/kibo')).toBe('tr');
		expect(localeFromPath('/kibo/settings/', '/kibo')).toBe('en');
		expect(localeFromPath('/kibo/', '/kibo')).toBe('en');
		expect(localeFromPath('/kibo', '/kibo')).toBe('en');
		// base kırpılmadan 'kibo' bir dil sayılmaz
		expect(localeFromPath('/kibo/tr/')).toBe('en');
	});

	it('stripLocale', () => {
		expect(stripLocale('/tr/')).toBe('/');
		expect(stripLocale('/tr')).toBe('/');
		expect(stripLocale('/tr/settings/')).toBe('/settings/');
		expect(stripLocale('/settings/')).toBe('/settings/');
		expect(stripLocale('/')).toBe('/');
		expect(stripLocale('/tr?a=1')).toBe('/?a=1');
		expect(stripLocale('/trx/')).toBe('/trx/');
		expect(stripLocale('/kibo/tr/lessons/tr-f-01/', '/kibo')).toBe('/lessons/tr-f-01/');
		expect(stripLocale('/kibo/', '/kibo')).toBe('/');
	});

	it('localizedHref her yol × dil birleşimi', () => {
		const paths = ['/', '/settings', '/settings/', '/tr/settings/', '/lessons/us-01/'];
		const bare: Record<string, string> = {
			'/': '/',
			'/settings': '/settings/',
			'/settings/': '/settings/',
			'/tr/settings/': '/settings/',
			'/lessons/us-01/': '/lessons/us-01/'
		};
		for (const { code } of UI_LOCALES) {
			for (const p of paths) {
				const want = code === DEFAULT_LOCALE ? bare[p] : `/${code}${bare[p]}`;
				expect(localizedHref(p, code), `${p} → ${code}`).toBe(want);
			}
		}
		expect(localizedHref('/about/#x', 'tr')).toBe('/tr/about/#x');
		expect(localizedHref('/tr/about/?q=1', 'en')).toBe('/about/?q=1');
		expect(localizedHref('settings', 'tr')).toBe('/tr/settings/');
	});

	it('langFromParam ve rota eşleştiricisi', () => {
		expect(langFromParam(undefined)).toBe('en');
		expect(langFromParam('tr')).toBe('tr');
		expect(langFromParam('en')).toBe('en');
		expect(langFromParam('xx')).toBe('en');
		expect(langMatcher('tr')).toBe('tr');
		// varsayılan dil önek almaz
		expect(langMatcher('en')).toBeUndefined();
		expect(langMatcher('settings')).toBeUndefined();
	});

	it('prerender girdileri: kök + her önekli dil', () => {
		expect(localeEntries()).toEqual([{}, ...PREFIXED_LOCALES.map((lang) => ({ lang }))]);
	});

	it('matchUiLocale', () => {
		expect(matchUiLocale(['tr-TR', 'en-US'])).toBe('tr');
		expect(matchUiLocale(['de-DE', 'en-GB'])).toBe('en');
		expect(matchUiLocale(['de', 'fr'])).toBeNull();
		expect(matchUiLocale([])).toBeNull();
		expect(matchUiLocale(undefined)).toBeNull();
	});

	it('suggestLocale', () => {
		const base = { preferred: [] as string[], chosen: null, dismissed: false };
		expect(suggestLocale({ ...base, current: 'en', preferred: ['tr-TR'] })).toBe('tr');
		expect(suggestLocale({ ...base, current: 'tr', preferred: ['tr-TR'] })).toBeNull();
		expect(suggestLocale({ ...base, current: 'tr', preferred: ['en-US'] })).toBe('en');
		expect(suggestLocale({ ...base, current: 'en', preferred: ['de'] })).toBeNull();
		// açık seçim ya da kapatılmış bant → öneri yok
		expect(suggestLocale({ ...base, current: 'en', preferred: ['tr'], chosen: 'en' })).toBeNull();
		expect(
			suggestLocale({ ...base, current: 'en', preferred: ['tr'], dismissed: true })
		).toBeNull();
		// eski Tuşla kullanıcısı: kökte, kayıtlı test dili tr
		expect(
			suggestLocale({ ...base, current: 'en', preferred: ['en-US'], typingLanguage: 'tr' })
		).toBe('tr');
		expect(
			suggestLocale({ ...base, current: 'tr', preferred: ['tr'], typingLanguage: 'en' })
		).toBeNull();
		expect(
			suggestLocale({ ...base, current: 'en', preferred: [], typingLanguage: 'de' })
		).toBeNull();
	});

	it('fmt', () => {
		expect(fmt('{n} sn kaldı', { n: 5 })).toBe('5 sn kaldı');
		expect(fmt('{a} {b}', { a: 1 })).toBe('1 {b}');
	});
});
