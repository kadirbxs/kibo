import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { TestResult, WordData } from '../../../src/lib/engine/types';
import { TypingSession } from '../../../src/lib/engine/session';
import { createRng } from '../../../src/lib/engine/rng';
import { KEYBOARD_LAYOUTS, charToKey } from '../../../src/lib/engine/layout';
import {
	ALL_LESSON_IDS,
	LESSONS,
	lessonById,
	lessonDrill,
	lessonStars,
	nextLesson
} from '../../../src/lib/lessons/index';
import { mergeLessonResult, parseLessonProgress } from '../../../src/lib/stores/lessons';
import {
	DAY_MS,
	applyMiss,
	applyReview,
	missedFromResult,
	reviewOutcomes,
	selectDue
} from '../../../src/lib/stores/missed';
import {
	activityByDay,
	currentStreak,
	dayKey,
	goalProgress,
	longestStreak,
	sanitizeGoal
} from '../../../src/lib/stores/goals';
import { parseHistoryImport } from '../../../src/lib/stores/history';
import { analyzable, resultStats } from '../../../src/lib/stores/keystats';
import {
	DEFAULT_SETTINGS,
	parseSettings,
	resolvedLayout,
	sanitizeSettings,
	testConfigFrom
} from '../../../src/lib/stores/settings.svelte';
import { cfg, feed } from '../engine/helpers';

const root = join(__dirname, '..', '..', '..');
const words = (lang: 'tr' | 'en', list: '200' | '1k'): WordData =>
	JSON.parse(readFileSync(join(root, 'static', 'words', `${lang}_${list}.json`), 'utf8'));

describe('dersler', () => {
	it('düzen başına ~18 ders, sıralı ve tekil kimlikler', () => {
		for (const l of KEYBOARD_LAYOUTS) {
			const list = LESSONS[l];
			expect(list.length).toBeGreaterThanOrEqual(16);
			expect(list.length).toBeLessThanOrEqual(20);
			list.forEach((x, i) => expect(x.id).toBe(`${l}-${String(i + 1).padStart(2, '0')}`));
			expect(list[list.length - 1].allowed.length).toBeGreaterThan(40);
		}
		expect(new Set(ALL_LESSON_IDS).size).toBe(ALL_LESSON_IDS.length);
		expect(lessonById('tr-f-01')?.keys).toEqual(['u', 'i', 'e', 'a']);
		expect(lessonById('tr-f-02')?.keys).toEqual(['k', 'm', 'l', 'y']);
		expect(lessonById('tr-q-01')?.keys).toEqual(['a', 's', 'd', 'f']);
		expect(lessonById('tr-q-02')?.keys).toEqual(['j', 'k', 'l', 'ş']);
		expect(lessonById('yok-01')).toBeNull();
		expect(nextLesson(LESSONS.us[0])?.id).toBe('us-02');
		expect(nextLesson(LESSONS.us[LESSONS.us.length - 1])).toBeNull();
	});

	it('her izinli karakter düzende yazılabilir; tüm harfler kapsanır', () => {
		for (const l of KEYBOARD_LAYOUTS) {
			const last = LESSONS[l][LESSONS[l].length - 1];
			for (const ch of last.allowed) expect(charToKey(l, ch), `${l} ${ch}`).not.toBeNull();
			const alpha = l === 'us' ? 'abcdefghijklmnopqrstuvwxyz' : 'abcçdefgğhıijklmnoöprsştuüvyz';
			for (const ch of alpha) expect(last.allowed, `${l} ${ch}`).toContain(ch);
		}
	});

	it('alıştırmalar yalnızca izinli karakterleri kullanır (tüm düzenler, tüm dersler)', () => {
		for (const l of KEYBOARD_LAYOUTS) {
			const lang = l === 'us' ? 'en' : 'tr';
			for (const wd of [words(lang, '200'), words(lang, '1k'), null]) {
				for (const lesson of LESSONS[l]) {
					for (const seed of [1, 2, 3]) {
						const drill = lessonDrill(lesson, wd, createRng(seed), 40);
						expect(drill).toHaveLength(40);
						const allowed = new Set(lesson.allowed);
						for (const w of drill) {
							expect(w.length).toBeGreaterThan(0);
							for (const ch of Array.from(w))
								expect(allowed.has(ch), `${lesson.id} "${w}"`).toBe(true);
						}
						for (let i = 1; i < drill.length; i++) {
							if (lesson.kind !== 'numbers') expect(drill[i], lesson.id).not.toBe(drill[i - 1]);
						}
					}
				}
			}
		}
	});

	it('ders türüne göre içerik', () => {
		const wd = words('tr', '1k');
		const f = LESSONS['tr-f'];
		const shift = f.find((x) => x.kind === 'shift')!;
		expect(lessonDrill(shift, wd, createRng(1), 60).some((w) => /^\p{Lu}/u.test(w))).toBe(true);
		const nums = f.find((x) => x.kind === 'numbers')!;
		expect(lessonDrill(nums, wd, createRng(1), 60).some((w) => /^\d+$/.test(w))).toBe(true);
		const punct = f.find((x) => x.kind === 'punctuation')!;
		expect(lessonDrill(punct, wd, createRng(1), 60).some((w) => /[.,?!]/.test(w))).toBe(true);
		const first = lessonDrill(f[0], wd, createRng(1), 30);
		expect(first.join('')).toMatch(/^[uiea]+$/);
		expect(lessonDrill(f[0], wd, createRng(4), 30)).toEqual(
			lessonDrill(f[0], wd, createRng(4), 30)
		);
	});

	it('yıldızlar ve ilerleme', () => {
		const l = { targetWpm: 20, targetAcc: 95 };
		expect(lessonStars(l, 30, 99)).toBe(3);
		expect(lessonStars(l, 25, 97)).toBe(2);
		expect(lessonStars(l, 20, 95)).toBe(1);
		expect(lessonStars(l, 40, 90)).toBe(0);
		const p1 = mergeLessonResult(undefined, l, 18, 96, 1000);
		expect(p1).toEqual({ bestWpm: 18, bestAcc: 96, stars: 0, completedAt: null });
		const p2 = mergeLessonResult(p1, l, 22, 95, 2000);
		expect(p2).toEqual({ bestWpm: 22, bestAcc: 96, stars: 1, completedAt: 2000 });
		const p3 = mergeLessonResult(p2, l, 10, 50, 3000);
		expect(p3.stars).toBe(1);
		expect(p3.completedAt).toBe(2000);
	});

	it('ilerleme güvenli çözümlenir', () => {
		expect(parseLessonProgress(null)).toEqual({});
		expect(parseLessonProgress('{bozuk')).toEqual({});
		expect(parseLessonProgress('[1]')).toEqual({});
		const map = parseLessonProgress(
			JSON.stringify({
				'tr-f-01': { bestWpm: 30, bestAcc: 120, stars: 2, completedAt: 5 },
				'tr-f-02': { bestWpm: 'x' },
				'<script>': { bestWpm: 1, bestAcc: 1, stars: 1 }
			})
		);
		expect(map).toEqual({ 'tr-f-01': { bestWpm: 30, bestAcc: 100, stars: 2, completedAt: 5 } });
	});
});

function result(wordsList: string[], text: string, over = {}): TestResult {
	const s = new TypingSession(cfg({ words: wordsList.length, ...over }), wordsList);
	feed(s, text);
	const r = s.result();
	r.timestamp = 1000;
	return r;
}

describe('kaçırılan kelimeler (Leitner)', () => {
	it('sonuçtan kaçırılanlar', () => {
		const r = result(['Işık,', 'iki', 'üç'], 'Işıl, ikii üç');
		expect(missedFromResult(r)).toEqual(['ışık', 'iki']);
		expect(missedFromResult({ ...r, config: { ...r.config, mode: 'zen' } })).toEqual([]);
		expect(missedFromResult({ ...r, targets: undefined })).toEqual([]);
	});

	it('kutular: kaçırma → kutu 1 hemen vadeli; doğru → üst kutu; yanlış → kutu 1', () => {
		const now = 1_000_000;
		const e1 = applyMiss(undefined, 'ışık', 'tr', now);
		expect(e1).toMatchObject({ box: 1, due: now, misses: 1 });
		const e2 = applyReview(e1, true, now)!;
		expect(e2).toMatchObject({ box: 2, due: now + 2 * DAY_MS });
		const e3 = applyReview(e2, false, now)!;
		expect(e3).toMatchObject({ box: 1, due: now + DAY_MS, misses: 2 });
		expect(applyReview({ ...e1, box: 5 }, true, now)).toBeNull();
		expect(applyMiss(e3, 'ışık', 'tr', now).misses).toBe(3);
	});

	it('vadesi gelenlerin seçimi', () => {
		const now = 10 * DAY_MS;
		const list = [
			applyMiss(undefined, 'a', 'tr', now - 5),
			{ ...applyMiss(undefined, 'b', 'tr', now), box: 3, due: now - DAY_MS },
			applyMiss(undefined, 'c', 'tr', now + 1),
			applyMiss(undefined, 'd', 'en', now - 5)
		];
		expect(selectDue(list, 'tr', 10, now)).toEqual(['a', 'b']);
		expect(selectDue(list, 'tr', 1, now)).toEqual(['a']);
	});

	it('tekrar sonuçları', () => {
		const r = result(['ırmak', 'ev', 'şemsiye'], 'ırmak ew şemsiye', {
			mode: 'practice',
			practiceKind: 'missed'
		});
		expect(reviewOutcomes(r, ['ırmak', 'ev', 'şemsiye'])).toEqual([
			{ word: 'ırmak', correct: true },
			{ word: 'ev', correct: false },
			{ word: 'şemsiye', correct: true }
		]);
		expect(reviewOutcomes(r, ['ev'])).toEqual([{ word: 'ev', correct: false }]);
	});

	it('keystats: analiz edilebilirlik ve istatistik', () => {
		const r = result(['ab'], 'ab');
		expect(analyzable(r)).toBe(true);
		expect(analyzable({ ...r, targets: undefined })).toBe(false);
		expect(resultStats(r).keys.b.hits).toBe(1);
	});
});

describe('hedef ve seri', () => {
	const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();

	it('gün başına etkinlik ve seri', () => {
		const map = activityByDay([
			{ timestamp: at(2026, 11, 28, 9), duration: 30 },
			{ timestamp: at(2026, 11, 28, 23), duration: 60 },
			{ timestamp: at(2026, 11, 27), duration: 15 },
			{ timestamp: at(2026, 11, 26), duration: 15 },
			{ timestamp: at(2026, 11, 20), duration: 15 },
			{ timestamp: at(2026, 11, 19), duration: 15 },
			{ timestamp: 0, duration: 15 }
		]);
		expect(map.get('2026-11-28')).toEqual({ tests: 2, seconds: 90 });
		expect(map.size).toBe(5);
		expect(currentStreak(map, new Date(2026, 10, 28, 20))).toBe(3);
		expect(currentStreak(map, new Date(2026, 10, 29, 8))).toBe(3); // bugün henüz yok
		expect(currentStreak(map, new Date(2026, 10, 30))).toBe(0);
		expect(longestStreak(map)).toBe(3);
		expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
	});

	it('hedef ilerlemesi ve doğrulama', () => {
		const map = activityByDay([{ timestamp: at(2026, 11, 28), duration: 300 }]);
		const today = new Date(2026, 10, 28, 15);
		expect(goalProgress({ kind: 'minutes', value: 10 }, map, today)).toEqual({
			done: 5,
			target: 10,
			ratio: 0.5,
			reached: false
		});
		expect(goalProgress({ kind: 'tests', value: 1 }, map, today)?.reached).toBe(true);
		expect(goalProgress({ kind: 'tests', value: 0 }, map, today)).toBeNull();
		expect(sanitizeGoal(null)).toEqual({ kind: 'minutes', value: 0 });
		expect(sanitizeGoal({ kind: 'tests', value: 9999 })).toEqual({ kind: 'tests', value: 500 });
		expect(sanitizeGoal({ kind: 'x', value: 12.4 })).toEqual({ kind: 'minutes', value: 12 });
	});
});

describe('geçmiş içe aktarma', () => {
	it('geçerli sonuçlar ayıklanır, bozuk dosya hata verir', () => {
		const good = result(['ab'], 'ab');
		const { results, invalid } = parseHistoryImport(
			JSON.stringify({ app: 'tusla', version: 1, results: [good, { wpm: 'x' }, null] })
		);
		expect(results).toHaveLength(1);
		expect(invalid).toBe(2);
		expect(parseHistoryImport(JSON.stringify([good])).results).toHaveLength(1);
		expect(() => parseHistoryImport('{bozuk')).toThrow();
		expect(() => parseHistoryImport('{"a":1}')).toThrow();
	});
});

describe('yeni ayarlar', () => {
	it('varsayılanlar ve doğrulama', () => {
		expect(DEFAULT_SETTINGS.practiceKind).toBe('weak');
		expect(DEFAULT_SETTINGS.layout).toBe('auto');
		expect(DEFAULT_SETTINGS.dailyGoal).toEqual({ kind: 'minutes', value: 0 });
		const s = sanitizeSettings({
			mode: 'practice',
			practiceKind: 'missed',
			layout: 'tr-f',
			paceCaret: 'ghost',
			dailyGoal: { kind: 'tests', value: 5 }
		});
		expect(s).toMatchObject({
			mode: 'practice',
			practiceKind: 'missed',
			layout: 'tr-f',
			paceCaret: 'ghost',
			dailyGoal: { kind: 'tests', value: 5 }
		});
		const bad = sanitizeSettings({ practiceKind: 'x', layout: 'dvorak', dailyGoal: 'çok' });
		expect(bad.practiceKind).toBe('weak');
		expect(bad.layout).toBe('auto');
		expect(bad.dailyGoal).toEqual({ kind: 'minutes', value: 0 });
		// iç içe nesne paylaşılmaz
		expect(parseSettings(null).dailyGoal).not.toBe(DEFAULT_SETTINGS.dailyGoal);
	});

	it('testConfigFrom ve resolvedLayout', () => {
		const s = sanitizeSettings({ mode: 'practice', practiceKind: 'missed' });
		expect(testConfigFrom(s, 1).practiceKind).toBe('missed');
		expect(testConfigFrom({ ...s, mode: 'words' }, 1).practiceKind).toBeUndefined();
		expect(resolvedLayout({ layout: 'auto', language: 'tr' }, 'tr-f')).toBe('tr-f');
		expect(resolvedLayout({ layout: 'us', language: 'tr' }, 'tr-f')).toBe('us');
	});
});
