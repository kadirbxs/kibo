import { describe, expect, it } from 'vitest';
import {
	GENERATOR_VERSION,
	capitalize,
	customWords,
	filterQuotes,
	generateWords,
	pickQuote,
	quoteWords
} from '../../../src/lib/engine/generator';
import { createRng } from '../../../src/lib/engine/rng';
import type { QuoteData, WordData } from '../../../src/lib/engine/types';
import { cfg } from './helpers';

const trData: WordData = {
	language: 'tr',
	name: '200',
	version: 1,
	words: ['iyi', 'ılık', 'şehir', 'göz', 'çiçek', 'ev', 'bir', 'ağaç', 'ışık', 'insan']
};

describe('generator', () => {
	it('sürüm 1', () => {
		expect(GENERATOR_VERSION).toBe(1);
	});

	it('aynı tohum → aynı çıktı', () => {
		const c = cfg({ punctuation: true, numbers: true });
		const a = generateWords(c, trData, 200, createRng(7));
		const b = generateWords(c, trData, 200, createRng(7));
		expect(a).toEqual(b);
		expect(a).toHaveLength(200);
		const d = generateWords(c, trData, 200, createRng(8));
		expect(d).not.toEqual(a);
	});

	it('art arda aynı kelime yok', () => {
		const w = generateWords(cfg(), { ...trData, words: ['a', 'b'] }, 500, createRng(3));
		for (let i = 1; i < w.length; i++) expect(w[i]).not.toBe(w[i - 1]);
	});

	it('tek kelimelik liste çalışır', () => {
		expect(generateWords(cfg(), { ...trData, words: ['ev'] }, 3, createRng(1))).toEqual([
			'ev',
			'ev',
			'ev'
		]);
	});

	it('noktalama/sayı kapalıyken yalnızca liste kelimeleri', () => {
		const w = generateWords(cfg(), trData, 300, createRng(11));
		expect(w.every((x) => trData.words.includes(x))).toBe(true);
	});

	it('sayılar', () => {
		const w = generateWords(cfg({ numbers: true }), trData, 500, createRng(5));
		const nums = w.filter((x) => /^\d+$/.test(x));
		expect(nums.length).toBeGreaterThan(20);
		expect(nums.every((n) => n.length <= 4 && (n.length === 1 || n[0] !== '0'))).toBe(true);
	});

	it('noktalama: cümle başı büyük, son kelime cümle sonu', () => {
		const w = generateWords(cfg({ punctuation: true }), trData, 400, createRng(9));
		expect(/[.?!]$/.test(w.at(-1)!)).toBe(true);
		const first = w[0].replace(/^["(]/, '');
		expect(first[0]).toBe(first[0].toLocaleUpperCase('tr'));
		let ends = 0;
		for (let i = 1; i < w.length; i++) {
			if (/[.?!]["')]?$/.test(w[i - 1])) {
				ends++;
				const cur = w[i].replace(/^["(]/, '');
				expect(cur[0]).toBe(cur[0].toLocaleUpperCase('tr'));
			}
		}
		expect(ends).toBeGreaterThan(10);
		expect(w.some((x) => x.endsWith(','))).toBe(true);
	});

	it('TR büyük harf: i → İ, ı → I', () => {
		expect(capitalize('iyi', 'tr')).toBe('İyi');
		expect(capitalize('ılık', 'tr')).toBe('Ilık');
		expect(capitalize('işte', 'en')).toBe('Işte');
		expect(capitalize('island', 'en')).toBe('Island');
		const w = generateWords(
			cfg({ punctuation: true }),
			{ ...trData, words: ['iyi', 'ev'] },
			50,
			createRng(2)
		);
		expect(w.some((x) => x.startsWith('İyi'))).toBe(true);
		expect(w.some((x) => x.startsWith('Iyi'))).toBe(false);
	});
});

describe('alıntılar ve özel metin', () => {
	const mk = (id: number, len: number) => ({ id, text: 'a'.repeat(len), source: 'X — Y' });
	const data: QuoteData = {
		language: 'tr',
		version: 1,
		quotes: [mk(1, 50), mk(2, 99), mk(3, 100), mk(4, 250), mk(5, 251), mk(6, 400)]
	};

	it('filterQuotes uzunluk sınırları', () => {
		expect(filterQuotes(data, 'short').map((q) => q.id)).toEqual([1, 2]);
		expect(filterQuotes(data, 'medium').map((q) => q.id)).toEqual([3, 4]);
		expect(filterQuotes(data, 'long').map((q) => q.id)).toEqual([5, 6]);
		expect(filterQuotes(data, 'all')).toHaveLength(6);
	});

	it('pickQuote deterministik', () => {
		const a = pickQuote(data, 'long', createRng(4));
		const b = pickQuote(data, 'long', createRng(4));
		expect(a).toBe(b);
		expect([5, 6]).toContain(a.id);
		expect(() => pickQuote({ ...data, quotes: [] }, 'all', createRng(1))).toThrow();
	});

	it('quoteWords normalize eder', () => {
		expect(quoteWords({ id: 1, text: '“Ben”   geldim… — dedi', source: '' })).toEqual([
			'"Ben"',
			'geldim...',
			'-',
			'dedi'
		]);
	});

	it('customWords', () => {
		expect(customWords('  bir\niki\t üç  ')).toEqual(['bir', 'iki', 'üç']);
		expect(customWords('')).toEqual([]);
	});
});
