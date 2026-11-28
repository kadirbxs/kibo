import { describe, expect, it } from 'vitest';
import {
	activityLevel,
	buildCalendar,
	filterResults,
	modeCategory,
	movingAverage,
	pbTable,
	splitDuration,
	summarize,
	wpmSeries
} from '#lib/components/stats/helpers.ts';
import { activityByDay, dayKey } from '#lib/stores/goals.ts';
import type { TestConfig, TestResult } from '#lib/engine/types.ts';
import { cfg } from '../engine/helpers';

function res(over: Partial<TestResult> & { config?: Partial<TestConfig> } = {}): TestResult {
	const { config, ...rest } = over;
	return {
		wpm: 50,
		raw: 55,
		accuracy: 95,
		consistency: 70,
		duration: 30,
		charCounts: { correct: 100, incorrect: 2, extra: 0, missed: 0 },
		history: [],
		keylog: [],
		failed: false,
		timestamp: 1,
		...rest,
		config: cfg({ mode: 'time', ...config })
	} as unknown as TestResult;
}

describe('movingAverage', () => {
	it('boş dizi', () => {
		expect(movingAverage([], 10)).toEqual([]);
	});

	it('pencere dolmadan mevcut değerlerin ortalaması, sonra kayan pencere', () => {
		expect(movingAverage([10, 20, 30, 40], 2)).toEqual([10, 15, 25, 35]);
		expect(movingAverage([3, 6, 9], 10)).toEqual([3, 4.5, 6]);
	});

	it('pencere 1 → değerin kendisi; geçersiz pencere 1 sayılır', () => {
		expect(movingAverage([4, 8], 1)).toEqual([4, 8]);
		expect(movingAverage([4, 8], 0)).toEqual([4, 8]);
	});
});

describe('wpmSeries / summarize', () => {
	const list = [
		res({ wpm: 60, timestamp: 3 }),
		res({ wpm: 40, timestamp: 1 }),
		res({ wpm: 99, timestamp: 2, failed: true }),
		res({ wpm: 50, timestamp: 4, duration: 15 })
	];

	it('eskiden yeniye sıralar, başarısızları dışarıda bırakır', () => {
		const s = wpmSeries(list, 2);
		expect(s.x).toEqual([1, 2, 3]);
		expect(s.wpm).toEqual([40, 60, 50]);
		expect(s.avg).toEqual([40, 50, 55]);
		expect(s.timestamps).toEqual([1, 3, 4]);
	});

	it('özet: toplam test ve süre tüm testlerden, rekor ve ortalama başarılılardan', () => {
		const s = summarize(list);
		expect(s.tests).toBe(4);
		expect(s.seconds).toBe(105);
		expect(s.best).toBe(60);
		expect(s.avg10).toBe(50);
		expect(summarize([])).toEqual({ tests: 0, seconds: 0, best: null, avg10: null });
	});

	it('süre parçaları', () => {
		expect(splitDuration(3725)).toEqual({ h: 1, m: 2, s: 5 });
		expect(splitDuration(-5)).toEqual({ h: 0, m: 0, s: 0 });
	});
});

describe('filtreler', () => {
	it('mod kategorisi ve dil', () => {
		const a = res({ config: { mode: 'zen' } });
		const b = res({ config: { mode: 'words', language: 'en' } });
		expect(modeCategory(a)).toBe('other');
		expect(modeCategory(b)).toBe('words');
		expect(filterResults([a, b], { mode: 'all', language: 'en' })).toEqual([b]);
		expect(filterResults([a, b], { mode: 'other', language: 'all' })).toEqual([a]);
	});
});

describe('buildCalendar', () => {
	// 2026-11-28 Cumartesi
	const today = new Date(2026, 10, 28, 15, 0);

	it('52 sütun, her sütun 7 gün, Pazartesi başlar; bugünden sonrası null', () => {
		const g = buildCalendar(new Map(), today, 52);
		expect(g.weeks).toHaveLength(52);
		for (const w of g.weeks) expect(w).toHaveLength(7);
		const first = g.weeks[0][0]!;
		expect(first.date.getDay()).toBe(1);
		const last = g.weeks[51];
		expect(last[5]?.key).toBe('2026-11-28');
		expect(last[6]).toBeNull();
		expect(g.max).toBe(0);
		expect(g.activeDays).toBe(0);
	});

	it('düzeyler en yoğun güne göre; ay etiketleri ayın 1’inde', () => {
		const map = activityByDay([
			{ timestamp: new Date(2026, 10, 28, 9).getTime(), duration: 30 },
			{ timestamp: new Date(2026, 10, 28, 10).getTime(), duration: 30 },
			{ timestamp: new Date(2026, 10, 28, 11).getTime(), duration: 30 },
			{ timestamp: new Date(2026, 10, 28, 12).getTime(), duration: 30 },
			{ timestamp: new Date(2026, 10, 2, 9).getTime(), duration: 60 }
		]);
		const g = buildCalendar(map, today, 52);
		expect(g.max).toBe(4);
		expect(g.activeDays).toBe(2);
		const all = g.weeks.flat().filter((d) => d !== null);
		expect(all.find((d) => d.key === '2026-11-28')?.level).toBe(4);
		expect(all.find((d) => d.key === '2026-11-02')?.level).toBe(1);
		const nov = g.months.find((m) => m.month === 10 && m.year === 2026);
		expect(nov).toBeDefined();
		const novCol = g.weeks[nov!.col];
		expect(novCol.some((d) => d?.key === dayKey(new Date(2026, 10, 1)))).toBe(true);
		// 52 hafta içinde 11 ya da 12 ay başı olur
		expect(g.months.length).toBeGreaterThanOrEqual(11);
	});

	it('activityLevel', () => {
		expect(activityLevel(0, 10)).toBe(0);
		expect(activityLevel(1, 10)).toBe(1);
		expect(activityLevel(5, 10)).toBe(2);
		expect(activityLevel(10, 10)).toBe(4);
		expect(activityLevel(3, 0)).toBe(0);
	});
});

describe('pbTable', () => {
	it('kategori başına en iyi; zen/özel/pratik ve başarısızlar hariç', () => {
		const rows = pbTable([
			res({ wpm: 50, config: { time: 30 } }),
			res({ wpm: 70, config: { time: 30 } }),
			res({ wpm: 90, failed: true, config: { time: 30 } }),
			res({ wpm: 40, config: { time: 60 } }),
			res({ wpm: 120, config: { mode: 'zen' } }),
			res({ wpm: 120, config: { mode: 'practice' } })
		]);
		expect(rows).toHaveLength(2);
		expect(rows[0].best.wpm).toBe(70);
		expect(rows[0].count).toBe(2);
		expect(rows[1].best.wpm).toBe(40);
	});
});

describe('formatClock', () => {
	it('dakika:saniye.onda', async () => {
		const { formatClock } = await import('#lib/components/stats/helpers.ts');
		expect(formatClock(0)).toBe('0:00.0');
		expect(formatClock(12345)).toBe('0:12.3');
		expect(formatClock(61_000)).toBe('1:01.0');
		expect(formatClock(-5)).toBe('0:00.0');
	});
});
