// Kaçırılan kelimeler — Leitner kutuları (1/2/4/8/16 gün), IndexedDB (`tusla-missed` — eski ad, veri kaybı olmasın diye korunur).
// Yanlış commit edilen kelime kutu 1'e girer ve hemen vadesi gelir; tekrarda doğru yazılan bir üst
// kutuya geçer (vade = kutunun gün sayısı), yanlış yazılan kutu 1'e döner (vade 1 gün).
// Kutu 5'te doğru yazılan kelime listeden çıkar. Saf çekirdek fonksiyonlar ayrıca dışa açıktır.
import { createStore, del, entries, get, set, clear, type UseStore } from 'idb-keyval';
import { missedWords, normalizeWord } from '#lib/engine/analysis.ts';
import type { TypingLang, TestResult } from '#lib/engine/types.ts';

export const LEITNER_DAYS = [1, 2, 4, 8, 16] as const;
export const DAY_MS = 86_400_000;

export interface MissedEntry {
	word: string;
	lang: TypingLang;
	/** 1–5 */
	box: number;
	/** vade (Date.now() ms) */
	due: number;
	/** toplam kaçırma sayısı */
	misses: number;
	updatedAt: number;
}

// ------------------------------------------------------------------ saf

/** Sonuçta yanlış commit edilen kelimeler, sadeleştirilmiş (küçük harf, kenar noktalaması yok). */
export function missedFromResult(r: TestResult): string[] {
	if (r.config.mode === 'zen' || !r.targets || r.targets.length === 0) return [];
	const out = new Set<string>();
	for (const w of missedWords(r.keylog, r.targets, { stopOnError: r.config.stopOnError })) {
		const n = normalizeWord(w, r.config.language);
		if (n) out.add(n);
	}
	return [...out];
}

/** Kaçırma: kutu 1, hemen vadeli. */
export function applyMiss(
	prev: MissedEntry | undefined,
	word: string,
	lang: TypingLang,
	now: number
): MissedEntry {
	return { word, lang, box: 1, due: now, misses: (prev?.misses ?? 0) + 1, updatedAt: now };
}

/** Tekrar sonucu; null = kelime öğrenildi (listeden çıkar). */
export function applyReview(entry: MissedEntry, correct: boolean, now: number): MissedEntry | null {
	if (!correct) {
		return {
			...entry,
			box: 1,
			due: now + LEITNER_DAYS[0] * DAY_MS,
			misses: entry.misses + 1,
			updatedAt: now
		};
	}
	if (entry.box >= LEITNER_DAYS.length) return null;
	const box = entry.box + 1;
	return { ...entry, box, due: now + LEITNER_DAYS[box - 1] * DAY_MS, updatedAt: now };
}

/** Vadesi gelmiş kelimeler: önce düşük kutu, sonra eski vade, sonra çok kaçırılan. */
export function selectDue(
	list: readonly MissedEntry[],
	lang: TypingLang,
	n: number,
	now: number
): string[] {
	return list
		.filter((e) => e.lang === lang && e.due <= now)
		.sort(
			(a, b) =>
				a.box - b.box || a.due - b.due || b.misses - a.misses || a.word.localeCompare(b.word)
		)
		.slice(0, Math.max(0, n))
		.map((e) => e.word);
}

/**
 * Pratik (missed) testinde tekrar edilen kelimelerin sonucu: ulaşılan hedeflerden tekrar kümesinde
 * olanlar; yanlış commit edildiyse correct=false. Her kelime bir kez.
 */
export function reviewOutcomes(
	r: TestResult,
	reviewWords: Iterable<string>
): { word: string; correct: boolean }[] {
	const lang = r.config.language;
	const review = new Set([...reviewWords].map((w) => normalizeWord(w, lang)));
	const missed = new Set(missedFromResult(r));
	const seen = new Set<string>();
	const out: { word: string; correct: boolean }[] = [];
	const targets = r.targets ?? [];
	targets.forEach((t, i) => {
		const w = normalizeWord(t, lang);
		if (!w || !review.has(w) || seen.has(w)) return;
		// Başarısız testte son (aktif) kelime yarım kalmış olabilir: yalnızca yanlış commit
		// edildiyse sayılır, aksi halde tekrar sayılmaz (doğru yazılmış gibi terfi etmesin).
		if (r.failed && i === targets.length - 1 && !missed.has(w)) return;
		seen.add(w);
		out.push({ word: w, correct: !missed.has(w) });
	});
	return out;
}

// --------------------------------------------------------------- depolama

let store: UseStore | null | undefined;

function getStore(): UseStore | null {
	if (store !== undefined) return store;
	try {
		store = typeof indexedDB === 'undefined' ? null : createStore('tusla-missed', 'words');
	} catch {
		store = null;
	}
	return store;
}

const keyOf = (lang: TypingLang, word: string) => `${lang}:${word}`;

function isEntry(v: unknown): v is MissedEntry {
	const e = v as MissedEntry;
	return !!e && typeof e === 'object' && typeof e.word === 'string' && typeof e.due === 'number';
}

/**
 * Sonuçtaki kaçırılan kelimeleri kaydeder. `exclude`: kaydedilmeyecek kelimeler (ör. missed
 * pratiğinde tekrar edilen ve reviewOutcome ile işlenen kelimeler).
 */
export async function recordMissed(
	r: TestResult,
	opts: { now?: number; exclude?: Iterable<string> } = {}
): Promise<void> {
	const s = getStore();
	if (!s) return;
	const now = opts.now ?? Date.now();
	const exclude = new Set(opts.exclude ?? []);
	const lang = r.config.language;
	try {
		for (const w of missedFromResult(r)) {
			if (exclude.has(w)) continue;
			const k = keyOf(lang, w);
			const prev = await get<MissedEntry>(k, s);
			await set(k, applyMiss(isEntry(prev) ? prev : undefined, w, lang, now), s);
		}
	} catch (err) {
		console.warn('[missed] kaydedilemedi', err);
	}
}

/** Tüm kayıtlar (isteğe bağlı dil süzgeci). */
export async function listMissed(lang?: TypingLang): Promise<MissedEntry[]> {
	const s = getStore();
	if (!s) return [];
	try {
		const all = (await entries<string, MissedEntry>(s)).map(([, v]) => v).filter(isEntry);
		return lang ? all.filter((e) => e.lang === lang) : all;
	} catch {
		return [];
	}
}

/** Vadesi gelmiş en çok n kelime. */
export async function dueWords(lang: TypingLang, n: number, now = Date.now()): Promise<string[]> {
	return selectDue(await listMissed(lang), lang, n, now);
}

/** Tekrar edilen bir kelimenin sonucunu işler. Kayıt yoksa (doğru) bir şey yapmaz; yanlışsa ekler. */
export async function reviewOutcome(
	lang: TypingLang,
	word: string,
	correct: boolean,
	now = Date.now()
): Promise<void> {
	const s = getStore();
	if (!s) return;
	const k = keyOf(lang, word);
	try {
		const prev = await get<MissedEntry>(k, s);
		if (!isEntry(prev)) {
			if (!correct) await set(k, applyMiss(undefined, word, lang, now), s);
			return;
		}
		const next = applyReview(prev, correct, now);
		if (next) await set(k, next, s);
		else await del(k, s);
	} catch (err) {
		console.warn('[missed] güncellenemedi', err);
	}
}

export async function clearMissed(): Promise<void> {
	const s = getStore();
	if (!s) return;
	try {
		await clear(s);
	} catch (err) {
		console.warn('[missed] silinemedi', err);
	}
}
