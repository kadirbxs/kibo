import { describe, expect, it } from 'vitest';
import {
	FINGERS,
	HOME_KEYS,
	KEYBOARD_LAYOUTS,
	LAYOUTS,
	charToKey,
	detectLayout,
	fingerFor,
	resolveLayout,
	type KeySample
} from '../../../src/lib/engine/layout';
import { isLetterSample } from '../../../src/lib/engine/input';

const row = (layout: keyof typeof LAYOUTS, i: number) =>
	LAYOUTS[layout].rows[i].map((c) => LAYOUTS[layout].keys[c].normal).join('');

describe('düzenler', () => {
	it('Türkçe F satırları', () => {
		expect(row('tr-f', 1)).toBe('fgğıodrnhpqw');
		expect(row('tr-f', 2)).toBe('uieaütkmlyşx');
		expect(row('tr-f', 3)).toBe('<jövcçzsb.,');
		expect(row('tr-f', 0)).toBe('+1234567890/-');
	});

	it('Türkçe Q satırları', () => {
		expect(row('tr-q', 1)).toBe('qwertyuıopğü');
		expect(row('tr-q', 2)).toBe('asdfghjklşi,');
		expect(row('tr-q', 3)).toBe('<zxcvbnmöç.');
	});

	it('US satırları', () => {
		expect(row('us', 1)).toBe('qwertyuiop[]');
		expect(row('us', 2)).toBe("asdfghjkl;'\\");
		expect(row('us', 3)).toBe('zxcvbnm,./');
	});

	it('Shift: Türkçe büyük harf ve semboller', () => {
		expect(charToKey('tr-q', 'İ')).toEqual({ code: 'Quote', shift: true });
		expect(charToKey('tr-q', 'I')).toEqual({ code: 'KeyI', shift: true });
		expect(charToKey('tr-f', 'ı')).toEqual({ code: 'KeyR', shift: false });
		expect(charToKey('tr-f', ':')).toEqual({ code: 'Period', shift: true });
		expect(charToKey('us', '?')).toEqual({ code: 'Slash', shift: true });
		expect(charToKey('us', ' ')).toEqual({ code: 'Space', shift: false });
		expect(charToKey('us', 'ş')).toBeNull();
	});

	it('her harf tuşunun parmağı var; ana sıra', () => {
		for (const l of KEYBOARD_LAYOUTS) {
			for (const code of Object.keys(LAYOUTS[l].keys)) expect(FINGERS[code], code).toBeTruthy();
		}
		expect(HOME_KEYS.map((c) => LAYOUTS['tr-f'].keys[c].normal).join('')).toBe('uieakmly');
		expect(fingerFor('tr-f', 'a')).toBe('l-index');
		expect(fingerFor('tr-q', 'ş')).toBe('r-pinky');
		expect(fingerFor('us', ' ')).toBe('thumb');
	});

	it('her Türkçe harf iki TR düzeninde de yazılabilir', () => {
		for (const ch of 'abcçdefgğhıijklmnoöprsştuüvyzqwx') {
			for (const l of ['tr-q', 'tr-f'] as const) {
				expect(charToKey(l, ch), `${l} ${ch}`).not.toBeNull();
				expect(charToKey(l, ch.toLocaleUpperCase('tr')), `${l} upper ${ch}`).not.toBeNull();
			}
		}
	});
});

function samples(layout: 'tr-q' | 'tr-f' | 'us', text: string): KeySample[] {
	return Array.from(text).map((ch) => {
		const k = charToKey(layout, ch)!;
		return { code: k.code, key: ch };
	});
}

describe('detectLayout', () => {
	it('yetersiz örnek → null', () => {
		expect(detectLayout(samples('tr-f', 'kelime'))).toBeNull();
	});

	it('F, Q ve US ayırt edilir', () => {
		expect(detectLayout(samples('tr-f', 'bugünhavaçokgüzeldişarıçıkalım'))).toBe('tr-f');
		expect(detectLayout(samples('tr-q', 'bugünhavaçokgüzeldişarıçıkalım'))).toBe('tr-q');
		expect(detectLayout(samples('us', 'thequickbrownfoxjumpsoverthelazydog'))).toBe('us');
	});

	it('ayırt edici harf yoksa (Q ile US eşit) → null', () => {
		expect(detectLayout(samples('us', 'asdfasdfasdfasdfjklk'))).toBeNull();
	});

	it('harf olmayan örnekler sayılmaz, uyumsuzluk > %20 → null', () => {
		const s = [...samples('tr-f', 'kelimekelimekelime')];
		const noise = Array.from({ length: 10 }, () => ({ code: 'KeyQ', key: 'z' }));
		expect(detectLayout([...s, ...noise])).toBeNull();
		expect(detectLayout([...s, { code: 'Digit1', key: '1' }])).toBe('tr-f');
	});

	it('resolveLayout ve isLetterSample', () => {
		expect(resolveLayout('auto', null, 'tr')).toBe('tr-q');
		expect(resolveLayout('auto', null, 'en')).toBe('us');
		expect(resolveLayout('auto', 'tr-f', 'en')).toBe('tr-f');
		expect(resolveLayout('us', 'tr-f')).toBe('us');
		const ev = { code: 'KeyA', key: 'u', ctrlKey: false, altKey: false, metaKey: false };
		expect(isLetterSample(ev)).toBe(true);
		expect(isLetterSample({ ...ev, key: 'Shift' })).toBe(false);
		expect(isLetterSample({ ...ev, ctrlKey: true })).toBe(false);
		expect(isLetterSample({ ...ev, key: '1' })).toBe(false);
	});
});
