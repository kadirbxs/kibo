// Kibo yazma motoru — ortak tipler (sözleşme). Değiştirmeden önce docs/architecture.md'yi güncelleyin.

/**
 * Test (yazma) dili kodu: 'tr', 'en', … Kayıt: #lib/data/languages.ts (TYPING_LANGUAGES).
 * Arayüz dili ayrı bir kavramdır (UiLocale, #lib/i18n/locales.ts).
 */
export type TypingLang = string;
export type Mode = 'time' | 'words' | 'quote' | 'zen' | 'custom' | 'practice';
/** practice modu: weak = zayıf tuş/bigram ağırlıklı kelimeler; missed = kaçırılan kelimeler tekrarı */
export type PracticeKind = 'weak' | 'missed';
/** Klavye düzeni (dersler, ısı haritası, ekran klavyesi). */
export type KeyboardLayout = 'tr-q' | 'tr-f' | 'us';
export type Wordlist = '200' | '1k' | '5k' | '10k';
export type QuoteLength = 'short' | 'medium' | 'long' | 'all';
/** normal; expert: yanlış kelime commit edilirse test başarısız; master: tek yanlış tuş = başarısız */
export type Difficulty = 'normal' | 'expert' | 'master';
/** letter: yanlış harf yazılamaz (girdi reddedilir); word: kelime doğru olmadan boşluk kabul edilmez */
export type StopOnError = 'off' | 'letter' | 'word';
/** off: yanlış önceki kelimeye geri dönülebilir; on: önceki kelimelere dönülemez; max: hiç geri silme yok */
export type Confidence = 'off' | 'on' | 'max';

export interface TestConfig {
	mode: Mode;
	language: TypingLang;
	wordlist: Wordlist;
	/** saniye, mode === 'time' */
	time: number;
	/** kelime sayısı, mode === 'words' */
	words: number;
	quoteLength: QuoteLength;
	punctuation: boolean;
	numbers: boolean;
	difficulty: Difficulty;
	stopOnError: StopOnError;
	confidence: Confidence;
	blind: boolean;
	/** ı→i, ş→s, ğ→g, ü→u, ö→o, ç→c, İ→I kabul edilir */
	asciiTolerant: boolean;
	customText?: string;
	/** mode === 'practice' */
	practiceKind?: PracticeKind;
	/**
	 * practice modunda üretim girdisi (UI hazırlar, sonuçla saklanır): weak için kelime ağırlıkları
	 * yerine doğrudan üretilmiş kelimeler kullanılır; bu alan replay/tekrar için metni taşır.
	 */
	practiceWords?: string[];
	seed: number;
}

export interface WordData {
	language: TypingLang;
	name: Wordlist;
	version: number;
	words: string[];
}

export interface Quote {
	id: number;
	text: string;
	source: string;
}

export interface QuoteData {
	language: TypingLang;
	version: number;
	quotes: Quote[];
}

export type CharState = 'correct' | 'incorrect' | 'extra' | 'missed' | 'pending';

export interface WordState {
	target: string;
	typed: string;
	/** uzunluk = max(target.length, typed.length); commit edilmemiş kelimede yazılmamış harfler 'pending', commit sonrası 'missed' */
	chars: CharState[];
	committed: boolean;
	/** commit edildiyse typed === target (asciiTolerant eşlemesiyle) */
	correct: boolean;
}

export type KeyKind = 'char' | 'space' | 'backspace' | 'wordDelete';

export interface KeyLogEntry {
	/** testin başından itibaren ms */
	t: number;
	k: KeyKind;
	/** 'char' için yazılan karakter */
	c?: string;
	/** 'char'/'space' için doğru muydu */
	ok?: boolean;
	/** yanlış 'char' vuruşunda beklenen karakter (fazla harfte yok) */
	e?: string;
}

export interface SecondSample {
	/** 1'den başlar */
	second: number;
	wpm: number;
	raw: number;
	errors: number;
}

export interface CharCounts {
	correct: number;
	incorrect: number;
	extra: number;
	missed: number;
}

export interface LiveStats {
	wpm: number;
	raw: number;
	accuracy: number;
	elapsed: number;
}

export interface TestResult {
	config: TestConfig;
	wpm: number;
	raw: number;
	/** 0–100 */
	accuracy: number;
	/** 0–100 */
	consistency: number;
	/** saniye */
	duration: number;
	charCounts: CharCounts;
	history: SecondSample[];
	keylog: KeyLogEntry[];
	wordsTyped: number;
	correctWords: number;
	/** expert/master modunda başarısız oldu mu */
	failed: boolean;
	quote?: { id: number; source: string };
	/** testte ulaşılan hedef kelimeler (aktif kelime dahil); analiz ve replay için */
	targets?: string[];
	wordlistVersion: number;
	generatorVersion: number;
	/** Date.now() — UI doldurur */
	timestamp: number;
}
