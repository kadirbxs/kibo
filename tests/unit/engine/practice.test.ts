import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/lib/engine/rng';
import { generateWeighted, wordWeight } from '../../../src/lib/engine/generator';
import type { KeyAggregate, WordData } from '../../../src/lib/engine/index';
import {
	prepareTest,
	testTypeLabel,
	tracksPb,
	type DataLoaders
} from '../../../src/lib/components/test/helpers';
import { pbKey } from '../../../src/lib/stores/history';
import { getT, loadLocale } from '../../../src/lib/i18n/index';

await loadLocale('tr');
import { cfg } from './helpers';

const data: WordData = {
	language: 'tr',
	name: '200',
	version: 1,
	words: ['ev', 'şeker', 'kitap', 'masa', 'güneş', 'kalem', 'ağaç', 'şiş', 'deniz', 'okul']
};

describe('generateWeighted', () => {
	it('deterministik, art arda tekrar yok, ağırlıklı kelimeler baskın', () => {
		const w = new Map([['ş', 2]]);
		const a = generateWeighted({ language: 'tr' }, data, w, 300, createRng(5));
		const b = generateWeighted({ language: 'tr' }, data, w, 300, createRng(5));
		expect(a).toEqual(b);
		for (let i = 1; i < a.length; i++) expect(a[i]).not.toBe(a[i - 1]);
		const withS = a.filter((x) => x.includes('ş')).length;
		expect(withS / a.length).toBeGreaterThan(0.5);
		expect(a.some((x) => !x.includes('ş'))).toBe(true); // ~%30 düz
	});

	it('bigram ağırlığı ve boş ağırlıkta düz seçim', () => {
		expect(
			wordWeight(
				'şeker',
				new Map([
					['ek', 1],
					['ş', 2]
				]),
				'tr'
			)
		).toBe(3);
		expect(wordWeight('Şeker', new Map([['ş', 2]]), 'tr')).toBe(2);
		const out = generateWeighted({ language: 'tr' }, data, new Map(), 20, createRng(1));
		expect(out).toHaveLength(20);
	});
});

const agg: KeyAggregate = {
	tests: 5,
	keys: {
		ş: { hits: 5, errors: 5, totalIntervalMs: 2000, intervalCount: 5 },
		ğ: { hits: 5, errors: 4, totalIntervalMs: 2000, intervalCount: 5 },
		k: { hits: 5, errors: 3, totalIntervalMs: 500, intervalCount: 5 },
		e: { hits: 50, errors: 0, totalIntervalMs: 5000, intervalCount: 50 }
	},
	bigrams: {}
};

function loaders(over: Partial<DataLoaders> = {}): DataLoaders {
	return {
		loadWords: async () => data,
		loadQuotes: async () => ({ language: 'tr', version: 1, quotes: [] }),
		...over
	};
}

describe('prepareTest practice', () => {
	it('weak: ağırlıklı kelimeler, cfg.practiceWords yazılır, tekrar aynı metin', async () => {
		const c = cfg({ mode: 'practice', practiceKind: 'weak', words: 20, seed: 9 });
		const p = await prepareTest(c, loaders({ keyAggregate: async () => agg }));
		expect(p.notice).toBeUndefined();
		expect(p.words).toHaveLength(20);
		expect(c.practiceWords).toEqual(p.words);
		// practiceWords verilince aynen kullanılır (veri kaynağı çağrılmaz)
		const again = await prepareTest(
			cfg({ mode: 'practice', practiceKind: 'weak', practiceWords: p.words, seed: 1 }),
			loaders({
				keyAggregate: async () => {
					throw new Error('çağrılmamalı');
				}
			})
		);
		expect(again.words).toEqual(p.words);
	});

	it('weak: veri yoksa normal kelimeler + noData', async () => {
		const c = cfg({ mode: 'practice', practiceKind: 'weak', words: 15, punctuation: true });
		const p = await prepareTest(c, loaders({ keyAggregate: async () => null }));
		expect(p.notice).toBe('noData');
		expect(p.words).toHaveLength(15);
		for (const w of p.words) expect(data.words).toContain(w); // noktalama uygulanmaz
		const p2 = await prepareTest(cfg({ mode: 'practice', practiceKind: 'weak' }), loaders());
		expect(p2.notice).toBe('noData');
	});

	it('missed: vadesi gelenler + dolgu; az veri → noData', async () => {
		const due = ['şemsiye', 'ırmak', 'öğretmen'];
		const c = cfg({ mode: 'practice', practiceKind: 'missed', words: 10 });
		const p = await prepareTest(c, loaders({ dueWords: async () => due }));
		expect(p.notice).toBeUndefined();
		expect(p.words).toHaveLength(10);
		for (const d of due) expect(p.words).toContain(d);
		const few = await prepareTest(
			cfg({ mode: 'practice', practiceKind: 'missed', words: 10 }),
			loaders({ dueWords: async () => ['ırmak'] })
		);
		expect(few.notice).toBe('noData');
	});

	it('PB ve etiket', () => {
		expect(tracksPb({ mode: 'practice' })).toBe(false);
		const c = cfg({ mode: 'practice', practiceKind: 'missed' });
		expect(pbKey(c)).toBe('practice:missed|tr|-|p0|n0|a0');
		const label = testTypeLabel(c, getT('tr'));
		expect(label).toContain(getT('tr').modes.practice);
		expect(label).toContain(getT('tr').practiceKind.missed);
	});
});
