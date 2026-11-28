import { describe, expect, it } from 'vitest';
import { TypingSession } from '../../../src/lib/engine/session';
import { cfg, feed } from './helpers';

describe('TypingSession — kusursuz yazım', () => {
	it('WPM elle hesaplanan değere eşit', () => {
		const s = new TypingSession(cfg(), ['ab', 'cd']);
		// a@0 b@1000 space@2000 c@3000 d@4000 → 4 sn, doğru: 2 + 1 + 2 = 5 karakter
		feed(s, 'ab cd', 0, 1000);
		expect(s.finished).toBe(true);
		const r = s.result();
		// 5 / 5 / (4/60) = 15
		expect(r.wpm).toBe(15);
		expect(r.raw).toBe(15);
		expect(r.accuracy).toBe(100);
		expect(r.duration).toBe(4);
		expect(r.correctWords).toBe(2);
		expect(r.wordsTyped).toBe(2);
		expect(r.charCounts).toEqual({ correct: 4, incorrect: 0, extra: 0, missed: 0 });
		expect(r.history.map((h) => h.second)).toEqual([1, 2, 3, 4]);
		// 1. sn sonunda henüz tam kelime yok; 2. sn 'ab' (2 kr) → 12; 3. sn 3 kr → 12; son 15
		expect(r.history.map((h) => h.wpm)).toEqual([0, 12, 12, 15]);
		expect(r.history.map((h) => h.raw)).toEqual([12, 12, 12, 24]);
		expect(r.keylog.map((k) => k.t)).toEqual([0, 1000, 2000, 3000, 4000]);
		expect(r.generatorVersion).toBe(1);
		expect(r.timestamp).toBe(0);
	});

	it('zamanlayıcı ilk tuşta başlar, boş kelimede boşluk yok sayılır', () => {
		const s = new TypingSession(cfg(), ['ab', 'cd']);
		expect(s.space(0)).toBe(false);
		expect(s.started).toBe(false);
		s.type('a', 500);
		expect(s.started).toBe(true);
		expect(s.elapsed(1500)).toBe(1000);
		s.type('b', 600);
		s.space(700);
		expect(s.space(800)).toBe(false);
		expect(s.keylog.filter((k) => k.k === 'space')).toHaveLength(1);
		expect(s.index).toBe(1);
	});

	it('test < 1 sn ise tek örnek', () => {
		const s = new TypingSession(cfg(), ['ab']);
		feed(s, 'ab', 0, 300);
		const r = s.result();
		expect(r.history).toHaveLength(1);
		expect(r.history[0].second).toBe(1);
		// 2 kr / 5 / (0.3/60) = 80
		expect(r.history[0].wpm).toBe(80);
		expect(r.history[0].raw).toBe(80);
	});
});

describe('TypingSession — hatalar', () => {
	it('hatalı kelime commit edilir, WPM saymaz', () => {
		const s = new TypingSession(cfg(), ['ab', 'cd']);
		feed(s, 'ax cd', 0, 1000);
		expect(s.finished).toBe(true);
		expect(s.words[0].correct).toBe(false);
		expect(s.words[0].chars).toEqual(['correct', 'incorrect']);
		const r = s.result();
		// yalnızca 'cd' (2 kr, boşluk yok) → 2/5/(4/60) = 6
		expect(r.wpm).toBe(6);
		expect(r.accuracy).toBe(60); // x ve yanlış boşluk
		expect(r.correctWords).toBe(1);
		expect(r.charCounts).toEqual({ correct: 3, incorrect: 1, extra: 0, missed: 0 });
	});

	it('extra ve missed karakterler', () => {
		const s = new TypingSession(cfg(), ['abc', 'de', 'f']);
		feed(s, 'abcxx d f');
		expect(s.words[0].chars).toEqual(['correct', 'correct', 'correct', 'extra', 'extra']);
		expect(s.words[1].chars).toEqual(['correct', 'missed']);
		expect(s.finished).toBe(true);
		const r = s.result();
		expect(r.charCounts).toEqual({ correct: 5, incorrect: 0, extra: 2, missed: 1 });
	});

	it('extra en fazla hedef+10 karakter', () => {
		const s = new TypingSession(cfg(), ['ab', 'c']);
		feed(s, 'ab' + 'x'.repeat(15));
		expect(s.words[0].typed.length).toBe(12);
		expect(s.type('x', 5000)).toBe(false);
	});

	it('son kelime: son harf doğru ama öncesi hatalı → biter, kelime yanlış', () => {
		const s = new TypingSession(cfg(), ['ab', 'cd']);
		feed(s, 'ab xd');
		expect(s.finished).toBe(true);
		expect(s.words[1].correct).toBe(false);
		expect(s.result().correctWords).toBe(1);
	});

	it('son kelimede boşluk testi bitirir', () => {
		const s = new TypingSession(cfg(), ['ab', 'cd']);
		feed(s, 'ab c ');
		expect(s.finished).toBe(true);
		expect(s.words[1].chars).toEqual(['correct', 'missed']);
	});
});

describe('TypingSession — geri silme ve confidence', () => {
	it('off: kelime içinde silme; yanlış önceki kelimeye dönüş', () => {
		const s = new TypingSession(cfg(), ['ab', 'cd', 'ef']);
		feed(s, 'ax<b');
		expect(s.words[0].typed).toBe('ab');
		feed(s, ' cx ', 1000);
		expect(s.index).toBe(2);
		expect(s.backspace(2000)).toBe(true);
		expect(s.index).toBe(1);
		expect(s.words[1].committed).toBe(false);
		expect(s.words[1].chars).toEqual(['correct', 'incorrect']);
		s.backspace(2100);
		s.type('d', 2200);
		s.space(2300);
		expect(s.words[1].correct).toBe(true);
		expect(s.index).toBe(2);
	});

	it('off: doğru commit edilmiş kelimeye dönülemez', () => {
		const s = new TypingSession(cfg(), ['ab', 'cd']);
		feed(s, 'ab ');
		expect(s.backspace(1000)).toBe(false);
		expect(s.index).toBe(1);
	});

	it('extra karakter silinince chars kısalır', () => {
		const s = new TypingSession(cfg(), ['ab', 'cd']);
		feed(s, 'abx<');
		expect(s.words[0].chars).toEqual(['correct', 'correct']);
		feed(s, ' cd', 1000);
		expect(s.result().wpm).toBeGreaterThan(0);
		expect(s.words[0].correct).toBe(true);
	});

	it('on: kelime içinde silinir, önceki kelimeye dönülemez', () => {
		const s = new TypingSession(cfg({ confidence: 'on' }), ['ab', 'cd', 'e']);
		feed(s, 'ax<');
		expect(s.words[0].typed).toBe('a');
		feed(s, 'x ', 1000);
		expect(s.backspace(2000)).toBe(false);
		expect(s.index).toBe(1);
	});

	it('max: hiç geri silme yok', () => {
		const s = new TypingSession(cfg({ confidence: 'max' }), ['ab', 'cd']);
		feed(s, 'ax');
		expect(s.backspace(1000)).toBe(false);
		expect(s.deleteWord(1000)).toBe(false);
		expect(s.words[0].typed).toBe('ax');
	});

	it('deleteWord: kelimeyi temizler; boşsa yanlış önceki kelimeye dönüp siler', () => {
		const s = new TypingSession(cfg(), ['abc', 'de', 'f']);
		feed(s, 'abx');
		expect(s.deleteWord(500)).toBe(true);
		expect(s.words[0].typed).toBe('');
		expect(s.words[0].chars).toEqual(['pending', 'pending', 'pending']);
		feed(s, 'ab ', 600);
		expect(s.deleteWord(1000)).toBe(true);
		expect(s.index).toBe(0);
		expect(s.words[0].typed).toBe('');
		expect(s.keylog.filter((k) => k.k === 'wordDelete')).toHaveLength(2);
	});
});

describe('TypingSession — stopOnError', () => {
	it('letter: yanlış harf reddedilir ama günlüğe yazılır', () => {
		const s = new TypingSession(cfg({ stopOnError: 'letter' }), ['ab', 'cd']);
		expect(s.type('x', 0)).toBe(false);
		expect(s.started).toBe(true);
		expect(s.words[0].typed).toBe('');
		expect(s.type('a', 100)).toBe(true);
		expect(s.space(150)).toBe(false); // eksik kelimede boşluk reddedilir
		feed(s, 'b cd', 200);
		expect(s.finished).toBe(true);
		const r = s.result();
		expect(r.keylog[0]).toEqual({ t: 0, k: 'char', c: 'x', ok: false, e: 'a' });
		// 7 vuruş (x, a, boşluk✗, b, boşluk, c, d), 5 doğru
		expect(r.accuracy).toBe(round(5 / 7));
		expect(r.correctWords).toBe(2);
	});

	it('word: yanlış kelimede boşluk reddedilir', () => {
		const s = new TypingSession(cfg({ stopOnError: 'word' }), ['ab', 'cd']);
		feed(s, 'ax');
		expect(s.space(500)).toBe(false);
		expect(s.index).toBe(0);
		expect(s.keylog.at(-1)).toEqual({ t: 500, k: 'space', ok: false });
		feed(s, '<b cd', 600);
		expect(s.finished).toBe(true);
		expect(s.words.every((w) => w.correct)).toBe(true);
	});

	it('word: son kelime hatalıyken son harfle bitmez', () => {
		const s = new TypingSession(cfg({ stopOnError: 'word' }), ['ab', 'cd']);
		feed(s, 'ab xd');
		expect(s.finished).toBe(false);
	});
});

function round(x: number): number {
	return Math.round(x * 10000) / 100;
}

describe('TypingSession — zorluk', () => {
	it('expert: yanlış kelime commit edilince başarısız', () => {
		const s = new TypingSession(cfg({ difficulty: 'expert' }), ['ab', 'cd', 'ef']);
		feed(s, 'ax');
		expect(s.failed).toBe(false);
		s.space(500);
		expect(s.failed).toBe(true);
		expect(s.finished).toBe(true);
		expect(s.result().failed).toBe(true);
	});

	it('master: tek yanlış tuş başarısız', () => {
		const s = new TypingSession(cfg({ difficulty: 'master' }), ['ab', 'cd']);
		feed(s, 'ax');
		expect(s.failed).toBe(true);
		expect(s.finished).toBe(true);
		expect(s.type('b', 1000)).toBe(false);
	});

	it('master + letter: reddedilen yanlış harf de başarısız', () => {
		const s = new TypingSession(cfg({ difficulty: 'master', stopOnError: 'letter' }), ['ab', 'cd']);
		expect(s.type('x', 0)).toBe(false);
		expect(s.failed).toBe(true);
	});
});

describe('TypingSession — modlar', () => {
	it('süre modu: tick ile biter, sonraki tuşlar reddedilir', () => {
		const words = Array.from({ length: 100 }, () => 'ab');
		const s = new TypingSession(cfg({ mode: 'time', time: 2 }), words);
		feed(s, 'ab ab a', 0, 100);
		expect(s.tick(1999)).toBe(false);
		expect(s.tick(2500)).toBe(true);
		expect(s.finished).toBe(true);
		expect(s.elapsed(9999)).toBe(2000);
		expect(s.type('b', 2600)).toBe(false);
		const r = s.result();
		expect(r.duration).toBe(2);
		// 'ab ab ' = 6 kr / 5 / (2/60) = 36
		expect(r.wpm).toBe(36);
		expect(r.history).toHaveLength(2);
		expect(r.history[1].wpm).toBe(36);
	});

	it('süre modu: süre dolduktan sonraki tuş testi bitirir', () => {
		const s = new TypingSession(cfg({ mode: 'time', time: 1 }), ['ab', 'cd', 'ef']);
		s.type('a', 0);
		expect(s.type('b', 1000)).toBe(false);
		expect(s.finished).toBe(true);
		expect(s.result().duration).toBe(1);
	});

	it('süre modu: kalan kelime 30 olunca moreWords ile uzar', () => {
		const calls: number[] = [];
		const s = new TypingSession(cfg({ mode: 'time', time: 60 }), ['ab', 'ab', 'ab'], {
			moreWords: (n) => {
				calls.push(n);
				return Array.from({ length: n }, () => 'ab');
			}
		});
		expect(calls).toEqual([50]);
		expect(s.words.length).toBe(53);
		let t = 0;
		for (let i = 0; i < 22; i++) t = feed(s, 'ab ', t + 10, 10);
		expect(s.index).toBe(22);
		expect(calls).toEqual([50]);
		feed(s, 'ab ', t + 10, 10);
		expect(s.index).toBe(23);
		expect(calls).toEqual([50, 50]);
		expect(s.words.length).toBe(103);
	});

	it('kelime modu: son kelimenin son harfinde biter', () => {
		const s = new TypingSession(cfg({ mode: 'words', words: 3 }), ['bir', 'iki', 'üç']);
		feed(s, 'bir iki ü');
		expect(s.finished).toBe(false);
		s.type('ç', 5000);
		expect(s.finished).toBe(true);
		expect(s.words[2].committed).toBe(true);
		expect(s.result().correctWords).toBe(3);
	});

	it('asciiTolerant: ASCII karşılık kabul edilir', () => {
		const s = new TypingSession(cfg({ asciiTolerant: true }), ['şıkça', 'İyi']);
		feed(s, 'sikca Iyi');
		expect(s.finished).toBe(true);
		expect(s.words.every((w) => w.correct)).toBe(true);
		expect(s.result().accuracy).toBe(100);
	});

	it('asciiTolerant kapalı: büyük/küçük ve Türkçe harf duyarlı', () => {
		const s = new TypingSession(cfg(), ['şık', 'Ab']);
		feed(s, 'sık ab ');
		expect(s.words[0].correct).toBe(false);
		expect(s.words[1].correct).toBe(false);
	});

	it('zen: her şey doğru, finish ile biter', () => {
		const s = new TypingSession(cfg({ mode: 'zen' }), []);
		const t = feed(s, 'merhaba dünya', 0, 100);
		expect(s.finished).toBe(false);
		expect(s.words.map((w) => w.target)).toEqual(['merhaba', 'dünya']);
		s.finish(t + 100);
		expect(s.finished).toBe(true);
		const r = s.result();
		expect(r.accuracy).toBe(100);
		expect(r.correctWords).toBe(2);
		// 13 kr / 5 / ((1300)/60000)... süre 0..1300 ms
		expect(r.duration).toBe(1.3);
		expect(r.wpm).toBe(Math.round((13 / 5 / (1.3 / 60)) * 100) / 100);
	});

	it('zen: geri silme önceki kelimeye döner (confidence off)', () => {
		const s = new TypingSession(cfg({ mode: 'zen' }), []);
		feed(s, 'ab c<<');
		expect(s.index).toBe(0);
		expect(s.words[0].committed).toBe(false);
		feed(s, 'x', 1000);
		expect(s.words[0].target).toBe('abx');
	});

	it('başlamadan finish: boş sonuç', () => {
		const s = new TypingSession(cfg(), ['ab']);
		s.finish(100);
		expect(s.finished).toBe(true);
		const r = s.result();
		expect(r.wpm).toBe(0);
		expect(r.history).toEqual([]);
	});

	it('live istatistikleri', () => {
		const s = new TypingSession(cfg(), ['abcde', 'f']);
		feed(s, 'abcde', 0, 100);
		const l = s.live(60000);
		expect(l.elapsed).toBe(60000);
		expect(l.wpm).toBe(1);
		expect(l.raw).toBe(1);
		expect(l.accuracy).toBe(100);
	});

	it('version her değişiklikte artar', () => {
		const s = new TypingSession(cfg(), ['ab', 'cd']);
		const v0 = s.version;
		s.type('a', 0);
		expect(s.version).toBeGreaterThan(v0);
	});

	it('NFC: ayrık biçimde gelen karakter eşleşir', () => {
		const s = new TypingSession(cfg(), ['ş']);
		s.type('ş', 0);
		expect(s.finished).toBe(true);
		expect(s.words[0].correct).toBe(true);
	});
});
