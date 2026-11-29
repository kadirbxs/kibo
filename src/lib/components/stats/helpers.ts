// İstatistik sayfasının saf yardımcıları (DOM/Svelte bağımsız, birim testli).
import type { TypingLang, TestResult } from '#lib/engine/types.ts';
import { pbKey } from '#lib/stores/history.ts';
import { dayKey, type DayActivity } from '#lib/stores/goals.ts';

/**
 * Sondan geriye `window` değerlik hareketli ortalama. Seri başında pencere dolmadan da
 * mevcut değerlerin ortalaması verilir (ilk nokta = kendisi). Boş dizi → boş dizi.
 */
export function movingAverage(values: readonly number[], window = 10): number[] {
	const w = Math.max(1, Math.floor(window));
	const out: number[] = new Array(values.length);
	let sum = 0;
	for (let i = 0; i < values.length; i++) {
		sum += values[i];
		if (i >= w) sum -= values[i - w];
		out[i] = sum / Math.min(i + 1, w);
	}
	return out;
}

/** Grafik filtresindeki mod kategorisi. */
export type ModeCategory = 'time' | 'words' | 'quote' | 'other';
export const MODE_CATEGORIES: readonly ModeCategory[] = ['time', 'words', 'quote', 'other'];

export function modeCategory(r: Pick<TestResult, 'config'>): ModeCategory {
	const m = r.config.mode;
	return m === 'time' || m === 'words' || m === 'quote' ? m : 'other';
}

export interface ResultFilter {
	mode: ModeCategory | 'all';
	language: TypingLang | 'all';
}

export function filterResults<T extends Pick<TestResult, 'config'>>(
	results: readonly T[],
	f: ResultFilter
): T[] {
	return results.filter(
		(r) =>
			(f.mode === 'all' || modeCategory(r) === f.mode) &&
			(f.language === 'all' || r.config.language === f.language)
	);
}

/**
 * WPM grafiği verisi: eskiden yeniye sıralı [sıra no (1…n), wpm, hareketli ortalama].
 * Başarısız testler dahil edilmez. `results` herhangi bir sırada olabilir.
 */
export function wpmSeries(
	results: readonly Pick<TestResult, 'wpm' | 'timestamp' | 'failed'>[],
	window = 10
): { x: number[]; wpm: number[]; avg: number[]; timestamps: number[] } {
	const sorted = results.filter((r) => !r.failed).sort((a, b) => a.timestamp - b.timestamp);
	const wpm = sorted.map((r) => Math.round(r.wpm * 100) / 100);
	return {
		x: sorted.map((_, i) => i + 1),
		wpm,
		avg: movingAverage(wpm, window).map((v) => Math.round(v * 100) / 100),
		timestamps: sorted.map((r) => r.timestamp)
	};
}

export interface Summary {
	tests: number;
	/** toplam test süresi (saniye) */
	seconds: number;
	/** başarısız olmayan testlerde en yüksek wpm (yoksa null) */
	best: number | null;
	/** son 10 (başarısız olmayan) testin ortalama wpm'i (yoksa null) */
	avg10: number | null;
}

export function summarize(
	results: readonly Pick<TestResult, 'wpm' | 'timestamp' | 'failed' | 'duration'>[]
): Summary {
	let seconds = 0;
	for (const r of results) seconds += Number.isFinite(r.duration) ? Math.max(0, r.duration) : 0;
	const ok = results.filter((r) => !r.failed).sort((a, b) => b.timestamp - a.timestamp);
	const best = ok.length > 0 ? Math.max(...ok.map((r) => r.wpm)) : null;
	const last = ok.slice(0, 10);
	const avg10 = last.length > 0 ? last.reduce((s, r) => s + r.wpm, 0) / last.length : null;
	return { tests: results.length, seconds, best, avg10 };
}

/** Saniyeyi saat / dakika / saniye parçalarına böler (gösterim için). */
export function splitDuration(seconds: number): { h: number; m: number; s: number } {
	const total = Math.max(0, Math.round(seconds));
	return { h: Math.floor(total / 3600), m: Math.floor((total % 3600) / 60), s: total % 60 };
}

// ------------------------------------------------------------------ takvim

export interface CalendarDay {
	key: string;
	date: Date;
	tests: number;
	seconds: number;
	/** 0 (boş) … 4 (en yoğun) */
	level: 0 | 1 | 2 | 3 | 4;
}

export interface CalendarGrid {
	/** sütunlar = haftalar (eskiden yeniye); her sütun Pazartesi → Pazar, gelecekteki günler null */
	weeks: (CalendarDay | null)[][];
	/** ay etiketleri: ayın 1'ini içeren sütun (ilk sütun ayın ortasında başlıyorsa etiketlenmez) */
	months: { col: number; month: number; year: number }[];
	/** bir günde en çok test */
	max: number;
	/** dönemdeki aktif gün sayısı */
	activeDays: number;
}

/** Pazartesi = 0 … Pazar = 6. */
export function mondayIndex(d: Date): number {
	return (d.getDay() + 6) % 7;
}

/** Test sayısından yoğunluk düzeyi (en yoğun güne göre, 4 basamak). */
export function activityLevel(tests: number, max: number): CalendarDay['level'] {
	if (tests <= 0 || max <= 0) return 0;
	return Math.min(4, Math.max(1, Math.ceil((tests / max) * 4))) as CalendarDay['level'];
}

/**
 * GitHub tarzı etkinlik ızgarası: bugünü içeren hafta dahil son `weeks` hafta, haftalar
 * Pazartesi başlar. Bugünden sonraki günler null.
 */
export function buildCalendar(
	map: ReadonlyMap<string, DayActivity>,
	today: Date = new Date(),
	weeks = 52
): CalendarGrid {
	const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
	const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - mondayIndex(end));
	start.setDate(start.getDate() - (weeks - 1) * 7);
	let max = 0;
	for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
		max = Math.max(max, map.get(dayKey(d))?.tests ?? 0);
	}
	const cols: (CalendarDay | null)[][] = [];
	const months: CalendarGrid['months'] = [];
	let activeDays = 0;
	for (let w = 0; w < weeks; w++) {
		const col: (CalendarDay | null)[] = [];
		for (let i = 0; i < 7; i++) {
			const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + i);
			if (date > end) {
				col.push(null);
				continue;
			}
			const key = dayKey(date);
			const a = map.get(key);
			const tests = a?.tests ?? 0;
			if (tests > 0) activeDays++;
			if (date.getDate() === 1) {
				months.push({ col: w, month: date.getMonth(), year: date.getFullYear() });
			}
			col.push({ key, date, tests, seconds: a?.seconds ?? 0, level: activityLevel(tests, max) });
		}
		cols.push(col);
	}
	return { weeks: cols, months, max, activeDays };
}

// --------------------------------------------------------------- rekorlar

export interface PbRow {
	key: string;
	best: TestResult;
	/** kategorideki (başarısız olmayan) test sayısı */
	count: number;
}

/**
 * Rekor tutan modlarda (süre, kelime, alıntı) kategori başına en iyi sonuç.
 * Sıralama: test sayısı çoktan aza, eşitlikte wpm.
 */
export function pbTable(results: readonly TestResult[]): PbRow[] {
	const map = new Map<string, PbRow>();
	for (const r of results) {
		if (r.failed) continue;
		const m = r.config.mode;
		if (m !== 'time' && m !== 'words' && m !== 'quote') continue;
		const key = pbKey(r.config);
		const row = map.get(key);
		if (!row) map.set(key, { key, best: r, count: 1 });
		else {
			row.count++;
			if (r.wpm > row.best.wpm) row.best = r;
		}
	}
	return [...map.values()].sort((a, b) => b.count - a.count || b.best.wpm - a.best.wpm);
}

/** Oynatıcı saati: 12345 ms → "0:12.3". */
export function formatClock(ms: number): string {
	const tenths = Math.max(0, Math.floor(ms / 100));
	const m = Math.floor(tenths / 600);
	const s = Math.floor((tenths % 600) / 10);
	return `${m}:${String(s).padStart(2, '0')}.${tenths % 10}`;
}

/** Tek kare için en fazla bu kadar ms ilerlenir (arka plan sekmesinden dönünce sıçrama olmasın). */
export const REPLAY_MAX_FRAME_MS = 100;

/** Oynatıcıda bir sonraki konum: kare süresi sınırlanır, sonuç [0, duration] aralığında. */
export function replayStep(time: number, dt: number, speed: number, duration: number): number {
	const step = Math.min(REPLAY_MAX_FRAME_MS, Math.max(0, dt)) * speed;
	return Math.min(duration, Math.max(0, time + step));
}

/**
 * Zaman çubuğu değerini konuma çevirir. Range girdisi değeri `step`'e yuvarladığından süre adımın
 * katı değilse sona ulaşılamaz; son adım aralığındaki değer sona eşlenir.
 */
export function seekPosition(value: number, duration: number, step: number): number {
	const v = Math.min(duration, Math.max(0, value));
	return v + step > duration ? duration : v;
}
