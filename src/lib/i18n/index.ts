// i18n — tipli sözlükler ve URL yardımcıları. Saf modül (SvelteKit'e bağımlı değil).
// URL düzeni: Türkçe varsayılan `/…`, İngilizce `/en/…`.
import type { Language } from '#lib/engine/types.ts';
import { en } from './en';
import { tr, type Dict } from './tr';

export type { Dict };
export const LOCALES: readonly Language[] = ['tr', 'en'];
export const DEFAULT_LOCALE: Language = 'tr';

const dicts: Record<Language, Dict> = { tr, en };

export function getT(lang: Language): Dict {
	return dicts[lang] ?? tr;
}

/** `{ad}` yer tutucularını doldurur: fmt('{n} sn', { n: 30 }) → '30 sn'. */
export function fmt(str: string, vars: Record<string, string | number>): string {
	return str.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

function stripBase(pathname: string, base: string): string {
	if (base && (pathname === base || pathname.startsWith(base + '/'))) {
		return pathname.slice(base.length) || '/';
	}
	return pathname;
}

/** Yoldan arayüz dilini çıkarır. `base` verilirse önce o kırpılır. */
export function localeFromPath(pathname: string, base = ''): Language {
	const p = stripBase(pathname, base);
	return /^\/en(\/|$)/.test(p) ? 'en' : 'tr';
}

/** Yoldan dil önekini kaldırır: '/en/settings/' → '/settings/'. */
export function stripLocale(pathname: string, base = ''): string {
	const p = stripBase(pathname, base);
	const out = p.replace(/^\/en(?=\/|$)/, '');
	return out === '' ? '/' : out;
}

/**
 * Dil öneki olmayan uygulama yolunu (örn. '/settings/') verilen dile çevirir.
 * Sonuç base içermez; bileşenlerde `resolve()` (#lib/i18n/links) ile kullanın.
 * Her zaman sondaki eğik çizgiyle döner (trailingSlash = 'always').
 */
export function localizedHref(path: string, lang: Language): string {
	let p = stripLocale(path.startsWith('/') ? path : '/' + path);
	const hashIdx = p.search(/[?#]/);
	const tail = hashIdx >= 0 ? p.slice(hashIdx) : '';
	p = hashIdx >= 0 ? p.slice(0, hashIdx) : p;
	if (!p.endsWith('/')) p += '/';
	return (lang === 'en' ? (p === '/' ? '/en/' : '/en' + p) : p) + tail;
}

/** Rota parametresinden (`[[lang=lang]]`) dili çıkarır. */
export function langFromParam(param: string | undefined): Language {
	return param === 'en' ? 'en' : 'tr';
}
