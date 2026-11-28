// Kelime/alıntı üreteci. Deterministik: aynı tohum + aynı liste → aynı çıktı.
import type { Language, Quote, QuoteData, QuoteLength, TestConfig, WordData } from './types';
import { randInt } from './rng';
import { nfc, normalizeTypable } from './text';

/** Üretim algoritması değişirse artırılır (sonuçlarda saklanır). */
export const GENERATOR_VERSION = 1;

/** İlk harfi dile uygun büyütür (TR: i → İ). */
export function capitalize(word: string, lang: Language): string {
	if (!word) return word;
	const first = String.fromCodePoint(word.codePointAt(0)!);
	return first.toLocaleUpperCase(lang === 'tr' ? 'tr' : 'en') + word.slice(first.length);
}

function randomNumber(rng: () => number): string {
	const len = 1 + randInt(rng, 4);
	let s = len === 1 ? String(randInt(rng, 10)) : String(1 + randInt(rng, 9));
	for (let i = 1; i < len; i++) s += String(randInt(rng, 10));
	return s;
}

function pickEnding(rng: () => number): string {
	const r = rng();
	if (r < 0.7) return '.';
	if (r < 0.85) return '?';
	return '!';
}

/**
 * count adet kelime üretir. punctuation: cümle başı büyük harf, cümle sonu . ? !,
 * ara noktalama (, ; :) ve ara sıra tırnak/parantez. numbers: kelimelerin bir kısmı sayı olur.
 * Art arda aynı kelime gelmez (liste tek kelimeden oluşmuyorsa).
 * Her çağrı yeni bir cümleyle başlar ve noktalama açıksa cümle sonuyla biter.
 */
export function generateWords(
	cfg: TestConfig,
	data: WordData,
	count: number,
	rng: () => number
): string[] {
	const list = data.words;
	const out: string[] = [];
	if (list.length === 0 || count <= 0) return out;
	let prev = -1;
	let sentenceStart = true;
	for (let i = 0; i < count; i++) {
		let idx = randInt(rng, list.length);
		if (list.length > 1) {
			for (let tries = 0; idx === prev && tries < 10; tries++) idx = randInt(rng, list.length);
			if (idx === prev) idx = (idx + 1) % list.length;
		}
		prev = idx;
		let w = nfc(list[idx]);
		let isNumber = false;
		if (cfg.numbers && rng() < 0.12) {
			w = randomNumber(rng);
			isNumber = true;
		}
		if (cfg.punctuation) {
			if (sentenceStart && !isNumber) w = capitalize(w, cfg.language);
			sentenceStart = false;
			const last = i === count - 1;
			const r = rng();
			if (last || r < 0.1) {
				w += pickEnding(rng);
				sentenceStart = true;
			} else if (r < 0.2) {
				w += ',';
			} else if (r < 0.23) {
				w += rng() < 0.5 ? ';' : ':';
			} else if (r < 0.26) {
				w = `"${w}"`;
			} else if (r < 0.28) {
				w = `(${w})`;
			}
		}
		out.push(w);
	}
	return out;
}

/** Alıntıyı yazılabilir kelimelere böler. */
export function quoteWords(quote: Quote): string[] {
	return splitWords(normalizeTypable(quote.text));
}

/** Özel metni yazılabilir kelimelere böler. */
export function customWords(text: string): string[] {
	return splitWords(normalizeTypable(text));
}

function splitWords(s: string): string[] {
	return s.split(' ').filter((w) => w.length > 0);
}

/** short < 100 karakter, medium 100–250, long > 250, all hepsi. */
export function filterQuotes(data: QuoteData, len: QuoteLength): Quote[] {
	if (len === 'all') return data.quotes.slice();
	return data.quotes.filter((q) => {
		const n = normalizeTypable(q.text).length;
		if (len === 'short') return n < 100;
		if (len === 'medium') return n >= 100 && n <= 250;
		return n > 250;
	});
}

/** Uzunluğa uygun bir alıntı seçer; uygun yoksa tüm alıntılardan seçer. Alıntı yoksa hata fırlatır. */
export function pickQuote(data: QuoteData, len: QuoteLength, rng: () => number): Quote {
	let pool = filterQuotes(data, len);
	if (pool.length === 0) pool = data.quotes;
	if (pool.length === 0) throw new Error('No quotes available');
	return pool[randInt(rng, pool.length)];
}
