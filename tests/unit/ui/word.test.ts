// Bileşen çıktısı sunucu render'ı ile denetlenir (vitest Svelte'i sunucu koşullarıyla çözer).
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import Word from '../../../src/lib/components/test/Word.svelte';
import type { WordView } from '../../../src/lib/components/test/helpers';

const view: WordView = {
	letters: [
		{ ch: 'a', s: 'correct' },
		{ ch: 'b', s: 'incorrect' },
		{ ch: 'c', s: 'missed' },
		{ ch: 'x', s: 'extra' }
	],
	committed: true,
	correct: false,
	typedLen: 3
};

function letters(html: string): { cls: string; ch: string }[] {
	return [...html.matchAll(/<span class="l ([a-z]+)[^"]*">([^<]*)<\/span>/g)].map((m) => ({
		cls: m[1],
		ch: m[2]
	}));
}

describe('Word', () => {
	it('karakter durumlarını sınıf olarak verir ve yanlış kelimeyi işaretler', () => {
		const { body } = render(Word, { props: { w: view } });
		expect(body).toMatch(/class="word[^"]*\bwrong\b/);
		expect(letters(body)).toEqual([
			{ cls: 'correct', ch: 'a' },
			{ cls: 'incorrect', ch: 'b' },
			{ cls: 'missed', ch: 'c' },
			{ cls: 'extra', ch: 'x' }
		]);
	});

	it('kör modda hata renkleri ve fazla harfler gizlenir', () => {
		const { body } = render(Word, { props: { w: view, blind: true } });
		expect(body).not.toMatch(/\bwrong\b/);
		expect(letters(body)).toEqual([
			{ cls: 'correct', ch: 'a' },
			{ cls: 'correct', ch: 'b' },
			{ cls: 'pending', ch: 'c' }
		]);
	});

	it('doğru commit edilmiş kelime işaretlenmez', () => {
		const { body } = render(Word, {
			props: { w: { ...view, correct: true, letters: view.letters.slice(0, 1) } }
		});
		expect(body).not.toMatch(/\bwrong\b/);
	});
});
