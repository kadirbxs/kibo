import { describe, expect, it } from 'vitest';
import { en } from '#lib/i18n/en.ts';
import { tr } from '#lib/i18n/tr.ts';
import { fmt, getT, localeFromPath, localizedHref, stripLocale } from '#lib/i18n/index.ts';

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
});

describe('i18n yolları', () => {
	it('localeFromPath', () => {
		expect(localeFromPath('/')).toBe('tr');
		expect(localeFromPath('/settings/')).toBe('tr');
		expect(localeFromPath('/en/')).toBe('en');
		expect(localeFromPath('/en')).toBe('en');
		expect(localeFromPath('/en/about/')).toBe('en');
		expect(localeFromPath('/english/')).toBe('tr');
		expect(localeFromPath('/tusla/en/settings/', '/tusla')).toBe('en');
		expect(localeFromPath('/tusla/settings/', '/tusla')).toBe('tr');
	});

	it('localizedHref', () => {
		expect(localizedHref('/', 'tr')).toBe('/');
		expect(localizedHref('/', 'en')).toBe('/en/');
		expect(localizedHref('/settings', 'en')).toBe('/en/settings/');
		expect(localizedHref('/en/settings/', 'tr')).toBe('/settings/');
		expect(localizedHref('/about/#x', 'en')).toBe('/en/about/#x');
		expect(stripLocale('/en/')).toBe('/');
	});

	it('fmt', () => {
		expect(fmt('{n} sn kaldı', { n: 5 })).toBe('5 sn kaldı');
		expect(fmt('{a} {b}', { a: 1 })).toBe('1 {b}');
	});
});
