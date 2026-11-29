// Kelime listesi / alıntı verisi — sunucu, metni yeniden üretmek için yayındaki sitenin
// statik JSON'larını okur (static/words, static/quotes; ~15 MB, fonksiyona gömülmez).
// SAF: fetch enjekte edilir. Örnek başına bellek önbelleği (10 dk).
import type { QuoteData, WordData } from './engine.ts';

export const DEFAULT_WORDLIST_BASE = 'https://kadirbxs.github.io/kibo';
const TTL_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 6000;

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const cache = new Map<string, { at: number; value: Promise<unknown> }>();

export function clearWordlistCache(): void {
	cache.clear();
}

function isWordData(v: unknown, lang: string, list: string): v is WordData {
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

function isQuoteData(v: unknown, lang: string): v is QuoteData {
	const d = v as QuoteData;
	return (
		!!d &&
		d.language === lang &&
		typeof d.version === 'number' &&
		Array.isArray(d.quotes) &&
		d.quotes.length > 0 &&
		d.quotes.every((q) => !!q && typeof q.id === 'number' && typeof q.text === 'string' && typeof q.source === 'string')
	);
}

async function getJson(fetchFn: Fetch, url: string): Promise<unknown> {
	const now = Date.now();
	const hit = cache.get(url);
	if (hit && now - hit.at < TTL_MS) return hit.value;
	const p = (async () => {
		const ctrl = new AbortController();
		const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
		try {
			const res = await fetchFn(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
			if (!res.ok) throw new Error('wordlist_unavailable');
			return await res.json();
		} finally {
			clearTimeout(timer);
		}
	})();
	cache.set(url, { at: now, value: p });
	p.catch(() => {
		if (cache.get(url)?.value === p) cache.delete(url);
	});
	return p;
}

const LANG_RE = /^[a-z]{2,3}$/;
const LIST_RE = /^(200|1k|5k|10k)$/;

export async function fetchWords(base: string, lang: string, list: string, fetchFn: Fetch = fetch): Promise<WordData> {
	if (!LANG_RE.test(lang) || !LIST_RE.test(list)) throw new Error('wordlist_unavailable');
	const data = await getJson(fetchFn, `${base.replace(/\/+$/, '')}/words/${lang}_${list}.json`);
	if (!isWordData(data, lang, list)) throw new Error('wordlist_unavailable');
	return data;
}

export async function fetchQuotes(base: string, lang: string, fetchFn: Fetch = fetch): Promise<QuoteData> {
	if (!LANG_RE.test(lang)) throw new Error('wordlist_unavailable');
	const data = await getJson(fetchFn, `${base.replace(/\/+$/, '')}/quotes/${lang}.json`);
	if (!isQuoteData(data, lang)) throw new Error('wordlist_unavailable');
	return data;
}

/** Yapılandırmanın gerektirdiği veriyi getirir. */
export async function fetchTestData(
	base: string,
	cfg: { mode: string; language: string; wordlist: string },
	fetchFn: Fetch = fetch
): Promise<{ words?: WordData; quotes?: QuoteData }> {
	if (cfg.mode === 'quote') return { quotes: await fetchQuotes(base, cfg.language, fetchFn) };
	return { words: await fetchWords(base, cfg.language, cfg.wordlist, fetchFn) };
}
