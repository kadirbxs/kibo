import { describe, expect, it } from 'vitest';
import { TypingSession } from '../../../src/lib/engine/session';
import {
	bigramStats,
	keyStats,
	mergeAggregate,
	missedWords,
	normalizeWord,
	practiceWeights,
	slowestBigrams,
	weakestKeys,
	type KeyAggregate
} from '../../../src/lib/engine/analysis';
import type { KeyLogEntry } from '../../../src/lib/engine/types';
import { cfg, feed } from './helpers';

function run(words: string[], text: string, dt = 100, over = {}) {
	const s = new TypingSession(cfg({ words: words.length, ...over }), words);
	feed(s, text, 0, dt);
	return s.result();
}

describe('keyStats', () => {
	it('isabet, hata ve aralıklar', () => {
		const r = run(['ab', 'cd'], 'ab x<cd');
		const k = keyStats(r.keylog, r.targets!);
		expect(k.a).toEqual({ hits: 1, errors: 0, totalIntervalMs: 0, intervalCount: 0 });
		expect(k.b).toEqual({ hits: 1, errors: 0, totalIntervalMs: 100, intervalCount: 1 });
		// x yanlış (beklenen c); c doğru ama önceki vuruş geri silme → aralık yok
		expect(k.c).toEqual({ hits: 1, errors: 1, totalIntervalMs: 0, intervalCount: 0 });
		expect(k.d).toEqual({ hits: 1, errors: 0, totalIntervalMs: 100, intervalCount: 1 });
		expect(k[' '].hits).toBe(1);
	});

	it('uzun duraklama aralığa girmez', () => {
		const r = run(['ab'], 'ab', 3000);
		const k = keyStats(r.keylog, r.targets!);
		expect(k.b.hits).toBe(1);
		expect(k.b.intervalCount).toBe(0);
	});

	it('TR küçük harf: İ → i, I → ı', () => {
		const r = run(['İI'], 'İI');
		const k = keyStats(r.keylog, r.targets!, { lang: 'tr' });
		expect(Object.keys(k).sort()).toEqual(['i', 'ı']);
	});

	it('stopOnError letter: reddedilen harf konumu ilerletmez', () => {
		const r = run(['ab'], 'axb', 100, { stopOnError: 'letter' });
		const k = keyStats(r.keylog, r.targets!, { stopOnError: 'letter' });
		expect(k.b.errors).toBe(1);
		expect(k.b.hits).toBe(1);
	});
});

describe('bigramStats', () => {
	it('kelime içi ardışık doğru geçişler ve hatalar', () => {
		const r = run(['abc', 'ab'], 'abc ax<b');
		const b = bigramStats(r.keylog, r.targets!);
		expect(b.ab).toEqual({ count: 1, errors: 1, totalMs: 100 });
		expect(b.bc).toEqual({ count: 1, errors: 0, totalMs: 100 });
		expect(b['c ']).toBeUndefined();
	});
});

describe('missedWords / normalizeWord', () => {
	it('yanlış commit edilen kelimeler, düzeltilse bile', () => {
		const r = run(['bir', 'iki', 'üç'], 'bir ikk <<<iki üç');
		expect(missedWords(r.keylog, r.targets!)).toEqual(['iki']);
	});

	it('normalizeWord', () => {
		expect(normalizeWord('"Işık,"', 'tr')).toBe('ışık');
		expect(normalizeWord('123', 'tr')).toBe('');
		expect(normalizeWord('İyi.', 'tr')).toBe('iyi');
	});
});

describe('aggregate', () => {
	const stats = {
		keys: { a: { hits: 10, errors: 0, totalIntervalMs: 1000, intervalCount: 10 } },
		bigrams: { ab: { count: 4, errors: 0, totalMs: 400 } }
	};

	it('sönümlü birleştirme', () => {
		const a1 = mergeAggregate(null, stats);
		expect(a1.tests).toBe(1);
		const a2 = mergeAggregate(a1, stats, 0.5);
		expect(a2.keys.a.hits).toBe(15);
		expect(a2.bigrams.ab.totalMs).toBe(600);
		expect(a1.keys.a.hits).toBe(10); // saf
	});

	it('weakestKeys / slowestBigrams / practiceWeights', () => {
		const agg: KeyAggregate = {
			tests: 3,
			keys: {
				a: { hits: 20, errors: 0, totalIntervalMs: 2000, intervalCount: 20 },
				ş: { hits: 10, errors: 10, totalIntervalMs: 3000, intervalCount: 10 },
				ğ: { hits: 10, errors: 0, totalIntervalMs: 4000, intervalCount: 10 },
				z: { hits: 1, errors: 3, totalIntervalMs: 0, intervalCount: 0 },
				' ': { hits: 30, errors: 30, totalIntervalMs: 0, intervalCount: 0 }
			},
			bigrams: {
				ab: { count: 10, errors: 0, totalMs: 1000 },
				şğ: { count: 5, errors: 1, totalMs: 2000 },
				xy: { count: 1, errors: 0, totalMs: 900 }
			}
		};
		const weak = weakestKeys(agg, 2).map((k) => k.key);
		expect(weak).toEqual(['ş', 'ğ']); // z yetersiz deneme, boşluk hariç
		expect(slowestBigrams(agg, 5).map((b) => b.bigram)).toEqual(['şğ', 'ab']);
		const w = practiceWeights(agg);
		expect(w.has('ş')).toBe(true);
		expect(w.has('şğ')).toBe(true);
		expect(w.has('a')).toBe(false);
		expect(practiceWeights(null).size).toBe(0);
	});
});

describe('keylog olmadan güvenli', () => {
	it('boş', () => {
		const empty: KeyLogEntry[] = [];
		expect(keyStats(empty, [])).toEqual({});
		expect(bigramStats(empty, ['a'])).toEqual({});
		expect(missedWords(empty, [])).toEqual([]);
	});
});
