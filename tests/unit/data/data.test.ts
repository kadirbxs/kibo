import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { TypingLang, QuoteData, WordData, Wordlist } from '../../../src/lib/engine/types';
// @ts-expect-error -- düz .mjs betiği, tip bildirimi yok
import * as v from '../../../scripts/validate-data.mjs';

const root = join(__dirname, '..', '..', '..');
const read = <T>(...p: string[]): T => JSON.parse(readFileSync(join(root, 'static', ...p), 'utf8'));

const langs: TypingLang[] = ['tr', 'en'];
const lists: [Wordlist, number][] = [
	['200', 200],
	['1k', 1000]
];

describe('kelime listeleri', () => {
	for (const lang of langs) {
		const pattern = lang === 'tr' ? /^[a-zçğıöşü]+$/ : /^[a-z]+$/;
		for (const [list, count] of lists) {
			describe(`${lang}_${list}`, () => {
				const data = read<WordData>('words', `${lang}_${list}.json`);

				it('üst bilgiler doğru', () => {
					expect(data.language).toBe(lang);
					expect(data.name).toBe(list);
					expect(data.version).toBe(1);
				});

				it(`tam olarak ${count} kelime`, () => {
					expect(data.words).toHaveLength(count);
				});

				it('tekrar yok', () => {
					expect(new Set(data.words).size).toBe(data.words.length);
				});

				it('yalnızca küçük harf ve izinli karakterler', () => {
					const bad = data.words.filter(
						(w) => !pattern.test(w) || w !== w.toLocaleLowerCase(lang) || w !== w.normalize('NFC')
					);
					expect(bad).toEqual([]);
				});

				it("en az 2 harf (TR'de yalnızca 'o' istisna)", () => {
					const short = data.words.filter((w) => w.length < 2 && !(lang === 'tr' && w === 'o'));
					expect(short).toEqual([]);
				});

				it('doğrulayıcı betik hata vermez', () => {
					expect(v.validateWordData(data, lang, list)).toEqual([]);
				});
			});
		}

		it(`${lang}: 200 listesi 1k listesinin ilk 200 kelimesi`, () => {
			const small = read<WordData>('words', `${lang}_200.json`);
			const big = read<WordData>('words', `${lang}_1k.json`);
			expect(small.words).toEqual(big.words.slice(0, 200));
		});
	}

	it('TR listesi Türkçe harfleri içerir, büyük İ/I içermez', () => {
		const tr = read<WordData>('words', 'tr_1k.json').words.join('');
		for (const ch of 'çğıöşü') expect(tr).toContain(ch);
		expect(tr).not.toMatch(/[İI]/);
	});
});

describe('alıntılar', () => {
	for (const lang of langs) {
		describe(lang, () => {
			const data = read<QuoteData>('quotes', `${lang}.json`);

			it('üst bilgiler doğru ve en az 40 alıntı', () => {
				expect(data.language).toBe(lang);
				expect(data.version).toBe(1);
				expect(data.quotes.length).toBeGreaterThanOrEqual(40);
			});

			it('id ve metinler benzersiz', () => {
				expect(new Set(data.quotes.map((q) => q.id)).size).toBe(data.quotes.length);
				expect(new Set(data.quotes.map((q) => q.text)).size).toBe(data.quotes.length);
			});

			it('yasak (klavyeyle yazılamayan) karakter yok', () => {
				const bad = data.quotes.filter(
					(q) => v.FORBIDDEN_QUOTE_CHARS.test(q.text) || !v.QUOTE_CHARSET.test(q.text)
				);
				expect(bad.map((q) => q.id)).toEqual([]);
			});

			it('metinler normalize (NFC, kırpılmış, çift boşluksuz)', () => {
				for (const q of data.quotes) {
					expect(q.text).toBe(q.text.normalize('NFC').trim());
					expect(q.text).not.toMatch(/ {2}/);
				}
			});

			it('kaynak "Yazar — Eser" biçiminde', () => {
				for (const q of data.quotes) expect(q.source).toMatch(/^\S.* — \S.*$/);
			});

			it('kısa/orta/uzun dağılımı dengeli', () => {
				const b = { short: 0, medium: 0, long: 0 } as Record<string, number>;
				for (const q of data.quotes) b[v.quoteBucket(q.text)]++;
				expect(b.short).toBeGreaterThanOrEqual(8);
				expect(b.medium).toBeGreaterThanOrEqual(8);
				expect(b.long).toBeGreaterThanOrEqual(8);
			});

			it('doğrulayıcı betik hata vermez', () => {
				expect(v.validateQuoteData(data, lang)).toEqual([]);
			});
		});
	}
});

describe('validateAll', () => {
	it('tüm veri geçerli', () => {
		expect(v.validateAll(root).errors).toEqual([]);
	});

	it('bozuk veriyi yakalar', () => {
		const bad = { language: 'tr', name: '200', version: 1, words: ['İyi', 'iyi', 'iyi', 'a1'] };
		expect(v.validateWordData(bad, 'tr', '200').length).toBeGreaterThan(0);
		const badQ = {
			language: 'en',
			version: 1,
			quotes: [{ id: 1, text: 'He said “hi”…', source: 'X' }]
		};
		expect(v.validateQuoteData(badQ, 'en').length).toBeGreaterThan(0);
	});
});
