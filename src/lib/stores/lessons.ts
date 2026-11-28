// Ders ilerlemesi — localStorage `tusla:lessons`. Bozuk veride boş ilerleme; SSR'da no-op.
import { lessonStars, type Lesson } from '#lib/lessons/index.ts';

export interface LessonProgress {
	bestWpm: number;
	bestAcc: number;
	/** 0–3 (en iyi) */
	stars: number;
	/** ilk kez ≥ 1 yıldız alındığı an (Date.now()); yoksa null */
	completedAt: number | null;
}

export type LessonProgressMap = Record<string, LessonProgress>;

export const LESSONS_KEY = 'tusla:lessons';

const num = (v: unknown, min: number, max: number): number | null =>
	typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : null;

/** Ham metni doğrular (saf). Geçersiz girdiler atlanır. */
export function parseLessonProgress(raw: string | null | undefined): LessonProgressMap {
	const out: LessonProgressMap = {};
	if (!raw) return out;
	let data: unknown;
	try {
		data = JSON.parse(raw);
	} catch {
		return out;
	}
	if (typeof data !== 'object' || data === null || Array.isArray(data)) return out;
	for (const [id, v] of Object.entries(data as Record<string, unknown>)) {
		if (!/^[a-z-]+-\d{2}$/.test(id) || typeof v !== 'object' || v === null) continue;
		const r = v as Record<string, unknown>;
		const bestWpm = num(r.bestWpm, 0, 1000);
		const bestAcc = num(r.bestAcc, 0, 100);
		const stars = num(r.stars, 0, 3);
		if (bestWpm === null || bestAcc === null || stars === null) continue;
		const completedAt = num(r.completedAt, 0, Number.MAX_SAFE_INTEGER);
		out[id] = { bestWpm, bestAcc, stars: Math.round(stars), completedAt };
	}
	return out;
}

/** Bir ders sonucunu ilerlemeye katar (saf; yeni kayıt döner). */
export function mergeLessonResult(
	prev: LessonProgress | undefined,
	lesson: Pick<Lesson, 'targetWpm' | 'targetAcc'>,
	wpm: number,
	acc: number,
	now: number
): LessonProgress {
	const stars = lessonStars(lesson, wpm, acc);
	return {
		bestWpm: Math.max(prev?.bestWpm ?? 0, wpm),
		bestAcc: Math.max(prev?.bestAcc ?? 0, acc),
		stars: Math.max(prev?.stars ?? 0, stars),
		completedAt: prev?.completedAt ?? (stars > 0 ? now : null)
	};
}

export function loadLessonProgress(): LessonProgressMap {
	try {
		return typeof window === 'undefined'
			? {}
			: parseLessonProgress(window.localStorage.getItem(LESSONS_KEY));
	} catch {
		return {};
	}
}

function save(map: LessonProgressMap): void {
	try {
		if (typeof window !== 'undefined')
			window.localStorage.setItem(LESSONS_KEY, JSON.stringify(map));
	} catch {
		/* gizli pencere / kota: yok say */
	}
}

/** Sonucu kaydeder; dersin güncel ilerlemesini döner. */
export function recordLessonResult(
	lesson: Lesson,
	wpm: number,
	acc: number,
	now = Date.now()
): LessonProgress {
	const map = loadLessonProgress();
	const next = mergeLessonResult(map[lesson.id], lesson, wpm, acc, now);
	map[lesson.id] = next;
	save(map);
	return next;
}

export function clearLessonProgress(): void {
	try {
		if (typeof window !== 'undefined') window.localStorage.removeItem(LESSONS_KEY);
	} catch {
		/* yok say */
	}
}
