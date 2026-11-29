// i18n — tipli sözlükler ve URL yardımcıları. Saf modül (SvelteKit'e bağımlı değil).
// URL düzeni: varsayılan dil (en) kökte `/…`, diğerleri önekli `/tr/…` (liste: ./locales.ts).
// Sözlükler tembel yüklenir: `loadLocale(code)` (rota layout'u `load` içinde bekler), ardından
// `getT(code)` eşzamanlı döner. İngilizce her zaman pakette ve yedek sözlüktür.
import { en, type Dict } from './dicts/en';
import {
	DEFAULT_LOCALE,
	PREFIXED_LOCALES,
	UI_LOCALE_CODES,
	isUiLocale,
	type PrefixedLocale,
	type UiLocale
} from './locales';

export type { Dict };
export * from './locales';

/** Kullanılabilir sözlüklerin kodları (geriye dönük ad). */
export const LOCALES: readonly UiLocale[] = UI_LOCALE_CODES;

// en dışındaki sözlükler ayrı parçalar halinde (chunk) gelir.
const loaders = import.meta.glob<Record<string, unknown>>(['./dicts/*.ts', '!./dicts/en.ts']);

const dicts = new Map<string, Dict>([['en', en]]);
const pending = new Map<string, Promise<Dict>>();

function loaderFor(code: string): (() => Promise<Record<string, unknown>>) | undefined {
	return loaders[`./dicts/${code}.ts`];
}

/** Sözlüğü yükler ve önbelleğe alır. Bilinmeyen / sözlüksüz kodda İngilizce döner. */
export function loadLocale(code: string): Promise<Dict> {
	const hit = dicts.get(code);
	if (hit) return Promise.resolve(hit);
	const load = isUiLocale(code) ? loaderFor(code) : undefined;
	if (!load) return Promise.resolve(en);
	let p = pending.get(code);
	if (!p) {
		p = load().then(
			(mod) => {
				const d = (mod[code] ?? mod.default) as Dict | undefined;
				if (!d) throw new Error(`i18n: ${code} sözlüğü dışa aktarılmamış`);
				dicts.set(code, d);
				pending.delete(code);
				return d;
			},
			(e) => {
				pending.delete(code);
				throw e;
			}
		);
		pending.set(code, p);
	}
	return p;
}

/** Yüklenmiş mi (getT yedeğe düşmeden döner mi). */
export function isLocaleLoaded(code: string): boolean {
	return dicts.has(code);
}

/** Eşzamanlı sözlük: önce `loadLocale` ile yüklenmiş olmalı; değilse İngilizce. */
export function getT(lang: string): Dict {
	return dicts.get(lang) ?? en;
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

/** Base'siz yolu dil önekine ve kalanına ayırır: '/tr/settings/' → ['tr', '/settings/']. */
function splitLocale(p: string): [UiLocale | null, string] {
	const seg = p.split(/[/?#]/)[1] ?? '';
	const hit = PREFIXED_LOCALES.find((c) => c === seg);
	if (!hit) return [null, p];
	const rest = p.slice(hit.length + 1);
	return [hit, rest === '' ? '/' : rest.startsWith('/') ? rest : '/' + rest];
}

/** Yoldan arayüz dilini çıkarır. `base` verilirse önce o kırpılır. Önek yoksa varsayılan dil. */
export function localeFromPath(pathname: string, base = ''): UiLocale {
	return splitLocale(stripBase(pathname, base))[0] ?? DEFAULT_LOCALE;
}

/** Yoldan base'i ve dil önekini kaldırır: '/tr/settings/' → '/settings/'. */
export function stripLocale(pathname: string, base = ''): string {
	return splitLocale(stripBase(pathname, base))[1];
}

/**
 * Dil öneki olmayan (ya da başka dilde) uygulama yolunu verilen dile çevirir.
 * Sonuç base içermez; bileşenlerde `href()` (#lib/i18n/links) kullanın.
 * Her zaman sondaki eğik çizgiyle döner (trailingSlash = 'always').
 */
export function localizedHref(path: string, lang: UiLocale): string {
	let p = stripLocale(path.startsWith('/') ? path : '/' + path);
	const cut = p.search(/[?#]/);
	const tail = cut >= 0 ? p.slice(cut) : '';
	p = cut >= 0 ? p.slice(0, cut) : p;
	if (!p.endsWith('/')) p += '/';
	return (lang === DEFAULT_LOCALE ? p : `/${lang}${p}`) + tail;
}

/** Rota parametresinden (`[[lang=lang]]`) dili çıkarır; yoksa varsayılan dil. */
export function langFromParam(param: string | undefined): UiLocale {
	return isUiLocale(param) && param !== DEFAULT_LOCALE ? param : DEFAULT_LOCALE;
}

/** Prerender girdileri: varsayılan dil (parametresiz) + her önekli dil. */
export function localeEntries(): { lang?: PrefixedLocale }[] {
	return [{}, ...PREFIXED_LOCALES.map((lang) => ({ lang }))];
}
