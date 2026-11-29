// Yazma motorunun sunucu girişi — TEK kaynak src/lib/engine (kopya yok).
//
// Yollar göreli ve `.ts` uzantılı: Vitest (tests/unit/supabase) ve Deno doğrudan çözer.
// Motorun kendi iç import'ları uzantısızdır ('./types'); Deno bunları ancak
// `supabase/scripts/vendor-engine.mjs` ile çözer: CI deploy öncesi motoru
// `_shared/vendor/` altına kopyalayıp import'lara `.ts` ekler ve bu dosyadaki
// göreli src/lib öneklerini vendor/lib'e çevirir (yalnız CI kopyasında; repo değişmez).
// Kalıcı çözüm için önerilen motor değişikliği: docs/supabase.md "Motor uyumu".
export { TypingSession } from '../../../src/lib/engine/session.ts';
export type { SessionOptions } from '../../../src/lib/engine/session.ts';
export { createRng, randomSeed } from '../../../src/lib/engine/rng.ts';
export {
	GENERATOR_VERSION,
	generateWords,
	pickQuote,
	quoteWords
} from '../../../src/lib/engine/generator.ts';
export { decodeKeylog, encodeKeylog } from '../../../src/lib/engine/keylog.ts';
export { mean, stdDev } from '../../../src/lib/engine/stats.ts';
export type {
	KeyLogEntry,
	QuoteData,
	TestConfig,
	TestResult,
	WordData
} from '../../../src/lib/engine/types.ts';

// Saf, bağımlılıksız paylaşılan kurallar (istemciyle ortak).
export * from '../../../src/lib/supabase/boards.ts';
export * from '../../../src/lib/supabase/contracts.ts';
export { decompressKeylog, CHALLENGE_KEYLOG_MAX_BYTES } from '../../../src/lib/supabase/compress.ts';
export { isProfane } from '../../../src/lib/supabase/username.ts';
