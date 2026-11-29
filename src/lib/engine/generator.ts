// Kelime/alıntı üreteci. Deterministik: aynı tohum + aynı liste → aynı çıktı.
import type { TypingLang, Quote, QuoteData, QuoteLength, TestConfig, WordData } from './types';
import { randInt } from './rng';
import { nfc, normalizeTypable } from './text';
import { caseLocale } from '../data/languages';

/** Üretim algoritması değişirse artırılır (sonuçlarda saklanır). */
export const GENERATOR_VERSION = 1;

/** İlk harfi dile uygun büyütür (TR: i → İ). */
export function capitalize(word: string, lang: TypingLang): string {
	if (!word) return word;
	const first = String.fromCodePoint(word.codePointAt(0)!);
	return first.toLocaleUpperCase(caseLocale(lang)) + word.slice(first.length);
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

/** Ağırlıklı pratikte düz (ağırlıksız) seçilen kelimelerin oranı. */
export const PLAIN_RATIO = 0.3;

/** Kelimenin ağırlık puanı: içerdiği karakterlerin ve bigramların ağırlıkları toplamı. */
export function wordWeight(
	word: string,
	weights: ReadonlyMap<string, number>,
	lang: TypingLang
): number {
	const cps = Array.from(word.toLocaleLowerCase(caseLocale(lang)));
	let score = 0;
	for (let i = 0; i < cps.length; i++) {
		score += weights.get(cps[i]) ?? 0;
		if (i > 0) score += weights.get(cps[i - 1] + cps[i]) ?? 0;
	}
	return score;
}

/**
 * Zayıf tuş / yavaş bigram ağırlıklı kelime üretimi (pratik modu). Kelime puanı = wordWeight;
 * seçimlerin ~%30'u düz rastgele, kalanı puanla orantılı. Art arda aynı kelime gelmez.
 * Noktalama / sayı uygulanmaz. Puanlı kelime yoksa düz rastgele seçer.
 */
export function generateWeighted(
	cfg: Pick<TestConfig, 'language'>,
	data: WordData,
	weights: ReadonlyMap<string, number>,
	count: number,
	rng: () => number
): string[] {
	const list = data.words.map((w) => nfc(w));
	const out: string[] = [];
	if (list.length === 0 || count <= 0) return out;
	const idx: number[] = [];
	const cum: number[] = [];
	let total = 0;
	for (let i = 0; i < list.length; i++) {
		const s = wordWeight(list[i], weights, cfg.language);
		if (s > 0) {
			total += s;
			idx.push(i);
			cum.push(total);
		}
	}
	const pickWeighted = (): number => {
		const r = rng() * total;
		let lo = 0;
		let hi = cum.length - 1;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if (cum[mid] > r) hi = mid;
			else lo = mid + 1;
		}
		return idx[lo];
	};
	let prev = -1;
	for (let n = 0; n < count; n++) {
		const weighted = total > 0 && rng() >= PLAIN_RATIO;
		let i = weighted ? pickWeighted() : randInt(rng, list.length);
		if (list.length > 1) {
			for (let tries = 0; i === prev && tries < 10; tries++) {
				i = weighted ? pickWeighted() : randInt(rng, list.length);
			}
			if (i === prev) i = (i + 1) % list.length;
		}
		prev = i;
		out.push(list[i]);
	}
	return out;
}
