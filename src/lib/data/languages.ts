// Test (yazma) dilleri kaydı — saf TS, fetch yok. Arayüz dilinden (UiLocale, #lib/i18n/locales.ts)
// bağımsızdır. Sonuç/ayar verisinde `config.language` kısa dil KODU ('tr', 'en', …) ve
// `config.wordlist` boyut olarak kalır; görünen kimlik `typingLanguageId(code, size)` ile türetilir.
// Yeni dil eklemek = TYPING_LANGUAGES'e bir satır (Faz C bunu üreteçle yapar).
import type { KeyboardLayout, TypingLang, Wordlist } from '../engine/types';

export type { TypingLang };

export interface TypingLanguageInfo {
	/** Kısa kod; sonuçlarda `config.language`, dosya adlarında `words/{code}_{size}.json`. */
	code: TypingLang;
	/** İngilizce, küçük harf, monkeytype tarzı kimlik tabanı: 'turkish'. */
	name: string;
	/** Kendi dilindeki adı: 'Türkçe'. */
	nativeName: string;
	dir: 'ltr' | 'rtl';
	/** toLocaleLowerCase / toLocaleUpperCase için yerel. */
	caseLocale: string;
	/** Mevcut kelime listesi boyutları. */
	sizes: Wordlist[];
	/** static/quotes/{code}.json var mı. */
	quotes: boolean;
	/** Desteklenen klavye düzenleri (ekran klavyesi / dersler). Yoksa düzen özelliği yok. */
	layouts?: KeyboardLayout[];
}

/** Tüm kelime listesi boyutları (küçükten büyüğe). */
export const WORDLIST_SIZES: readonly Wordlist[] = ['200', '1k', '5k', '10k'];

export const TYPING_LANGUAGES: readonly TypingLanguageInfo[] = [
	{
		code: 'en',
		name: 'english',
		nativeName: 'English',
		dir: 'ltr',
		caseLocale: 'en',
		sizes: ['200', '1k'],
		quotes: true,
		layouts: ['us']
	},
	{
		code: 'tr',
		name: 'turkish',
		nativeName: 'Türkçe',
		dir: 'ltr',
		caseLocale: 'tr',
		sizes: ['200', '1k'],
		quotes: true,
		layouts: ['tr-q', 'tr-f']
	}
];

const BY_CODE = new Map(TYPING_LANGUAGES.map((l) => [l.code, l]));

export function isTypingLang(code: unknown): code is TypingLang {
	return typeof code === 'string' && BY_CODE.has(code);
}

export function getTypingLanguage(code: TypingLang): TypingLanguageInfo | undefined {
	return BY_CODE.get(code);
}

/** Dilin bu boyutta kelime listesi var mı. */
export function hasWordlist(code: TypingLang, size: string): size is Wordlist {
	return !!BY_CODE.get(code)?.sizes.includes(size as Wordlist);
}

/** Büyük/küçük harf dönüşümü için yerel; bilinmeyen kodda kodun kendisi (yoksa 'en'). */
export function caseLocale(code: TypingLang | undefined): string {
	if (!code) return 'en';
	return BY_CODE.get(code)?.caseLocale ?? code;
}

/** Arayüzde gösterilen ad (yerel ad); bilinmeyen kodda kodun kendisi. */
export function typingLanguageName(code: TypingLang): string {
	return BY_CODE.get(code)?.nativeName ?? code;
}

/**
 * Monkeytype tarzı kimlik: ('tr', '200') → 'turkish', ('tr', '1k') → 'turkish_1k'.
 * Arayüz alt çizgiyi boşlukla gösterir ('turkish 1k').
 */
export function typingLanguageId(code: TypingLang, size: Wordlist): string {
	const base = BY_CODE.get(code)?.name ?? code;
	return size === '200' ? base : `${base}_${size}`;
}

/**
 * Dilin klavye düzeni tanımı var mı (ekran klavyesi, ısı haritası, düzen önerisi).
 * Olmayan dillerde bu özellikler gizlenir.
 */
export function hasKeyboardLayouts(code: TypingLang): boolean {
	return !!BY_CODE.get(code)?.layouts?.length;
}
