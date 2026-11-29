// Test (yazma) dilleri kaydı — saf TS, fetch yok. Arayüz dilinden (UiLocale, #lib/i18n/locales.ts)
// bağımsızdır. Sonuç/ayar verisinde `config.language` kısa dil KODU ('tr', 'en', …) ve
// `config.wordlist` boyut olarak kalır; görünen kimlik `typingLanguageId(code, size)` ile türetilir.
//
// Kaynak: `static/words/manifest.json` (scripts/wordlists/build.py üretir). Manifest derleme
// zamanında JSON olarak içe aktarılır → kayıt eşzamanlı ve SSR-güvenli kalır. Manifestte olmayan
// ek bilgiler (alıntı, klavye düzeni) aşağıdaki EXTRAS'tan gelir.
import manifest from '../../../static/words/manifest.json';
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
	/** Mevcut kelime listesi boyutları (küçükten büyüğe). */
	sizes: Wordlist[];
	/** static/quotes/{code}.json var mı. */
	quotes: boolean;
	/** Desteklenen klavye düzenleri (ekran klavyesi / dersler). Yoksa düzen özelliği yok. */
	layouts?: KeyboardLayout[];
	/** Kelime listesi deseni (manifestten; doğrulayıcı ve testler kullanır). */
	pattern: string;
}

/** Tüm kelime listesi boyutları (küçükten büyüğe). */
export const WORDLIST_SIZES: readonly Wordlist[] = ['200', '1k', '5k', '10k'];

interface ManifestLanguage {
	code: string;
	name: string;
	nativeName: string;
	dir: string;
	caseLocale: string;
	sizes: string[];
	pattern: string;
}

/** Manifestte olmayan, elle tutulan dil özellikleri. */
const EXTRAS: Record<string, Pick<TypingLanguageInfo, 'quotes' | 'layouts'>> = {
	en: { quotes: true, layouts: ['us'] },
	tr: { quotes: true, layouts: ['tr-q', 'tr-f'] }
};

function fromManifest(m: ManifestLanguage): TypingLanguageInfo {
	const extra = EXTRAS[m.code];
	return {
		code: m.code,
		name: m.name,
		nativeName: m.nativeName,
		dir: m.dir === 'rtl' ? 'rtl' : 'ltr',
		caseLocale: m.caseLocale,
		sizes: WORDLIST_SIZES.filter((s) => m.sizes.includes(s)),
		quotes: extra?.quotes ?? false,
		...(extra?.layouts ? { layouts: extra.layouts } : {}),
		pattern: m.pattern
	};
}

/** Kayıtlı test dilleri: en, tr önce; sonra İngilizce ada göre. */
export const TYPING_LANGUAGES: readonly TypingLanguageInfo[] = (
	manifest.languages as ManifestLanguage[]
)
	.map(fromManifest)
	.filter((l) => l.sizes.length > 0)
	.sort((a, b) => {
		const pin = (c: string) => (c === 'en' ? 0 : c === 'tr' ? 1 : 2);
		return pin(a.code) - pin(b.code) || a.name.localeCompare(b.name, 'en');
	});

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

/** Dilin alıntı seti var mı (yoksa alıntı modu gizlenir). */
export function hasQuotes(code: TypingLang): boolean {
	return !!BY_CODE.get(code)?.quotes;
}

/** Dilin yazı yönü; bilinmeyen kodda 'ltr'. */
export function typingDir(code: TypingLang | undefined): 'ltr' | 'rtl' {
	return (code && BY_CODE.get(code)?.dir) || 'ltr';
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
 * Arayüz alt çizgiyi boşlukla gösterir ('turkish 1k') — bkz. `typingLanguageLabel`.
 */
export function typingLanguageId(code: TypingLang, size: Wordlist): string {
	const base = BY_CODE.get(code)?.name ?? code;
	return size === '200' ? base : `${base}_${size}`;
}

/** Görünen kimlik: 'turkish 1k'. */
export function typingLanguageLabel(code: TypingLang, size: Wordlist): string {
	return typingLanguageId(code, size).replace(/_/g, ' ');
}

/** Kimliği çözer: 'turkish_1k' / 'turkish 1k' → { code: 'tr', size: '1k' }; bilinmiyorsa null. */
export function parseTypingLanguageId(id: string): { code: TypingLang; size: Wordlist } | null {
	const m = /^(.+?)(?:[_ ](200|1k|5k|10k))?$/.exec(id.trim().toLowerCase());
	if (!m) return null;
	const lang = TYPING_LANGUAGES.find((l) => l.name === m[1]);
	const size = (m[2] ?? '200') as Wordlist;
	return lang && lang.sizes.includes(size) ? { code: lang.code, size } : null;
}

/**
 * Dilin klavye düzeni tanımı var mı (ekran klavyesi, ısı haritası, düzen önerisi).
 * Olmayan dillerde bu özellikler gizlenir.
 */
export function hasKeyboardLayouts(code: TypingLang): boolean {
	return !!BY_CODE.get(code)?.layouts?.length;
}

/**
 * Kelime görünümünün yazı yönü: dil tabanlı modlarda dilin yönü; özel metin ve zen'de içerikten
 * ('auto' — ilk güçlü karakter), böylece Arapça özel metin de sağdan sola dizilir.
 */
export function wordsDir(cfg: { mode: string; language: TypingLang }): 'ltr' | 'rtl' | 'auto' {
	return cfg.mode === 'custom' || cfg.mode === 'zen' ? 'auto' : typingDir(cfg.language);
}
