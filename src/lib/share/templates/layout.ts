// Paylaşım Stüdyosu: şablonların ortak, saf (DOM'suz) yerleşim ve zaman matematiği. Birim testli.
import type { SecondSample } from '#lib/engine/types.ts';

export type ShareFormat = 'story' | 'square';

export interface FormatSize {
	w: number;
	h: number;
}

/** Biçim boyutları: 9:16 (Story/Reels/TikTok) ve 1:1. `compact` telefonda varsayılan küçük boyut. */
export function formatSize(format: ShareFormat, compact = false): FormatSize {
	if (format === 'square') return compact ? { w: 720, h: 720 } : { w: 1080, h: 1080 };
	return compact ? { w: 720, h: 1280 } : { w: 1080, h: 1920 };
}

/** GIF boyutu: 480 px genişlik, oran korunur, çift sayıya yuvarlanır. */
export function gifSize(format: ShareFormat, width = 480): FormatSize {
	const base = formatSize(format);
	const h = Math.round((base.h / base.w) * width);
	return { w: width, h: h - (h % 2) };
}

/** Şablonlar 1080 genişliğe göre tasarlanır; `u` = gerçek genişlik / 1080. */
export function unit(w: number): number {
	return w / 1080;
}

/** Dikey (9:16) mi? Yerleşim buna göre seçilir. */
export function isTall(w: number, h: number): boolean {
	return h / w > 1.3;
}

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** [a, b] aralığında 0→1 ilerleme (a = b ise basamak). */
export function progress(t: number, a: number, b: number): number {
	if (b <= a) return t >= a ? 1 : 0;
	return clamp01((t - a) / (b - a));
}

export function easeOutCubic(x: number): number {
	const c = clamp01(x);
	return 1 - (1 - c) ** 3;
}

export function easeOutBack(x: number, s = 1.70158): number {
	const c = clamp01(x) - 1;
	return 1 + (s + 1) * c ** 3 + s * c ** 2;
}

export function easeInOutCubic(x: number): number {
	const c = clamp01(x);
	return c < 0.5 ? 4 * c ** 3 : 1 - (-2 * c + 2) ** 3 / 2;
}

/** Sayaç: `t` saniyesinde `start`..`end` arasında `target`'a ease-out ile sayan tam sayı. */
export function countUp(target: number, t: number, start: number, end: number): number {
	return Math.round(Math.max(0, target) * easeOutCubic(progress(t, start, end)));
}

/**
 * Saniyelik seriden `sec` anındaki kümülatif wpm (doğrusal aradeğer). Seri boşsa `fallback`.
 * İlk örnekten önce 0'dan o örneğe doğru büyür (sayaç sıfırdan başlasın).
 */
export function wpmAt(history: readonly SecondSample[], sec: number, fallback = 0): number {
	const s = history.filter((x) => Number.isFinite(x.wpm));
	if (s.length === 0) return fallback;
	if (sec <= 0) return 0;
	const first = s[0];
	if (sec <= first.second) return first.wpm * (sec / first.second);
	for (let i = 1; i < s.length; i++) {
		const a = s[i - 1];
		const b = s[i];
		if (sec <= b.second) {
			const k = (sec - a.second) / Math.max(1e-9, b.second - a.second);
			return a.wpm + (b.wpm - a.wpm) * k;
		}
	}
	return s[s.length - 1].wpm;
}

export interface ReplayTiming {
	/** Tekrarın klipte kapladığı süre (sn). */
	replaySec: number;
	/** Hızlandırma katsayısı (≥ 1). */
	speed: number;
	/** Toplam klip süresi = tekrar + kapanış kartı (sn). */
	total: number;
}

/**
 * Replay şablonu zamanlaması: kısa testler gerçek hızda, uzunlar en fazla `maxReplay` saniyeye
 * sığacak şekilde hızlandırılır. Kapanış kartı `outro` saniye. Toplam 5–15 sn aralığında kalır.
 */
export function replayTiming(testSec: number, maxReplay = 10, outro = 2.5): ReplayTiming {
	const dur = Math.max(0.5, Number.isFinite(testSec) ? testSec : 0);
	const speed = Math.max(1, dur / maxReplay);
	const replaySec = Math.max(2.5, dur / speed);
	const total = Math.min(15, Math.max(5, replaySec + outro));
	return { replaySec: Math.min(replaySec, total - outro), speed, total };
}

/** Hızı kısa etiket olarak biçimler: 1 → '', 2.4 → '2.4×', 6 → '6×'. */
export function speedLabel(speed: number): string {
	if (speed <= 1.05) return '';
	const r = Math.round(speed * 10) / 10;
	return `${Number.isInteger(r) ? r.toFixed(0) : r.toFixed(1)}×`;
}

/**
 * Kelime genişliklerinden satırlar (açgözlü sarma). Satıra sığmayan tek kelime kendi satırına
 * yerleşir. Dönen dizi her satırdaki kelime dizinlerini içerir.
 */
export function wrapWords(widths: readonly number[], maxW: number, spaceW: number): number[][] {
	const lines: number[][] = [];
	let cur: number[] = [];
	let x = 0;
	widths.forEach((w, i) => {
		const need = cur.length === 0 ? w : x + spaceW + w;
		if (cur.length > 0 && need > maxW) {
			lines.push(cur);
			cur = [i];
			x = w;
		} else {
			cur.push(i);
			x = need;
		}
	});
	if (cur.length) lines.push(cur);
	return lines;
}

/**
 * Görünür satır penceresi: aktif satır en fazla `visible` satırlık pencerenin ikinci satırında
 * (yazılan metin yukarı kayar). Dönen değer ilk görünür satırın dizini.
 */
export function firstVisibleLine(activeLine: number, lineCount: number, visible: number): number {
	if (lineCount <= visible) return 0;
	const start = Math.max(0, activeLine - 1);
	return Math.min(start, lineCount - visible);
}

/** Yazı tipi boyutunu genişliğe sığdırır (ölçüm fonksiyonu enjekte edilir → test edilebilir). */
export function fitSize(
	measure: (size: number) => number,
	size: number,
	maxW: number,
	min = 8
): number {
	let s = size;
	const w = measure(s);
	if (w <= maxW) return s;
	// Genişlik puntoyla yaklaşık doğrusal: tek adımda tahmin, sonra küçük düzeltme.
	s = Math.max(min, Math.floor((size * maxW) / w));
	while (s > min && measure(s) > maxW) s -= 1;
	return s;
}

/** Ayna: RTL arayüzde x koordinatı ve hizalama yatayda çevrilir. */
export function mirror(w: number, rtl: boolean) {
	return {
		x: (x: number) => (rtl ? w - x : x),
		align: (a: 'left' | 'right' | 'center'): 'left' | 'right' | 'center' =>
			!rtl || a === 'center' ? a : a === 'left' ? 'right' : 'left'
	};
}

/** Basit deterministik sözde rastgele (arka planlar ve konfeti; zaman → aynı kare). */
export function hash01(n: number): number {
	let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
	x ^= x >>> 13;
	x = Math.imul(x, 0xc2b2ae35);
	x ^= x >>> 16;
	return (x >>> 0) / 4294967296;
}

/**
 * Ortak çerçeve payları (axiom tarzı kart): köşe markasının dikey ortası (`top`), yan boşluk
 * (`M`) ve sol-alt bilgi bloğunun son satırının taban çizgisi (`bottom`).
 */
export function frameInsets(w: number, h: number): { M: number; top: number; bottom: number } {
	const u = unit(w);
	const tall = isTall(w, h);
	return { M: 72 * u, top: (tall ? 120 : 84) * u, bottom: h - (tall ? 120 : 70) * u };
}

/**
 * Alttan yukarı yığın: öğe yükseklikleri (yukarıdan aşağı sırayla) ve aralık → her öğenin üst
 * y'si; son öğenin altı `bottom`'a oturur. Yüksekliği 0 olan öğe aralık da almaz.
 */
export function stackUp(bottom: number, heights: readonly number[], gap: number): number[] {
	const tops = new Array<number>(heights.length);
	let y = bottom;
	let first = true;
	for (let i = heights.length - 1; i >= 0; i--) {
		if (heights[i] <= 0) {
			tops[i] = y;
			continue;
		}
		if (!first) y -= gap;
		y -= heights[i];
		tops[i] = y;
		first = false;
	}
	return tops;
}
