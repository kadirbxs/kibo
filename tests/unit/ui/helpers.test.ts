import { describe, expect, it } from 'vitest';
import {
	TypingSession,
	type TestConfig,
	type WordData,
	type QuoteData
} from '../../../src/lib/engine/index';
import { getT, loadLocale } from '../../../src/lib/i18n/index';

await loadLocale('tr');
import {
	chartData,
	charsPerMs,
	comparePb,
	configKey,
	isValidResult,
	pacePosition,
	prepareTest,
	shortcutFor,
	snapshotWord,
	syncViews,
	testTypeLabel,
	TIME_INITIAL_WORDS,
	tracksPb,
	withAlpha,
	type KeyLike,
	type ShortcutState
} from '../../../src/lib/components/test/helpers';

const cfg = (over: Partial<TestConfig> = {}): TestConfig => ({
	mode: 'words',
	language: 'tr',
	wordlist: '200',
	time: 30,
	words: 10,
	quoteLength: 'all',
	punctuation: false,
	numbers: false,
	difficulty: 'normal',
	stopOnError: 'off',
	confidence: 'off',
	blind: false,
	asciiTolerant: false,
	seed: 42,
	...over
});

const words: WordData = {
	language: 'tr',
	name: '200',
	version: 3,
	words: ['bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz', 'on']
};
const quotes: QuoteData = {
	language: 'tr',
	version: 2,
	quotes: [{ id: 7, text: 'Ne mutlu Türk’üm diyene.', source: 'Atatürk — Söylev' }]
};
const loaders = {
	loadWords: async () => words,
	loadQuotes: async () => quotes
};

describe('prepareTest', () => {
	it('words modu istenen sayıda kelime ve liste sürümü verir', async () => {
		const p = await prepareTest(cfg({ words: 25 }), loaders);
		expect(p.words).toHaveLength(25);
		expect(p.opts.wordlistVersion).toBe(3);
		expect(p.empty).toBe(false);
	});

	it('aynı seed aynı metni üretir (tekrar), farklı seed farklı', async () => {
		const a = await prepareTest(cfg({ seed: 5 }), loaders);
		const b = await prepareTest(cfg({ seed: 5 }), loaders);
		const c = await prepareTest(cfg({ seed: 6 }), loaders);
		expect(a.words).toEqual(b.words);
		expect(a.words).not.toEqual(c.words);
	});

	it('süre modu başlangıç kelimeleri + deterministik moreWords', async () => {
		const a = await prepareTest(cfg({ mode: 'time' }), loaders);
		const b = await prepareTest(cfg({ mode: 'time' }), loaders);
		expect(a.words).toHaveLength(TIME_INITIAL_WORDS);
		expect(a.opts.moreWords?.(5)).toEqual(b.opts.moreWords?.(5));
	});

	it('alıntı modu kaynak bilgisini taşır ve metni normalize eder', async () => {
		const p = await prepareTest(cfg({ mode: 'quote' }), loaders);
		expect(p.opts.quote).toEqual({ id: 7, source: 'Atatürk — Söylev' });
		expect(p.words.join(' ')).toBe("Ne mutlu Türk'üm diyene.");
	});

	it('özel metin boşsa empty', async () => {
		expect((await prepareTest(cfg({ mode: 'custom', customText: '   ' }), loaders)).empty).toBe(
			true
		);
		const p = await prepareTest(cfg({ mode: 'custom', customText: 'merhaba  dünya' }), loaders);
		expect(p.words).toEqual(['merhaba', 'dünya']);
	});

	it('zen boş kelime listesiyle başlar', async () => {
		expect((await prepareTest(cfg({ mode: 'zen' }), loaders)).words).toEqual([]);
	});

	it('yükleme hatası yayılır', async () => {
		await expect(
			prepareTest(cfg(), {
				loadWords: async () => {
					throw new Error('ağ');
				},
				loadQuotes: async () => quotes
			})
		).rejects.toThrow('ağ');
	});
});

describe('configKey', () => {
	it('seed farkını yok sayar, diğer alanları ayırt eder', () => {
		expect(configKey(cfg({ seed: 1 }))).toBe(configKey(cfg({ seed: 2 })));
		expect(configKey(cfg({ words: 10 }))).not.toBe(configKey(cfg({ words: 25 })));
	});
});

describe('pacePosition', () => {
	const lens = [3, 2, 4];
	it('karakterleri kelime + boşluk olarak ilerletir', () => {
		expect(pacePosition(lens, 0)).toEqual({ word: 0, char: 0 });
		expect(pacePosition(lens, 2)).toEqual({ word: 0, char: 2 });
		expect(pacePosition(lens, 3)).toEqual({ word: 0, char: 3 });
		// 4 = boşluktan sonra ikinci kelimenin başı
		expect(pacePosition(lens, 4)).toEqual({ word: 1, char: 0 });
		expect(pacePosition(lens, 6)).toEqual({ word: 1, char: 2 });
		expect(pacePosition(lens, 7)).toEqual({ word: 2, char: 0 });
	});
	it('metin bitince son kelimenin sonunda durur; boş liste güvenli', () => {
		expect(pacePosition(lens, 999)).toEqual({ word: 2, char: 4 });
		expect(pacePosition([], 10)).toEqual({ word: 0, char: 0 });
	});
	it('60 wpm = saniyede 5 karakter', () => {
		expect(charsPerMs(60) * 1000).toBeCloseTo(5);
	});
});

describe('sonuç yardımcıları', () => {
	const counts = { correct: 10, incorrect: 0, extra: 0, missed: 0 };
	it('isValidResult', () => {
		expect(isValidResult({ duration: 5, charCounts: counts })).toBe(true);
		expect(isValidResult({ duration: 0.5, charCounts: counts })).toBe(false);
		expect(
			isValidResult({ duration: 5, charCounts: { correct: 0, incorrect: 0, extra: 0, missed: 3 } })
		).toBe(false);
	});

	it('tracksPb', () => {
		expect(tracksPb({ mode: 'time' })).toBe(true);
		expect(tracksPb({ mode: 'zen' })).toBe(false);
		expect(tracksPb({ mode: 'custom' })).toBe(false);
	});

	it('comparePb', () => {
		expect(comparePb({ wpm: 80, failed: false }, null)).toEqual({
			isPb: true,
			previous: null,
			diff: null
		});
		expect(comparePb({ wpm: 80, failed: false }, 70)).toEqual({
			isPb: true,
			previous: 70,
			diff: 10
		});
		expect(comparePb({ wpm: 60, failed: false }, 70).isPb).toBe(false);
		expect(comparePb({ wpm: 60, failed: false }, 70).diff).toBe(-10);
		expect(comparePb({ wpm: 90, failed: true }, 70).isPb).toBe(false);
	});

	it('testTypeLabel her iki dilde', () => {
		const tr = getT('tr');
		const en = getT('en');
		expect(testTypeLabel(cfg({ mode: 'time', time: 30, punctuation: true }), tr)).toBe(
			'süre 30 · Türkçe · en yaygın 200 · noktalama'
		);
		expect(
			testTypeLabel(cfg({ mode: 'quote', language: 'en', quoteLength: 'long' }), en)
		).toContain(en.quoteLength.long);
		expect(testTypeLabel(cfg({ mode: 'zen', difficulty: 'master' }), tr)).toBe('zen · usta');
	});

	it('chartData sıfır hatayı null yapar', () => {
		const d = chartData([
			{ second: 1, wpm: 50, raw: 60, errors: 0 },
			{ second: 2, wpm: 55, raw: 58, errors: 2 }
		]);
		expect(d).toEqual([
			[1, 2],
			[50, 55],
			[60, 58],
			[null, 2]
		]);
	});

	it('withAlpha', () => {
		expect(withAlpha('#ff0000', 0.5)).toBe('rgba(255, 0, 0, 0.5)');
		expect(withAlpha(' #0f0 ', 1)).toBe('rgba(0, 255, 0, 1)');
		expect(withAlpha('red', 0.3)).toBe('red');
	});
});

describe('kelime görünümü', () => {
	it('snapshotWord hedef harfleri ve fazla harfleri gösterir', () => {
		const s = new TypingSession(cfg(), ['ab', 'cd']);
		s.type('a', 0);
		s.type('x', 10);
		s.type('y', 20);
		const v = snapshotWord(s.words[0]);
		expect(v.letters.map((l) => l.ch).join('')).toBe('aby');
		expect(v.letters.map((l) => l.s)).toEqual(['correct', 'incorrect', 'extra']);
		expect(v.typedLen).toBe(3);
	});

	it('syncViews yalnızca etkilenen kelimeleri yeniden kopyalar', () => {
		const s = new TypingSession(cfg(), ['ab', 'cd', 'ef']);
		const v0 = s.words.map(snapshotWord);
		s.type('a', 0);
		const v1 = syncViews(v0, s.words, 0, s.index);
		expect(v1[0]).not.toBe(v0[0]);
		expect(v1[1]).toBe(v0[1]);
		expect(v1[2]).toBe(v0[2]);
		s.type('b', 10);
		s.space(20);
		const v2 = syncViews(v1, s.words, 0, s.index);
		expect(s.index).toBe(1);
		expect(v2[0].committed).toBe(true);
		expect(v2[1]).not.toBe(v1[1]);
		expect(v2[2]).toBe(v1[2]);
	});

	it('syncViews yeni eklenen kelimeleri ekler', () => {
		const s = new TypingSession(cfg({ mode: 'zen' }), []);
		const v0 = s.words.map(snapshotWord);
		s.type('a', 0);
		s.space(10);
		const v1 = syncViews(v0, s.words, 0, s.index);
		expect(v1).toHaveLength(2);
	});
});

describe('shortcutFor', () => {
	const key = (k: string, mods: Partial<KeyLike> = {}): KeyLike => ({
		key: k,
		shiftKey: false,
		ctrlKey: false,
		altKey: false,
		metaKey: false,
		...mods
	});
	const st = (over: Partial<ShortcutState> = {}): ShortcutState => ({
		quickRestart: 'tab',
		phase: 'test',
		inputFocused: true,
		started: true,
		zen: false,
		onNextButton: false,
		inEditable: false,
		onControl: false,
		paletteOpen: false,
		...over
	});

	it('tab ayarında yazarken Tab yeniden başlatır', () => {
		expect(shortcutFor(key('Tab'), st())).toBe('restart');
		expect(shortcutFor(key('Tab', { shiftKey: true }), st())).toBe(null);
	});

	it('test başlamadan Tab doğal odak geçişine bırakılır (Tab+Enter)', () => {
		expect(shortcutFor(key('Tab'), st({ started: false }))).toBe(null);
	});

	it('sonuç ekranında odak "sonraki test"teyken Tab devam eder', () => {
		expect(shortcutFor(key('Tab'), st({ phase: 'result', onNextButton: true }))).toBe('restart');
		expect(shortcutFor(key('Tab'), st({ phase: 'result', onNextButton: false }))).toBe('restart');
		expect(
			shortcutFor(key('Tab'), st({ phase: 'result', onNextButton: false, onControl: true }))
		).toBe(null);
	});

	describe('sonuç ekranı', () => {
		const res = (over: Partial<ShortcutState> = {}) =>
			st({ phase: 'result', inputFocused: false, ...over });

		it('kilit sırasında boşluk ve harfler yutulur (sonuç kaçmasın)', () => {
			expect(shortcutFor(key(' '), res({ resultLocked: true }))).toBe('swallow');
			expect(shortcutFor(key('a'), res({ resultLocked: true }))).toBe('swallow');
			expect(shortcutFor(key('Enter'), res({ resultLocked: true }))).toBe('swallow');
		});

		it('kilitten sonra her tuş yeni test açar', () => {
			expect(shortcutFor(key(' '), res())).toBe('next');
			expect(shortcutFor(key('k'), res())).toBe('next');
			expect(shortcutFor(key('Enter'), res())).toBe('next');
		});

		it('değiştiriciler, basılı tutma ve gezinme tuşları yeni test açmaz', () => {
			expect(shortcutFor(key('Shift', { shiftKey: true }), res())).toBe(null);
			expect(shortcutFor(key('k', { ctrlKey: true }), res())).toBe(null);
			expect(shortcutFor(key(' ', { repeat: true }), res())).toBe(null);
			expect(shortcutFor(key('ArrowLeft'), res())).toBe(null);
		});

		it('odak bir düğmedeyken Enter/Space o düğmeye aittir', () => {
			expect(shortcutFor(key('Enter'), res({ onControl: true }))).toBe(null);
			expect(shortcutFor(key(' '), res({ onControl: true }))).toBe(null);
			expect(shortcutFor(key('a'), res({ onControl: true }))).toBe('next');
		});

		it('palet açıkken hiçbir şey olmaz', () => {
			expect(shortcutFor(key('a'), res({ paletteOpen: true }))).toBe(null);
		});
	});

	it('esc ayarı: Esc yeniden başlatır, Tab başlatmaz', () => {
		expect(shortcutFor(key('Escape'), st({ quickRestart: 'esc' }))).toBe('restart');
		expect(shortcutFor(key('Tab'), st({ quickRestart: 'esc' }))).toBe(null);
		expect(shortcutFor(key('Escape'), st())).toBe(null);
	});

	it('palet ya da diyalog açıkken kısayol yok', () => {
		expect(shortcutFor(key('Tab'), st({ paletteOpen: true }))).toBe(null);
		expect(shortcutFor(key('Escape'), st({ quickRestart: 'esc', inEditable: true }))).toBe(null);
	});

	it('Shift+Enter yalnızca zen modunda bitirir', () => {
		expect(shortcutFor(key('Enter', { shiftKey: true }), st({ zen: true }))).toBe('finish');
		expect(shortcutFor(key('Enter', { shiftKey: true }), st())).toBe(null);
	});

	it('odak dışındayken harf tuşu yazma alanına odaklar; denetim üzerindeyken değil', () => {
		expect(shortcutFor(key('a'), st({ inputFocused: false }))).toBe('focus');
		expect(shortcutFor(key('a'), st({ inputFocused: false, onControl: true }))).toBe(null);
		expect(shortcutFor(key('a', { ctrlKey: true }), st({ inputFocused: false }))).toBe(null);
		expect(shortcutFor(key('Shift'), st({ inputFocused: false }))).toBe(null);
	});
});
