import { describe, expect, it } from 'vitest';
import type { TestResult } from '../../../src/lib/engine/types';
import { TypingSession } from '../../../src/lib/engine/session';
import { reviewOutcomes } from '../../../src/lib/stores/missed';
import { cfg, feed } from '../engine/helpers';

function practice(wordsList: string[], text: string, over = {}): TestResult {
	const s = new TypingSession(
		cfg({ mode: 'practice', practiceKind: 'missed', words: wordsList.length, ...over }),
		wordsList
	);
	feed(s, text);
	const r = s.result();
	r.timestamp = 1000;
	return r;
}

describe('reviewOutcomes — başarısız testte yarım kalan kelime', () => {
	it('master: yanlış harfle biten aktif kelime doğru sayılmaz', () => {
		const r = practice(['ırmak', 'kapı', 'şemsiye'], 'ırmak kax', { difficulty: 'master' });
		expect(r.failed).toBe(true);
		const out = reviewOutcomes(r, ['ırmak', 'kapı', 'şemsiye']);
		expect(out).toEqual([{ word: 'ırmak', correct: true }]);
	});

	it('expert: yanlış commit sonrası hiç yazılmayan kelime doğru sayılmaz', () => {
		const r = practice(['ırmak', 'kapı', 'şemsiye'], 'ırmak kapx ', { difficulty: 'expert' });
		expect(r.failed).toBe(true);
		const out = reviewOutcomes(r, ['ırmak', 'kapı', 'şemsiye']);
		expect(out).toContainEqual({ word: 'kapı', correct: false });
		expect(out.find((o) => o.word === 'şemsiye')).toBeUndefined();
	});

	it('expert: son kelimede yanlış commit yine yanlış sayılır', () => {
		const r = practice(['ırmak', 'kapı'], 'ırmak kapx ', { difficulty: 'expert' });
		expect(r.failed).toBe(true);
		expect(reviewOutcomes(r, ['ırmak', 'kapı'])).toEqual([
			{ word: 'ırmak', correct: true },
			{ word: 'kapı', correct: false }
		]);
	});
});
