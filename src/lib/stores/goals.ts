// Günlük hedef ve seri hesapları (saf). Gün anahtarı yerel saatle YYYY-MM-DD.
import type { TestResult } from '#lib/engine/types.ts';

export type GoalKind = 'minutes' | 'tests';

export interface DailyGoal {
	kind: GoalKind;
	/** 0 = hedef kapalı */
	value: number;
}

export interface DayActivity {
	tests: number;
	/** toplam test süresi (saniye) */
	seconds: number;
}

export const GOAL_LIMITS: Readonly<Record<GoalKind, { min: number; max: number }>> = {
	minutes: { min: 0, max: 600 },
	tests: { min: 0, max: 500 }
};

export const DEFAULT_GOAL: Readonly<DailyGoal> = Object.freeze({ kind: 'minutes', value: 0 });

/** Geçersiz değerde varsayılana döner; değer sınırlara kırpılır, tam sayıya yuvarlanır. */
export function sanitizeGoal(v: unknown): DailyGoal {
	if (typeof v !== 'object' || v === null) return { ...DEFAULT_GOAL };
	const r = v as Record<string, unknown>;
	const kind: GoalKind = r.kind === 'tests' || r.kind === 'minutes' ? r.kind : DEFAULT_GOAL.kind;
	if (typeof r.value !== 'number' || !Number.isFinite(r.value)) return { kind, value: 0 };
	const { min, max } = GOAL_LIMITS[kind];
	return { kind, value: Math.round(Math.min(max, Math.max(min, r.value))) };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Yerel tarih anahtarı YYYY-MM-DD. */
export function dayKey(d: Date | number): string {
	const x = typeof d === 'number' ? new Date(d) : d;
	return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
}

/** Gün başına test sayısı ve süre. */
export function activityByDay(
	results: readonly Pick<TestResult, 'timestamp' | 'duration'>[]
): Map<string, DayActivity> {
	const map = new Map<string, DayActivity>();
	for (const r of results) {
		if (!r || !Number.isFinite(r.timestamp) || r.timestamp <= 0) continue;
		const k = dayKey(r.timestamp);
		const a = map.get(k) ?? { tests: 0, seconds: 0 };
		a.tests++;
		a.seconds += Number.isFinite(r.duration) ? Math.max(0, r.duration) : 0;
		map.set(k, a);
	}
	return map;
}

function addDays(d: Date, n: number): Date {
	return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/**
 * Bugün (ya da bugün henüz test yoksa dünden) geriye kesintisiz aktif gün sayısı.
 * Bugün ve dün boşsa 0.
 */
export function currentStreak(
	map: ReadonlyMap<string, DayActivity>,
	today: Date = new Date()
): number {
	let d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
	if (!map.get(dayKey(d))?.tests) d = addDays(d, -1);
	let n = 0;
	while (map.get(dayKey(d))?.tests) {
		n++;
		d = addDays(d, -1);
	}
	return n;
}

/** En uzun seri. */
export function longestStreak(map: ReadonlyMap<string, DayActivity>): number {
	const days = [...map.entries()]
		.filter(([, a]) => a.tests > 0)
		.map(([k]) => k)
		.sort();
	let best = 0;
	let run = 0;
	let prev: Date | null = null;
	for (const k of days) {
		const [y, m, dd] = k.split('-').map(Number);
		const d = new Date(y, m - 1, dd);
		run = prev && dayKey(addDays(prev, 1)) === k ? run + 1 : 1;
		best = Math.max(best, run);
		prev = d;
	}
	return best;
}

export interface GoalProgress {
	/** hedef birimiyle yapılan (dakika ya da test) */
	done: number;
	target: number;
	/** 0–1 */
	ratio: number;
	reached: boolean;
}

/** Bugünkü hedef ilerlemesi; hedef kapalıysa (value 0) null. */
export function goalProgress(
	goal: DailyGoal,
	map: ReadonlyMap<string, DayActivity>,
	today: Date = new Date()
): GoalProgress | null {
	if (goal.value <= 0) return null;
	const a = map.get(dayKey(today)) ?? { tests: 0, seconds: 0 };
	const done = goal.kind === 'tests' ? a.tests : Math.round((a.seconds / 60) * 10) / 10;
	const ratio = Math.min(1, done / goal.value);
	return { done, target: goal.value, ratio, reached: done >= goal.value };
}
