// Latin dışı betikler: karşılaştırma kod noktası düzeyinde, birleşik karakterler iki vuruşla
// yazılabilir; küme ortasında yanlış hata olmamalı ve tam doğru yazım %100 doğruluk vermeli.
import { describe, expect, it } from 'vitest';
import { TypingSession } from '../../../src/lib/engine/session';
import { replayResult } from '../../../src/lib/engine/replay';
import { composeWith, graphemes, isDecompositionPrefix } from '../../../src/lib/engine/text';
import { cfg, feed } from './helpers';

/** Kelimeleri kod noktası kod noktası yazar (klavyenin ürettiği sırayla), boşlukla ayırır. */
function typeAll(s: TypingSession, words: string[], keys?: string[][]): number {
	let t = 0;
	words.forEach((w, i) => {
		if (i > 0) s.space((t += 100));
		for (const c of keys?.[i] ?? Array.from(w)) s.type(c, (t += 100));
	});
	return t;
}

describe('Hintçe (Devanagari)', () => {
	const words = ['नमस्ते', 'हिन्दी', 'क्षत्रिय', 'ज़िंदगी'];

	it('kelimeler kod noktası kod noktası doğru yazılınca %100 doğruluk ve test biter', () => {
		const s = new TypingSession(cfg({ language: 'hi', words: words.length }), words);
		typeAll(s, words);
		expect(s.finished).toBe(true);
		const r = s.result();
		expect(r.accuracy).toBe(100);
		expect(r.correctWords).toBe(words.length);
		expect(r.charCounts.incorrect).toBe(0);
		expect(r.wpm).toBeGreaterThan(0);
	});

	it('virama/matra küme ortasında yanlış hata yok', () => {
		const s = new TypingSession(cfg({ language: 'hi', words: 1 }), ['नमस्ते']);
		const cps = Array.from('नमस्ते');
		for (let i = 0; i < 4; i++) s.type(cps[i], i * 100); // न म स ्
		expect(s.words[0].chars.slice(0, 4)).toEqual(['correct', 'correct', 'correct', 'correct']);
		expect(s.live(400).accuracy).toBe(100);
	});

	it('nukta ayrı vuruşla: न + ़ hedef ऩ (NFC tek kod noktası) ile eşleşir', () => {
		const target = 'ऩ'.normalize('NFC');
		expect(Array.from(target)).toHaveLength(1);
		const s = new TypingSession(cfg({ language: 'hi', words: 1 }), [target + 'ा']);
		s.type('न', 0);
		expect(s.words[0].chars[0]).toBe('correct'); // yarım, hata değil
		expect(s.finished).toBe(false);
		s.type('़', 100);
		s.type('ा', 200);
		expect(s.finished).toBe(true);
		expect(s.result().accuracy).toBe(100);
		expect(s.result().correctWords).toBe(1);
	});

	it('yarım kalan birleşik karakter: kelime yanlış ve doğruluk dürüst', () => {
		const target = 'ऩ'.normalize('NFC');
		const s = new TypingSession(cfg({ language: 'hi', words: 2 }), [target + 'ा', 'क']);
		s.type('न', 0);
		s.type('ा', 100); // ़ unutuldu
		s.space(200);
		const r = s.result();
		expect(s.words[0].correct).toBe(false);
		expect(s.words[0].chars[0]).toBe('incorrect');
		expect(r.accuracy).toBeLessThan(100);
		expect(r.keylog[0].ok).toBe(false);
	});

	it('stopOnError=letter: yarım kalan karakter kelimede yanlış olarak kalmaz', () => {
		const target = 'ऩ'.normalize('NFC');
		const s = new TypingSession(cfg({ language: 'hi', words: 1, stopOnError: 'letter' }), [target + 'ा']);
		s.type('न', 0);
		expect(s.type('ा', 100)).toBe(false); // ़ unutuldu → hata, kabul edilmez
		expect(s.words[0].typed).toBe('');
		expect(s.words[0].chars).toEqual(['pending', 'pending']);
		// Doğru yazımla devam edilebilir ve test biter.
		s.type('न', 200);
		s.type('़', 300);
		s.type('ा', 400);
		expect(s.finished).toBe(true);
		expect(s.words[0].correct).toBe(true);
		expect(s.result().accuracy).toBeLessThan(100);
		const r = s.result();
		const rp = replayResult(r);
		expect(rp.wpm).toBe(r.wpm);
		expect(rp.accuracy).toBe(r.accuracy);
	});

	it('stopOnError=letter: yarım karakterden sonra boşluk da onu kelimede bırakmaz', () => {
		const target = 'ऩ'.normalize('NFC');
		const s = new TypingSession(cfg({ language: 'hi', words: 2, stopOnError: 'letter' }), [target + 'ा', 'क']);
		s.type('न', 0);
		expect(s.space(100)).toBe(false);
		expect(s.words[0].typed).toBe('');
		expect(s.words[0].chars).toEqual(['pending', 'pending']);
	});

	it('master: yarım kalan karakter bir sonraki vuruşta testi başarısız bitirir', () => {
		const target = 'ऩ'.normalize('NFC');
		const s = new TypingSession(cfg({ language: 'hi', words: 2, difficulty: 'master' }), [target + 'ा', 'क']);
		s.type('न', 0);
		expect(s.finished).toBe(false);
		s.type('ा', 100);
		expect(s.finished).toBe(true);
		expect(s.result().failed).toBe(true);
	});

	it('master + letter: yarım kalan karakter testi başarısız bitirir', () => {
		const target = 'ऩ'.normalize('NFC');
		const c = cfg({ language: 'hi', words: 2, difficulty: 'master', stopOnError: 'letter' });
		const s = new TypingSession(c, [target + 'ा', 'क']);
		s.type('न', 0);
		s.type('ा', 100);
		expect(s.finished).toBe(true);
		expect(s.result().failed).toBe(true);
	});
});

describe('Bengalce / Tamilce iki parçalı ünlü işaretleri', () => {
	it('Bengalce ো = ে + া iki vuruşla %100', () => {
		const word = 'বোন'.normalize('NFC'); // ব + ো + ন
		expect(Array.from(word)).toHaveLength(3);
		const s = new TypingSession(cfg({ language: 'bn', words: 1 }), [word]);
		typeAll(s, [word], [['ব', 'ে', 'া', 'ন']]);
		expect(s.finished).toBe(true);
		expect(s.result().accuracy).toBe(100);
		expect(s.result().correctWords).toBe(1);
	});

	it('Tamilce ொ = ெ + ா iki vuruşla %100, tek vuruşla da', () => {
		const word = 'கொடு'.normalize('NFC');
		const a = new TypingSession(cfg({ language: 'ta', words: 1 }), [word]);
		typeAll(a, [word], [['க', 'ெ', 'ா', 'ட', 'ு']]);
		expect(a.result().accuracy).toBe(100);
		expect(a.finished).toBe(true);
		const b = new TypingSession(cfg({ language: 'ta', words: 1 }), [word]);
		typeAll(b, [word]);
		expect(b.result().accuracy).toBe(100);
	});

	it('replay iki vuruşlu yazımı aynen yeniden üretir', () => {
		const word = 'বোন'.normalize('NFC');
		const s = new TypingSession(cfg({ language: 'bn', words: 1 }), [word]);
		typeAll(s, [word], [['ব', 'ে', 'া', 'ন']]);
		const r = { ...s.result(), timestamp: 1 };
		const again = replayResult(r);
		expect(again.accuracy).toBe(r.accuracy);
		expect(again.wpm).toBe(r.wpm);
	});
});

describe('Arapça / İbranice (RTL)', () => {
	const ar = ['مرحبا', 'كتاب', 'السلام', 'مدرسة'];

	it('Arapça kelimeler tam doğru → %100, kelime sayısı doğru', () => {
		const s = new TypingSession(cfg({ language: 'ar', words: ar.length }), ar);
		typeAll(s, ar);
		expect(s.finished).toBe(true);
		const r = s.result();
		expect(r.accuracy).toBe(100);
		expect(r.correctWords).toBe(ar.length);
	});

	it('Arapça hemze ayrı vuruşla: ا + ٔ → أ', () => {
		const s = new TypingSession(cfg({ language: 'ar', words: 1 }), ['أب']);
		s.type('ا', 0);
		s.type('ٔ', 100);
		s.type('ب', 200);
		expect(s.finished).toBe(true);
		expect(s.result().accuracy).toBe(100);
	});

	it('yanlış harf hâlâ hata', () => {
		const s = new TypingSession(cfg({ language: 'ar', words: 1 }), ['كتاب']);
		feed(s, 'كتبب');
		expect(s.words[0].chars).toEqual(['correct', 'correct', 'incorrect', 'correct']);
		expect(s.live(400).accuracy).toBe(75);
	});

	it('İbranice', () => {
		const he = ['שלום', 'עולם'];
		const s = new TypingSession(cfg({ language: 'he', words: 2 }), he);
		typeAll(s, he);
		expect(s.result().accuracy).toBe(100);
	});
});

describe('Latin davranışı değişmedi', () => {
	it("'é' yerine 'e' gerçek hata (ölü tuş composition ile tek parça gelir)", () => {
		expect(isDecompositionPrefix('e', 'é')).toBe(false);
		const s = new TypingSession(cfg({ language: 'fr', words: 1 }), ['été']);
		feed(s, 'ete');
		expect(s.live(300).accuracy).toBeLessThan(100);
	});

	it("ayrı birleşik aksan Latin'de de birleşir (e + ́ → é)", () => {
		expect(composeWith('e', '́')).toBe('é');
		const s = new TypingSession(cfg({ language: 'fr', words: 1 }), ['é']);
		s.type('e', 0);
		s.type('́', 100);
		expect(s.words[0].chars[0]).toBe('correct');
		expect(s.finished).toBe(true);
	});
});

describe('yardımcılar', () => {
	it('composeWith yalnız işaretlerde ve tek kod noktasına birleşince', () => {
		expect(composeWith('ে', 'া')).toBe('ো');
		expect(composeWith('क', '्')).toBeNull(); // virama birleşmez
		expect(composeWith('a', 'b')).toBeNull();
	});

	it('graphemes kümeleri birleştirir (yalnız çizim/caret için)', () => {
		expect(graphemes('नमस्ते')).toEqual(['न', 'म', 'स्ते']);
		expect(graphemes('abc')).toEqual(['a', 'b', 'c']);
	});
});
