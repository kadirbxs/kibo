// Arayüz dilleri (UI locale) listesi — tek kaynak. Test (yazma) dillerinden ayrıdır
// (#lib/data/languages.ts). Yalnızca sözlüğü (dicts/<code>.ts) olan diller listelenir.
// Yeni dil = dicts/xx.ts + aşağıya bir satır; rotalar, hreflang, menü ve prerender listeden türer.
// Bayrak yok: dil ≠ ülke.

export interface UiLocaleInfo {
	/** BCP 47 kodu; URL öneki (`/tr/`) ve <html lang>. */
	code: string;
	/** İngilizce adı. */
	name: string;
	/** Kendi dilindeki adı (menüde gösterilir). */
	nativeName: string;
	dir: 'ltr' | 'rtl';
	/** og:locale değeri. */
	ogLocale: string;
}

export const UI_LOCALES = [
	{ code: 'en', name: 'English', nativeName: 'English', dir: 'ltr', ogLocale: 'en_US' },
	{ code: 'tr', name: 'Turkish', nativeName: 'Türkçe', dir: 'ltr', ogLocale: 'tr_TR' }
] as const satisfies readonly UiLocaleInfo[];

export type UiLocale = (typeof UI_LOCALES)[number]['code'];

/** Kökte (`/`) sunulan, öneksiz dil; x-default. */
export const DEFAULT_LOCALE = 'en' satisfies UiLocale;

/** URL öneki alan diller (`[[lang=lang]]` parametresinin değerleri). */
export type PrefixedLocale = Exclude<UiLocale, typeof DEFAULT_LOCALE>;

export const UI_LOCALE_CODES: readonly UiLocale[] = UI_LOCALES.map((l) => l.code);

export const PREFIXED_LOCALES: readonly PrefixedLocale[] = UI_LOCALE_CODES.filter(
	(c): c is PrefixedLocale => c !== DEFAULT_LOCALE
);

/** Açık arayüz dili seçimi (localStorage). */
export const UI_LOCALE_KEY = 'kibo:ui-locale';

export function isUiLocale(v: unknown): v is UiLocale {
	return typeof v === 'string' && (UI_LOCALE_CODES as readonly string[]).includes(v);
}

export function getUiLocale(code: UiLocale): UiLocaleInfo {
	return UI_LOCALES.find((l) => l.code === code) ?? UI_LOCALES[0];
}

export function localeDir(code: UiLocale): 'ltr' | 'rtl' {
	return getUiLocale(code).dir;
}

/**
 * Tarayıcı dil tercihlerinden (navigator.languages sırasıyla) ilk desteklenen arayüz dili.
 * 'tr-TR' → 'tr'; tam eşleşme önceliklidir. Hiçbiri yoksa null.
 */
export function matchUiLocale(preferred: readonly string[] | undefined | null): UiLocale | null {
	for (const raw of preferred ?? []) {
		if (typeof raw !== 'string' || !raw) continue;
		const tag = raw.toLowerCase();
		const exact = UI_LOCALE_CODES.find((c) => c.toLowerCase() === tag);
		if (exact) return exact;
		const primary = tag.split('-')[0];
		const loose = UI_LOCALE_CODES.find((c) => c.toLowerCase().split('-')[0] === primary);
		if (loose) return loose;
	}
	return null;
}
