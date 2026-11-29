// Şablonların ortak canvas çizim yardımcıları (tarayıcıda çalışır; renk ayrıştırma saf).
import { drawLogoK, roundRect } from '../card.ts';
import { sparkline } from '../format.ts';
import type { SecondSample } from '#lib/engine/types.ts';
import { fitSize } from './layout.ts';

export const SANS = '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif';
export const MONO = '"JetBrains Mono", ui-monospace, "Cascadia Mono", Consolas, monospace';
/** Dev rakamlar için kalın görüntü yazı tipi (stüdyo açılınca yüklenir). */
export const DISPLAY = '"Kibo Display", "IBM Plex Sans", system-ui, sans-serif';
/** Yazılan metin: test dili Latin dışıysa sistem yazı tiplerine düşer (Arapça vb.). */
export const TEXT = '"JetBrains Mono", "Noto Sans", "Segoe UI", system-ui, sans-serif';

export type Ctx = CanvasRenderingContext2D;

export { roundRect };

/** '#rgb', '#rrggbb', 'rgb(…)' → [r, g, b]; tanınmazsa null. */
export function parseColor(c: string): [number, number, number] | null {
	const s = c.trim();
	let m = /^#([0-9a-f]{3})$/i.exec(s);
	if (m) return [...m[1]].map((h) => parseInt(h + h, 16)) as [number, number, number];
	m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(s);
	if (m) {
		const n = parseInt(m[1], 16);
		return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
	}
	m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(s);
	if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
	return null;
}

/** Rengi saydamlıkla döndürür (ayrıştırılamazsa olduğu gibi). */
export function alpha(c: string, a: number): string {
	const rgb = parseColor(c);
	if (!rgb) return c;
	return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.max(0, Math.min(1, a))})`;
}

/** İki rengi karıştırır (k = 0 → a, 1 → b). */
export function mix(a: string, b: string, k: number): string {
	const x = parseColor(a);
	const y = parseColor(b);
	if (!x || !y) return k < 0.5 ? a : b;
	const c = x.map((v, i) => Math.round(v + (y[i] - v) * k));
	return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/** Göreli parlaklık (0–1): koyu zeminde açık metin seçimi için. */
export function luminance(c: string): number {
	const rgb = parseColor(c);
	if (!rgb) return 0;
	const [r, g, b] = rgb.map((v) => {
		const s = v / 255;
		return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function setFont(ctx: Ctx, weight: number, size: number, family: string): void {
	ctx.font = `${weight} ${Math.round(size)}px ${family}`;
}

/** Metni genişliğe sığdıracak puntoyu ayarlar ve döndürür. */
export function fitFont(
	ctx: Ctx,
	text: string,
	weight: number,
	family: string,
	size: number,
	maxW: number
): number {
	const s = fitSize(
		(px) => {
			setFont(ctx, weight, px, family);
			return ctx.measureText(text).width;
		},
		size,
		maxW
	);
	setFont(ctx, weight, s, family);
	return s;
}

/** Hafif gölgeli metin (hareketli/medya arka planda okunabilirlik). */
export function shadowText(
	ctx: Ctx,
	text: string,
	x: number,
	y: number,
	blur: number,
	color = 'rgba(0,0,0,0.55)'
): void {
	ctx.save();
	ctx.shadowColor = color;
	ctx.shadowBlur = blur;
	ctx.shadowOffsetY = blur * 0.25;
	ctx.fillText(text, x, y);
	ctx.restore();
}

/** Yarı saydam cam panel: kenarda ince ışık, altta gölge. */
export function glassPanel(
	ctx: Ctx,
	x: number,
	y: number,
	w: number,
	h: number,
	r: number,
	fill: string,
	opts: { stroke?: string; shadow?: number } = {}
): void {
	ctx.save();
	if (opts.shadow) {
		ctx.shadowColor = 'rgba(0,0,0,0.45)';
		ctx.shadowBlur = opts.shadow;
		ctx.shadowOffsetY = opts.shadow * 0.35;
	}
	roundRect(ctx, x, y, w, h, r);
	ctx.fillStyle = fill;
	ctx.fill();
	ctx.restore();
	ctx.save();
	roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r);
	ctx.strokeStyle = opts.stroke ?? 'rgba(255,255,255,0.10)';
	ctx.lineWidth = Math.max(1, w / 600);
	ctx.stroke();
	ctx.restore();
}

/** Yuvarlak "hap" etiket; genişliğini döndürür. align: x'in hapın neresi olduğu. */
export function pill(
	ctx: Ctx,
	text: string,
	x: number,
	y: number,
	size: number,
	o: { bg: string; fg: string; align?: 'left' | 'right' | 'center'; weight?: number; font?: string }
): number {
	setFont(ctx, o.weight ?? 600, size, o.font ?? SANS);
	const padX = size * 0.75;
	const h = size * 1.9;
	const w = ctx.measureText(text).width + padX * 2;
	const left = o.align === 'right' ? x - w : o.align === 'center' ? x - w / 2 : x;
	roundRect(ctx, left, y, w, h, h / 2);
	ctx.fillStyle = o.bg;
	ctx.fill();
	ctx.fillStyle = o.fg;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.fillText(text, left + w / 2, y + h / 2 + size * 0.04);
	return w;
}

/**
 * Marka: küçük keycap içinde "k" + "Kibo" yazısı. (x, y) bloğun dikey ortası; align 'right'
 * ise blok sağdan hizalanır (RTL). Bloğun genişliğini döndürür.
 */
export function brand(
	ctx: Ctx,
	x: number,
	y: number,
	size: number,
	o: { ink: string; accent: string; cap: string; edge: string; name: string; align?: 'left' | 'right' }
): number {
	setFont(ctx, 600, size * 0.62, SANS);
	const nameW = ctx.measureText(o.name).width;
	const gap = size * 0.28;
	const total = size + gap + nameW;
	const left = o.align === 'right' ? x - total : x;
	const top = y - size / 2;
	roundRect(ctx, left, top + size * 0.08, size, size, size * 0.24);
	ctx.fillStyle = o.edge;
	ctx.fill();
	roundRect(ctx, left + size * 0.06, top, size * 0.88, size * 0.9, size * 0.2);
	ctx.fillStyle = o.cap;
	ctx.fill();
	drawLogoK(ctx, left + size / 2, top + size * 0.44, size / 34, o.ink, o.accent);
	ctx.fillStyle = o.ink;
	ctx.textAlign = 'left';
	ctx.textBaseline = 'middle';
	ctx.fillText(o.name, left + size + gap, y + size * 0.03);
	return total;
}

/** wpm eğrisi (alan + çizgi), `k` ile soldan sağa çizilerek açılır. */
export function drawSpark(
	ctx: Ctx,
	history: readonly SecondSample[],
	x: number,
	y: number,
	w: number,
	h: number,
	o: { line: string; raw?: string; error?: string; width: number; k?: number }
): void {
	const sp = sparkline([...history], w, h);
	if (sp.wpm.length < 2) return;
	const k = o.k ?? 1;
	if (k <= 0) return;
	ctx.save();
	ctx.beginPath();
	ctx.rect(x - o.width * 2, y - o.width * 4, w * k + o.width * 4, h + o.width * 24);
	ctx.clip();
	const path = (pts: [number, number][]) => {
		ctx.beginPath();
		pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(x + px, y + py) : ctx.lineTo(x + px, y + py)));
	};
	ctx.lineJoin = 'round';
	ctx.lineCap = 'round';
	if (o.raw) {
		path(sp.raw);
		ctx.strokeStyle = o.raw;
		ctx.lineWidth = o.width * 0.5;
		ctx.stroke();
	}
	path(sp.wpm);
	ctx.lineTo(x + w, y + h);
	ctx.lineTo(x, y + h);
	ctx.closePath();
	const g = ctx.createLinearGradient(0, y, 0, y + h);
	g.addColorStop(0, alpha(o.line, 0.35));
	g.addColorStop(1, alpha(o.line, 0));
	ctx.fillStyle = g;
	ctx.fill();
	path(sp.wpm);
	ctx.strokeStyle = o.line;
	ctx.lineWidth = o.width;
	ctx.stroke();
	if (o.error) {
		ctx.fillStyle = o.error;
		for (const ex of sp.errors) {
			ctx.beginPath();
			ctx.arc(x + ex, y + h + o.width * 3, o.width * 0.8, 0, Math.PI * 2);
			ctx.fill();
		}
	}
	ctx.restore();
}

/** Satır sonu üç nokta ile metni genişliğe kırpar. */
export function ellipsize(ctx: Ctx, text: string, maxW: number): string {
	if (ctx.measureText(text).width <= maxW) return text;
	const chars = [...text];
	while (chars.length > 1 && ctx.measureText(chars.join('') + '…').width > maxW) chars.pop();
	return chars.join('') + '…';
}

/** Kenarda dikey "vinyet" karartması (metin okunurluğu). */
export function vignette(ctx: Ctx, w: number, h: number, strength: number): void {
	if (strength <= 0) return;
	const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.hypot(w, h) * 0.6);
	g.addColorStop(0, 'rgba(0,0,0,0)');
	g.addColorStop(1, `rgba(0,0,0,${strength})`);
	ctx.fillStyle = g;
	ctx.fillRect(0, 0, w, h);
}
