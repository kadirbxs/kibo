import type { TestConfig } from '../../../src/lib/engine/types';
import { TypingSession } from '../../../src/lib/engine/session';

export function cfg(over: Partial<TestConfig> = {}): TestConfig {
	return {
		mode: 'words',
		language: 'tr',
		wordlist: '200',
		time: 30,
		words: 10,
		quoteLength: 'all',
		punctuation: false,
		numbers: false,
		difficulty: 'normal',
		stopOnError: 'off',
		confidence: 'off',
		blind: false,
		asciiTolerant: false,
		seed: 1,
		...over
	};
}

/**
 * Metni sırayla yazar; her tuş arası dt ms. Özel işaretler: '<' geri silme, '^' kelime silme.
 * Son tuşun zamanını döner.
 */
export function feed(s: TypingSession, text: string, t0 = 0, dt = 100): number {
	let t = t0;
	let first = true;
	for (const c of Array.from(text)) {
		if (!first) t += dt;
		first = false;
		if (c === ' ') s.space(t);
		else if (c === '<') s.backspace(t);
		else if (c === '^') s.deleteWord(t);
		else s.type(c, t);
	}
	return t;
}
