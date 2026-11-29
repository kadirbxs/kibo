// Klavye düzenleri: fiziksel tuş (KeyboardEvent.code) → karakter, parmak eşlemesi, algılama.
import type { KeyboardLayout, TypingLang } from './types';
import { getTypingLanguage } from '../data/languages';

export type Finger =
	| 'l-pinky'
	| 'l-ring'
	| 'l-middle'
	| 'l-index'
	| 'r-index'
	| 'r-middle'
	| 'r-ring'
	| 'r-pinky'
	| 'thumb';

export interface KeyChars {
	normal: string;
	shift: string;
}

export interface LayoutDef {
	id: KeyboardLayout;
	/** satırlar üstten alta: rakam, üst (Q), orta (A), alt (Z), boşluk */
	rows: readonly (readonly string[])[];
	/** code → karakterler (yalnızca karakter üreten tuşlar) */
	keys: Readonly<Record<string, KeyChars>>;
}

export const KEYBOARD_LAYOUTS: readonly KeyboardLayout[] = ['tr-q', 'tr-f', 'us'];

const DIGIT_ROW = [
	'Backquote',
	'Digit1',
	'Digit2',
	'Digit3',
	'Digit4',
	'Digit5',
	'Digit6',
	'Digit7',
	'Digit8',
	'Digit9',
	'Digit0',
	'Minus',
	'Equal'
];
const TOP_ROW = [
	'KeyQ',
	'KeyW',
	'KeyE',
	'KeyR',
	'KeyT',
	'KeyY',
	'KeyU',
	'KeyI',
	'KeyO',
	'KeyP',
	'BracketLeft',
	'BracketRight'
];
const HOME_ROW = [
	'KeyA',
	'KeyS',
	'KeyD',
	'KeyF',
	'KeyG',
	'KeyH',
	'KeyJ',
	'KeyK',
	'KeyL',
	'Semicolon',
	'Quote',
	'Backslash'
];
const BOTTOM_ROW = [
	'IntlBackslash',
	'KeyZ',
	'KeyX',
	'KeyC',
	'KeyV',
	'KeyB',
	'KeyN',
	'KeyM',
	'Comma',
	'Period',
	'Slash'
];

/** Ana sıra (parmakların durduğu) fiziksel tuşlar — tüm düzenlerde aynı. */
export const HOME_KEYS: readonly string[] = [
	'KeyA',
	'KeyS',
	'KeyD',
	'KeyF',
	'KeyJ',
	'KeyK',
	'KeyL',
	'Semicolon'
];

const FINGER_GROUPS: Record<Finger, string[]> = {
	'l-pinky': ['Backquote', 'Digit1', 'KeyQ', 'KeyA', 'KeyZ', 'IntlBackslash'],
	'l-ring': ['Digit2', 'KeyW', 'KeyS', 'KeyX'],
	'l-middle': ['Digit3', 'KeyE', 'KeyD', 'KeyC'],
	'l-index': ['Digit4', 'Digit5', 'KeyR', 'KeyT', 'KeyF', 'KeyG', 'KeyV', 'KeyB'],
	'r-index': ['Digit6', 'Digit7', 'KeyY', 'KeyU', 'KeyH', 'KeyJ', 'KeyN', 'KeyM'],
	'r-middle': ['Digit8', 'KeyI', 'KeyK', 'Comma'],
	'r-ring': ['Digit9', 'KeyO', 'KeyL', 'Period'],
	'r-pinky': [
		'Digit0',
		'Minus',
		'Equal',
		'KeyP',
		'BracketLeft',
		'BracketRight',
		'Semicolon',
		'Quote',
		'Backslash',
		'Slash'
	],
	thumb: ['Space']
};

/** code → parmak */
export const FINGERS: Readonly<Record<string, Finger>> = Object.fromEntries(
	(Object.entries(FINGER_GROUPS) as [Finger, string[]][]).flatMap(([f, codes]) =>
		codes.map((c) => [c, f])
	)
);

/** Kısa yazım: her satır için "normal shift" çiftleri boşlukla ayrılmış dizi. */
function build(
	id: KeyboardLayout,
	rows: Record<'digit' | 'top' | 'home' | 'bottom', string[]>,
	upperLocale: 'tr' | 'en'
): LayoutDef {
	const keys: Record<string, KeyChars> = {};
	const put = (codes: string[], spec: string[]) => {
		codes.forEach((code, i) => {
			const s = spec[i];
			if (!s) return;
			const cps = Array.from(s);
			const normal = cps[0];
			const shift = cps[1] ?? normal.toLocaleUpperCase(upperLocale);
			keys[code] = { normal, shift };
		});
	};
	put(DIGIT_ROW, rows.digit);
	put(TOP_ROW, rows.top);
	put(HOME_ROW, rows.home);
	put(BOTTOM_ROW, rows.bottom);
	keys.Space = { normal: ' ', shift: ' ' };
	const has = (codes: string[]) => codes.filter((c) => c in keys);
	return {
		id,
		rows: [has(DIGIT_ROW), has(TOP_ROW), has(HOME_ROW), has(BOTTOM_ROW), ['Space']],
		keys
	};
}

// Harflerde ikinci karakter verilmezse Shift = yerel büyük harf (TR: i → İ, ı → I).
export const LAYOUTS: Readonly<Record<KeyboardLayout, LayoutDef>> = {
	'tr-q': build(
		'tr-q',
		{
			digit: ['"é', '1!', "2'", '3^', '4+', '5%', '6&', '7/', '8(', '9)', '0=', '*?', '-_'],
			top: ['q', 'w', 'e', 'r', 't', 'y', 'u', 'ı', 'o', 'p', 'ğ', 'ü'],
			home: ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ş', 'i', ',;'],
			bottom: ['<>', 'z', 'x', 'c', 'v', 'b', 'n', 'm', 'ö', 'ç', '.:']
		},
		'tr'
	),
	'tr-f': build(
		'tr-f',
		{
			digit: ['+*', '1!', '2"', '3^', '4$', '5%', '6&', "7'", '8(', '9)', '0=', '/?', '-_'],
			top: ['f', 'g', 'ğ', 'ı', 'o', 'd', 'r', 'n', 'h', 'p', 'q', 'w'],
			home: ['u', 'i', 'e', 'a', 'ü', 't', 'k', 'm', 'l', 'y', 'ş', 'x'],
			bottom: ['<>', 'j', 'ö', 'v', 'c', 'ç', 'z', 's', 'b', '.:', ',;']
		},
		'tr'
	),
	us: build(
		'us',
		{
			digit: ['`~', '1!', '2@', '3#', '4$', '5%', '6^', '7&', '8*', '9(', '0)', '-_', '=+'],
			top: ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[{', ']}'],
			home: ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';:', '\'"', '\\|'],
			bottom: ['', 'z', 'x', 'c', 'v', 'b', 'n', 'm', ',<', '.>', '/?']
		},
		'en'
	)
};

/** Düzenin bir karakteri ürettiği tuş. Bulunamazsa null. */
export function charToKey(
	layout: KeyboardLayout,
	ch: string
): { code: string; shift: boolean } | null {
	const keys = LAYOUTS[layout].keys;
	for (const [code, k] of Object.entries(keys)) if (k.normal === ch) return { code, shift: false };
	for (const [code, k] of Object.entries(keys)) if (k.shift === ch) return { code, shift: true };
	return null;
}

/** Karakterin parmağı (bulunamazsa null). */
export function fingerFor(layout: KeyboardLayout, ch: string): Finger | null {
	const k = charToKey(layout, ch);
	return k ? (FINGERS[k.code] ?? null) : null;
}

export interface KeySample {
	code: string;
	key: string;
}

export const DETECT_MIN_SAMPLES = 15;
export const DETECT_MIN_AGREEMENT = 0.8;

const LETTER = /^\p{L}$/u;

/**
 * keydown örneklerinden düzeni tahmin eder. Yalnızca tek harf üreten örnekler sayılır;
 * en az 15 harf örneği ve en iyi düzende > %80 uyum gerekir. Eşitlik (ayırt edici örnek yok)
 * veya yetersiz veri → null.
 */
export function detectLayout(samples: readonly KeySample[]): KeyboardLayout | null {
	const letters = samples.filter((s) => LETTER.test(s.key) && s.code !== '');
	if (letters.length < DETECT_MIN_SAMPLES) return null;
	const scores = KEYBOARD_LAYOUTS.map((id) => {
		const keys = LAYOUTS[id].keys;
		let ok = 0;
		for (const s of letters) {
			const k = keys[s.code];
			if (k && (k.normal === s.key || k.shift === s.key)) ok++;
		}
		return { id, ok };
	}).sort((a, b) => b.ok - a.ok);
	const [best, second] = scores;
	if (best.ok / letters.length <= DETECT_MIN_AGREEMENT) return null;
	if (second && second.ok === best.ok) return null;
	return best.id;
}

/**
 * Test dilinin varsayılan düzeni: kayıttaki ilk düzen (tr → tr-q, en → us);
 * düzen tanımı olmayan dillerde 'us'.
 */
export function defaultLayoutFor(lang: TypingLang): KeyboardLayout {
	return getTypingLanguage(lang)?.layouts?.[0] ?? 'us';
}

/** Ayar ('auto' dahil) ve algılanan düzenden etkin düzen. auto + algı yok → dile göre varsayılan. */
export function resolveLayout(
	setting: KeyboardLayout | 'auto',
	detected: KeyboardLayout | null,
	lang: TypingLang = 'tr'
): KeyboardLayout {
	if (setting !== 'auto') return setting;
	return detected ?? defaultLayoutFor(lang);
}
