// Örnek sonuç üretici: gerçek TypingSession ile sentetik, deterministik bir yazım (hata, geri
// silme dahil). Şablon testleri ve görsel inceleme için; tuş günlüğü Replay ile oynatılabilir.
import { TypingSession } from '#lib/engine/session.ts';
import { createRng } from '#lib/engine/rng.ts';
import type { TestConfig, TestResult } from '#lib/engine/types.ts';

const EN = 'the quick brown fox jumps over every lazy dog while people type faster than they think and the keys keep singing under their hands as the clock runs down to zero'.split(' ');

export function demoResult(o: { wpm?: number; words?: string[]; language?: string; seed?: number; errorRate?: number } = {}): TestResult {
	const words = o.words ?? EN;
	const rng = createRng(o.seed ?? 7);
	const cfg: TestConfig = {
		mode: 'words',
		language: o.language ?? 'en',
		wordlist: '200',
		time: 30,
		words: words.length,
		quoteLength: 'all',
		punctuation: false,
		numbers: false,
		difficulty: 'normal',
		stopOnError: 'off',
		confidence: 'off',
		blind: false,
		asciiTolerant: false,
		seed: o.seed ?? 7
	};
	const s = new TypingSession(cfg, words);
	const target = o.wpm ?? 128;
	const msPerChar = 60000 / (target * 5);
	const err = o.errorRate ?? 0.025;
	let t = 0;
	for (let wi = 0; wi < words.length && !s.finished; wi++) {
		for (const ch of words[wi]) {
			if (rng() < err) {
				s.type(ch === 'x' ? 'z' : 'x', t);
				t += msPerChar * (1 + rng());
				s.backspace(t);
				t += msPerChar;
			}
			s.type(ch, t);
			t += msPerChar * (0.55 + rng() * 0.9);
			if (s.finished) break;
		}
		if (!s.finished) {
			s.space(t);
			t += msPerChar * (0.7 + rng() * 0.8);
		}
	}
	if (!s.finished) s.finish(t);
	const r = s.result();
	r.timestamp = 1_790_000_000_000;
	return r;
}
