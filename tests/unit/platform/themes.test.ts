import { describe, expect, it } from 'vitest';
import { contrast, DEFAULT_THEME, getTheme, themes } from '#lib/themes/index.ts';

describe('temalar', () => {
	it('en az 12 tema var, kimlikler benzersiz', () => {
		expect(themes.length).toBeGreaterThanOrEqual(12);
		expect(new Set(themes.map((t) => t.id)).size).toBe(themes.length);
		for (const t of themes) expect(t.id).toMatch(/^[a-z0-9-]+$/);
	});

	it('varsayılan tema gece', () => {
		expect(getTheme(DEFAULT_THEME).id).toBe('gece');
		expect(getTheme('yok-boyle-tema').id).toBe(themes[0].id);
	});

	it('contrast WCAG örnekleri', () => {
		expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
		expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 1);
	});

	for (const t of themes) {
		describe(t.id, () => {
			const c = t.colors;
			it('text/bg ≥ 7', () => expect(contrast(c.text, c.bg)).toBeGreaterThanOrEqual(7));
			it('textDim/bg ≥ 3', () => expect(contrast(c.textDim, c.bg)).toBeGreaterThanOrEqual(3));
			it('accent/bg ≥ 3', () => expect(contrast(c.accent, c.bg)).toBeGreaterThanOrEqual(3));
			it('error/bg ≥ 3', () => expect(contrast(c.error, c.bg)).toBeGreaterThanOrEqual(3));
			it('caret/bg ≥ 3', () => expect(contrast(c.caret, c.bg)).toBeGreaterThanOrEqual(3));
			it('text/surface ≥ 4.5', () =>
				expect(contrast(c.text, c.surface)).toBeGreaterThanOrEqual(4.5));
			it('textDim ile text ayırt edilebilir', () =>
				expect(contrast(c.text, c.textDim)).toBeGreaterThanOrEqual(1.8));
		});
	}
});
