// @vitest-environment jsdom
// Uçtan uca duman testi: gerçek kelime listesi + üretici + TypingSession ile 25 kelimelik
// bir testi programatik olarak "yazar" ve sonucun makul olduğunu doğrular.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { TestConfig, WordData } from '../../../src/lib/engine/types';
import { createRng } from '../../../src/lib/engine/rng';
import { generateWords } from '../../../src/lib/engine/generator';
import { TypingSession } from '../../../src/lib/engine/session';

const data = JSON.parse(
	readFileSync(resolve(process.cwd(), 'static/words/tr_200.json'), 'utf8')
) as WordData;

function config(over: Partial<TestConfig> = {}): TestConfig {
	return {
		mode: 'words',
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
		seed: 20261128,
		...over
	};
}

/** Saniyede ~6 tuş (≈ 70 wpm) hızında yazar; dt ms aralıkla. */
const DT = 170;

describe('uçtan uca yazma akışı (tr_200, 25 kelime)', () => {
	it('kelime listesi gerçek veriden geliyor', () => {
		expect(data.language).toBe('tr');
		expect(data.words).toHaveLength(200);
	});

	it('kusursuz yazım: %100 doğruluk, makul wpm', () => {
		const cfg = config();
		const words = generateWords(cfg, data, cfg.words, createRng(cfg.seed));
		expect(words).toHaveLength(25);
		// Aynı tohum aynı kelimeleri üretir.
		expect(generateWords(cfg, data, cfg.words, createRng(cfg.seed))).toEqual(words);

		const s = new TypingSession(cfg, words, { wordlistVersion: data.version });
		let t = 1000;
		words.forEach((w, i) => {
			for (const c of Array.from(w)) {
				expect(s.type(c, t)).toBe(true);
				t += DT;
			}
			if (i < words.length - 1) {
				expect(s.space(t)).toBe(true);
				t += DT;
			}
		});
		expect(s.finished).toBe(true);
		const r = s.result();
		const chars = words.join(' ').length;
		expect(r.accuracy).toBe(100);
		expect(r.correctWords).toBe(25);
		expect(r.wordsTyped).toBe(25);
		expect(r.charCounts).toEqual({
			correct: words.join('').length,
			incorrect: 0,
			extra: 0,
			missed: 0
		});
		expect(r.failed).toBe(false);
		expect(r.wordlistVersion).toBe(data.version);
		// Süre: ilk tuştan son tuşa (chars - 1) aralık.
		expect(r.duration).toBeCloseTo(((chars - 1) * DT) / 1000, 1);
		// ~70 wpm civarı; raw ≥ wpm.
		expect(r.wpm).toBeGreaterThan(55);
		expect(r.wpm).toBeLessThan(80);
		expect(r.raw).toBeGreaterThanOrEqual(r.wpm);
		expect(r.history.length).toBeGreaterThanOrEqual(Math.floor(r.duration));
		expect(r.history.every((h) => h.errors === 0)).toBe(true);
		// Sabit tempo → yüksek tutarlılık.
		expect(r.consistency).toBeGreaterThan(70);
		expect(r.consistency).toBeLessThanOrEqual(100);
		expect(r.keylog.length).toBe(chars);
	});

	it('birkaç hatalı yazım: doğruluk düşer, yanlış kelime sayılır, wpm < raw', () => {
		const cfg = config({ seed: 7 });
		const words = generateWords(cfg, data, cfg.words, createRng(cfg.seed));
		const s = new TypingSession(cfg, words);
		let t = 0;
		const key = (c: string) => {
			if (c === ' ') s.space(t);
			else s.type(c, t);
			t += DT;
		};
		words.forEach((w, i) => {
			const cps = Array.from(w);
			if (i === 2) {
				// İlk harfi yanlış yaz, geri sil, düzelt.
				key(cps[0] === 'x' ? 'q' : 'x');
				s.backspace(t);
				t += DT;
				cps.forEach(key);
			} else if (i === 5) {
				// Son harfi yanlış bırak.
				cps.slice(0, -1).forEach(key);
				key(cps[cps.length - 1] === 'z' ? 'y' : 'z');
			} else if (i === 9) {
				// Fazladan karakter.
				cps.forEach(key);
				key('k');
			} else if (i === 13 && cps.length > 1) {
				// Kelimeyi yarım bırak (eksik harfler).
				key(cps[0]);
			} else {
				cps.forEach(key);
			}
			if (i < words.length - 1) key(' ');
		});
		expect(s.finished).toBe(true);
		const r = s.result();
		expect(r.failed).toBe(false);
		expect(r.wordsTyped).toBe(25);
		const wrongWords = words[13].length > 1 ? 3 : 2;
		expect(r.correctWords).toBe(25 - wrongWords);
		expect(r.charCounts.incorrect).toBe(1);
		expect(r.charCounts.extra).toBe(1);
		if (words[13].length > 1) expect(r.charCounts.missed).toBe(words[13].length - 1);
		expect(r.accuracy).toBeLessThan(100);
		expect(r.accuracy).toBeGreaterThan(90);
		expect(r.wpm).toBeGreaterThan(30);
		expect(r.wpm).toBeLessThan(r.raw);
		expect(r.history.some((h) => h.errors > 0)).toBe(true);
		expect(r.keylog.some((e) => e.k === 'backspace')).toBe(true);
		expect(r.consistency).toBeGreaterThan(0);
	});

	it('süre modu: tick ile biter ve kelimeler uzatılır', () => {
		const cfg = config({ mode: 'time', time: 15 });
		const rng = createRng(cfg.seed);
		const words = generateWords(cfg, data, 50, rng);
		const s = new TypingSession(cfg, words, {
			moreWords: (n) => generateWords(cfg, data, n, rng)
		});
		let t = 0;
		let i = 0;
		while (!s.finished && t < 20000) {
			const w = s.words[s.index].target;
			for (const c of Array.from(w)) {
				s.type(c, t);
				t += DT;
				if (s.tick(t)) break;
			}
			if (s.finished) break;
			s.space(t);
			t += DT;
			s.tick(t);
			i++;
		}
		expect(s.finished).toBe(true);
		const r = s.result();
		expect(r.duration).toBe(15);
		expect(r.history).toHaveLength(15);
		expect(r.wpm).toBeGreaterThan(55);
		expect(r.wpm).toBeLessThan(80);
		expect(i).toBeGreaterThan(10);
	});
});
