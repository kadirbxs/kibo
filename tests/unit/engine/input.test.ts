// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
	SENTINEL,
	attachInput,
	diffInput,
	opsFromBeforeInput,
	textToOps,
	type InputHandlers
} from '../../../src/lib/engine/input';

const S = SENTINEL;

describe('diffInput', () => {
	it('değişiklik yoksa işlem yok', () => {
		expect(diffInput(S, S)).toEqual([]);
	});

	it('eklenen karakterler', () => {
		expect(diffInput(S, S + 'ab')).toEqual([
			{ type: 'char', c: 'a' },
			{ type: 'char', c: 'b' }
		]);
	});

	it('boşluk space olur', () => {
		expect(diffInput(S, S + 'a ')).toEqual([{ type: 'char', c: 'a' }, { type: 'space' }]);
	});

	it('gözcü silinirse geri silme', () => {
		expect(diffInput(S, '')).toEqual([{ type: 'backspace' }]);
	});

	it('kısalma birden çok geri silme', () => {
		expect(diffInput(S + 'abc', S + 'a')).toEqual([{ type: 'backspace' }, { type: 'backspace' }]);
	});

	it('otomatik düzeltme: sil + yaz', () => {
		expect(diffInput(S + 'helo', S + 'hello')).toEqual([
			{ type: 'backspace' },
			{ type: 'char', c: 'l' },
			{ type: 'char', c: 'o' }
		]);
	});

	it('Türkçe ve NFC', () => {
		expect(diffInput(S, S + 'şı')).toEqual([
			{ type: 'char', c: 'ş' },
			{ type: 'char', c: 'ı' }
		]);
	});

	it('satır sonu yok sayılır', () => {
		expect(textToOps('a\nb')).toEqual([
			{ type: 'char', c: 'a' },
			{ type: 'char', c: 'b' }
		]);
	});
});

describe('opsFromBeforeInput', () => {
	it('türler', () => {
		expect(opsFromBeforeInput('insertText', 'ğ')).toEqual([{ type: 'char', c: 'ğ' }]);
		expect(opsFromBeforeInput('insertText', ' ')).toEqual([{ type: 'space' }]);
		expect(opsFromBeforeInput('deleteContentBackward', null)).toEqual([{ type: 'backspace' }]);
		expect(opsFromBeforeInput('deleteWordBackward', null)).toEqual([{ type: 'deleteWord' }]);
		expect(opsFromBeforeInput('insertCompositionText', 'â')).toBeNull();
		expect(opsFromBeforeInput('insertReplacementText', null)).toBeNull();
		expect(opsFromBeforeInput('insertFromPaste', 'abc')).toEqual([]);
		expect(opsFromBeforeInput('insertLineBreak', null)).toEqual([]);
	});
});

function recorder() {
	const calls: string[] = [];
	const h: InputHandlers = {
		char: (c) => calls.push('c:' + c),
		space: () => calls.push('space'),
		backspace: () => calls.push('bs'),
		deleteWord: () => calls.push('dw')
	};
	return { calls, h };
}

describe('attachInput (jsdom)', () => {
	it('beforeinput, input farkı, composition ve Ctrl+Backspace', () => {
		const el = document.createElement('input');
		document.body.appendChild(el);
		const { calls, h } = recorder();
		const detach = attachInput(el, h);
		expect(el.value).toBe(S);

		el.dispatchEvent(
			new InputEvent('beforeinput', { inputType: 'insertText', data: 'a', cancelable: true })
		);
		el.dispatchEvent(
			new InputEvent('beforeinput', { inputType: 'deleteContentBackward', cancelable: true })
		);

		// Android: iptal edilemeyen olay → input farkı yolu
		el.value = S + 'b ';
		el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: 'b ' }));
		expect(el.value).toBe(S);
		el.value = '';
		el.dispatchEvent(new InputEvent('input', { inputType: 'deleteContentBackward' }));

		// masaüstü ölü tuş: composition sırasında bekle ('^' harf değil)
		el.dispatchEvent(new CompositionEvent('compositionstart'));
		el.value = S + '^';
		el.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText', data: '^' }));
		expect(calls).toEqual(['c:a', 'bs', 'c:b', 'space', 'bs']);
		el.value = S + 'â';
		el.dispatchEvent(new CompositionEvent('compositionend', { data: 'â' }));

		el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', ctrlKey: true }));
		expect(calls).toEqual(['c:a', 'bs', 'c:b', 'space', 'bs', 'c:â', 'dw']);

		detach();
		el.dispatchEvent(
			new InputEvent('beforeinput', { inputType: 'insertText', data: 'z', cancelable: true })
		);
		expect(calls).toHaveLength(7);
	});

	it('Android Gboard: composition içindeki harfler hemen işlenir', () => {
		const el = document.createElement('input');
		document.body.appendChild(el);
		const { calls, h } = recorder();
		const detach = attachInput(el, h);
		el.dispatchEvent(new CompositionEvent('compositionstart'));
		for (const v of ['k', 'ka', 'kal']) {
			el.value = S + v;
			el.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText', data: v }));
		}
		expect(calls).toEqual(['c:k', 'c:a', 'c:l']);
		// Gboard geri silme: composition küçülür
		el.value = S + 'ka';
		el.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText', data: 'ka' }));
		expect(calls).toEqual(['c:k', 'c:a', 'c:l', 'bs']);
		// boşlukla composition biter
		el.value = S + 'ka ';
		el.dispatchEvent(new CompositionEvent('compositionend', { data: 'ka' }));
		expect(calls).toEqual(['c:k', 'c:a', 'c:l', 'bs', 'space']);
		expect(el.value).toBe(S);
		detach();
	});
});
