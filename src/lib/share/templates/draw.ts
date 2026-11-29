// Şablonların ortak canvas çizim yardımcıları (tarayıcıda çalışır; renk ayrıştırma saf).
import { drawLogoK, roundRect } from '../card.ts';
import { sparkline } from '../format.ts';
import type { SecondSample } from '#lib/engine/types.ts';
import { fitSize, stackUp } from './layout.ts';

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

/**
 * Sağ üst köşe markası: keycap logo + ad, altında site adresi. RTL'de sol üst köşeye aynalanır.
 * (x = köşe kenarı, y = logo satırının dikey ortası.)
 */
export function cornerBrand(
	ctx: Ctx,
	x: number,
	y: number,
	u: number,
	o: {
		ink: string;
		accent: string;
		cap: string;
		edge: string;
		name: string;
		url: string;
		urlColor: string;
		rtl: boolean;
		shadow: number;
		size?: number;
	}
): void {
	const size = o.size ?? 60 * u;
	ctx.save();
	if (o.shadow > 0) {
		ctx.shadowColor = 'rgba(0,0,0,0.5)';
		ctx.shadowBlur = o.shadow;
		ctx.shadowOffsetY = o.shadow * 0.2;
	}
	brand(ctx, x, y, size, { ...o, align: o.rtl ? 'left' : 'right' });
	ctx.restore();
	if (!o.url) return;
	setFont(ctx, 500, size * 0.42, MONO);
	ctx.fillStyle = o.urlColor;
	ctx.textAlign = o.rtl ? 'left' : 'right';
	ctx.textBaseline = 'top';
	ctx.direction = 'ltr';
	shadowText(ctx, o.url, x, y + size * 0.72, o.shadow);
}

/**
 * Bilgi bloğunun arkasına yumuşak karartma: tüm kareyi değil, yalnız alt köşeyi (LTR sol-alt)
 * eliptik bir geçişle koyulaştırır; arka plan medyası görünür kalır.
 */
export function infoScrim(ctx: Ctx, w: number, h: number, top: number, rtl: boolean, strength: number): void {
	if (strength <= 0) return;
	const ry = Math.max(1, (h - top) * 1.25);
	const rx = w * 1.15;
	ctx.save();
	ctx.translate(rtl ? w : 0, h);
	ctx.scale(rx / ry, 1);
	const g = ctx.createRadialGradient(0, 0, 0, 0, 0, ry);
	g.addColorStop(0, `rgba(0,0,0,${strength})`);
	g.addColorStop(0.45, `rgba(0,0,0,${strength * 0.75})`);
	g.addColorStop(1, 'rgba(0,0,0,0)');
	ctx.fillStyle = g;
	ctx.fillRect(-rx / (rx / ry), -ry, (2 * rx) / (rx / ry), ry);
	ctx.restore();
}

/** Sol-alt bilgi bloğu: [başlık] [rozet] DEV SAYI + birim / ikincil satır / mod etiketi. */
export interface InfoBlock {
	/** Başlangıç kenarı (LTR sol, RTL sağ). */
	x: number;
	/** Son satırın (mod) taban çizgisi. */
	bottom: number;
	maxW: number;
	u: number;
	rtl: boolean;
	/** Metin gölgesi bulanıklığı (0 = yok). */
	shadow: number;
	/** Gösterilen değer (sayarken değişir). */
	value: string;
	/** Son değer: punto buna göre sabitlenir (sayarken zıplamasın). */
	finalValue: string;
	valueSize: number;
	valueColor: string;
	glow: string;
	unit: string;
	unitColor: string;
	badge?: { text: string; bg: string; fg: string } | null;
	caption?: string;
	captionColor?: string;
	stats: string;
	statsColor: string;
	mode: string;
	modeColor: string;
}

export interface InfoLayout {
	/** Bloğun üst kenarı (karartma için). */
	top: number;
	valueSize: number;
	unitSize: number;
	/** Değerin taban çizgisi. */
	valueBase: number;
	/** Son değerin (birimsiz) genişliği. */
	valueW: number;
	badgeY: number;
	captionY: number;
	statsBase: number;
	statsSize: number;
	modeSize: number;
	captionSize: number;
	badgeSize: number;
}

/** Bloğun yerleşimini ölçer (çizmeden; karartma ve efektler önce çizilebilsin). */
export function infoLayout(ctx: Ctx, o: InfoBlock): InfoLayout {
	const u = o.u;
	const modeSize = 30 * u;
	const statsSize = Math.max(32 * u, o.valueSize * 0.13);
	const badgeSize = Math.max(30 * u, o.valueSize * 0.1);
	const captionSize = Math.max(40 * u, o.valueSize * 0.14);
	// Değer + birim genişliğe sığsın.
	let valueSize = o.valueSize;
	const fits = (s: number) => {
		setFont(ctx, 900, s, DISPLAY);
		const vw = ctx.measureText(o.finalValue).width;
		setFont(ctx, 800, s * 0.22, DISPLAY);
		return vw + s * 0.06 + ctx.measureText(o.unit).width;
	};
	valueSize = fitSize(fits, valueSize, o.maxW);
	setFont(ctx, 900, valueSize, DISPLAY);
	const valueW = ctx.measureText(o.finalValue).width;
	const capH = valueSize * 0.74;
	const heights = [
		o.caption ? captionSize * 1.1 : 0,
		o.badge ? badgeSize * 1.9 : 0,
		capH,
		statsSize,
		modeSize
	];
	const tops = stackUp(o.bottom, heights, 22 * u);
	return {
		top: (heights[0] ? tops[0] : heights[1] ? tops[1] : tops[2]) - 40 * u,
		valueSize,
		unitSize: valueSize * 0.22,
		valueBase: tops[2] + capH,
		valueW,
		badgeY: tops[1],
		captionY: tops[0],
		statsBase: tops[3] + statsSize * 0.8,
		statsSize,
		modeSize,
		captionSize,
		badgeSize
	};
}

/**
 * Bloğu çizer. `k` öğelerin giriş ilerlemesi (0–1; saydamlık + kayma); `scale` dev sayıya
 * vuruş efekti (taban çizgisinin başından ölçeklenir).
 */
export function drawInfo(
	ctx: Ctx,
	o: InfoBlock,
	L: InfoLayout,
	k: { caption?: number; badge?: number; value?: number; stats?: number; mode?: number; scale?: number } = {}
): void {
	const u = o.u;
	const align: CanvasTextAlign = o.rtl ? 'right' : 'left';
	const dir = o.rtl ? -1 : 1;
	const enter = (kk: number | undefined, draw: () => void) => {
		const e = Math.max(0, Math.min(1, kk ?? 1));
		if (e <= 0) return;
		ctx.save();
		ctx.globalAlpha *= e;
		ctx.translate(0, (1 - e) * 24 * u);
		draw();
		ctx.restore();
	};
	ctx.direction = 'ltr';
	if (o.caption) {
		enter(k.caption, () => {
			fitFont(ctx, o.caption!, 700, SANS, L.captionSize, o.maxW);
			ctx.fillStyle = o.captionColor ?? o.valueColor;
			ctx.textAlign = align;
			ctx.textBaseline = 'top';
			ctx.direction = o.rtl ? 'rtl' : 'ltr';
			shadowText(ctx, o.caption!, o.x, L.captionY, o.shadow + 4 * u);
			ctx.direction = 'ltr';
		});
	}
	if (o.badge) {
		const b = o.badge;
		enter(k.badge, () => {
			ctx.save();
			if (o.shadow > 0) {
				ctx.shadowColor = 'rgba(0,0,0,0.4)';
				ctx.shadowBlur = o.shadow;
			}
			pill(ctx, b.text, o.x, L.badgeY, L.badgeSize, { bg: b.bg, fg: b.fg, align, weight: 700 });
			ctx.restore();
		});
	}
	enter(k.value, () => {
		ctx.save();
		ctx.translate(o.x, L.valueBase);
		const s = k.scale ?? 1;
		ctx.scale(s, s);
		setFont(ctx, 900, L.valueSize, DISPLAY);
		ctx.textAlign = align;
		ctx.textBaseline = 'alphabetic';
		ctx.save();
		ctx.shadowColor = o.glow;
		ctx.shadowBlur = 50 * u;
		ctx.fillStyle = o.valueColor;
		ctx.fillText(o.value, 0, 0);
		ctx.restore();
		setFont(ctx, 800, L.unitSize, DISPLAY);
		ctx.fillStyle = o.unitColor;
		ctx.letterSpacing = `${4 * u}px`;
		shadowText(ctx, o.unit, dir * (L.valueW + L.valueSize * 0.06), 0, o.shadow);
		ctx.letterSpacing = '0px';
		ctx.restore();
	});
	enter(k.stats, () => {
		fitFont(ctx, o.stats, 700, SANS, L.statsSize, o.maxW);
		ctx.fillStyle = o.statsColor;
		ctx.textAlign = align;
		ctx.textBaseline = 'alphabetic';
		ctx.direction = o.rtl ? 'rtl' : 'ltr';
		shadowText(ctx, o.stats, o.x, L.statsBase, o.shadow);
		ctx.direction = 'ltr';
	});
	enter(k.mode, () => {
		fitFont(ctx, o.mode, 500, MONO, L.modeSize, o.maxW);
		ctx.fillStyle = o.modeColor;
		ctx.textAlign = align;
		ctx.textBaseline = 'alphabetic';
		ctx.direction = o.rtl ? 'rtl' : 'ltr';
		shadowText(ctx, o.mode, o.x, o.bottom, o.shadow);
		ctx.direction = 'ltr';
	});
}
