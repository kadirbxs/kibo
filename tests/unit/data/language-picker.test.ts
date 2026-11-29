import { describe, expect, it } from 'vitest';
import {
	MAX_RECENT,
	foldSearch,
	parseRecent,
	pickSize,
	pushRecent,
	searchLanguages,
	splitSizeQuery
} from '#lib/data/language-picker.ts';
import { getTypingLanguage } from '#lib/data/languages.ts';

describe('dil seçici araması', () => {
	it('İngilizce ad, yerel ad ve kodla bulur', () => {
		expect(searchLanguages('turk').langs[0].code).toBe('tr');
		expect(searchLanguages('türkçe').langs[0].code).toBe('tr');
		expect(searchLanguages('turkce').langs[0].code).toBe('tr');
		expect(searchLanguages('deutsch').langs[0].code).toBe('de');
		expect(searchLanguages('ar').langs[0].code).toBe('ar');
		expect(searchLanguages('العربية').langs[0].code).toBe('ar');
		expect(searchLanguages('हिन्दी').langs[0].code).toBe('hi');
		expect(searchLanguages('espanol').langs[0].code).toBe('es');
		expect(searchLanguages('zzzz').langs).toEqual([]);
	});

	it('boyut belirteci: "german 5k" → yalnız 5k olan diller, önerilen boyut 5k', () => {
		expect(splitSizeQuery('german 5k')).toEqual({ text: 'german', size: '5k' });
		expect(splitSizeQuery('turkish_1k')).toEqual({ text: 'turkish', size: '1k' });
		expect(splitSizeQuery('10k')).toEqual({ text: '', size: '10k' });
		expect(splitSizeQuery('5kx')).toEqual({ text: '5kx', size: null });
		const r = searchLanguages('german 5k');
		expect(r.size).toBe('5k');
		expect(r.langs[0].code).toBe('de');
	});

	it('boş sorgu tüm dilleri kayıt sırasıyla verir', () => {
		const r = searchLanguages('');
		expect(r.langs[0].code).toBe('en');
		expect(r.langs.length).toBeGreaterThan(30);
	});

	it('foldSearch aksanları katlar', () => {
		expect(foldSearch('Čeština')).toBe('cestina');
		expect(foldSearch('Íslenska')).toBe('islenska');
		expect(foldSearch('Türkçe')).toBe('turkce');
	});
});

describe('son kullanılanlar', () => {
	it('bozuk / kayıtsız / tekrar girdiler atılır, en fazla 5', () => {
		expect(parseRecent(null)).toEqual([]);
		expect(parseRecent('{')).toEqual([]);
		expect(parseRecent('{"a":1}')).toEqual([]);
		const raw = JSON.stringify([
			{ code: 'tr', size: '1k' },
			{ code: 'xx', size: '200' },
			{ code: 'tr', size: '3k' },
			{ code: 'tr', size: '1k' },
			{ code: 'ar', size: '5k' },
			null,
			{ code: 'de', size: '200' },
			{ code: 'fr', size: '200' },
			{ code: 'es', size: '200' },
			{ code: 'it', size: '200' }
		]);
		const list = parseRecent(raw);
		expect(list[0]).toEqual({ code: 'tr', size: '1k' });
		expect(list[1]).toEqual({ code: 'ar', size: '5k' });
		expect(list).toHaveLength(MAX_RECENT);
	});

	it('pushRecent başa ekler, tekrarı kaldırır, sınırlar', () => {
		let l = pushRecent([], { code: 'tr', size: '200' });
		l = pushRecent(l, { code: 'ar', size: '1k' });
		l = pushRecent(l, { code: 'tr', size: '200' });
		expect(l).toEqual([
			{ code: 'tr', size: '200' },
			{ code: 'ar', size: '1k' }
		]);
		for (const c of ['de', 'fr', 'es', 'it', 'pt']) l = pushRecent(l, { code: c, size: '200' });
		expect(l).toHaveLength(MAX_RECENT);
		expect(l[0].code).toBe('pt');
	});

	it('pickSize dilde olmayan boyutta en küçüğe düşer', () => {
		const tr = getTypingLanguage('tr')!;
		expect(pickSize(tr, '1k')).toBe('1k');
		expect(pickSize({ ...tr, sizes: ['200', '1k'] }, '10k')).toBe('200');
		expect(pickSize(tr, null)).toBe('200');
	});
});
