// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
	EDITABLE_SELECTOR,
	shortcutFor,
	type ShortcutState
} from '#lib/components/test/helpers.ts';

const key = (k: string) => ({
	key: k,
	shiftKey: false,
	ctrlKey: false,
	altKey: false,
	metaKey: false
});

const resultState = (over: Partial<ShortcutState> = {}): ShortcutState => ({
	quickRestart: 'tab',
	phase: 'result',
	inputFocused: false,
	started: true,
	zen: false,
	onNextButton: false,
	inEditable: false,
	onControl: false,
	paletteOpen: false,
	resultLocked: false,
	...over
});

describe('tekrar oynatıcısının zaman çubuğu', () => {
	it('range girdisi düzenlenebilir alan sayılır', () => {
		const el = document.createElement('input');
		el.type = 'range';
		expect(el.matches(EDITABLE_SELECTOR)).toBe(true);
		expect(document.createElement('button').matches(EDITABLE_SELECTOR)).toBe(false);
	});

	it('odak zaman çubuğundayken ok, boşluk ve harf tuşları yeni test açmaz', () => {
		const st = resultState({ inEditable: true, onControl: false });
		for (const k of ['ArrowLeft', 'ArrowRight', ' ', 'Home', 'a', 'Enter']) {
			expect(shortcutFor(key(k), st)).toBe(null);
		}
		// karşılaştırma: odak sonuç kapsayıcısındayken harf yeni test açar
		expect(shortcutFor(key('a'), resultState())).toBe('next');
	});
});
