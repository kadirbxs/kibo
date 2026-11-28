// Tekrar oynatıcısı zaman hesabı ve ekran klavyesi shift etiketi için regresyon testleri.
import { describe, expect, it } from 'vitest';
import { REPLAY_MAX_FRAME_MS, replayStep, seekPosition } from '#lib/components/stats/helpers.ts';
import { keyboardCells, showsShiftLegend } from '#lib/components/keyboard/geometry.ts';
import type { KeyboardLayout } from '#lib/engine/types.ts';

describe('replayStep', () => {
	it('normal karede dt × hız kadar ilerler', () => {
		expect(replayStep(1000, 16, 1, 30_000)).toBe(1016);
		expect(replayStep(1000, 16, 2, 30_000)).toBe(1032);
		expect(replayStep(1000, 16, 0.5, 30_000)).toBe(1008);
	});

	it('arka plan sekmesinden dönünce (uzun kare) sona sıçramaz', () => {
		// rAF gizli sekmede durur; ilk kare dakikalarca dt getirir.
		expect(replayStep(1000, 120_000, 1, 30_000)).toBe(1000 + REPLAY_MAX_FRAME_MS);
		expect(replayStep(1000, 120_000, 2, 30_000)).toBe(1000 + 2 * REPLAY_MAX_FRAME_MS);
	});

	it('sona kenetlenir, negatif dt geri sarmaz', () => {
		expect(replayStep(29_990, 16, 1, 30_000)).toBe(30_000);
		expect(replayStep(500, -40, 1, 30_000)).toBe(500);
	});
});

describe('seekPosition', () => {
	it('süre adımın katı değilse son ulaşılabilir değer sona eşlenir', () => {
		// max=12340, step=100 → range en fazla 12300 verir; sonun son tuşları da gösterilmeli.
		expect(seekPosition(12_300, 12_340, 100)).toBe(12_340);
		expect(seekPosition(12_200, 12_340, 100)).toBe(12_200);
	});

	it('süre adımın katıysa değer aynen kalır; aralık dışı kenetlenir', () => {
		expect(seekPosition(29_900, 30_000, 100)).toBe(29_900);
		expect(seekPosition(30_000, 30_000, 100)).toBe(30_000);
		expect(seekPosition(-5, 30_000, 100)).toBe(0);
		expect(seekPosition(99_999, 30_000, 100)).toBe(30_000);
	});
});

describe('showsShiftLegend', () => {
	const shiftShown = (layout: KeyboardLayout) =>
		keyboardCells(layout)
			.filter((c) => c.kind === 'char' && showsShiftLegend(c.normal, c.shift, layout))
			.map((c) => c.normal);

	it('US düzeninde I tuşu yalnızca küçük harfle gösterilir (TR arayüzünde de)', () => {
		expect(showsShiftLegend('i', 'I', 'us')).toBe(false);
		expect(shiftShown('us')).not.toContain('i');
	});

	it('TR düzenlerinde i → İ ve ı → I harfin büyüğüdür (EN arayüzünde de)', () => {
		for (const layout of ['tr-q', 'tr-f'] as const) {
			expect(showsShiftLegend('i', 'İ', layout)).toBe(false);
			expect(showsShiftLegend('ı', 'I', layout)).toBe(false);
			const shown = shiftShown(layout);
			expect(shown).not.toContain('i');
			expect(shown).not.toContain('ı');
		}
	});

	it('harf olmayan tuşlarda shift karakteri gösterilir', () => {
		expect(showsShiftLegend('1', '!', 'tr-q')).toBe(true);
		expect(showsShiftLegend('a', undefined, 'us')).toBe(false);
	});
});
