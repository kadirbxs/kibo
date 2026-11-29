// Dokunarak yazma kursu: düzen başına ~18 ders ve izinli karakterlerden alıştırma üretimi.
// Saf TS; motorun düzen verisini kullanır. Kimlikler kalıcıdır (`tr-f-01`), ilerleme bunlara bağlanır.
import { LAYOUTS, KEYBOARD_LAYOUTS } from '#lib/engine/layout.ts';
import { randInt } from '#lib/engine/rng.ts';
import type { KeyboardLayout, TypingLang, WordData } from '#lib/engine/types.ts';
import { caseLocale } from '#lib/data/languages.ts';

export type LessonKind = 'letters' | 'review' | 'shift' | 'punctuation' | 'numbers' | 'words';

export interface Lesson {
	/** `${layout}-NN`, 01'den başlar */
	id: string;
	layout: KeyboardLayout;
	/** alıştırma kelimelerinin dili */
	language: TypingLang;
	kind: LessonKind;
	title: { tr: string; en: string };
	/** bu derste yeni gelen karakterler */
	keys: string[];
	/** kümülatif izinli karakterler (boşluk hariç) */
	allowed: string[];
	targetWpm: number;
	targetAcc: number;
}

export const LESSON_TARGET_ACC = 95;

/** Ders başlığı arayüz dilinde; çevirisi olmayan dillerde İngilizce. */
export function lessonTitle(lesson: Pick<Lesson, 'title'>, locale: string): string {
	return (lesson.title as Record<string, string>)[locale] ?? lesson.title.en;
}

interface Stage {
	kind: LessonKind;
	codes?: string[];
	tr: string;
	en: string;
}

const STAGES: Stage[] = [
	{
		kind: 'letters',
		codes: ['KeyA', 'KeyS', 'KeyD', 'KeyF'],
		tr: 'Ana sıra: sol el',
		en: 'Home row: left hand'
	},
	{
		kind: 'letters',
		codes: ['KeyJ', 'KeyK', 'KeyL', 'Semicolon'],
		tr: 'Ana sıra: sağ el',
		en: 'Home row: right hand'
	},
	{ kind: 'review', tr: 'Ana sıra: iki el', en: 'Home row: both hands' },
	{
		kind: 'letters',
		codes: ['KeyG', 'KeyH', 'Quote', 'Backslash'],
		tr: 'Ana sıra: uzanmalar',
		en: 'Home row: reaches'
	},
	{
		kind: 'letters',
		codes: ['KeyR', 'KeyT', 'KeyY', 'KeyU'],
		tr: 'Üst sıra: işaret parmakları',
		en: 'Top row: index fingers'
	},
	{
		kind: 'letters',
		codes: ['KeyE', 'KeyI'],
		tr: 'Üst sıra: orta parmaklar',
		en: 'Top row: middle fingers'
	},
	{
		kind: 'letters',
		codes: ['KeyW', 'KeyO', 'KeyQ', 'KeyP'],
		tr: 'Üst sıra: yüzük ve serçe',
		en: 'Top row: ring and pinky'
	},
	{
		kind: 'letters',
		codes: ['BracketLeft', 'BracketRight'],
		tr: 'Üst sıra: sağ serçe uzanmaları',
		en: 'Top row: right pinky reaches'
	},
	{ kind: 'review', tr: 'Üst ve ana sıra', en: 'Top and home rows' },
	{
		kind: 'letters',
		codes: ['KeyV', 'KeyB', 'KeyN', 'KeyM'],
		tr: 'Alt sıra: işaret parmakları',
		en: 'Bottom row: index fingers'
	},
	{
		kind: 'letters',
		codes: ['KeyC', 'Comma'],
		tr: 'Alt sıra: orta parmaklar',
		en: 'Bottom row: middle fingers'
	},
	{
		kind: 'letters',
		codes: ['KeyZ', 'KeyX', 'Period', 'Slash'],
		tr: 'Alt sıra: yüzük ve serçe',
		en: 'Bottom row: ring and pinky'
	},
	{ kind: 'review', tr: 'Tüm harfler', en: 'All letters' },
	{ kind: 'shift', tr: 'Büyük harfler (Shift)', en: 'Capital letters (Shift)' },
	{ kind: 'punctuation', tr: 'Noktalama', en: 'Punctuation' },
	{ kind: 'numbers', tr: 'Rakamlar', en: 'Numbers' },
	{ kind: 'words', tr: 'Gerçek kelimeler', en: 'Real words' },
	{
		kind: 'words',
		tr: 'Cümleler: büyük harf ve noktalama',
		en: 'Sentences: capitals and punctuation'
	}
];

const PUNCTUATION = ['.', ',', '?', '!', "'", '"', ':', ';', '-'];
const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const LETTER = /^\p{L}$/u;

function langOf(layout: KeyboardLayout): TypingLang {
	return layout === 'us' ? 'en' : 'tr';
}

function upper(ch: string, lang: TypingLang): string {
	return ch.toLocaleUpperCase(caseLocale(lang));
}

function targetWpmFor(kind: LessonKind, letterIndex: number, last: boolean): number {
	switch (kind) {
		case 'letters':
		case 'review':
			return 15 + Math.round(letterIndex * 1.5);
		case 'shift':
		case 'punctuation':
			return 25;
		case 'numbers':
			return 20;
		case 'words':
			return last ? 40 : 35;
	}
}

function buildLessons(layout: KeyboardLayout): Lesson[] {
	const def = LAYOUTS[layout];
	const lang = langOf(layout);
	const allowed: string[] = [];
	const add = (chars: string[]) => {
		const fresh = chars.filter((c) => !allowed.includes(c));
		allowed.push(...fresh);
		return fresh;
	};
	const out: Lesson[] = [];
	let letterIndex = 0;
	STAGES.forEach((st, i) => {
		let keys: string[] = [];
		if (st.kind === 'letters') {
			const letters = (st.codes ?? [])
				.map((c) => def.keys[c]?.normal)
				.filter((c): c is string => !!c && LETTER.test(c));
			keys = add(letters);
			if (keys.length === 0) return; // bu düzende harf yok (ör. US köşeli parantezler)
		} else if (st.kind === 'shift') {
			keys = add(allowed.filter((c) => LETTER.test(c)).map((c) => upper(c, lang)));
		} else if (st.kind === 'punctuation') {
			keys = add(
				PUNCTUATION.filter((p) =>
					Object.values(def.keys).some((k) => k.normal === p || k.shift === p)
				)
			);
		} else if (st.kind === 'numbers') {
			keys = add(DIGITS);
		}
		const n = out.length + 1;
		const shown = keys.length > 0 && keys.length <= 12 ? ` (${keys.join(' ')})` : '';
		out.push({
			id: `${layout}-${String(n).padStart(2, '0')}`,
			layout,
			language: lang,
			kind: st.kind,
			title: { tr: st.tr + shown, en: st.en + shown },
			keys,
			allowed: allowed.slice(),
			targetWpm: targetWpmFor(st.kind, letterIndex, i === STAGES.length - 1),
			targetAcc: LESSON_TARGET_ACC
		});
		if (st.kind === 'letters' || st.kind === 'review') letterIndex++;
	});
	return out;
}

/** Düzen başına dersler, sıralı. */
export const LESSONS: Readonly<Record<KeyboardLayout, readonly Lesson[]>> = {
	'tr-q': buildLessons('tr-q'),
	'tr-f': buildLessons('tr-f'),
	us: buildLessons('us')
};

/** Tüm ders kimlikleri (prerender `entries` için). */
export const ALL_LESSON_IDS: readonly string[] = KEYBOARD_LAYOUTS.flatMap((l) =>
	LESSONS[l].map((x) => x.id)
);

export function lessonById(id: string): Lesson | null {
	for (const l of KEYBOARD_LAYOUTS) {
		const found = LESSONS[l].find((x) => x.id === id);
		if (found) return found;
	}
	return null;
}

/** Aynı düzendeki bir sonraki ders (yoksa null). */
export function nextLesson(lesson: Lesson): Lesson | null {
	const list = LESSONS[lesson.layout];
	const i = list.findIndex((x) => x.id === lesson.id);
	return i >= 0 && i + 1 < list.length ? list[i + 1] : null;
}

/** Yıldız: hedef doğruluk + hedef hız → 1, ×1.25 ve %97 → 2, ×1.5 ve %98 → 3; aksi 0. */
export function lessonStars(
	lesson: Pick<Lesson, 'targetWpm' | 'targetAcc'>,
	wpm: number,
	acc: number
): 0 | 1 | 2 | 3 {
	if (acc < lesson.targetAcc || wpm < lesson.targetWpm) return 0;
	if (wpm >= lesson.targetWpm * 1.5 && acc >= 98) return 3;
	if (wpm >= lesson.targetWpm * 1.25 && acc >= 97) return 2;
	return 1;
}

/** Gerçek kelime havuzu bundan küçükse hece kalıpları karıştırılır. */
const MIN_REAL_WORDS = 15;

function pickFrom<T>(rng: () => number, arr: readonly T[]): T {
	return arr[randInt(rng, arr.length)];
}

/**
 * Dersin izinli karakterlerinden `count` alıştırma kelimesi üretir (deterministik, rng'ye bağlı).
 * Önce kelime listesinden yalnızca izinli harflerden oluşan gerçek kelimeler süzülür (yeni tuşları
 * içerenler 3 kat ağırlıklı); havuz küçükse seed'li hece kalıpları karışır. Büyük harf, noktalama ve
 * rakam yalnızca izinliyse ve dersin türü gerektiriyorsa eklenir. Çıktıdaki her karakter izinlidir.
 */
export function lessonDrill(
	lesson: Lesson,
	wordData: WordData | null,
	rng: () => number,
	count = 30
): string[] {
	const allowedSet = new Set(lesson.allowed);
	const lang = lesson.language;
	const lowers = lesson.allowed.filter((c) => LETTER.test(c) && upper(c, lang) !== c);
	const lowerSet = new Set(lowers);
	const fresh = lesson.keys.filter((c) => lowerSet.has(c));
	const pool = (wordData?.words ?? [])
		.map((w) => w.normalize('NFC'))
		.filter((w) => {
			const cps = Array.from(w);
			return cps.length >= 2 && cps.every((c) => lowerSet.has(c));
		});
	const weighted: string[] = [];
	for (const w of pool) {
		const hasFresh = fresh.some((c) => w.includes(c));
		weighted.push(w);
		if (hasFresh) weighted.push(w, w);
	}
	const usePseudo = pool.length < MIN_REAL_WORDS;

	const pseudo = (): string => {
		const len = 2 + randInt(rng, 4);
		let s = '';
		for (let i = 0; i < len; i++) {
			s += fresh.length > 0 && rng() < 0.5 ? pickFrom(rng, fresh) : pickFrom(rng, lowers);
		}
		return s;
	};

	const punct = PUNCTUATION.filter((p) => allowedSet.has(p));
	const digits = DIGITS.filter((d) => allowedSet.has(d));
	const caps =
		lowers.length > 0 &&
		lowers.every((c) => allowedSet.has(upper(c, lang))) &&
		(lesson.kind === 'shift' ||
			lesson.kind === 'punctuation' ||
			(lesson.kind === 'words' && punct.length > 0 && isLast(lesson)));
	const withPunct =
		punct.length > 0 &&
		(lesson.kind === 'punctuation' || (lesson.kind === 'words' && isLast(lesson)));
	const withNumbers = digits.length > 0 && lesson.kind === 'numbers';

	const out: string[] = [];
	let prev = '';
	let sentenceStart = true;
	for (let n = 0; n < count; n++) {
		let w = '';
		for (let tries = 0; tries < 10 && (w === '' || w === prev); tries++) {
			if (withNumbers && rng() < 0.35) {
				const len = 1 + randInt(rng, 4);
				w = '';
				for (let i = 0; i < len; i++) w += pickFrom(rng, digits);
			} else if (!usePseudo || (pool.length > 0 && rng() < 0.3)) {
				w = pickFrom(rng, usePseudo ? pool : weighted);
			} else {
				w = pseudo();
			}
		}
		const raw = w;
		const isNum = /^\d+$/.test(w);
		if (caps && !isNum && (sentenceStart || (lesson.kind === 'shift' && rng() < 0.35))) {
			const cps = Array.from(w);
			cps[0] = upper(cps[0], lang);
			w = cps.join('');
		}
		sentenceStart = false;
		if (withPunct) {
			const r = rng();
			if (r < 0.3 || n === count - 1) {
				const ends = punct.filter((p) => p === '.' || p === '?' || p === '!');
				if (ends.length > 0) {
					w += pickFrom(rng, ends);
					sentenceStart = caps;
				}
			} else if (r < 0.45) {
				const mids = punct.filter((p) => p === ',' || p === ';' || p === ':');
				if (mids.length > 0) w += pickFrom(rng, mids);
			} else if (r < 0.52) {
				const quotes = punct.filter((p) => p === '"' || p === "'");
				if (quotes.length > 0) {
					const q = pickFrom(rng, quotes);
					w = q + w + q;
				}
			} else if (r < 0.57 && punct.includes('-') && pool.length > 0) {
				w += '-' + pickFrom(rng, pool);
			}
		}
		prev = raw;
		out.push(w);
	}
	return out;
}

function isLast(lesson: Lesson): boolean {
	const list = LESSONS[lesson.layout];
	return list.length > 0 && list[list.length - 1].id === lesson.id;
}
