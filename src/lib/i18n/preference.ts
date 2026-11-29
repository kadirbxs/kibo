// Arayüz dili tercihi ve ilk ziyaret önerisi. Zorla yönlendirme yok: yalnızca öneri bandı.
// Saf `suggestLocale` + localStorage sarmalayıcıları (try/catch; SSR'de no-op).
import { DEFAULT_LOCALE, UI_LOCALE_KEY, isUiLocale, matchUiLocale, type UiLocale } from './locales';

/** Öneri bandı kapatıldı bayrağı. */
export const LOCALE_BANNER_KEY = 'kibo:locale-banner-dismissed';

export interface SuggestInput {
	/** Sayfanın arayüz dili. */
	current: UiLocale;
	/** navigator.languages */
	preferred: readonly string[];
	/** Açık seçim (kibo:ui-locale); varsa öneri yok. */
	chosen: string | null;
	/** Bant daha önce kapatıldı mı. */
	dismissed: boolean;
	/** Kayıtlı ayarlardaki test dili (eski TR kullanıcıları kökte TR öneri alsın). */
	typingLanguage?: string | null;
}

/**
 * Önerilecek arayüz dili ya da null (saf):
 * 1) tarayıcının tercih ettiği desteklenen dil mevcut sayfadan farklıysa o;
 * 2) kökteyken (varsayılan dil) kayıtlı test dili desteklenen başka bir arayüz diliyse o
 *    (Tuşla döneminde TR kökteydi; o kullanıcılar /tr/'ye yönlendirilmeden haberdar edilir).
 */
export function suggestLocale(i: SuggestInput): UiLocale | null {
	if (i.chosen || i.dismissed) return null;
	const nav = matchUiLocale(i.preferred);
	if (nav && nav !== i.current) return nav;
	const tl = i.typingLanguage;
	if (i.current === DEFAULT_LOCALE && tl && tl !== i.current && isUiLocale(tl)) return tl;
	return null;
}

function read(key: string): string | null {
	try {
		return typeof window === 'undefined' ? null : window.localStorage.getItem(key);
	} catch {
		return null;
	}
}

function write(key: string, value: string): void {
	try {
		if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
	} catch {
		/* gizli pencere / kota: yok say */
	}
}

/** Kullanıcının açıkça seçtiği arayüz dili (yoksa null). */
export function chosenUiLocale(): UiLocale | null {
	const v = read(UI_LOCALE_KEY);
	return isUiLocale(v) ? v : null;
}

/** Açık seçimi kaydeder (dil menüsü, komut paleti, öneri bandı). */
export function rememberUiLocale(code: UiLocale): void {
	write(UI_LOCALE_KEY, code);
}

export function isBannerDismissed(): boolean {
	return read(LOCALE_BANNER_KEY) === '1';
}

export function dismissBanner(): void {
	write(LOCALE_BANNER_KEY, '1');
}
