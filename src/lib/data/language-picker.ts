// Test dili seçici — saf yardımcılar (arama, son kullanılanlar). Bileşen:
// #lib/components/language/LanguagePicker.svelte.
import type { Wordlist } from '../engine/types';
import { TYPING_LANGUAGES, WORDLIST_SIZES, type TypingLanguageInfo } from './languages';

export const RECENT_LANGS_KEY = 'kibo:recent-langs';
export const MAX_RECENT = 5;

export interface LangChoice {
	code: string;
	size: Wordlist;
}

/** Arama için katlama: küçük harf, aksansız (é → e, ı → i, ß → ss), birleşik işaretler atılır. */
export function foldSearch(s: string): string {
	return s
		.normalize('NFKD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/ı/g, 'i')
		.replace(/ß/g, 'ss')
		.replace(/[ł]/g, 'l')
		.replace(/[ø]/g, 'o')
		.replace(/[æ]/g, 'ae')
		.replace(/[đ]/g, 'd')
		.trim();
}

const SIZE_TOKEN = /(?:^|[\s_])(200|1k|5k|10k)$/i;

/** Sorgunun sonundaki boyut belirtecini ayırır: 'turkish 1k' → { text: 'turkish', size: '1k' }. */
export function splitSizeQuery(query: string): { text: string; size: Wordlist | null } {
	const q = query.trim();
	const m = SIZE_TOKEN.exec(q);
	if (!m) return { text: q, size: null };
	return { text: q.slice(0, m.index).trim(), size: m[1].toLowerCase() as Wordlist };
}

/** Dilin sorguya uyum puanı; uymuyorsa -1. Boş sorgu → 0. */
export function languageScore(lang: TypingLanguageInfo, query: string): number {
	const q = foldSearch(query);
	if (!q) return 0;
	const fields: [string, number][] = [
		[lang.code, 6],
		[lang.name, 4],
		[foldSearch(lang.nativeName), 4],
		[lang.nativeName.toLowerCase(), 4]
	];
	let best = -1;
	for (const [field, weight] of fields) {
		if (!field) continue;
		if (field === q) best = Math.max(best, 100 + weight);
		else if (field.startsWith(q)) best = Math.max(best, 50 + weight - field.length * 0.01);
		else if (q.length >= 2 && field.includes(q)) best = Math.max(best, 20 + weight);
		else if (q.length >= 2 && field.split(/[\s-]+/).some((w) => w.startsWith(q))) {
			best = Math.max(best, 30 + weight);
		}
	}
	return best;
}

/**
 * Sorguya göre dilleri süzer ve sıralar. Sorgu sonunda boyut varsa ('german 5k') yalnız o boyutu
 * olan diller döner ve `size` önerilen boyut olarak verilir.
 */
export function searchLanguages(
	query: string,
	langs: readonly TypingLanguageInfo[] = TYPING_LANGUAGES
): { langs: TypingLanguageInfo[]; size: Wordlist | null } {
	const { text, size } = splitSizeQuery(query);
	if (!text) {
		const pool = size ? langs.filter((l) => l.sizes.includes(size)) : [...langs];
		return { langs: pool, size };
	}
	const scored = langs
		.map((l, i) => ({ l, i, s: languageScore(l, text) }))
		.filter((x) => x.s >= 0 && (!size || x.l.sizes.includes(size)))
		.sort((a, b) => b.s - a.s || a.i - b.i);
	return { langs: scored.map((x) => x.l), size };
}

/** Son kullanılanları çözümler (bozuk/kayıtsız girdiler atılır, en fazla MAX_RECENT). Saf. */
export function parseRecent(
	raw: string | null | undefined,
	langs: readonly TypingLanguageInfo[] = TYPING_LANGUAGES
): LangChoice[] {
	if (!raw) return [];
	let data: unknown;
	try {
		data = JSON.parse(raw);
	} catch {
		return [];
	}
	if (!Array.isArray(data)) return [];
	const out: LangChoice[] = [];
	for (const v of data) {
		const c = v as Partial<LangChoice> | null;
		if (!c || typeof c.code !== 'string' || typeof c.size !== 'string') continue;
		const lang = langs.find((l) => l.code === c.code);
		if (!lang || !lang.sizes.includes(c.size as Wordlist)) continue;
		if (out.some((o) => o.code === c.code && o.size === c.size)) continue;
		out.push({ code: c.code, size: c.size as Wordlist });
		if (out.length >= MAX_RECENT) break;
	}
	return out;
}

/** Yeni seçimi başa ekler (tekrarı kaldırır, MAX_RECENT ile sınırlar). Saf. */
export function pushRecent(list: readonly LangChoice[], choice: LangChoice): LangChoice[] {
	return [choice, ...list.filter((c) => !(c.code === choice.code && c.size === choice.size))].slice(
		0,
		MAX_RECENT
	);
}

export function loadRecent(): LangChoice[] {
	try {
		return typeof window === 'undefined'
			? []
			: parseRecent(window.localStorage.getItem(RECENT_LANGS_KEY));
	} catch {
		return [];
	}
}

export function saveRecent(list: readonly LangChoice[]): void {
	try {
		if (typeof window !== 'undefined') {
			window.localStorage.setItem(RECENT_LANGS_KEY, JSON.stringify(list));
		}
	} catch {
		/* gizli pencere / kota: yok say */
	}
}

/** Dilde varsa tercih edilen boyut, yoksa dilin en küçük boyutu. */
export function pickSize(
	lang: TypingLanguageInfo,
	preferred: Wordlist | null | undefined
): Wordlist {
	if (preferred && lang.sizes.includes(preferred)) return preferred;
	return lang.sizes[0] ?? WORDLIST_SIZES[0];
}
