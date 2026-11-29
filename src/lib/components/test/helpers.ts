// Test arayüzünün saf yardımcıları (DOM/Svelte bağımsız, birim testli).
import {
	createRng,
	customWords,
	generateWeighted,
	generateWords,
	practiceWeights,
	pickQuote,
	quoteWords,
	type CharState,
	type KeyAggregate,
	type QuoteData,
	type SecondSample,
	type SessionOptions,
	type TestConfig,
	type TestResult,
	type TypingLang,
	type WordData,
	type WordState,
	type Wordlist
} from '../../engine/index';
import type { Dict } from '../../i18n/index';
import { typingLanguageName } from '../../data/languages';

/** Süre modunda ilk üretilen kelime sayısı (gerisi moreWords ile gelir). */
export const TIME_INITIAL_WORDS = 100;

export interface DataLoaders {
	loadWords(lang: TypingLang, list: Wordlist): Promise<WordData>;
	loadQuotes(lang: TypingLang): Promise<QuoteData>;
	/** practice modu kaynakları (verilmezse veri yok sayılır → normal teste düşer) */
	keyAggregate?(lang: TypingLang): Promise<KeyAggregate | null>;
	dueWords?(lang: TypingLang, n: number): Promise<string[]>;
}

export interface PreparedTest {
	words: string[];
	opts: SessionOptions;
	/** custom modunda metin boşsa true (oturum kurulmamalı). */
	empty: boolean;
	/** practice: yeterli veri yok, normal kelimelerle devam edildi (UI bilgi notu gösterir) */
	notice?: 'noData';
}

/** Ağırlıklı pratik için gereken en az ağırlık (zayıf tuş / bigram) sayısı. */
export const PRACTICE_MIN_WEIGHTS = 3;
/** Kaçırılan kelime pratiği için gereken en az vadesi gelmiş kelime. */
export const PRACTICE_MIN_DUE = 3;

/** Fisher–Yates, seed'li. */
function shuffle<T>(arr: T[], rng: () => number): T[] {
	for (let i = arr.length - 1; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1));
		[arr[i], arr[j]] = [arr[j], arr[i]];
	}
	return arr;
}

/**
 * practice modu metni. cfg.practiceWords varsa aynen kullanılır (tekrar / replay). Yoksa:
 * weak → keystats toplamından ağırlıklı üretim; missed → vadesi gelen kelimeler + dolgu, karışık.
 * Veri yetmezse normal kelimeler ve notice 'noData'. Seçilen kelimeler cfg.practiceWords'e yazılır
 * (sonuçla saklanır, tekrar aynı metni verir). Noktalama / sayı uygulanmaz.
 */
async function preparePractice(
	cfg: TestConfig,
	data: DataLoaders,
	rng: () => number
): Promise<PreparedTest> {
	const wd = await data.loadWords(cfg.language, cfg.wordlist);
	const opts: SessionOptions = { wordlistVersion: wd.version };
	if (cfg.practiceWords && cfg.practiceWords.length > 0) {
		return { words: cfg.practiceWords.slice(), opts, empty: false };
	}
	const n = Math.max(1, cfg.words);
	const plain: TestConfig = { ...cfg, punctuation: false, numbers: false };
	let words: string[] | null = null;
	try {
		if ((cfg.practiceKind ?? 'weak') === 'weak') {
			const agg = data.keyAggregate ? await data.keyAggregate(cfg.language) : null;
			const weights = practiceWeights(agg);
			if (weights.size >= PRACTICE_MIN_WEIGHTS) words = generateWeighted(cfg, wd, weights, n, rng);
		} else {
			const due = data.dueWords ? await data.dueWords(cfg.language, n) : [];
			if (due.length >= PRACTICE_MIN_DUE) {
				const fill = due.length < n ? generateWords(plain, wd, n - due.length, rng) : [];
				words = shuffle([...due.slice(0, n), ...fill], rng);
			}
		}
	} catch {
		words = null;
	}
	const notice = words ? undefined : ('noData' as const);
	if (!words) words = generateWords(plain, wd, n, rng);
	cfg.practiceWords = words.slice();
	return notice ? { words, opts, empty: false, notice } : { words, opts, empty: false };
}

/**
 * Yapılandırmadan oturum girdilerini hazırlar. Aynı seed → aynı metin (tekrar için).
 * practice modunda üretilen kelimeler cfg.practiceWords'e yazılır (cfg değiştirilir).
 * Veri yükleyicileri enjekte edilir; hata fırlatabilir (yükleme hatası).
 */
export async function prepareTest(cfg: TestConfig, data: DataLoaders): Promise<PreparedTest> {
	const rng = createRng(cfg.seed);
	switch (cfg.mode) {
		case 'time': {
			const wd = await data.loadWords(cfg.language, cfg.wordlist);
			return {
				words: generateWords(cfg, wd, TIME_INITIAL_WORDS, rng),
				opts: {
					wordlistVersion: wd.version,
					moreWords: (n) => generateWords(cfg, wd, n, rng)
				},
				empty: false
			};
		}
		case 'words': {
			const wd = await data.loadWords(cfg.language, cfg.wordlist);
			return {
				words: generateWords(cfg, wd, Math.max(1, cfg.words), rng),
				opts: { wordlistVersion: wd.version },
				empty: false
			};
		}
		case 'quote': {
			const qd = await data.loadQuotes(cfg.language);
			const q = pickQuote(qd, cfg.quoteLength, rng);
			return {
				words: quoteWords(q),
				opts: { wordlistVersion: qd.version, quote: { id: q.id, source: q.source } },
				empty: false
			};
		}
		case 'zen':
			return { words: [], opts: {}, empty: false };
		case 'custom': {
			const words = customWords(cfg.customText ?? '');
			return { words, opts: {}, empty: words.length === 0 };
		}
		case 'practice':
			return preparePractice(cfg, data, rng);
	}
}

/** Testi yeniden başlatmayı gerektiren ayarların anahtarı (seed hariç). */
export function configKey(cfg: Omit<TestConfig, 'seed'> & { seed?: number }): string {
	const { seed: _seed, ...rest } = cfg;
	void _seed;
	return JSON.stringify(rest);
}

/** wpm → milisaniye başına karakter. */
export function charsPerMs(wpm: number): number {
	return (wpm * 5) / 60000;
}

/**
 * Hedef metinde `chars` karakter (kelime arası boşluklar dahil) ilerlemiş bir imlecin konumu.
 * Kelime sonundaki boşlukta imleç kelimenin sonunda durur. Metin biterse son kelimenin sonu.
 */
export function pacePosition(
	lengths: readonly number[],
	chars: number
): { word: number; char: number } {
	if (lengths.length === 0) return { word: 0, char: 0 };
	let left = Math.max(0, Math.floor(chars));
	for (let i = 0; i < lengths.length; i++) {
		const len = lengths[i];
		if (left <= len) return { word: i, char: left };
		left -= len + 1;
		if (left < 0) return { word: i, char: len };
	}
	const last = lengths.length - 1;
	return { word: last, char: lengths[last] };
}

/** Çok kısa ya da boş testler kaydedilmez. */
export function isValidResult(r: Pick<TestResult, 'duration' | 'charCounts'>): boolean {
	const c = r.charCounts;
	return r.duration >= 1 && c.correct + c.incorrect + c.extra > 0;
}

/** PB karşılaştırması anlamlı mı (zen ve özel metin rekor tutmaz). */
export function tracksPb(cfg: Pick<TestConfig, 'mode'>): boolean {
	return cfg.mode === 'time' || cfg.mode === 'words' || cfg.mode === 'quote';
}

export interface PbOutcome {
	isPb: boolean;
	/** Önceki rekor wpm (yoksa null). */
	previous: number | null;
	/** Bu sonuç − önceki rekor (önceki yoksa null). */
	diff: number | null;
}

export function comparePb(r: Pick<TestResult, 'wpm' | 'failed'>, prev: number | null): PbOutcome {
	if (r.failed) return { isPb: false, previous: prev, diff: prev == null ? null : r.wpm - prev };
	if (prev == null) return { isPb: r.wpm > 0, previous: null, diff: null };
	return { isPb: r.wpm > prev, previous: prev, diff: Math.round((r.wpm - prev) * 100) / 100 };
}

/** Sonuç ekranındaki test türü etiketi: "süre 30 · Türkçe · en yaygın 200 · noktalama". */
export function testTypeLabel(cfg: TestConfig, t: Dict): string {
	const parts: string[] = [];
	if (cfg.mode === 'time') parts.push(`${t.modes.time} ${cfg.time}`);
	else if (cfg.mode === 'words') parts.push(`${t.modes.words} ${cfg.words}`);
	else if (cfg.mode === 'quote') parts.push(`${t.modes.quote} ${t.quoteLength[cfg.quoteLength]}`);
	else if (cfg.mode === 'practice')
		parts.push(`${t.modes.practice} ${t.practiceKind[cfg.practiceKind ?? 'weak']}`);
	else parts.push(t.modes[cfg.mode]);
	if (cfg.mode !== 'custom' && cfg.mode !== 'zen') parts.push(typingLanguageName(cfg.language));
	if (cfg.mode === 'time' || cfg.mode === 'words' || cfg.mode === 'practice') {
		parts.push(t.wordlist[cfg.wordlist]);
		if (cfg.punctuation && cfg.mode !== 'practice') parts.push(t.modeBar.punctuation);
		if (cfg.numbers && cfg.mode !== 'practice') parts.push(t.modeBar.numbers);
	}
	if (cfg.difficulty !== 'normal') parts.push(t.difficulty[cfg.difficulty]);
	if (cfg.blind) parts.push(t.settings.blind.label);
	if (cfg.asciiTolerant) parts.push(t.result.asciiTolerant);
	return parts.join(' · ');
}

/**
 * Odaktayken klavye kısayollarının devre dışı kaldığı alanlar (tuşlar onlara aittir).
 * Tüm `input` türleri dahil: örn. tekrar oynatıcısının zaman çubuğu (range) ok ve boşluk
 * tuşlarını kendisi kullanır, sonuç ekranının "her tuş yeni test" kuralını tetiklemez.
 */
export const EDITABLE_SELECTOR =
	'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

export type Shortcut = 'restart' | 'finish' | 'focus' | 'next' | 'share' | 'swallow' | null;

export interface KeyLike {
	key: string;
	/** basılı tutulan tuşun otomatik tekrarı */
	repeat?: boolean;
	shiftKey: boolean;
	ctrlKey: boolean;
	altKey: boolean;
	metaKey: boolean;
}

export interface ShortcutState {
	quickRestart: 'tab' | 'esc';
	/** Aktif aşama */
	phase: 'test' | 'result' | 'other';
	/** Gizli yazma alanı odakta mı */
	inputFocused: boolean;
	/** Test başladı mı (ilk tuş basıldı) */
	started: boolean;
	zen: boolean;
	/** Odak "sonraki test" düğmesinde mi */
	onNextButton: boolean;
	/** Odak başka bir yazılabilir alanda / diyalogda mı (kısayollar devre dışı) */
	inEditable: boolean;
	/** Odak bir düğme/bağlantı gibi başka bir denetimde mi (tuşlar ona aittir) */
	onControl: boolean;
	paletteOpen: boolean;
	/** Sonuç ekranı kilidi sürüyor mu (bitişten hemen sonraki tuşlar yutulur) */
	resultLocked?: boolean;
}

const MODIFIER_KEYS = new Set([
	'Shift',
	'Control',
	'Alt',
	'AltGraph',
	'Meta',
	'CapsLock',
	'NumLock',
	'ScrollLock',
	'Fn',
	'OS',
	'ContextMenu',
	'Dead',
	'Unidentified',
	'Process'
]);

/**
 * Klavye kısayolu kararı (saf).
 * - Esc ayarı: Esc her yerde yeni test.
 * - Tab ayarı: yazarken Tab yeni test; test başlamadan Tab doğal olarak "yeniden başlat"
 *   düğmesine gider (Tab+Enter). Sonuç ekranında odak "sonraki test"teyken Tab = sonraki test.
 * - Shift+Enter: zen modunu bitirir.
 * - Odak yokken yazılabilir bir tuş: yazma alanına odaklan.
 */
export function shortcutFor(e: KeyLike, s: ShortcutState): Shortcut {
	if (s.paletteOpen || s.inEditable || s.phase === 'other') return null;
	if (s.phase === 'result') return resultShortcut(e, s);
	if (e.key === 'Escape' && s.quickRestart === 'esc') return 'restart';
	if (e.key === 'Tab' && s.quickRestart === 'tab' && !e.shiftKey && !e.ctrlKey && !e.altKey) {
		if (s.phase === 'test' && s.inputFocused && s.started) return 'restart';
		return null;
	}
	if (e.key === 'Enter' && e.shiftKey && s.zen && s.phase === 'test' && s.started) return 'finish';
	if (
		s.phase === 'test' &&
		!s.inputFocused &&
		!s.onControl &&
		e.key.length === 1 &&
		!e.ctrlKey &&
		!e.metaKey &&
		!e.altKey
	)
		return 'focus';
	return null;
}

/**
 * Sonuç ekranı: bitişten sonraki kısa kilitte tuşlar yutulur (yazmaya devam eden kullanıcı
 * sonucu kaçırmasın). Kilitten sonra S paylaşım stüdyosunu açar; değiştiricisiz diğer her tuş
 * yeni test açar; Tab ve gezinme tuşları ise odakta bir denetim varken ona aittir.
 */
function resultShortcut(e: KeyLike, s: ShortcutState): Shortcut {
	const plain = !e.ctrlKey && !e.altKey && !e.metaKey;
	if (s.resultLocked) return plain && e.key !== 'Tab' ? 'swallow' : null;
	if (!plain || e.repeat || MODIFIER_KEYS.has(e.key)) return null;
	// S: paylaşım stüdyosu (yazma alanı odakta değilken).
	if ((e.key === 's' || e.key === 'S') && !s.inputFocused) return 'share';
	if (e.key === 'Escape' && s.quickRestart === 'esc') return 'restart';
	if (e.key === 'Tab') {
		if (s.quickRestart === 'tab' && !e.shiftKey && (s.onNextButton || !s.onControl))
			return 'restart';
		return null;
	}
	if (s.onControl) {
		// Odaktaki düğme Enter/Space ile çalışır; ok tuşları vb. gezinme içindir.
		if (e.key === 'Enter' || e.key === ' ' || e.key.length > 1) return null;
	}
	if (e.key.length > 1 && e.key !== 'Enter' && e.key !== 'Escape') return null;
	return 'next';
}

/** Sayı animasyonu için yumuşak çıkış. */
export function easeOutCubic(x: number): number {
	const c = Math.min(1, Math.max(0, x));
	return 1 - (1 - c) ** 3;
}

export interface LetterView {
	ch: string;
	s: CharState;
}

/** Bir kelimenin değişmez görünüm kopyası (yalnızca değişen kelime yeniden çizilsin diye). */
export interface WordView {
	letters: LetterView[];
	committed: boolean;
	correct: boolean;
	/** yazılan kod noktası sayısı (imleç konumu) */
	typedLen: number;
}

export function snapshotWord(w: WordState): WordView {
	const target = Array.from(w.target);
	const typed = Array.from(w.typed);
	const letters: LetterView[] = new Array(w.chars.length);
	for (let i = 0; i < w.chars.length; i++) {
		letters[i] = { ch: i < target.length ? target[i] : (typed[i] ?? ''), s: w.chars[i] };
	}
	return { letters, committed: w.committed, correct: w.correct, typedLen: typed.length };
}

/**
 * Görünüm dizisini oturumla eşitler: yalnızca [from, to] aralığındaki kelimeler ve yeni eklenenler
 * yeniden kopyalanır; diğer öğeler aynı referansla kalır. Değişiklik yoksa aynı dizi döner.
 */
export function syncViews(
	views: readonly WordView[],
	words: readonly WordState[],
	from: number,
	to: number
): WordView[] {
	const out = views.slice(0, words.length);
	const lo = Math.max(0, Math.min(from, to));
	const hi = Math.min(words.length - 1, Math.max(from, to));
	for (let i = lo; i <= hi; i++) out[i] = snapshotWord(words[i]);
	for (let i = views.length; i < words.length; i++) out[i] = snapshotWord(words[i]);
	return out;
}

/** uPlot verisi: [saniye, wpm, raw, hata (0 → null, nokta çizilmez)]. */
export function chartData(
	history: readonly SecondSample[]
): [number[], number[], number[], (number | null)[]] {
	return [
		history.map((s) => s.second),
		history.map((s) => s.wpm),
		history.map((s) => s.raw),
		history.map((s) => (s.errors > 0 ? s.errors : null))
	];
}

/** "#rrggbb" / "#rgb" rengini saydamlıklı rgba'ya çevirir; başka biçimler olduğu gibi döner. */
export function withAlpha(color: string, alpha: number): string {
	const c = color.trim();
	let m = /^#([0-9a-f]{6})$/i.exec(c);
	let hex = m?.[1];
	if (!hex) {
		m = /^#([0-9a-f]{3})$/i.exec(c);
		if (m) hex = m[1].replace(/./g, (x) => x + x);
	}
	if (!hex) return c;
	const n = parseInt(hex, 16);
	return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
