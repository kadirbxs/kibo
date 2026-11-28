// Ekran klavyesi geometrisi, ısı normalleştirme ve kurs haritası yardımcıları.
import { describe, expect, it } from 'vitest';
import {
	ROW_QUARTERS,
	assumedLayout,
	errorRates,
	heatForKey,
	heatPercent,
	keyboardCells,
	keysForChar,
	normalizeHeat,
	rowWidth
} from '../../../src/lib/components/keyboard/geometry';
import {
	continueLesson,
	groupLessons,
	lessonNumber,
	shortTitle,
	visibleKeys
} from '../../../src/lib/components/lessons/course';
import { KEYBOARD_LAYOUTS, LAYOUTS } from '../../../src/lib/engine/layout';
import { LESSONS } from '../../../src/lib/lessons/index';

describe('keyboardCells', () => {
	it.each(KEYBOARD_LAYOUTS)('%s: her satır tam 15 birim', (layout) => {
		const cells = keyboardCells(layout);
		for (let row = 1; row <= 5; row++) expect(rowWidth(cells, row)).toBe(ROW_QUARTERS);
	});

	it.each(KEYBOARD_LAYOUTS)('%s: hücreler çakışmaz ve kodlar tekildir', (layout) => {
		const cells = keyboardCells(layout);
		const codes = cells.map((c) => c.code);
		expect(new Set(codes).size).toBe(codes.length);
		const taken = new Set<string>();
		for (const c of cells) {
			for (let r = c.row; r < c.row + c.rowSpan; r++) {
				for (let col = c.col; col < c.col + c.span; col++) {
					const k = `${r}:${col}`;
					expect(taken.has(k), `${c.code} @ ${k}`).toBe(false);
					taken.add(k);
				}
			}
		}
	});

	it.each(KEYBOARD_LAYOUTS)('%s: karakter üreten her tuş çizilir', (layout) => {
		const codes = new Set(keyboardCells(layout).map((c) => c.code));
		for (const code of Object.keys(LAYOUTS[layout].keys)) expect(codes.has(code)).toBe(true);
	});

	it('ISO düzende sol shift kısa, US düzende uzun', () => {
		const shift = (l: 'tr-q' | 'us') =>
			keyboardCells(l).find((c) => c.code === 'ShiftLeft')?.span ?? 0;
		expect(shift('tr-q')).toBe(5);
		expect(shift('us')).toBe(9);
	});

	it('F klavyede ana sıra harfleri ve F/J kabartısı', () => {
		const cells = keyboardCells('tr-f');
		const keyF = cells.find((c) => c.code === 'KeyF');
		expect(keyF?.normal).toBe('a');
		expect(keyF?.bump).toBe(true);
		expect(keyF?.finger).toBe('l-index');
		expect(cells.find((c) => c.code === 'KeyA')?.normal).toBe('u');
	});
});

describe('keysForChar', () => {
	it('küçük harf: tek tuş', () => {
		expect(keysForChar('tr-q', 'a')).toEqual({ code: 'KeyA', shift: null });
		expect(keysForChar('tr-q', ' ')).toEqual({ code: 'Space', shift: null });
	});

	it('büyük harf: karşı eldeki shift', () => {
		expect(keysForChar('tr-q', 'A')).toEqual({ code: 'KeyA', shift: 'ShiftRight' });
		expect(keysForChar('tr-q', 'K')).toEqual({ code: 'KeyK', shift: 'ShiftLeft' });
		// TR: İ, i tuşunun shift'i; I, ı tuşunun shift'i
		expect(keysForChar('tr-q', 'İ')?.code).toBe('Quote');
		expect(keysForChar('tr-q', 'I')?.code).toBe('KeyI');
	});

	it('bilinmeyen ya da boş karakter → null', () => {
		expect(keysForChar('us', 'ş')).toBeNull();
		expect(keysForChar('us', null)).toBeNull();
		expect(keysForChar('us', '')).toBeNull();
	});
});

describe('ısı', () => {
	it('normalizeHeat: en büyük 1, taban altında ölçeklenmez', () => {
		expect(normalizeHeat({ a: 0.2, b: 0.1, c: 0 })).toEqual({ a: 1, b: 0.5, c: 0 });
		expect(normalizeHeat({ a: 0.05 }, 0.1)).toEqual({ a: 0.5 });
		expect(normalizeHeat({})).toEqual({});
	});

	it('heatForKey: normal ya da shift karakterinin en yükseği, boşluk', () => {
		const cell = { code: 'Digit1', normal: '1', shift: '!' };
		expect(heatForKey(cell, { '!': 0.4, '1': 0.2 })).toBe(0.4);
		expect(heatForKey(cell, { x: 1 })).toBeNull();
		expect(heatForKey(cell, undefined)).toBeNull();
		expect(heatForKey({ code: 'Space', normal: ' ', shift: ' ' }, { ' ': 2 })).toBe(1);
	});

	it('heatPercent sınırlar', () => {
		expect(heatPercent(0.333)).toBe(33);
		expect(heatPercent(-1)).toBe(0);
		expect(heatPercent(Number.NaN)).toBe(0);
	});

	it('errorRates: oran, ortalama ms, sıralama ve eşik', () => {
		const rates = errorRates(
			{
				a: { hits: 8, errors: 2, totalIntervalMs: 800, intervalCount: 4 },
				b: { hits: 1, errors: 0, totalIntervalMs: 0, intervalCount: 0 },
				c: { hits: 1, errors: 1, totalIntervalMs: 0, intervalCount: 0 }
			},
			2
		);
		expect(rates.map((r) => r.key)).toEqual(['c', 'a']);
		expect(rates[1]).toMatchObject({ errors: 2, attempts: 10, rate: 0.2, avgMs: 200 });
		expect(rates[0].avgMs).toBeNull();
	});
});

describe('assumedLayout', () => {
	it('açık ayar aynen; auto → test diline göre', () => {
		expect(assumedLayout('tr-f', 'en')).toBe('tr-f');
		expect(assumedLayout('auto', 'tr')).toBe('tr-q');
		expect(assumedLayout('auto', 'en')).toBe('us');
	});
});

describe('kurs haritası', () => {
	it.each(KEYBOARD_LAYOUTS)('%s: gruplar tüm dersleri sırayla kapsar', (layout) => {
		const groups = groupLessons(LESSONS[layout]);
		expect(groups.flatMap((g) => g.lessons.map((l) => l.id))).toEqual(
			LESSONS[layout].map((l) => l.id)
		);
		expect(groups.map((g) => g.id)).toEqual(['home', 'top', 'bottom', 'symbols', 'words']);
	});

	it('continueLesson: yıldızsız ilk ders; hepsi tamamsa null', () => {
		const list = LESSONS['tr-f'];
		expect(continueLesson(list, {})?.id).toBe('tr-f-01');
		expect(continueLesson(list, { 'tr-f-01': { stars: 2 }, 'tr-f-02': { stars: 0 } })?.id).toBe(
			'tr-f-02'
		);
		const all = Object.fromEntries(list.map((l) => [l.id, { stars: 1 }]));
		expect(continueLesson(list, all)).toBeNull();
	});

	it('başlık, numara ve görünür tuşlar', () => {
		expect(shortTitle('Ana sıra: sol el (a s d f)')).toBe('Ana sıra: sol el');
		expect(shortTitle('Noktalama')).toBe('Noktalama');
		expect(lessonNumber({ id: 'tr-q-07' })).toBe(7);
		expect(visibleKeys(['a', 'b', 'c'], 2)).toEqual({ shown: ['a', 'b'], more: 1 });
	});
});
