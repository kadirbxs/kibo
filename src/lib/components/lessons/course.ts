// Kurs haritası yardımcıları (saf): dersleri aşamalara ayırma, sıradaki dersi bulma.
import { LAYOUTS, charToKey } from '#lib/engine/layout.ts';
import type { Lesson } from '#lib/lessons/index.ts';

export type LessonGroupId = 'home' | 'top' | 'bottom' | 'symbols' | 'words';

export interface LessonGroup {
	id: LessonGroupId;
	lessons: Lesson[];
}

const ROW_GROUP: Record<number, LessonGroupId> = { 1: 'top', 2: 'home', 3: 'bottom' };

/** Harf dersinin aşaması: yeni tuşlarının fiziksel satırı. */
function rowGroup(lesson: Lesson): LessonGroupId | null {
	const rows = LAYOUTS[lesson.layout].rows;
	for (const ch of lesson.keys) {
		const k = charToKey(lesson.layout, ch);
		if (!k) continue;
		const r = rows.findIndex((row) => row.includes(k.code));
		if (ROW_GROUP[r]) return ROW_GROUP[r];
	}
	return null;
}

/**
 * Dersleri sırayı bozmadan aşamalara ayırır. Harf dersleri yeni tuşlarının satırına,
 * tekrar dersleri bir önceki dersin aşamasına, shift / noktalama / rakam "symbols"a,
 * kelime dersleri "words"e düşer. Ardışık aynı aşamalar tek grupta toplanır.
 */
export function groupLessons(lessons: readonly Lesson[]): LessonGroup[] {
	const out: LessonGroup[] = [];
	let prev: LessonGroupId = 'home';
	for (const lesson of lessons) {
		let id: LessonGroupId;
		if (lesson.kind === 'letters') id = rowGroup(lesson) ?? prev;
		else if (lesson.kind === 'review') id = prev;
		else if (lesson.kind === 'words') id = 'words';
		else id = 'symbols';
		const last = out[out.length - 1];
		if (last && last.id === id) last.lessons.push(lesson);
		else out.push({ id, lessons: [lesson] });
		prev = id;
	}
	return out;
}

/** Yıldızı olmayan ilk ders; hepsi tamamsa null. */
export function continueLesson(
	lessons: readonly Lesson[],
	progress: Readonly<Record<string, { stars: number }>>
): Lesson | null {
	return lessons.find((l) => (progress[l.id]?.stars ?? 0) < 1) ?? null;
}

/** Başlıktaki "(a s d f)" tuş listesini atar; tuşlar ayrıca gösterilir. */
export function shortTitle(title: string): string {
	return title.replace(/\s*\([^)]*\)\s*$/, '');
}

/** Ders numarası (kimliğin sonundaki iki hane). */
export function lessonNumber(lesson: Pick<Lesson, 'id'>): number {
	const m = /-(\d+)$/.exec(lesson.id);
	return m ? Number(m[1]) : 0;
}

/** Yeni tuşlardan en fazla `max` tanesi ve kalan sayısı. */
export function visibleKeys(keys: readonly string[], max = 6): { shown: string[]; more: number } {
	return { shown: keys.slice(0, max), more: Math.max(0, keys.length - max) };
}
