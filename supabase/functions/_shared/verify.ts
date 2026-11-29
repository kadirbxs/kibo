// Sunucu tarafı sonuç doğrulama — SAF (Deno API'si yok; Vitest'te birim test edilir:
// tests/unit/supabase/verify.test.ts). Akış: jetondaki yapılandırma + tohumdan metni yeniden
// üret → tuş günlüğünü motorun TypingSession'ına yeniden oynat → istatistikleri yeniden hesapla
// → istemcinin beyanıyla karşılaştır → makullük kuralları.
//
// Sunucu değerleri esastır; istemci beyanı yalnız tutarlılık denetimi içindir.
import {
	GENERATOR_VERSION,
	TypingSession,
	createRng,
	decodeKeylog,
	generateWords,
	mean,
	pickQuote,
	quoteWords,
	stdDev,
	CONFIDENCE,
	DIFFICULTIES,
	QUOTE_LENGTHS,
	STOP_ON_ERROR,
	SUBMITTABLE_MODES,
	TIME_RANGE,
	WORDLISTS,
	WORDS_RANGE,
	type ApiErrorCode,
	type ClaimedStats,
	type KeyLogEntry,
	type QuoteData,
	type ResultStatus,
	type ServerTestConfig,
	type SessionOptions,
	type TestConfig,
	type TestResult,
	type WordData
} from './engine.ts';

/**
 * Süre modunda ilk üretilen kelime sayısı. İstemcideki
 * src/lib/components/test/helpers.ts TIME_INITIAL_WORDS ile AYNI olmalı (test denetler).
 * Önerilen motor değişikliği: metin hazırlığını engine/prepare.ts'e taşımak (docs/supabase.md).
 */
export const TIME_INITIAL_WORDS = 100;

/** İstemci beyanı ile sunucu hesabı arasındaki kabul edilen fark. */
export const TOLERANCE = {
	wpm: 0.5,
	raw: 0.5,
	accuracy: 0.5,
	consistency: 1.5,
	duration: 0.15
} as const;

export const PLAUSIBILITY = {
	/** Üstü → flagged (insan rekoru ~300 wpm civarı, kısa testte bile). */
	maxWpm: 300,
	/** Tuş aralıklarının varyasyon katsayısı bunun altındaysa insan dışı düzenli → flagged. */
	minIntervalCv: 0.1,
	/** Aynı ms aralığının payı bunun üstündeyse (zaman damgası yuvarlayan tarayıcı olabilir) → review. */
	maxModeShare: 0.6,
	/** Sıfır aralık (aynı anda gelen karakterler: IME/otomatik düzeltme) payı üstü → review. */
	maxZeroShare: 0.5,
	/** Düzenlilik kuralı için gereken en az pozitif aralık. */
	minIntervals: 40,
	/** Sunucu saatine göre jeton → gönderim süresi, test süresinden bu kadar kısa olabilir (ms). */
	elapsedSlackMs: 2000,
	/** Günlükteki en fazla kayıt. */
	maxEntries: 30000
} as const;

const LANG_RE = /^[a-z]{2,3}$/;

function oneOf<T extends string>(list: readonly T[], v: unknown): v is T {
	return typeof v === 'string' && (list as readonly string[]).includes(v);
}

function intIn(v: unknown, r: { min: number; max: number }): v is number {
	return typeof v === 'number' && Number.isInteger(v) && v >= r.min && v <= r.max;
}

/**
 * Güvenilmeyen girdiden ServerTestConfig (geçersizse null). Moda ait olmayan alanlar kanonik
 * varsayılana çekilir (aynı test = aynı jeton yapılandırması).
 */
export function parseServerConfig(v: unknown): ServerTestConfig | null {
	if (!v || typeof v !== 'object') return null;
	const c = v as Record<string, unknown>;
	if (!oneOf(SUBMITTABLE_MODES, c.mode)) return null;
	if (typeof c.language !== 'string' || !LANG_RE.test(c.language)) return null;
	if (!oneOf(WORDLISTS, c.wordlist)) return null;
	if (!oneOf(QUOTE_LENGTHS, c.quoteLength) && c.mode === 'quote') return null;
	if (!oneOf(DIFFICULTIES, c.difficulty)) return null;
	if (!oneOf(STOP_ON_ERROR, c.stopOnError)) return null;
	if (!oneOf(CONFIDENCE, c.confidence)) return null;
	for (const k of ['punctuation', 'numbers', 'blind', 'asciiTolerant'] as const) {
		if (typeof c[k] !== 'boolean') return null;
	}
	if (c.mode === 'time' && !intIn(c.time, TIME_RANGE)) return null;
	if (c.mode === 'words' && !intIn(c.words, WORDS_RANGE)) return null;
	const quote = c.mode === 'quote';
	return {
		mode: c.mode,
		language: c.language,
		wordlist: c.wordlist,
		time: c.mode === 'time' ? (c.time as number) : 30,
		words: c.mode === 'words' ? (c.words as number) : 25,
		quoteLength: quote ? (c.quoteLength as ServerTestConfig['quoteLength']) : 'all',
		// alıntı metni sabittir: noktalama/sayı üretimi uygulanmaz
		punctuation: quote ? false : (c.punctuation as boolean),
		numbers: quote ? false : (c.numbers as boolean),
		difficulty: c.difficulty,
		stopOnError: c.stopOnError,
		confidence: c.confidence,
		blind: c.blind as boolean,
		asciiTolerant: c.asciiTolerant as boolean
	};
}

/** Jeton yapılandırması + tohum → motorun TestConfig'i. */
export function buildTestConfig(cfg: ServerTestConfig, seed: number): TestConfig {
	return { ...cfg, seed: seed >>> 0 };
}

/** results.mode2: süre → saniye, kelime → sayı, alıntı → alıntı id. */
export function mode2Of(cfg: ServerTestConfig, quoteId?: number): string {
	if (cfg.mode === 'time') return String(cfg.time);
	if (cfg.mode === 'words') return String(cfg.words);
	return quoteId === undefined ? cfg.quoteLength : String(quoteId);
}

export interface Regenerated {
	words: string[];
	opts: SessionOptions;
	version: number;
	quoteId?: number;
}

/**
 * İstemcideki prepareTest (components/test/helpers.ts) ile birebir aynı üretim:
 * aynı tohumdan tek RNG; süre modunda ilk 100 kelime, sonra oturum istedikçe 50'şer.
 */
export function regenerate(cfg: TestConfig, data: { words?: WordData; quotes?: QuoteData }): Regenerated {
	const rng = createRng(cfg.seed);
	if (cfg.mode === 'time' || cfg.mode === 'words') {
		const wd = data.words;
		if (!wd) throw new Error('wordlist_unavailable');
		if (cfg.mode === 'time') {
			return {
				words: generateWords(cfg, wd, TIME_INITIAL_WORDS, rng),
				opts: { wordlistVersion: wd.version, moreWords: (n) => generateWords(cfg, wd, n, rng) },
				version: wd.version
			};
		}
		return {
			words: generateWords(cfg, wd, Math.max(1, cfg.words), rng),
			opts: { wordlistVersion: wd.version },
			version: wd.version
		};
	}
	if (cfg.mode === 'quote') {
		const qd = data.quotes;
		if (!qd) throw new Error('wordlist_unavailable');
		const q = pickQuote(qd, cfg.quoteLength, rng);
		return {
			words: quoteWords(q),
			opts: { wordlistVersion: qd.version, quote: { id: q.id, source: q.source } },
			version: qd.version,
			quoteId: q.id
		};
	}
	throw new Error('unsupported_mode');
}

function applyEntry(s: TypingSession, e: KeyLogEntry): void {
	switch (e.k) {
		case 'char':
			if (e.c) s.type(e.c, e.t);
			break;
		case 'space':
			s.space(e.t);
			break;
		case 'backspace':
			s.backspace(e.t);
			break;
		case 'wordDelete':
			s.deleteWord(e.t);
			break;
	}
}

/**
 * Günlüğü yeni bir oturuma yeniden oynatır. Doğru/yanlış bayrakları istemciden ALINMAZ — oturum
 * her karakteri hedefle kendisi karşılaştırır. Bitişten sonra kalan kayıtlar `leftover` sayılır.
 */
export function replay(cfg: TestConfig, regen: Regenerated, log: KeyLogEntry[]): {
	session: TypingSession;
	leftover: number;
} {
	const s = new TypingSession(cfg, regen.words.slice(), regen.opts);
	let leftover = 0;
	for (const e of log) {
		if (s.finished) {
			leftover++;
			continue;
		}
		applyEntry(s, e);
	}
	if (!s.finished && cfg.mode === 'time' && s.started) s.finish(cfg.time * 1000);
	return { session: s, leftover };
}

export interface IntervalStats {
	/** pozitif aralık sayısı */
	n: number;
	meanMs: number;
	cv: number;
	zeroShare: number;
	modeShare: number;
}

/** Karakter/boşluk vuruşları arasındaki aralıkların dağılımı. */
export function intervalStats(log: KeyLogEntry[]): IntervalStats {
	const times = log.filter((e) => e.k === 'char' || e.k === 'space').map((e) => e.t);
	const pos: number[] = [];
	let zeros = 0;
	const freq = new Map<number, number>();
	for (let i = 1; i < times.length; i++) {
		const d = times[i] - times[i - 1];
		if (d <= 0) {
			zeros++;
			continue;
		}
		pos.push(d);
		freq.set(d, (freq.get(d) ?? 0) + 1);
	}
	const total = pos.length + zeros;
	const m = mean(pos);
	let modeCount = 0;
	for (const c of freq.values()) modeCount = Math.max(modeCount, c);
	return {
		n: pos.length,
		meanMs: m,
		cv: m > 0 ? stdDev(pos) / m : 0,
		zeroShare: total > 0 ? zeros / total : 0,
		modeShare: pos.length > 0 ? modeCount / pos.length : 0
	};
}

export interface VerifyInput {
	config: ServerTestConfig;
	seed: number;
	data: { words?: WordData; quotes?: QuoteData };
	/** encodeKeylog çıktısı */
	keylog: string;
	claimed: ClaimedStats;
	/** jetonun verilişinden gönderime kadar sunucu saatiyle geçen süre */
	serverElapsedMs: number;
}

export type VerifyOutput =
	| { ok: false; error: ApiErrorCode; detail?: string }
	| {
			ok: true;
			status: ResultStatus;
			reasons: string[];
			result: TestResult;
			mode2: string;
			quoteId?: number;
			intervals: IntervalStats;
	  };

function near(a: number, b: number, tol: number): boolean {
	return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;
}

/** Tam doğrulama. Sert hatalar `ok: false`; şüpheler `status` + `reasons`. */
export function verifySubmission(input: VerifyInput): VerifyOutput {
	const { config, claimed } = input;
	const cfg = buildTestConfig(config, input.seed);

	let log: KeyLogEntry[];
	try {
		log = decodeKeylog(input.keylog);
	} catch {
		return { ok: false, error: 'bad_keylog' };
	}
	if (log.length === 0 || log.length > PLAUSIBILITY.maxEntries) return { ok: false, error: 'bad_keylog' };
	if (log[0].t !== 0 || log[0].k !== 'char') return { ok: false, error: 'bad_keylog', detail: 'start' };

	let regen: Regenerated;
	try {
		regen = regenerate(cfg, input.data);
	} catch (e) {
		return { ok: false, error: ((e as Error).message as ApiErrorCode) ?? 'server_error' };
	}
	if (claimed.wordlistVersion !== regen.version || claimed.generatorVersion !== GENERATOR_VERSION) {
		return { ok: false, error: 'stale_client' };
	}

	const { session, leftover } = replay(cfg, regen, log);
	if (!session.finished) return { ok: false, error: 'incomplete_test' };
	const result = session.result();
	if (result.failed) return { ok: false, error: 'failed_test' };
	if (result.duration < 1 || result.charCounts.correct + result.charCounts.incorrect + result.charCounts.extra === 0) {
		return { ok: false, error: 'incomplete_test' };
	}

	const flagged: string[] = [];
	const review: string[] = [];

	if (result.wpm > PLAUSIBILITY.maxWpm) flagged.push('wpm_over_300');
	if (leftover > 0) flagged.push('entries_after_end');

	const mismatch =
		!near(claimed.wpm, result.wpm, TOLERANCE.wpm) ||
		!near(claimed.raw, result.raw, TOLERANCE.raw) ||
		!near(claimed.accuracy, result.accuracy, TOLERANCE.accuracy) ||
		!near(claimed.consistency, result.consistency, TOLERANCE.consistency) ||
		!near(claimed.duration, result.duration, TOLERANCE.duration);
	if (mismatch) flagged.push('stats_mismatch');
	if (cfg.mode === 'quote' && claimed.quoteId !== undefined && claimed.quoteId !== regen.quoteId) {
		flagged.push('quote_mismatch');
	}

	if (input.serverElapsedMs + PLAUSIBILITY.elapsedSlackMs < result.duration * 1000) {
		flagged.push('elapsed_too_short');
	}
	const lastT = log[log.length - 1].t;
	if (cfg.mode === 'time' && lastT > cfg.time * 1000 + 50) flagged.push('duration_mismatch');

	const iv = intervalStats(log);
	if (iv.n >= PLAUSIBILITY.minIntervals && iv.cv < PLAUSIBILITY.minIntervalCv) flagged.push('uniform_intervals');
	if (iv.n >= PLAUSIBILITY.minIntervals && iv.modeShare > PLAUSIBILITY.maxModeShare) review.push('repeated_interval');
	if (iv.zeroShare > PLAUSIBILITY.maxZeroShare) review.push('burst_input');

	const status: ResultStatus = flagged.length > 0 ? 'flagged' : review.length > 0 ? 'review' : 'verified';
	return {
		ok: true,
		status,
		reasons: [...flagged, ...review],
		result,
		mode2: mode2Of(config, regen.quoteId),
		quoteId: regen.quoteId,
		intervals: iv
	};
}

/**
 * Meydan okuma için: aynı yeniden üretim + oynatma, beyan karşılaştırması yok.
 * Makul değilse (300+ wpm, düzenli aralıklar, tamamlanmamış) null.
 */
export function recomputeChallenge(
	config: ServerTestConfig,
	seed: number,
	data: { words?: WordData; quotes?: QuoteData },
	keylog: string
): TestResult | null {
	let log: KeyLogEntry[];
	try {
		log = decodeKeylog(keylog);
	} catch {
		return null;
	}
	if (log.length === 0 || log.length > PLAUSIBILITY.maxEntries || log[0].t !== 0) return null;
	const cfg = buildTestConfig(config, seed);
	let regen: Regenerated;
	try {
		regen = regenerate(cfg, data);
	} catch {
		return null;
	}
	const { session } = replay(cfg, regen, log);
	if (!session.finished) return null;
	const r = session.result();
	if (r.failed || r.duration < 1 || r.wpm > PLAUSIBILITY.maxWpm) return null;
	const iv = intervalStats(log);
	if (iv.n >= PLAUSIBILITY.minIntervals && iv.cv < PLAUSIBILITY.minIntervalCv) return null;
	return r;
}

/** Günlük meydan okumanın sabit yapılandırması (dil başına; 1k yoksa temel liste). */
export function dailyConfig(language: string, wordlist: '200' | '1k'): ServerTestConfig {
	return {
		mode: 'time',
		language,
		wordlist,
		time: 60,
		words: 25,
		quoteLength: 'all',
		punctuation: false,
		numbers: false,
		difficulty: 'normal',
		stopOnError: 'off',
		confidence: 'off',
		blind: false,
		asciiTolerant: false
	};
}

/** results satırı → ServerTestConfig (flags sütunu tam yapılandırmayı saklar). */
export function configFromResultRow(row: { flags: unknown; seed: number | string }): {
	config: ServerTestConfig;
	seed: number;
} | null {
	const config = parseServerConfig(row.flags);
	const seed = Number(row.seed);
	if (!config || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return null;
	return { config, seed };
}

/** Meydan okuma kimliği: 8 karakter base62 (kripto rastgele). */
export function challengeId(): string {
	const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
	const bytes = new Uint8Array(8);
	crypto.getRandomValues(bytes);
	let out = '';
	// 62'ye bölümdeki küçük sapma kimlik için önemsiz; tahmin edilemezlik yeterli.
	for (const b of bytes) out += alphabet[b % 62];
	return out;
}
