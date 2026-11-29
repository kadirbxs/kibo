// Dil başına birikmiş tuş / bigram istatistiği — IndexedDB (ayrı veritabanı `tusla-keystats` — eski ad, veri kaybı olmasın diye korunur).
// Her kaydedilen sonuçta sönümlü olarak güncellenir; geçmiş baştan taranmaz.
// SSR / IndexedDB'siz ortamda güvenli no-op (null döner).
import { clear, createStore, get, set, type UseStore } from 'idb-keyval';
import { bigramStats, keyStats, mergeAggregate, type KeyAggregate } from '#lib/engine/analysis.ts';
import type { TypingLang, TestResult } from '#lib/engine/types.ts';

let store: UseStore | null | undefined;

function getStore(): UseStore | null {
	if (store !== undefined) return store;
	try {
		store = typeof indexedDB === 'undefined' ? null : createStore('tusla-keystats', 'agg');
	} catch {
		store = null;
	}
	return store;
}

/** Sonuç analiz edilebilir mi (zen hedefsizdir; targets'sız eski sonuçlar atlanır). */
export function analyzable(r: TestResult): boolean {
	return r.config.mode !== 'zen' && Array.isArray(r.targets) && r.targets.length > 0;
}

/** Sonucun bu testlik istatistiği (saf). */
export function resultStats(r: TestResult) {
	const opts = { lang: r.config.language, stopOnError: r.config.stopOnError };
	const targets = r.targets ?? [];
	return { keys: keyStats(r.keylog, targets, opts), bigrams: bigramStats(r.keylog, targets, opts) };
}

/** Sonucun istatistiğini dilin toplamına katar. */
export async function recordResultStats(r: TestResult): Promise<void> {
	const s = getStore();
	if (!s || !analyzable(r)) return;
	try {
		const lang = r.config.language;
		const prev = (await get<KeyAggregate>(lang, s)) ?? null;
		await set(lang, mergeAggregate(prev, resultStats(r)), s);
	} catch (err) {
		console.warn('[keystats] kaydedilemedi', err);
	}
}

/** Dilin birikmiş istatistiği; yoksa null. */
export async function getKeyAggregate(lang: TypingLang): Promise<KeyAggregate | null> {
	const s = getStore();
	if (!s) return null;
	try {
		const v = await get<KeyAggregate>(lang, s);
		return v && typeof v === 'object' && v.keys && v.bigrams ? v : null;
	} catch {
		return null;
	}
}

export async function clearKeyStats(): Promise<void> {
	const s = getStore();
	if (!s) return;
	try {
		await clear(s);
	} catch (err) {
		console.warn('[keystats] silinemedi', err);
	}
}
