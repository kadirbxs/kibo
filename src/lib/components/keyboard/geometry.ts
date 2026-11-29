// Ekran klavyesi geometrisi ve yardımcıları (saf TS).
// Klavye 15 birim genişliğindedir; ızgara çeyrek birimle (60 sütun) çalışır, böylece 1.25 / 1.75 /
// 2.25 / 2.75 gibi geniş tuşlar tam sütun sayısına oturur. Enter, ISO klavyedeki gibi iki satır kaplar.
import { FINGERS, LAYOUTS, charToKey, defaultLayoutFor, type Finger } from '#lib/engine/layout.ts';
import type { KeyStatsMap } from '#lib/engine/analysis.ts';
import type { KeyboardLayout, TypingLang } from '#lib/engine/types.ts';

/** Bir satırın çeyrek birim cinsinden genişliği (15 birim). */
export const ROW_QUARTERS = 60;

export type ModKey =
	| 'backspace'
	| 'tab'
	| 'caps'
	| 'enter'
	| 'shift'
	| 'ctrl'
	| 'meta'
	| 'alt'
	| 'altgr'
	| 'menu'
	| 'space';

export interface KeyCell {
	/** KeyboardEvent.code */
	code: string;
	/** 1'den başlayan ızgara satırı */
	row: number;
	rowSpan: number;
	/** 1'den başlayan ızgara sütunu (çeyrek birim) */
	col: number;
	/** genişlik, çeyrek birim */
	span: number;
	kind: 'char' | 'mod';
	mod?: ModKey;
	normal?: string;
	shift?: string;
	finger: Finger | null;
	/** F ve J tuşlarındaki kabartı */
	bump: boolean;
}

const MOD_FINGERS: Record<string, Finger> = {
	Backspace: 'r-pinky',
	Tab: 'l-pinky',
	CapsLock: 'l-pinky',
	Enter: 'r-pinky',
	ShiftLeft: 'l-pinky',
	ShiftRight: 'r-pinky',
	ControlLeft: 'l-pinky',
	ControlRight: 'r-pinky',
	AltLeft: 'thumb',
	AltRight: 'thumb',
	Space: 'thumb'
};

/** Düzenin tüm tuşları, ızgara konumlarıyla. Her satır tam 60 çeyrek birimdir. */
export function keyboardCells(layout: KeyboardLayout): KeyCell[] {
	const def = LAYOUTS[layout];
	const [digits, top, home, bottom] = def.rows;
	const cells: KeyCell[] = [];

	const mod = (code: string, mod: ModKey, row: number, col: number, span: number, rowSpan = 1) => {
		cells.push({
			code,
			row,
			rowSpan,
			col,
			span,
			kind: 'mod',
			mod,
			finger: MOD_FINGERS[code] ?? null,
			bump: false
		});
		return col + span;
	};
	const chars = (codes: readonly string[], row: number, col: number) => {
		for (const code of codes) {
			const k = def.keys[code];
			cells.push({
				code,
				row,
				rowSpan: 1,
				col,
				span: 4,
				kind: 'char',
				normal: k?.normal,
				shift: k?.shift,
				finger: FINGERS[code] ?? null,
				bump: code === 'KeyF' || code === 'KeyJ'
			});
			col += 4;
		}
		return col;
	};

	// 1: rakam sırası + geri silme
	let c = chars(digits, 1, 1);
	mod('Backspace', 'backspace', 1, c, ROW_QUARTERS + 1 - c);

	// Enter, üst ve orta sıranın sağında iki satır boyunca 1.25 birim.
	const enterSpan = 5;
	// 2: tab + üst sıra
	const topWidth = top.length * 4;
	c = mod('Tab', 'tab', 2, 1, ROW_QUARTERS - enterSpan - topWidth);
	c = chars(top, 2, c);
	mod('Enter', 'enter', 2, c, enterSpan, 2);

	// 3: caps + orta sıra
	const homeWidth = home.length * 4;
	c = mod('CapsLock', 'caps', 3, 1, ROW_QUARTERS - enterSpan - homeWidth);
	chars(home, 3, c);

	// 4: shift'ler + alt sıra (ISO'da sol shift kısa, ANSI'de uzun)
	const rightShift = 11;
	const bottomWidth = bottom.length * 4;
	c = mod('ShiftLeft', 'shift', 4, 1, ROW_QUARTERS - rightShift - bottomWidth);
	c = chars(bottom, 4, c);
	mod('ShiftRight', 'shift', 4, c, rightShift);

	// 5: alt sıra değiştiricileri + boşluk
	c = mod('ControlLeft', 'ctrl', 5, 1, 5);
	c = mod('MetaLeft', 'meta', 5, c, 5);
	c = mod('AltLeft', 'alt', 5, c, 5);
	c = mod('Space', 'space', 5, c, 25);
	c = mod('AltRight', 'altgr', 5, c, 5);
	c = mod('MetaRight', 'meta', 5, c, 5);
	c = mod('ContextMenu', 'menu', 5, c, 5);
	mod('ControlRight', 'ctrl', 5, c, 5);
	return cells;
}

/** Bir satırın kapladığı toplam genişlik (çok satırlı tuşlar her satırda sayılır). */
export function rowWidth(cells: readonly KeyCell[], row: number): number {
	return cells
		.filter((k) => k.row <= row && row < k.row + k.rowSpan)
		.reduce((s, k) => s + k.span, 0);
}

/**
 * Ayarın varsaydığı düzen (algılamadan bağımsız): açık ayar aynen; 'auto' → TR testte Q, EN'de US.
 * Algılanan düzen bundan farklıysa kullanıcıya geçiş önerilir.
 */
export function assumedLayout(
	setting: KeyboardLayout | 'auto',
	language: TypingLang
): KeyboardLayout {
	if (setting !== 'auto') return setting;
	return defaultLayoutFor(language);
}

/** Sağ eldeki parmaklar ve sağ taraftaki tuşlar için false. */
export function isLeftHand(finger: Finger | null): boolean {
	return finger !== null && finger.startsWith('l-');
}

/**
 * Bir karakteri yazmak için basılacak tuşlar. Büyük harf / Shift karakterinde dokunarak yazma
 * kuralı: karşı eldeki Shift. Düzende olmayan karakter (ör. AltGr gerektirenler) → null.
 */
export function keysForChar(
	layout: KeyboardLayout,
	ch: string | null | undefined
): { code: string; shift: string | null } | null {
	if (!ch) return null;
	const k = charToKey(layout, ch);
	if (!k) return null;
	if (!k.shift) return { code: k.code, shift: null };
	return { code: k.code, shift: isLeftHand(FINGERS[k.code] ?? null) ? 'ShiftRight' : 'ShiftLeft' };
}

/** Tuşun ısı değeri: normal veya Shift karakterinin en yükseği; veri yoksa null. */
export function heatForKey(
	cell: Pick<KeyCell, 'code' | 'normal' | 'shift'>,
	heat: Readonly<Record<string, number>> | undefined
): number | null {
	if (!heat) return null;
	const vals: number[] = [];
	if (cell.code === 'Space') {
		if (heat[' '] !== undefined) vals.push(heat[' ']);
	} else {
		if (cell.normal !== undefined && heat[cell.normal] !== undefined) vals.push(heat[cell.normal]);
		if (cell.shift !== undefined && cell.shift !== cell.normal && heat[cell.shift] !== undefined)
			vals.push(heat[cell.shift]);
	}
	return vals.length > 0 ? clamp01(Math.max(...vals)) : null;
}

function clamp01(x: number): number {
	return Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;
}

export interface KeyErrorRate {
	key: string;
	errors: number;
	attempts: number;
	/** 0–1 */
	rate: number;
	/** ortalama vuruş aralığı (ms), veri yoksa null */
	avgMs: number | null;
}

/** Tuş istatistiklerinden hata oranları (en az `minAttempts` deneme), hata oranına göre azalan. */
export function errorRates(stats: KeyStatsMap, minAttempts = 1): KeyErrorRate[] {
	const out: KeyErrorRate[] = [];
	for (const [key, s] of Object.entries(stats)) {
		const attempts = s.hits + s.errors;
		if (attempts < minAttempts || attempts <= 0) continue;
		out.push({
			key,
			errors: s.errors,
			attempts,
			rate: s.errors / attempts,
			avgMs: s.intervalCount > 0 ? s.totalIntervalMs / s.intervalCount : null
		});
	}
	return out.sort((a, b) => b.rate - a.rate || b.errors - a.errors || a.key.localeCompare(b.key));
}

/**
 * Değerleri 0–1 aralığına ölçekler: en büyük değer 1 olur, ancak en büyük değer `floor`'dan
 * küçükse `floor`'a bölünür (birkaç küçük hata tüm klavyeyi kırmızıya boyamasın).
 */
export function normalizeHeat(
	values: Readonly<Record<string, number>>,
	floor = 0.1
): Record<string, number> {
	const nums = Object.values(values).filter((v) => Number.isFinite(v) && v > 0);
	const max = Math.max(floor, ...nums);
	const out: Record<string, number> = {};
	for (const [k, v] of Object.entries(values)) out[k] = max > 0 ? clamp01(v / max) : 0;
	return out;
}

/** Isı katmanı için CSS karışım yüzdesi (yuvarlanmış, 0–100). */
export function heatPercent(v: number): number {
	return Math.round(clamp01(v) * 100);
}

/**
 * Shift karakteri tuşta ayrıca yazılsın mı: yalnızca harfin büyüğü değilse. Büyük harf kuralı
 * arayüz dilinden değil düzenden gelir (TR düzenlerinde i → İ, US'de i → I).
 */
export function showsShiftLegend(
	normal: string | undefined,
	shift: string | undefined,
	layout: KeyboardLayout
): boolean {
	if (!shift || !normal || shift === normal) return false;
	return shift !== normal.toLocaleUpperCase(layout === 'us' ? 'en' : 'tr');
}
