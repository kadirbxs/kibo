// Sunucu doğrulayıcısı (supabase/functions/_shared/verify.ts) — gerçek motor ve gerçek kelime
// listeleriyle: yeniden üretim istemciyle aynı mı, dürüst günlük doğrulanıyor mu, hileler yakalanıyor mu.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	TIME_INITIAL_WORDS,
	buildTestConfig,
	configFromResultRow,
	dailyConfig,
	intervalStats,
	mode2Of,
	parseServerConfig,
	recomputeChallenge,
	regenerate,
	verifySubmission
} from '../../../supabase/functions/_shared/verify';
import { TypingSession } from '../../../src/lib/engine/session';
import { createRng } from '../../../src/lib/engine/rng';
import { encodeKeylog } from '../../../src/lib/engine/keylog';
import type { QuoteData, TestResult, WordData } from '../../../src/lib/engine/types';
import {
	TIME_INITIAL_WORDS as CLIENT_TIME_INITIAL_WORDS,
	prepareTest
} from '../../../src/lib/components/test/helpers';
import type { ServerTestConfig } from '../../../src/lib/supabase/contracts';

const staticDir = join(__dirname, '..', '..', '..', 'static');
const words = (lang: string, list: string): WordData =>
	JSON.parse(readFileSync(join(staticDir, 'words', `${lang}_${list}.json`), 'utf8'));
const quotes = (lang: string): QuoteData =>
	JSON.parse(readFileSync(join(staticDir, 'quotes', `${lang}.json`), 'utf8'));

function scfg(over: Partial<ServerTestConfig> = {}): ServerTestConfig {
	return {
		mode: 'words',
		language: 'en',
		wordlist: '200',
		time: 30,
		words: 25,
		quoteLength: 'all',
		punctuation: false,
		numbers: false,
		difficulty: 'normal',
		stopOnError: 'off',
		confidence: 'off',
		blind: false,
		asciiTolerant: false,
		...over
	};
}

/**
 * İnsan benzeri yazım simülasyonu: hedef kelimeleri sırayla yazar; ortalama `wpm` hızında,
 * `jitter` oranında rastgele aralık (seed'li). `typo` olasılıkla yanlış harf + geri silme.
 */
function simulate(
	cfg: ServerTestConfig,
	seed: number,
	data: { words?: WordData; quotes?: QuoteData },
	opts: { wpm: number; jitter?: number; typo?: number; rngSeed?: number; stopAtMs?: number }
): TestResult {
	const tc = buildTestConfig(cfg, seed);
	const regen = regenerate(tc, data);
	const s = new TypingSession(tc, regen.words.slice(), regen.opts);
	const rng = createRng(opts.rngSeed ?? 7);
	const base = 60000 / (opts.wpm * 5);
	const jitter = opts.jitter ?? 0.45;
	let t = 0;
	let first = true;
	const step = () => {
		if (first) {
			first = false;
			return;
		}
		t += Math.max(1, Math.round(base * (1 - jitter + 2 * jitter * rng())));
		if (cfg.mode === 'time') s.tick(t);
	};
	const limit = opts.stopAtMs ?? Infinity;
	outer: for (let w = 0; !s.finished && t < limit; w++) {
		const target = s.words[w]?.target;
		if (target === undefined) break;
		for (const ch of Array.from(target)) {
			if (opts.typo && rng() < opts.typo) {
				step();
				if (s.finished) break outer;
				s.type(ch === 'x' ? 'y' : 'x', t);
				step();
				if (s.finished) break outer;
				s.backspace(t);
			}
			step();
			if (s.finished || t >= limit) break outer;
			s.type(ch, t);
		}
		if (s.finished) break;
		step();
		if (s.finished) break;
		s.space(t);
	}
	if (!s.finished) {
		if (cfg.mode === 'time') s.tick(tc.time * 1000);
		else s.finish(t);
	}
	return s.result();
}

function claimedOf(r: TestResult) {
	return {
		wpm: r.wpm,
		raw: r.raw,
		accuracy: r.accuracy,
		consistency: r.consistency,
		duration: r.duration,
		wordlistVersion: r.wordlistVersion,
		generatorVersion: r.generatorVersion,
		quoteId: r.quote?.id
	};
}

describe('regenerate — istemciyle aynı metin', () => {
	it('TIME_INITIAL_WORDS istemciyle aynı', () => {
		expect(TIME_INITIAL_WORDS).toBe(CLIENT_TIME_INITIAL_WORDS);
	});

	it.each([
		['time', scfg({ mode: 'time', time: 60, wordlist: '1k', punctuation: true, numbers: true })],
		['words', scfg({ mode: 'words', words: 50, language: 'tr' })],
		['quote', scfg({ mode: 'quote', quoteLength: 'medium' })]
	] as const)('%s modu prepareTest ile birebir', async (_n, cfg) => {
		const seed = 123456789;
		const tc = buildTestConfig(cfg, seed);
		const data = { words: words(cfg.language, cfg.wordlist), quotes: quotes(cfg.language) };
		const server = regenerate(tc, data);
		const client = await prepareTest(
			{ ...tc },
			{ loadWords: async () => data.words, loadQuotes: async () => data.quotes }
		);
		expect(server.words).toEqual(client.words);
		expect(server.opts.wordlistVersion).toBe(client.opts.wordlistVersion);
		if (cfg.mode === 'time') {
			// Oturumun istediği ek partiler de aynı sırayla aynı kelimeler.
			for (let i = 0; i < 3; i++) expect(server.opts.moreWords!(50)).toEqual(client.opts.moreWords!(50));
		}
		if (cfg.mode === 'quote') expect(server.quoteId).toBe(client.opts.quote?.id);
	});
});

describe('verifySubmission', () => {
	const data = { words: words('en', '200') };

	it('dürüst kelime testi doğrulanır ve sunucu değerleri beyanla aynı', () => {
		const cfg = scfg();
		const r = simulate(cfg, 42, data, { wpm: 80, typo: 0.03 });
		const v = verifySubmission({
			config: cfg,
			seed: 42,
			data,
			keylog: encodeKeylog(r.keylog),
			claimed: claimedOf(r),
			serverElapsedMs: r.duration * 1000 + 3000
		});
		expect(v.ok).toBe(true);
		if (!v.ok) return;
		expect(v.status).toBe('verified');
		expect(v.reasons).toEqual([]);
		expect(v.result.wpm).toBe(r.wpm);
		expect(v.result.accuracy).toBe(r.accuracy);
		expect(v.mode2).toBe('25');
	});

	it('dürüst süre testi (60 sn) doğrulanır — ek kelime partileri dahil', () => {
		const cfg = scfg({ mode: 'time', time: 60 });
		const r = simulate(cfg, 99, data, { wpm: 110 });
		expect(r.duration).toBe(60);
		const v = verifySubmission({
			config: cfg,
			seed: 99,
			data,
			keylog: encodeKeylog(r.keylog),
			claimed: claimedOf(r),
			serverElapsedMs: 61500
		});
		expect(v.ok && v.status).toBe('verified');
		if (v.ok) expect(v.result.wpm).toBe(r.wpm);
	});

	it('400 wpm → flagged', () => {
		const cfg = scfg({ mode: 'time', time: 15 });
		const r = simulate(cfg, 5, data, { wpm: 400 });
		expect(r.wpm).toBeGreaterThan(300);
		const v = verifySubmission({
			config: cfg,
			seed: 5,
			data,
			keylog: encodeKeylog(r.keylog),
			claimed: claimedOf(r),
			serverElapsedMs: 16000
		});
		expect(v.ok).toBe(true);
		if (v.ok) {
			expect(v.status).toBe('flagged');
			expect(v.reasons).toContain('wpm_over_300');
		}
	});

	it('şişirilmiş beyan → stats_mismatch (sunucu değerleri esas)', () => {
		const cfg = scfg();
		const r = simulate(cfg, 8, data, { wpm: 70 });
		const v = verifySubmission({
			config: cfg,
			seed: 8,
			data,
			keylog: encodeKeylog(r.keylog),
			claimed: { ...claimedOf(r), wpm: r.wpm + 20 },
			serverElapsedMs: 60000
		});
		expect(v.ok && v.status).toBe('flagged');
		if (v.ok) {
			expect(v.reasons).toContain('stats_mismatch');
			expect(v.result.wpm).toBe(r.wpm);
		}
	});

	it('insan dışı düzenli tuş aralıkları → uniform_intervals', () => {
		const cfg = scfg({ words: 50 });
		const r = simulate(cfg, 3, data, { wpm: 120, jitter: 0 });
		const v = verifySubmission({
			config: cfg,
			seed: 3,
			data,
			keylog: encodeKeylog(r.keylog),
			claimed: claimedOf(r),
			serverElapsedMs: 120000
		});
		expect(v.ok && v.status).toBe('flagged');
		if (v.ok) expect(v.reasons).toContain('uniform_intervals');
	});

	it('jetondan kısa sürede gönderim → elapsed_too_short', () => {
		const cfg = scfg({ mode: 'time', time: 30 });
		const r = simulate(cfg, 11, data, { wpm: 90 });
		const v = verifySubmission({
			config: cfg,
			seed: 11,
			data,
			keylog: encodeKeylog(r.keylog),
			claimed: claimedOf(r),
			serverElapsedMs: 5000
		});
		expect(v.ok && v.status).toBe('flagged');
		if (v.ok) expect(v.reasons).toContain('elapsed_too_short');
	});

	it('başka tohumla yazılmış günlük → metin uymaz (tamamlanmamış ya da uyumsuz)', () => {
		const cfg = scfg();
		const r = simulate(cfg, 1, data, { wpm: 80 });
		const v = verifySubmission({
			config: cfg,
			seed: 2,
			data,
			keylog: encodeKeylog(r.keylog),
			claimed: claimedOf(r),
			serverElapsedMs: 60000
		});
		if (v.ok) {
			expect(v.status).toBe('flagged');
			expect(v.reasons).toContain('stats_mismatch');
		} else {
			expect(v.error).toBe('incomplete_test');
		}
	});

	it('bayat istemci (kelime listesi sürümü) → stale_client', () => {
		const cfg = scfg();
		const r = simulate(cfg, 4, data, { wpm: 60 });
		const v = verifySubmission({
			config: cfg,
			seed: 4,
			data,
			keylog: encodeKeylog(r.keylog),
			claimed: { ...claimedOf(r), wordlistVersion: r.wordlistVersion + 1 },
			serverElapsedMs: 60000
		});
		expect(v).toEqual({ ok: false, error: 'stale_client' });
	});

	it('bozuk / boş günlük → bad_keylog; yarım kelime testi → incomplete_test', () => {
		const cfg = scfg();
		const base = { config: cfg, seed: 1, data, serverElapsedMs: 60000 };
		const claimed = { wpm: 0, raw: 0, accuracy: 0, consistency: 0, duration: 1, wordlistVersion: 1, generatorVersion: 1 };
		expect(verifySubmission({ ...base, keylog: 'garbage', claimed })).toMatchObject({ ok: false, error: 'bad_keylog' });
		expect(verifySubmission({ ...base, keylog: '1:', claimed })).toMatchObject({ ok: false, error: 'bad_keylog' });
		const r = simulate(cfg, 1, data, { wpm: 80, stopAtMs: 3000 });
		const v = verifySubmission({ ...base, keylog: encodeKeylog(r.keylog), claimed: claimedOf(r) });
		expect(v).toMatchObject({ ok: false, error: 'incomplete_test' });
	});

	it('recomputeChallenge: dürüst günlükten wpm; 400 wpm reddedilir', () => {
		const cfg = scfg();
		const r = simulate(cfg, 77, data, { wpm: 75 });
		expect(recomputeChallenge(cfg, 77, data, encodeKeylog(r.keylog))?.wpm).toBe(r.wpm);
		const fast = simulate(scfg({ mode: 'time', time: 15 }), 77, data, { wpm: 420 });
		expect(recomputeChallenge(scfg({ mode: 'time', time: 15 }), 77, data, encodeKeylog(fast.keylog))).toBeNull();
	});
});

describe('yapılandırma yardımcıları', () => {
	it('parseServerConfig geçersizleri reddeder, mod dışı alanları kanonikleştirir', () => {
		expect(parseServerConfig(null)).toBeNull();
		expect(parseServerConfig({ ...scfg(), mode: 'zen' })).toBeNull();
		expect(parseServerConfig({ ...scfg(), language: 'EN' })).toBeNull();
		expect(parseServerConfig({ ...scfg(), mode: 'time', time: 1000 })).toBeNull();
		expect(parseServerConfig({ ...scfg(), punctuation: 'yes' })).toBeNull();
		const q = parseServerConfig({ ...scfg(), mode: 'quote', quoteLength: 'short', punctuation: true });
		expect(q).toMatchObject({ mode: 'quote', punctuation: false, time: 30, words: 25 });
		const w = parseServerConfig({ ...scfg(), words: 50, time: 999 });
		expect(w).toMatchObject({ words: 50, time: 30 });
	});

	it('mode2Of, dailyConfig, configFromResultRow', () => {
		expect(mode2Of(scfg({ mode: 'time', time: 15 }))).toBe('15');
		expect(mode2Of(scfg({ mode: 'quote' }), 12)).toBe('12');
		const d = dailyConfig('tr', '1k');
		expect(parseServerConfig(d)).toEqual(d);
		expect(configFromResultRow({ flags: d, seed: '4294967295' })).toEqual({ config: d, seed: 4294967295 });
		expect(configFromResultRow({ flags: d, seed: -1 })).toBeNull();
	});

	it('intervalStats sıfır ve tekrar paylarını sayar', () => {
		const log = [0, 100, 100, 200, 300, 400].map((t) => ({ t, k: 'char' as const, c: 'a', ok: true }));
		const iv = intervalStats(log);
		expect(iv.n).toBe(4);
		expect(iv.zeroShare).toBeCloseTo(1 / 5);
		expect(iv.modeShare).toBe(1);
		expect(iv.cv).toBe(0);
	});
});
