// Kullanıcı ayarları — tek kaynak. localStorage `kibo:settings` içinde saklanır.
// Bozuk / eski / eksik veride alan alan doğrulanır, geçersiz alan varsayılana döner.
import type {
	Confidence,
	Difficulty,
	KeyboardLayout,
	Mode,
	PracticeKind,
	QuoteLength,
	StopOnError,
	TestConfig,
	TypingLang,
	Wordlist
} from '#lib/engine/types.ts';
import {
	TYPING_LANGUAGES,
	WORDLIST_SIZES,
	hasQuotes,
	hasWordlist,
	isTypingLang
} from '#lib/data/languages.ts';
import { resolveLayout } from '#lib/engine/layout.ts';
import { DEFAULT_GOAL, sanitizeGoal, type DailyGoal } from '#lib/stores/goals.ts';

export type FontId = 'jetbrains' | 'roboto' | 'plex' | 'system' | 'lexend';
export type CaretStyle = 'line' | 'block' | 'underline' | 'outline';
/** ghost: PB'nin gerçek temposunu (keylog) izleyen imleç */
export type PaceCaret = 'off' | 'pb' | 'average' | 'custom' | 'ghost';
export type LayoutSetting = 'auto' | KeyboardLayout;
export type SoundPack = 'off' | 'click' | 'soft' | 'typewriter';
export type QuickRestart = 'tab' | 'esc';

export interface Settings {
	// — test (TestConfig'in seed hariç alanları) —
	mode: Mode;
	/** test dili kodu ('tr', 'en', …) — #lib/data/languages.ts */
	language: TypingLang;
	wordlist: Wordlist;
	time: number;
	words: number;
	quoteLength: QuoteLength;
	punctuation: boolean;
	numbers: boolean;
	difficulty: Difficulty;
	stopOnError: StopOnError;
	confidence: Confidence;
	blind: boolean;
	asciiTolerant: boolean;
	customText: string;
	/** mode === 'practice' alt türü */
	practiceKind: PracticeKind;
	// — görünüm / davranış —
	theme: string;
	font: FontId;
	/** rem, 1–3 */
	fontSize: number;
	caretStyle: CaretStyle;
	smoothCaret: boolean;
	liveWpm: boolean;
	liveAcc: boolean;
	showProgress: boolean;
	focusMode: boolean;
	paceCaret: PaceCaret;
	paceWpm: number;
	sound: SoundPack;
	errorSound: boolean;
	quickRestart: QuickRestart;
	showKeyboard: boolean;
	/** klavye düzeni; auto = algılanan (yoksa dile göre varsayılan) */
	layout: LayoutSetting;
	/** günlük hedef; value 0 = kapalı */
	dailyGoal: DailyGoal;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
	mode: 'time',
	language: 'en',
	wordlist: '200',
	time: 30,
	words: 25,
	quoteLength: 'medium',
	punctuation: false,
	numbers: false,
	difficulty: 'normal',
	stopOnError: 'off',
	confidence: 'off',
	blind: false,
	asciiTolerant: false,
	customText: '',
	practiceKind: 'weak',
	theme: 'grafit',
	font: 'jetbrains',
	fontSize: 1.5,
	caretStyle: 'line',
	smoothCaret: true,
	liveWpm: true,
	liveAcc: false,
	showProgress: true,
	focusMode: true,
	paceCaret: 'off',
	paceWpm: 60,
	sound: 'off',
	errorSound: false,
	quickRestart: 'tab',
	showKeyboard: false,
	layout: 'auto',
	dailyGoal: DEFAULT_GOAL
});

/** Varsayılanların derin kopyası (iç içe nesneler paylaşılmasın). */
function defaults(): Settings {
	return { ...DEFAULT_SETTINGS, dailyGoal: { ...DEFAULT_SETTINGS.dailyGoal } };
}

/** Seçenekli alanların izin verilen değerleri (ayarlar sayfası ve komut paleti de kullanır). */
export const SETTING_OPTIONS = {
	mode: ['time', 'words', 'quote', 'zen', 'custom', 'practice'],
	practiceKind: ['weak', 'missed'],
	layout: ['auto', 'tr-q', 'tr-f', 'us'],
	language: TYPING_LANGUAGES.map((l) => l.code),
	/** tüm dillerdeki boyutların birleşimi; dil başına geçerlilik `hasWordlist` ile */
	wordlist: WORDLIST_SIZES.filter((s) => TYPING_LANGUAGES.some((l) => l.sizes.includes(s))),
	quoteLength: ['short', 'medium', 'long', 'all'],
	difficulty: ['normal', 'expert', 'master'],
	stopOnError: ['off', 'letter', 'word'],
	confidence: ['off', 'on', 'max'],
	font: ['jetbrains', 'roboto', 'plex', 'system', 'lexend'],
	caretStyle: ['line', 'block', 'underline', 'outline'],
	paceCaret: ['off', 'pb', 'average', 'custom', 'ghost'],
	sound: ['off', 'click', 'soft', 'typewriter'],
	quickRestart: ['tab', 'esc']
} as const satisfies Partial<Record<keyof Settings, readonly string[]>>;

/** Sayısal alanların sınırları. */
export const SETTING_RANGES = {
	time: { min: 1, max: 3600, step: 1 },
	words: { min: 1, max: 1000, step: 1 },
	fontSize: { min: 1, max: 3, step: 0.125 },
	paceWpm: { min: 10, max: 300, step: 1 }
} as const satisfies Partial<Record<keyof Settings, { min: number; max: number; step: number }>>;

/** Hazır süre / kelime seçenekleri (mod çubuğu). */
export const TIME_PRESETS = [15, 30, 60, 120] as const;
export const WORD_PRESETS = [10, 25, 50, 100] as const;

export const SETTINGS_KEY = 'kibo:settings';
const MAX_CUSTOM_TEXT = 20000;

function isRecord(v: unknown): v is Record<string, unknown> {
	return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Herhangi bir değeri geçerli bir Settings nesnesine dönüştürür (saf, test edilebilir). */
export function sanitizeSettings(input: unknown): Settings {
	const out: Settings = defaults();
	if (!isRecord(input)) return out;
	const rec = out as unknown as Record<string, unknown>;

	for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
		const value = input[key];
		if (value === undefined) continue;
		const def = DEFAULT_SETTINGS[key];

		if (key in SETTING_OPTIONS) {
			const allowed = SETTING_OPTIONS[key as keyof typeof SETTING_OPTIONS] as readonly string[];
			if (typeof value === 'string' && allowed.includes(value)) rec[key] = value;
		} else if (key in SETTING_RANGES) {
			const r = SETTING_RANGES[key as keyof typeof SETTING_RANGES];
			if (typeof value === 'number' && Number.isFinite(value)) {
				rec[key] = Math.min(r.max, Math.max(r.min, value));
			}
		} else if (typeof def === 'boolean') {
			if (typeof value === 'boolean') rec[key] = value;
		} else if (key === 'customText') {
			if (typeof value === 'string') rec[key] = value.slice(0, MAX_CUSTOM_TEXT);
		} else if (key === 'dailyGoal') {
			rec[key] = sanitizeGoal(value);
		} else if (key === 'theme') {
			if (typeof value === 'string' && /^[a-z0-9-]{1,40}$/.test(value)) rec[key] = value;
		}
	}
	// Seçili dilde olmayan liste boyutu → en küçük liste.
	if (!hasWordlist(out.language, out.wordlist)) out.wordlist = '200';
	// Alıntı seti olmayan dilde alıntı modu olmaz → süre modu.
	if (out.mode === 'quote' && !hasQuotes(out.language)) out.mode = 'time';
	return out;
}

/**
 * Kayıtlı ayarların şema sürümü (`v`). Sürümsüz veri Faz 2 öncesidir.
 * v2: eski varsayılan tema 'gece' yeni varsayılan 'grafit'e taşınır (bir kez).
 */
export const SETTINGS_VERSION = 2;

/** Eski sürüm kayıtlarını günceller (saf). Girdi değiştirilmez. */
export function migrateSettings(input: unknown): unknown {
	if (!isRecord(input)) return input;
	const v = typeof input.v === 'number' && Number.isFinite(input.v) ? input.v : 1;
	if (v >= SETTINGS_VERSION) return input;
	const out: Record<string, unknown> = { ...input, v: SETTINGS_VERSION };
	if (v < 2 && out.theme === 'gece') out.theme = DEFAULT_SETTINGS.theme;
	return out;
}

/** localStorage'daki ham metni çözümler (gerekirse taşır); null / bozuk JSON → varsayılanlar. */
export function parseSettings(raw: string | null | undefined): Settings {
	if (!raw) return defaults();
	try {
		return sanitizeSettings(migrateSettings(JSON.parse(raw)));
	} catch {
		return defaults();
	}
}

/** Depoya yazılacak metin: ayarlar + şema sürümü. */
export function serializeSettings(s: Settings): string {
	return JSON.stringify({ ...s, v: SETTINGS_VERSION });
}

function readStorage(): string | null {
	try {
		return typeof window === 'undefined' ? null : window.localStorage.getItem(SETTINGS_KEY);
	} catch {
		return null;
	}
}

function writeStorage(s: Settings): void {
	try {
		if (typeof window !== 'undefined')
			window.localStorage.setItem(SETTINGS_KEY, serializeSettings(s));
	} catch {
		/* gizli pencere / kota dolu: yok say */
	}
}

const initialRaw = readStorage();
/** Bu tarayıcıda kayıtlı ayar var mıydı (ilk ziyaret tespiti; varsayılan test dili için). */
let firstVisit = initialRaw === null;

/** Reaktif ayarlar nesnesi. Alanları doğrudan değiştirin: `settings.mode = 'words'`. */
export const settings: Settings = $state(parseSettings(initialRaw));

if (typeof window !== 'undefined') {
	// Her değişiklikte kaydet. Modül düzeyinde kalıcı bir efekt kökü.
	$effect.root(() => {
		$effect(() => {
			writeStorage($state.snapshot(settings) as Settings);
		});
		// Dil değişince o dilde olmayan liste boyutu seçili kalmasın.
		$effect(() => {
			if (!hasWordlist(settings.language, settings.wordlist)) settings.wordlist = '200';
		});
		// Alıntısı olmayan dile geçilince alıntı modu süre moduna döner.
		$effect(() => {
			if (settings.mode === 'quote' && !hasQuotes(settings.language)) settings.mode = 'time';
		});
	});

	// Başka sekmede değişirse eşitle.
	window.addEventListener('storage', (e) => {
		if (e.key !== SETTINGS_KEY) return;
		Object.assign(settings, parseSettings(e.newValue));
	});
}

/**
 * Kayıtlı ayar yoksa test dili için başlangıç: arayüz dili kayıtlı bir test diliyse o, değilse 'en'.
 * Saf.
 */
export function initialTypingLanguage(uiLocale: string): TypingLang {
	return isTypingLang(uiLocale) ? uiLocale : 'en';
}

/**
 * İlk ziyarette (kayıtlı ayar yokken) test dilini arayüz diline göre seçer. Oturum başına bir kez
 * etkilidir; kök layout istemcide çağırır (SSR'de bir şey yapmaz).
 */
export function applyDefaultTypingLanguage(uiLocale: string): void {
	if (!firstVisit || typeof window === 'undefined') return;
	firstVisit = false;
	settings.language = initialTypingLanguage(uiLocale);
}

/** Tüm ayarları varsayılana döndürür. */
export function resetSettings(): void {
	Object.assign(settings, defaults());
}

/** Ayarlardan motor için TestConfig üretir. customText yalnızca custom modunda taşınır. */
export function testConfigFrom(s: Settings, seed: number): TestConfig {
	const cfg: TestConfig = {
		mode: s.mode,
		language: s.language,
		wordlist: s.wordlist,
		time: s.time,
		words: s.words,
		quoteLength: s.quoteLength,
		punctuation: s.punctuation,
		numbers: s.numbers,
		difficulty: s.difficulty,
		stopOnError: s.stopOnError,
		confidence: s.confidence,
		blind: s.blind,
		asciiTolerant: s.asciiTolerant,
		seed
	};
	if (s.mode === 'custom') cfg.customText = s.customText;
	if (s.mode === 'practice') cfg.practiceKind = s.practiceKind;
	return cfg;
}

/** Etkin klavye düzeni: ayar 'auto' ise algılanan, o da yoksa test diline göre varsayılan. */
export function resolvedLayout(
	s: Pick<Settings, 'layout' | 'language'>,
	detected: KeyboardLayout | null
): KeyboardLayout {
	return resolveLayout(s.layout, detected, s.language);
}
