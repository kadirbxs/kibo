import { describe, expect, it } from 'vitest';
import {
	contrast,
	DEFAULT_THEME,
	getTheme,
	legendDim,
	luminance,
	mixHex,
	onAccent,
	themes,
	themeVars
} from '#lib/themes/index.ts';
import { DEFAULT_SETTINGS } from '#lib/stores/settings.svelte.ts';

const LEGACY_IDS = [
	'gece',
	'kagit',
	'lale',
	'cini',
	'kahve',
	'deniz',
	'orman',
	'gun-batimi',
	'murekkep',
	'lavanta',
	'kum',
	'berrak',
	'yuksek-kontrast-koyu',
	'yuksek-kontrast-acik'
];

describe('temalar', () => {
	it('en az 12 tema var, kimlikler benzersiz', () => {
		expect(themes.length).toBeGreaterThanOrEqual(12);
		expect(new Set(themes.map((t) => t.id)).size).toBe(themes.length);
		for (const t of themes) expect(t.id).toMatch(/^[a-z0-9-]+$/);
	});

	it('eski tema kimlikleri korunuyor (kayıtlı ayarlar bozulmaz)', () => {
		const ids = themes.map((t) => t.id);
		for (const id of LEGACY_IDS) expect(ids).toContain(id);
	});

	it('varsayılan tema grafit; bilinmeyen kimlik grafite düşer', () => {
		expect(DEFAULT_THEME).toBe('grafit');
		expect(DEFAULT_SETTINGS.theme).toBe('grafit');
		expect(getTheme(DEFAULT_THEME).id).toBe('grafit');
		expect(getTheme('yok-boyle-tema').id).toBe('grafit');
	});

	it('grafit tokenleri', () => {
		expect(getTheme('grafit').colors).toMatchObject({
			bg: '#202227',
			surface: '#2c2f36',
			keycapEdge: '#17191d',
			text: '#e8e2d4',
			textDim: '#8a8f99',
			accent: '#5aa9b5',
			accent2: '#e2b44b',
			error: '#ef6b67'
		});
	});

	it('themeVars tüm CSS değişkenlerini üretir', () => {
		const v = themeVars(getTheme('grafit'));
		for (const k of [
			'--bg',
			'--surface',
			'--keycap-edge',
			'--text',
			'--text-dim',
			'--legend-dim',
			'--accent',
			'--accent-2',
			'--on-accent',
			'--error',
			'--error-extra',
			'--caret'
		])
			expect(v[k]).toMatch(/^#[0-9a-f]{6}$/i);
	});

	it('mixHex', () => {
		expect(mixHex('#ffffff', '#000000', 1)).toBe('#ffffff');
		expect(mixHex('#ffffff', '#000000', 0)).toBe('#000000');
		expect(mixHex('#ff0000', '#0000ff', 0.5)).toBe('#800080');
	});

	it('contrast WCAG örnekleri', () => {
		expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
		expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 1);
	});

	for (const t of themes) {
		describe(t.id, () => {
			const c = t.colors;
			it('text/bg ≥ 7', () => expect(contrast(c.text, c.bg)).toBeGreaterThanOrEqual(7));
			it('text/surface ≥ 7', () => expect(contrast(c.text, c.surface)).toBeGreaterThanOrEqual(7));
			it('textDim/bg ≥ 4.5', () => expect(contrast(c.textDim, c.bg)).toBeGreaterThanOrEqual(4.5));
			it('accent/bg ≥ 3', () => expect(contrast(c.accent, c.bg)).toBeGreaterThanOrEqual(3));
			it('accent/surface ≥ 3', () =>
				expect(contrast(c.accent, c.surface)).toBeGreaterThanOrEqual(3));
			it('accent2/bg ≥ 3', () => expect(contrast(c.accent2, c.bg)).toBeGreaterThanOrEqual(3));
			it('accent2/surface ≥ 3', () =>
				expect(contrast(c.accent2, c.surface)).toBeGreaterThanOrEqual(3));
			it('error/bg ≥ 3', () => expect(contrast(c.error, c.bg)).toBeGreaterThanOrEqual(3));
			it('caret/bg ≥ 3', () => expect(contrast(c.caret, c.bg)).toBeGreaterThanOrEqual(3));
			it('legend-dim/surface ≥ 4.5', () =>
				expect(contrast(legendDim(c), c.surface)).toBeGreaterThanOrEqual(4.5));
			it('on-accent/accent ≥ 4.5', () =>
				expect(contrast(onAccent(c), c.accent)).toBeGreaterThanOrEqual(4.5));
			it('keycapEdge surface’ten koyu ve ayırt edilebilir', () => {
				expect(luminance(c.keycapEdge)).toBeLessThan(luminance(c.surface));
				expect(contrast(c.keycapEdge, c.surface)).toBeGreaterThanOrEqual(1.15);
			});
			it('textDim ile text ayırt edilebilir', () =>
				expect(contrast(c.text, c.textDim)).toBeGreaterThanOrEqual(1.8));
		});
	}
});
