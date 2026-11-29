// İçerik verisi yükleyici: static/words ve static/quotes JSON'larını base yoluna duyarlı
// biçimde getirir ve bellekte önbelleğe alır.

import { asset } from '$app/paths';
import type { TypingLang, QuoteData, WordData, Wordlist } from '../engine/types';
import { getTypingLanguage, hasWordlist, isTypingLang } from './languages';

const cache = new Map<string, Promise<unknown>>();

function isWordData(v: unknown, lang: TypingLang, list: Wordlist): v is WordData {
	const d = v as WordData;
	return (
		!!d &&
		d.language === lang &&
		d.name === list &&
		typeof d.version === 'number' &&
		Array.isArray(d.words) &&
		d.words.length > 0 &&
		d.words.every((w) => typeof w === 'string')
	);
}

function isQuoteData(v: unknown, lang: TypingLang): v is QuoteData {
	const d = v as QuoteData;
	return (
		!!d &&
		d.language === lang &&
		typeof d.version === 'number' &&
		Array.isArray(d.quotes) &&
		d.quotes.length > 0 &&
		d.quotes.every(
			(q) =>
				!!q &&
				typeof q.id === 'number' &&
				typeof q.text === 'string' &&
				typeof q.source === 'string'
		)
	);
}

async function fetchJson(path: string): Promise<unknown> {
	// asset(): paths.assets ya da paths.base önekini ekler (canlıda /kibo). SvelteKit 3: baştaki / olmadan.
	const url = asset(path as Parameters<typeof asset>[0]);
	let res: Response;
	try {
		res = await fetch(url);
	} catch (e) {
		throw new Error(`Veri yüklenemedi (${url}): ağ hatası — ${(e as Error)?.message ?? e}`);
	}
	if (!res.ok) throw new Error(`Veri yüklenemedi (${url}): HTTP ${res.status}`);
	try {
		return await res.json();
	} catch {
		throw new Error(`Veri yüklenemedi (${url}): geçersiz JSON`);
	}
}

function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
	const hit = cache.get(key);
	if (hit) return hit as Promise<T>;
	const p = load();
	cache.set(key, p);
	// Başarısız yüklemeyi önbellekte tutma; sonraki çağrı yeniden denesin.
	p.catch(() => {
		if (cache.get(key) === p) cache.delete(key);
	});
	return p;
}

/** `static/words/{lang}_{list}.json` dosyasını yükler (dil + boyut kayıtta olmalı). */
export function loadWords(lang: TypingLang, list: Wordlist): Promise<WordData> {
	if (!isTypingLang(lang) || !hasWordlist(lang, list)) {
		return Promise.reject(new Error(`Geçersiz kelime listesi: ${lang}_${list}`));
	}
	const path = `words/${lang}_${list}.json`;
	return cached(path, async () => {
		const data = await fetchJson(path);
		if (!isWordData(data, lang, list)) throw new Error(`Bozuk kelime listesi: ${path}`);
		return data;
	});
}

/** `static/quotes/{lang}.json` dosyasını yükler (dilin alıntısı kayıtta olmalı). */
export function loadQuotes(lang: TypingLang): Promise<QuoteData> {
	if (!getTypingLanguage(lang)?.quotes) return Promise.reject(new Error(`Geçersiz dil: ${lang}`));
	const path = `quotes/${lang}.json`;
	return cached(path, async () => {
		const data = await fetchJson(path);
		if (!isQuoteData(data, lang)) throw new Error(`Bozuk alıntı verisi: ${path}`);
		return data;
	});
}

/** Testler için: bellek önbelleğini temizler. */
export function clearDataCache(): void {
	cache.clear();
}
