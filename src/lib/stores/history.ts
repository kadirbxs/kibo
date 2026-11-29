// Yerel test geçmişi — IndexedDB (idb-keyval). SSR / prerender / IndexedDB'siz ortamda
// tüm fonksiyonlar güvenli no-op'tur (boş liste, null, 0 döner).
import { clear, createStore, setMany, set, values, type UseStore } from 'idb-keyval';
import type { TestConfig, TestResult } from '#lib/engine/types.ts';
import { isTypingLang } from '#lib/data/languages.ts';

let store: UseStore | null | undefined;

function getStore(): UseStore | null {
	if (store !== undefined) return store;
	try {
		store =
			typeof indexedDB === 'undefined'
				? null
				: createStore('tusla', 'results'); /* eski IDB adı korunur: kullanıcı verisi kaybolmasın */
	} catch {
		store = null;
	}
	return store;
}

/** Sonucu kaydeder. Anahtar: timestamp (yoksa Date.now()). Kaydedildiyse true. */
export async function saveResult(r: TestResult): Promise<boolean> {
	const s = getStore();
	if (!s) return false;
	const ts = r.timestamp || Date.now();
	try {
		// Aynı milisaniyede iki sonuç gelirse ezilmesin diye küçük rastgele son ek.
		await set(`${ts}-${Math.floor(Math.random() * 1e6)}`, { ...r, timestamp: ts }, s);
		return true;
	} catch (err) {
		console.warn('[history] kaydedilemedi', err);
		return false;
	}
}

/** Tüm sonuçlar, en yeni önce. `limit` verilirse ilk N. */
export async function listResults(limit?: number): Promise<TestResult[]> {
	const s = getStore();
	if (!s) return [];
	try {
		const all = (await values<TestResult>(s)).filter(
			(r) => r && typeof r === 'object' && typeof r.wpm === 'number'
		);
		all.sort((a, b) => b.timestamp - a.timestamp);
		return limit === undefined ? all : all.slice(0, Math.max(0, limit));
	} catch {
		return [];
	}
}

type PbConfig = Pick<
	TestConfig,
	'mode' | 'language' | 'wordlist' | 'time' | 'words' | 'quoteLength' | 'punctuation' | 'numbers'
> &
	Partial<Pick<TestConfig, 'asciiTolerant' | 'practiceKind'>>;

/**
 * Kişisel rekor kategorisi. Aynı anahtara sahip sonuçlar birbiriyle karşılaştırılabilir.
 * Örn. `time:30|tr|200|p0|n0|a0`. zen, custom ve practice (`practice:weak`) için de üretilir
 * ama PB anlamlı değildir.
 */
export function pbKey(cfg: PbConfig): string {
	const mode2 =
		cfg.mode === 'time'
			? String(cfg.time)
			: cfg.mode === 'words'
				? String(cfg.words)
				: cfg.mode === 'quote'
					? cfg.quoteLength
					: cfg.mode === 'practice'
						? (cfg.practiceKind ?? 'weak')
						: '-';
	const list = cfg.mode === 'time' || cfg.mode === 'words' ? cfg.wordlist : '-';
	return [
		`${cfg.mode}:${mode2}`,
		cfg.language,
		list,
		`p${cfg.punctuation ? 1 : 0}`,
		`n${cfg.numbers ? 1 : 0}`,
		`a${cfg.asciiTolerant ? 1 : 0}`
	].join('|');
}

function matching(all: TestResult[], cfg: PbConfig): TestResult[] {
	const key = pbKey(cfg);
	return all.filter((r) => !r.failed && pbKey(r.config) === key);
}

/** Aynı kategorideki en yüksek WPM'li (başarısız olmayan) sonuç; yoksa null. */
export async function getPersonalBest(cfg: PbConfig): Promise<TestResult | null> {
	const list = matching(await listResults(), cfg);
	let best: TestResult | null = null;
	for (const r of list) if (!best || r.wpm > best.wpm) best = r;
	return best;
}

/** Aynı kategorideki son `lastN` sonucun ortalama WPM'i; hiç sonuç yoksa null. */
export async function averageWpm(cfg: PbConfig, lastN = 10): Promise<number | null> {
	const list = matching(await listResults(), cfg).slice(0, lastN);
	if (list.length === 0) return null;
	return list.reduce((sum, r) => sum + r.wpm, 0) / list.length;
}

/** Tüm yerel geçmişi siler. */
export async function clearHistory(): Promise<void> {
	const s = getStore();
	if (!s) return;
	try {
		await clear(s);
	} catch (err) {
		console.warn('[history] silinemedi', err);
	}
}

/** Geçmişi okunabilir JSON olarak döndürür (dışa aktarma için). */
export async function exportHistory(): Promise<string> {
	const results = await listResults();
	return JSON.stringify(
		{ app: 'kibo', version: 1, exportedAt: new Date().toISOString(), results },
		null,
		2
	);
}

const MODES = new Set(['time', 'words', 'quote', 'zen', 'custom', 'practice']);

function isRecord(v: unknown): v is Record<string, unknown> {
	return typeof v === 'object' && v !== null && !Array.isArray(v);
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Tek bir içe aktarılan sonucun asgari şekil denetimi (saf). */
export function isResultShape(v: unknown): v is TestResult {
	if (!isRecord(v) || !isRecord(v.config) || !isRecord(v.charCounts)) return false;
	const c = v.config;
	return (
		typeof c.mode === 'string' &&
		MODES.has(c.mode) &&
		isTypingLang(c.language) &&
		finite(v.wpm) &&
		finite(v.raw) &&
		finite(v.accuracy) &&
		finite(v.duration) &&
		finite(v.timestamp) &&
		v.timestamp > 0 &&
		Array.isArray(v.history) &&
		Array.isArray(v.keylog) &&
		typeof v.failed === 'boolean'
	);
}

/**
 * Dışa aktarma JSON'unu (ya da yalın sonuç dizisini) çözümler; geçerli sonuçları ve geçersiz
 * sayısını döner (saf). Bozuk JSON → hata fırlatır.
 */
export function parseHistoryImport(json: string): { results: TestResult[]; invalid: number } {
	const data: unknown = JSON.parse(json);
	const list = Array.isArray(data)
		? data
		: isRecord(data) && Array.isArray(data.results)
			? data.results
			: null;
	if (!list) throw new Error('Invalid history file');
	const results: TestResult[] = [];
	let invalid = 0;
	for (const r of list) {
		if (isResultShape(r)) results.push(r);
		else invalid++;
	}
	return { results, invalid };
}

export interface ImportSummary {
	added: number;
	/** aynı timestamp zaten var (ya da dosyada tekrar) */
	duplicates: number;
	invalid: number;
}

/**
 * Geçmişi JSON'dan içe aktarır; aynı timestamp'li sonuçlar atlanır. Bozuk dosya → hata fırlatır.
 * IndexedDB yoksa hiçbir şey eklenmez (added 0).
 */
export async function importHistory(json: string): Promise<ImportSummary> {
	const { results, invalid } = parseHistoryImport(json);
	const s = getStore();
	if (!s) return { added: 0, duplicates: 0, invalid };
	const seen = new Set((await listResults()).map((r) => r.timestamp));
	const fresh: [string, TestResult][] = [];
	let duplicates = 0;
	for (const r of results) {
		if (seen.has(r.timestamp)) {
			duplicates++;
			continue;
		}
		seen.add(r.timestamp);
		fresh.push([`${r.timestamp}-${Math.floor(Math.random() * 1e6)}`, r]);
	}
	if (fresh.length > 0) await setMany(fresh, s);
	return { added: fresh.length, duplicates, invalid };
}
