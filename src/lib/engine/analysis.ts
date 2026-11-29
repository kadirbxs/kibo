// Tuş günlüğü analizi: tuş / bigram istatistikleri, kayan toplam, kaçırılan kelimeler.
// Saf TS. Günlük, hedef kelimelerle birlikte oturumun kurallarıyla yeniden yürütülür.
import type { KeyLogEntry, TypingLang, StopOnError } from './types';
import { caseLocale } from '../data/languages';

/** Bu süreden uzun aralıklar (duraklama) hız hesabına girmez. */
export const MAX_INTERVAL_MS = 2000;

export interface KeyStat {
	/** doğru vuruş */
	hits: number;
	/** bu karakter beklenirken yapılan yanlış vuruş */
	errors: number;
	/** önceki doğru vuruştan bu doğru vuruşa geçen sürelerin toplamı */
	totalIntervalMs: number;
	intervalCount: number;
}

export interface BigramStat {
	/** zamanlanmış başarılı geçiş sayısı (ilk harf doğru → ikinci harf doğru) */
	count: number;
	/** ilk harf doğruyken ikinci harfte yapılan hata */
	errors: number;
	totalMs: number;
}

export type KeyStatsMap = Record<string, KeyStat>;
export type BigramStatsMap = Record<string, BigramStat>;

export interface AnalysisOptions {
	/** küçük harfe indirme yerel ayarı (TR: I → ı, İ → i) */
	lang?: TypingLang;
	/** oturumun stopOnError kuralı: reddedilen girişler uygulanmaz */
	stopOnError?: StopOnError;
}

/** Biriken (dil başına) istatistik. Sayılar zamanla sönümlenir, bu yüzden ondalıklıdır. */
export interface KeyAggregate {
	keys: KeyStatsMap;
	bigrams: BigramStatsMap;
	/** birleştirilen test sayısı (sönümsüz) */
	tests: number;
}

interface Step {
	entry: KeyLogEntry;
	/** olaydan önceki aktif kelime indeksi */
	word: number;
	/** 'char' için kelimedeki konum */
	pos: number;
	/** beklenen karakter (yoksa fazla harf / hedef yok) */
	expected?: string;
	/** olay uygulandı mı (stopOnError ile reddedilen girişler false) */
	applied: boolean;
}

/**
 * Günlüğü oturum kurallarıyla yürütür ve her kayıt için bağlamı verir.
 * Oturum yalnızca etkili geri silmeleri yazdığından boş kelimede geri silme önceki kelimeye dönüştür.
 */
function walk(
	keylog: readonly KeyLogEntry[],
	targets: readonly string[],
	soe: StopOnError,
	visit: (s: Step) => void
): void {
	const tcps = targets.map((w) => Array.from(w));
	const typed: string[][] = [[]];
	let idx = 0;
	for (const entry of keylog) {
		const cur = typed[idx];
		switch (entry.k) {
			case 'char': {
				const pos = cur.length;
				const target = tcps[idx];
				const expected =
					target && pos < target.length ? target[pos] : entry.ok === false ? entry.e : undefined;
				const applied = !(entry.ok === false && soe === 'letter');
				visit({ entry, word: idx, pos, expected, applied });
				if (applied && entry.c) cur.push(entry.c);
				break;
			}
			case 'space': {
				const applied = !(entry.ok === false && soe !== 'off');
				visit({ entry, word: idx, pos: cur.length, expected: ' ', applied });
				if (applied) {
					idx++;
					if (!typed[idx]) typed[idx] = [];
				}
				break;
			}
			case 'backspace':
				visit({ entry, word: idx, pos: cur.length, applied: true });
				if (cur.length > 0) cur.pop();
				else if (idx > 0) idx--;
				break;
			case 'wordDelete':
				visit({ entry, word: idx, pos: cur.length, applied: true });
				if (cur.length === 0 && idx > 0) idx--;
				typed[idx] = [];
				break;
		}
	}
}

function lower(ch: string, lang: TypingLang | undefined): string {
	return ch.toLocaleLowerCase(caseLocale(lang));
}

function keyStat(map: KeyStatsMap, k: string): KeyStat {
	return (map[k] ??= { hits: 0, errors: 0, totalIntervalMs: 0, intervalCount: 0 });
}

function bigramStat(map: BigramStatsMap, k: string): BigramStat {
	return (map[k] ??= { count: 0, errors: 0, totalMs: 0 });
}

interface Prev {
	t: number;
	word: number;
	pos: number;
	ok: boolean;
	ch?: string;
}

/**
 * Beklenen karakter başına istatistik (küçük harfe indirilmiş; boşluk ' ' anahtarıyla).
 * Aralık: bir önceki vuruş aynı kelimede hemen önceki konumda doğru bir harfse ve bu vuruş
 * doğruysa, aradaki süre (≤ 2000 ms). Boşluk için önceki vuruş kelimenin son doğru harfi olmalı.
 */
export function keyStats(
	keylog: readonly KeyLogEntry[],
	targets: readonly string[],
	opts: AnalysisOptions = {}
): KeyStatsMap {
	const out: KeyStatsMap = {};
	let prev: Prev | null = null;
	walk(keylog, targets, opts.stopOnError ?? 'off', (s) => {
		const e = s.entry;
		if (e.k === 'char' || e.k === 'space') {
			const ok = e.ok !== false;
			const exp = e.k === 'space' ? ' ' : s.expected;
			if (exp !== undefined) {
				const st = keyStat(out, lower(exp, opts.lang));
				if (ok) {
					st.hits++;
					if (prev && prev.ok && prev.word === s.word && prev.pos === s.pos - 1) {
						const dt = e.t - prev.t;
						if (dt >= 0 && dt <= MAX_INTERVAL_MS) {
							st.totalIntervalMs += dt;
							st.intervalCount++;
						}
					}
				} else st.errors++;
			}
			prev =
				e.k === 'char' && s.applied
					? { t: e.t, word: s.word, pos: s.pos, ok: ok && exp !== undefined }
					: null;
		} else prev = null;
	});
	return out;
}

/**
 * Kelime içindeki ardışık iki hedef karakter (küçük harf) başına istatistik.
 * Başarılı geçiş: önceki vuruş aynı kelimede bir önceki konumda doğru harf, bu vuruş doğru.
 * Hata: önceki vuruş aynı şekilde doğruyken bu harfte yanlış vuruş.
 */
export function bigramStats(
	keylog: readonly KeyLogEntry[],
	targets: readonly string[],
	opts: AnalysisOptions = {}
): BigramStatsMap {
	const out: BigramStatsMap = {};
	let prev: Prev | null = null;
	walk(keylog, targets, opts.stopOnError ?? 'off', (s) => {
		const e = s.entry;
		if (e.k !== 'char') {
			prev = null;
			return;
		}
		const ok = e.ok !== false;
		const exp = s.expected;
		if (
			exp !== undefined &&
			prev &&
			prev.ok &&
			prev.ch !== undefined &&
			prev.word === s.word &&
			prev.pos === s.pos - 1
		) {
			const st = bigramStat(out, lower(prev.ch + exp, opts.lang));
			const dt = e.t - prev.t;
			if (!ok) st.errors++;
			else if (dt >= 0 && dt <= MAX_INTERVAL_MS) {
				st.count++;
				st.totalMs += dt;
			}
		}
		prev = s.applied
			? { t: e.t, word: s.word, pos: s.pos, ok: ok && exp !== undefined, ch: exp }
			: null;
	});
	return out;
}

/**
 * Yanlış commit edilmeye çalışılan kelimelerin hedefleri (yanlış boşluk vuruşu olan kelimeler),
 * tekrarsız, ilk görülme sırasıyla. Kelime sonradan düzeltilmiş olsa da kaçırılmış sayılır.
 */
export function missedWords(
	keylog: readonly KeyLogEntry[],
	targets: readonly string[],
	opts: Pick<AnalysisOptions, 'stopOnError'> = {}
): string[] {
	const seen = new Set<number>();
	const out: string[] = [];
	walk(keylog, targets, opts.stopOnError ?? 'off', (s) => {
		if (s.entry.k !== 'space' || s.entry.ok !== false) return;
		if (s.word >= targets.length || seen.has(s.word)) return;
		seen.add(s.word);
		out.push(targets[s.word]);
	});
	return [...new Set(out)];
}

/** Kaydedilen (pratik) kelimeyi sadeleştirir: kenar noktalaması atılır, küçük harf. Harfsizse ''. */
export function normalizeWord(word: string, lang: TypingLang): string {
	const w = word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
	if (!/^\p{L}+$/u.test(w)) return '';
	return lower(w, lang);
}

export const emptyAggregate = (): KeyAggregate => ({ keys: {}, bigrams: {}, tests: 0 });

/** Çok küçük kalan girdiler budanır. */
const PRUNE_BELOW = 0.05;

/**
 * Üstel sönümlü birleştirme: eski değerler `decay` ile çarpılır, yenileri eklenir. Saf; yeni nesne döner.
 */
export function mergeAggregate(
	agg: KeyAggregate | null | undefined,
	stats: { keys: KeyStatsMap; bigrams: BigramStatsMap },
	decay = 0.9
): KeyAggregate {
	const base = agg ?? emptyAggregate();
	const keys: KeyStatsMap = {};
	for (const [k, v] of Object.entries(base.keys)) {
		const s = {
			hits: v.hits * decay,
			errors: v.errors * decay,
			totalIntervalMs: v.totalIntervalMs * decay,
			intervalCount: v.intervalCount * decay
		};
		if (s.hits + s.errors >= PRUNE_BELOW) keys[k] = s;
	}
	for (const [k, v] of Object.entries(stats.keys)) {
		const s = keyStat(keys, k);
		s.hits += v.hits;
		s.errors += v.errors;
		s.totalIntervalMs += v.totalIntervalMs;
		s.intervalCount += v.intervalCount;
	}
	const bigrams: BigramStatsMap = {};
	for (const [k, v] of Object.entries(base.bigrams)) {
		const s = { count: v.count * decay, errors: v.errors * decay, totalMs: v.totalMs * decay };
		if (s.count + s.errors >= PRUNE_BELOW) bigrams[k] = s;
	}
	for (const [k, v] of Object.entries(stats.bigrams)) {
		const s = bigramStat(bigrams, k);
		s.count += v.count;
		s.errors += v.errors;
		s.totalMs += v.totalMs;
	}
	return { keys, bigrams, tests: base.tests + 1 };
}

export interface WeakKey {
	key: string;
	/** 0–1, yumuşatılmış hata oranı */
	errorRate: number;
	/** ortalama aralık ms (veri yoksa null) */
	avgMs: number | null;
	/** sıralama puanı (büyük = daha zayıf) */
	score: number;
}

export interface SlowBigram {
	bigram: string;
	avgMs: number;
	errorRate: number;
	count: number;
}

/** Zayıf sayılmak için gereken en az deneme. */
export const MIN_KEY_ATTEMPTS = 5;

/**
 * En zayıf n tuş (boşluk hariç, yalnızca harfler/rakamlar/noktalama — boşluk olmayan tek karakter).
 * Puan = yumuşatılmış hata oranı × 3 + ortalamadan yavaşlık oranı (0'dan küçükse 0).
 */
export function weakestKeys(agg: KeyAggregate, n: number): WeakKey[] {
	const rows: { key: string; att: number; errorRate: number; avgMs: number | null }[] = [];
	let msSum = 0;
	let msCount = 0;
	for (const [key, s] of Object.entries(agg.keys)) {
		if (key === ' ') continue;
		const att = s.hits + s.errors;
		if (att < MIN_KEY_ATTEMPTS) continue;
		const avgMs = s.intervalCount >= 1 ? s.totalIntervalMs / s.intervalCount : null;
		if (avgMs !== null) {
			msSum += s.totalIntervalMs;
			msCount += s.intervalCount;
		}
		rows.push({ key, att, errorRate: s.errors / (att + 2), avgMs });
	}
	const mean = msCount > 0 ? msSum / msCount : 0;
	return rows
		.map((r) => ({
			key: r.key,
			errorRate: r.errorRate,
			avgMs: r.avgMs,
			score: r.errorRate * 3 + (r.avgMs !== null && mean > 0 ? Math.max(0, r.avgMs / mean - 1) : 0)
		}))
		.sort((a, b) => b.score - a.score || a.key.localeCompare(b.key))
		.slice(0, Math.max(0, n));
}

/** En yavaş n bigram (en az minCount zamanlanmış geçiş). */
export function slowestBigrams(agg: KeyAggregate, n: number, minCount = 3): SlowBigram[] {
	const out: SlowBigram[] = [];
	for (const [bigram, s] of Object.entries(agg.bigrams)) {
		if (s.count < minCount) continue;
		out.push({
			bigram,
			avgMs: s.totalMs / s.count,
			errorRate: s.errors / (s.count + s.errors),
			count: s.count
		});
	}
	return out
		.sort((a, b) => b.avgMs - a.avgMs || a.bigram.localeCompare(b.bigram))
		.slice(0, Math.max(0, n));
}

/**
 * Pratik için ağırlık haritası (karakter veya bigram → ağırlık). Yeterli veri yoksa boş harita.
 * Zayıf tuşlar puanlarıyla, yavaş bigramlar ortalamaya göre yavaşlıklarıyla ağırlıklanır.
 */
export function practiceWeights(
	agg: KeyAggregate | null,
	nKeys = 8,
	nBigrams = 8
): Map<string, number> {
	const w = new Map<string, number>();
	if (!agg) return w;
	for (const k of weakestKeys(agg, nKeys)) if (k.score > 0) w.set(k.key, k.score);
	const big = slowestBigrams(agg, Number.MAX_SAFE_INTEGER);
	if (big.length > 0) {
		const mean = big.reduce((s, b) => s + b.avgMs, 0) / big.length;
		for (const b of big.slice(0, nBigrams)) {
			const slow = mean > 0 ? b.avgMs / mean - 1 : 0;
			const score = Math.max(0, slow) + b.errorRate * 2;
			if (score > 0) w.set(b.bigram, score);
		}
	}
	return w;
}
