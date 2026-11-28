// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_COLORS, readThemeColors } from '#lib/share/card.ts';

describe('readThemeColors', () => {
	afterEach(() => {
		document.documentElement.removeAttribute('style');
	});

	it('boş değişkenlerde varsayılan renklere düşer', () => {
		expect(readThemeColors()).toEqual(DEFAULT_COLORS);
	});

	it(':root değişkenlerini okur', () => {
		const r = document.documentElement;
		r.style.setProperty('--bg', '#000000');
		r.style.setProperty('--accent-2', ' #ffcc00 ');
		r.style.setProperty('--keycap-edge', '#111111');
		const c = readThemeColors();
		expect(c.bg).toBe('#000000');
		expect(c.accent2).toBe('#ffcc00');
		expect(c.edge).toBe('#111111');
		expect(c.text).toBe(DEFAULT_COLORS.text);
	});
});
