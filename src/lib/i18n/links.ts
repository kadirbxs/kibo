// Base yoluna duyarlı yerelleştirilmiş linkler (yalnızca Svelte bileşenlerinde / SvelteKit içinde).
import { resolve } from '$app/paths';
import {
	DEFAULT_LOCALE,
	langFromParam,
	localeFromPath,
	localizedHref,
	type UiLocale
} from './index';

const resolvePath = resolve as unknown as (pathname: string) => string;

/** '/settings/' + 'tr' → '<base>/tr/settings/'; varsayılan dil (en) öneksiz. */
export function href(path: string, lang: UiLocale): string {
	return resolvePath(localizedHref(path, lang).slice(1));
}

/**
 * Sayfanın arayüz dili: rota parametresi varsa ondan; yoksa (hata / 404 sayfası) yoldan.
 * Base yolu SSR'de göreli olduğundan bilinmez → ilk ya da (base varsa) ikinci bölüm denenir.
 */
export function pageLocale(params: Record<string, string | undefined>, pathname: string): UiLocale {
	if (params.lang) return langFromParam(params.lang);
	const direct = localeFromPath(pathname);
	if (direct !== DEFAULT_LOCALE) return direct;
	const rest = pathname.replace(/^\/[^/]*/, '');
	return rest ? localeFromPath(rest) : direct;
}
