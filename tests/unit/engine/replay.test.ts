import { describe, expect, it } from 'vitest';
import { TypingSession } from '../../../src/lib/engine/session';
import { createRng } from '../../../src/lib/engine/rng';
import {
	Replay,
	createGhost,
	ghostCharsAt,
	replayAt,
	replayResult
} from '../../../src/lib/engine/replay';
import type { TestConfig, TestResult } from '../../../src/lib/engine/types';
import { cfg } from './helpers';

const WORDS = ['bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz', 'on'];

/** Hatalar, geri silmeler, kelime silme ve duraklamalarla rastgele (seed'li) bir oturum. */
function simulate(c: TestConfig, seed: number, words = WORDS): TestResult {
	const rng = createRng(seed);
	const s = new TypingSession(c, words, { wordlistVersion: 3 });
	let t = 0;
	for (let step = 0; step < 400 && !s.finished; step++) {
		t += 40 + Math.floor(rng() * 260);
		const w = s.words[s.index];
		const target = Array.from(w.target);
		const typed = Array.from(w.typed);
		const r = rng();
		if (c.mode === 'time' && t > c.time * 1000 + 500) break;
		if (r < 0.06 && typed.length > 0) s.backspace(t);
		else if (r < 0.08) s.deleteWord(t);
		else if (typed.length >= target.length) s.space(t);
		else if (r < 0.15) s.type('x', t);
		else s.type(target[typed.length], t);
		if (c.mode === 'time') s.tick(t);
	}
	if (!s.finished) {
		if (c.mode === 'time') s.tick(c.time * 1000 + 1000);
		else s.finish(t);
	}
	const r = s.result();
	r.timestamp = 123;
	return r;
}

describe('replay', () => {
	const cases: [string, Partial<TestConfig>][] = [
		['words', { mode: 'words', words: WORDS.length }],
		['time', { mode: 'time', time: 2 }],
		['stopOnError letter', { stopOnError: 'letter' }],
		['stopOnError word', { stopOnError: 'word' }],
		['confidence on', { confidence: 'on' }],
		['practice', { mode: 'practice', practiceKind: 'weak', practiceWords: WORDS }]
	];
	for (const [name, over] of cases) {
		it(`tam oynatma orijinal sonucu verir: ${name}`, () => {
			for (const seed of [1, 2, 3, 42]) {
				const orig = simulate(cfg(over), seed);
				const again = replayResult(orig);
				expect(again.wpm).toBe(orig.wpm);
				expect(again.raw).toBe(orig.raw);
				expect(again.accuracy).toBe(orig.accuracy);
				expect(again.duration).toBe(orig.duration);
				expect(again.charCounts).toEqual(orig.charCounts);
				expect(again.history).toEqual(orig.history);
				expect(again.keylog).toEqual(orig.keylog);
			}
		});
	}

	it('ara konum, ileri ve geri sarma', () => {
		const orig = simulate(cfg({ words: WORDS.length }), 7);
		const rp = new Replay(orig);
		const mid = Math.floor(rp.duration / 2);
		const a = rp.seek(mid);
		const count = orig.keylog.filter((e) => e.t <= mid).length;
		expect(a.keylog.length).toBe(count);
		const snapshot = a.words.map((w) => w.typed);
		rp.seek(rp.duration);
		expect(rp.session.finished).toBe(true);
		const b = rp.seek(mid); // geri sar → baştan kurulur
		expect(b.words.map((w) => w.typed)).toEqual(snapshot);
		expect(replayAt(orig, mid).words.map((w) => w.typed)).toEqual(snapshot);
		expect(replayAt(orig, -1).started).toBe(false);
	});
});

describe('ghost', () => {
	it('net doğru ilerleme, boşluklar dahil', () => {
		const s = new TypingSession(cfg({ words: 2 }), ['ab', 'cd']);
		s.type('a', 0);
		s.type('x', 100);
		s.backspace(200);
		s.type('b', 300);
		s.space(400);
		s.type('c', 500);
		s.type('d', 600);
		const log = s.result().keylog;
		expect(ghostCharsAt(log, -5)).toBe(0);
		expect(ghostCharsAt(log, 0)).toBe(1);
		expect(ghostCharsAt(log, 100)).toBe(1); // yanlış harf ilerletmez
		expect(ghostCharsAt(log, 250)).toBe(1);
		expect(ghostCharsAt(log, 300)).toBe(2);
		expect(ghostCharsAt(log, 400)).toBe(3);
		expect(ghostCharsAt(log, 10_000)).toBe(5);
		const g = createGhost(log);
		expect(g(550)).toBe(4);
	});

	it('önceki kelimeye dönüş', () => {
		const s = new TypingSession(cfg({ words: 2 }), ['ab', 'cd']);
		s.type('a', 0);
		s.space(100); // yanlış commit
		s.backspace(200); // geri dön
		s.type('b', 300);
		const log = s.result().keylog;
		expect(ghostCharsAt(log, 100)).toBe(2);
		expect(ghostCharsAt(log, 200)).toBe(1);
		expect(ghostCharsAt(log, 300)).toBe(2);
	});
});
