// İstemci ↔ Edge Function sözleşmesi (istek/yanıt tipleri, sınırlar, hata kodları).
// Saf, bağımlılıksız: supabase/functions/_shared de import eder — başka import EKLEMEYİN.

export type SubmittableMode = 'time' | 'words' | 'quote';
export const SUBMITTABLE_MODES: readonly SubmittableMode[] = ['time', 'words', 'quote'];

/** Sunucuya gönderilebilen süre/kelime aralıkları (zen/özel/pratik doğrulanamaz → gönderilmez). */
export const TIME_RANGE = { min: 5, max: 300 } as const;
export const WORDS_RANGE = { min: 5, max: 500 } as const;
export const WORDLISTS = ['200', '1k', '5k', '10k'] as const;
export const QUOTE_LENGTHS = ['short', 'medium', 'long', 'all'] as const;
export const DIFFICULTIES = ['normal', 'expert', 'master'] as const;
export const STOP_ON_ERROR = ['off', 'letter', 'word'] as const;
export const CONFIDENCE = ['off', 'on', 'max'] as const;

/** Sunucunun jetonla sabitlediği test yapılandırması (TestConfig'in doğrulanabilir alt kümesi). */
export interface ServerTestConfig {
	mode: SubmittableMode;
	language: string;
	wordlist: (typeof WORDLISTS)[number];
	time: number;
	words: number;
	quoteLength: (typeof QUOTE_LENGTHS)[number];
	punctuation: boolean;
	numbers: boolean;
	difficulty: (typeof DIFFICULTIES)[number];
	stopOnError: (typeof STOP_ON_ERROR)[number];
	confidence: (typeof CONFIDENCE)[number];
	blind: boolean;
	asciiTolerant: boolean;
}

export type Platform = 'desktop' | 'mobile';

export interface StartTestRequest {
	config: ServerTestConfig;
	platform: Platform;
	/** Günlük meydan okuma: config yok sayılır, sunucunun günlük ayarı kullanılır. */
	daily?: boolean;
	/** Canlı yarış odası kodu: config ve seed odadan gelir. */
	roomId?: string;
}

export interface StartTestResponse {
	token: string;
	seed: number;
	config: ServerTestConfig;
	issuedAt: string;
	expiresAt: string;
	dailyDate?: string;
}

export interface ClaimedStats {
	wpm: number;
	raw: number;
	accuracy: number;
	consistency: number;
	/** saniye */
	duration: number;
	wordlistVersion: number;
	generatorVersion: number;
	quoteId?: number;
}

export interface SubmitResultRequest {
	token: string;
	/** engine/keylog.ts encodeKeylog çıktısı ("1:..."). */
	keylog: string;
	platform: Platform;
	claimed: ClaimedStats;
}

export type ResultStatus = 'verified' | 'flagged' | 'review';

export interface ServerStats {
	wpm: number;
	raw: number;
	accuracy: number;
	consistency: number;
	duration: number;
	charCounts: { correct: number; incorrect: number; extra: number; missed: number };
}

export interface SubmitResultResponse {
	resultId: string;
	status: ResultStatus;
	reasons: string[];
	stats: ServerStats;
	isPb: boolean;
	xpGained: number;
	xp: number;
	level: number;
	newBadges: string[];
	verifiedTests: number;
	/** ≥ LEADERBOARD_MIN_VERIFIED doğrulanmış test → tahtalara yazıldı. */
	leaderboardEligible: boolean;
	boards: string[];
}

export interface CreateChallengeRequest {
	config: ServerTestConfig;
	seed: number;
	/** compress.ts compressKeylog çıktısı (deflate-raw + base64, ≤ 32 KB). */
	keylog: string;
	/** Hesapsız oluşturmada zorunlu (Cloudflare Turnstile). */
	turnstileToken?: string;
	/** Girişli kullanıcı kendi doğrulanmış sonucunu bağlarsa meydan okuma "doğrulanmış" olur. */
	resultId?: string;
}

export interface CreateChallengeResponse {
	id: string;
	verified: boolean;
	wpm: number;
	accuracy: number;
	expiresAt: string;
}

/** Fonksiyonların `{ error: <kod> }` gövdesiyle döndürdüğü kodlar (UI çevirir). */
export type ApiErrorCode =
	| 'bad_request'
	| 'unauthorized'
	| 'forbidden'
	| 'not_found'
	| 'rate_limited'
	| 'origin_not_allowed'
	| 'invalid_token'
	| 'token_used'
	| 'token_expired'
	| 'daily_already_played'
	| 'room_unavailable'
	| 'daily_not_finished'
	| 'unsupported_mode'
	| 'stale_client'
	| 'wordlist_unavailable'
	| 'bad_keylog'
	| 'incomplete_test'
	| 'failed_test'
	| 'implausible'
	| 'captcha_failed'
	| 'server_error';

/** Hesap başı limitler (Edge Function rate limit'leri; SQL rate_limit_hit ile uygulanır). */
export const LIMITS = {
	startTestPerUser: { window: 600, max: 60 },
	startTestPerIp: { window: 600, max: 120 },
	submitPerUser: { window: 600, max: 40 },
	submitPerIp: { window: 600, max: 80 },
	challengePerUser: { window: 3600, max: 30 },
	challengeAnonPerIp: { window: 3600, max: 10 },
	exportPerUser: { window: 3600, max: 5 },
	deletePerUser: { window: 3600, max: 5 }
} as const;
