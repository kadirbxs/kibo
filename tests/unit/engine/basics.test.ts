import { describe, expect, it } from 'vitest';
import { createRng, randomSeed } from '../../../src/lib/engine/rng';
import { asciiFold, charsEqual, nfc, normalizeTypable } from '../../../src/lib/engine/text';
import { consistency, round2, wpmFrom } from '../../../src/lib/engine/stats';
import { decodeKeylog, encodeKeylog, replayTimeline } from '../../../src/lib/engine/keylog';
import type { KeyLogEntry } from '../../../src/lib/engine/types';
import { TypingSession } from '../../../src/lib/engine/session';
import { cfg, feed } from './helpers';

describe('rng', () => {
	it('aynı tohum aynı diziyi üretir', () => {
		const a = createRng(42);
		const b = createRng(42);
		const xs = Array.from({ length: 20 }, () => a());
		const ys = Array.from({ length: 20 }, () => b());
		expect(xs).toEqual(ys);
		expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
	});

	it('farklı tohum farklı dizi', () => {
		expect(createRng(1)()).not.toBe(createRng(2)());
	});

	it('mulberry32 bilinen ilk değer', () => {
		// mulberry32(0) referans çıktısı
		expect(createRng(0)()).toBeCloseTo(0.26642920868471265, 12);
	});

	it('randomSeed 32-bit işaretsiz tam sayı', () => {
		const s = randomSeed();
		expect(Number.isInteger(s)).toBe(true);
		expect(s).toBeGreaterThanOrEqual(0);
		expect(s).toBeLessThan(2 ** 32);
	});
});

describe('text', () => {
	it('charsEqual büyük/küçük harfe duyarlı', () => {
		expect(charsEqual('a', 'a', false)).toBe(true);
		expect(charsEqual('A', 'a', false)).toBe(false);
		expect(charsEqual('i', 'İ', true)).toBe(false);
		expect(charsEqual('I', 'İ', true)).toBe(true);
	});

	it('asciiTolerant eşlemeleri', () => {
		const pairs: [string, string][] = [
			['i', 'ı'],
			['I', 'İ'],
			['s', 'ş'],
			['S', 'Ş'],
			['g', 'ğ'],
			['u', 'ü'],
			['o', 'ö'],
			['c', 'ç'],
			['C', 'Ç'],
			['a', 'â'],
			['i', 'î'],
			['u', 'û']
		];
		for (const [typed, target] of pairs) {
			expect(charsEqual(typed, target, true)).toBe(true);
			expect(charsEqual(typed, target, false)).toBe(false);
		}
		// ters yön kabul edilmez
		expect(charsEqual('ş', 's', true)).toBe(false);
		expect(asciiFold('x')).toBe('x');
	});

	it('NFC normalizasyonu', () => {
		expect(nfc('ş')).toBe('ş');
		expect(charsEqual('ş', 'ş', false)).toBe(true);
	});

	it('normalizeTypable', () => {
		expect(normalizeTypable('  “Merhaba” — dedi…  ')).toBe('"Merhaba" - dedi...');
		expect(normalizeTypable('it’s a  test\n\tok')).toBe("it's a test ok");
		expect(normalizeTypable('a–b')).toBe('a-b');
	});
});

describe('stats', () => {
	it('wpmFrom', () => {
		expect(wpmFrom(50, 60000)).toBe(10);
		expect(wpmFrom(10, 0)).toBe(0);
	});

	it('consistency bilinen değerler', () => {
		expect(consistency([])).toBe(0);
		expect(consistency([0, 0])).toBe(0);
		expect(consistency([60, 60, 60])).toBe(100);
		// mean 50, std 10 → c = 0.2 → 100(1 − tanh(0.2 + 0.008/3 + 0.00032/5))
		const c = 0.2;
		const expected = 100 * (1 - Math.tanh(c + c ** 3 / 3 + c ** 5 / 5));
		expect(consistency([40, 60])).toBeCloseTo(expected, 10);
		expect(round2(consistency([40, 60]))).toBe(80);
		// mean 50, std 50 → c = 1 → 100(1 − tanh(1 + 1/3 + 1/5))
		expect(consistency([0, 100])).toBeCloseTo(100 * (1 - Math.tanh(1 + 1 / 3 + 1 / 5)), 10);
	});

	it('round2', () => {
		expect(round2(1.005 + 0.0001)).toBe(1.01);
		expect(round2(12.344)).toBe(12.34);
	});
});

describe('keylog', () => {
	it('encode/decode gidiş-dönüş', () => {
		const log: KeyLogEntry[] = [
			{ t: 0, k: 'char', c: 'ş', ok: true },
			{ t: 120, k: 'char', c: 'a', ok: false },
			{ t: 130, k: 'char', c: '+', ok: true },
			{ t: 131, k: 'char', c: '7', ok: true },
			{ t: 500, k: 'backspace' },
			{ t: 1500, k: 'space', ok: true },
			{ t: 1600, k: 'space', ok: false },
			{ t: 99999, k: 'wordDelete' },
			{ t: 100000, k: 'char', c: '😀', ok: true },
			{ t: 100000, k: 'char', c: 'İ', ok: true }
		];
		const s = encodeKeylog(log);
		expect(s.startsWith('1:')).toBe(true);
		expect(decodeKeylog(s)).toEqual(log);
	});

	it('oturum günlüğü gidiş-dönüş', () => {
		const sess = new TypingSession(cfg(), ['bir', 'iki', 'üç']);
		feed(sess, 'bix<r ikk^iki üç', 0, 77);
		const log = sess.result().keylog;
		expect(decodeKeylog(encodeKeylog(log))).toEqual(log);
	});

	it('bozuk girdi hata fırlatır', () => {
		expect(() => decodeKeylog('xyz')).toThrow();
		expect(() => decodeKeylog('1:5')).toThrow();
	});

	it('replayTimeline oturum durumunu yeniden kurar', () => {
		const sess = new TypingSession(cfg(), ['ab', 'cd', 'ef']);
		feed(sess, 'ax cx<<<b c^cd ef');
		const frames = replayTimeline(sess.result().keylog);
		const last = frames.at(-1)!;
		expect(last.wordIndex).toBe(2);
		expect(last.typed).toBe('ef');
		expect(frames.map((f) => f.wordIndex)).toContain(0);
	});

	it('replayTimeline stopOnError letter reddedilenleri uygulamaz', () => {
		const sess = new TypingSession(cfg({ stopOnError: 'letter' }), ['ab', 'cd']);
		feed(sess, 'axb cd');
		const frames = replayTimeline(sess.result().keylog, { stopOnError: 'letter' });
		expect(frames.at(-1)).toMatchObject({ wordIndex: 1, typed: 'cd' });
		expect(frames[2]).toMatchObject({ wordIndex: 0, typed: 'ab' });
	});
});
