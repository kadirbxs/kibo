// Paylaşım kartı: 1200×630 canvas, "Tuş atölyesi" keycap görünümü.
// Yalnızca tarayıcıda çağrılır (document / canvas / FontFaceSet gerekir).
import type { TestResult } from '#lib/engine/types.ts';
import type { UiLocale } from '#lib/i18n/locales.ts';
import { fmt, type Dict } from '#lib/i18n/index.ts';
import { displayUrl, modeLabel, percent, sparkline } from './format.ts';

export { shareText, shareFilename } from './format.ts';

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;

export interface CardColors {
	bg: string;
	surface: string;
	edge: string;
	text: string;
	dim: string;
	accent: string;
	accent2: string;
	error: string;
}

export const DEFAULT_COLORS: CardColors = {
	bg: '#202227',
	surface: '#2c2f36',
	edge: '#17191d',
	text: '#e8e2d4',
	dim: '#8a8f99',
	accent: '#5aa9b5',
	accent2: '#e2b44b',
	error: '#ef6b67'
};

const VARS: Record<keyof CardColors, string> = {
	bg: '--bg',
	surface: '--surface',
	edge: '--keycap-edge',
	text: '--text',
	dim: '--text-dim',
	accent: '--accent',
	accent2: '--accent-2',
	error: '--error'
};

/** Geçerli tema renklerini :root CSS değişkenlerinden okur; boş olanlar varsayılana düşer. */
export function readThemeColors(el: Element = document.documentElement): CardColors {
	const cs = getComputedStyle(el);
	const out = { ...DEFAULT_COLORS };
	for (const key of Object.keys(VARS) as (keyof CardColors)[]) {
		const v = cs.getPropertyValue(VARS[key]).trim();
		if (v) out[key] = v;
	}
	return out;
}

const SANS = '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, "Cascadia Mono", Consolas, monospace';

async function ensureFonts(): Promise<void> {
	const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
	if (!fonts) return;
	// fonts.ready yalnızca kullanımdaki yüzleri bekler; kartta kullanılanları açıkça iste.
	await Promise.all(
		[`700 100px ${MONO}`, `500 40px ${MONO}`, `600 40px ${SANS}`, `400 24px ${SANS}`].map((f) =>
			fonts.load(f, '0123456789wpmKibo').catch(() => [])
		)
	);
	await fonts.ready;
}

type Ctx = CanvasRenderingContext2D;

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
	const rr = Math.min(r, w / 2, h / 2);
	ctx.beginPath();
	ctx.moveTo(x + rr, y);
	ctx.arcTo(x + w, y, x + w, y + h, rr);
	ctx.arcTo(x + w, y + h, x, y + h, rr);
	ctx.arcTo(x, y + h, x, y, rr);
	ctx.arcTo(x, y, x + w, y, rr);
	ctx.closePath();
}

export interface Box {
	x: number;
	y: number;
	w: number;
	h: number;
}

/**
 * Keycap çizer: koyu etek (alt kısmı daha kalın → derinlik) + hafif degrade üst yüzey.
 * Üst yüzeyin kutusunu döndürür.
 */
export function keycap(ctx: Ctx, b: Box, c: CardColors, depth = 14, radius = 22): Box {
	roundRect(ctx, b.x, b.y, b.w, b.h + depth, radius);
	ctx.fillStyle = c.edge;
	ctx.fill();

	const inset = Math.max(6, Math.round(Math.min(b.w, b.h) * 0.05));
	const face = { x: b.x + inset, y: b.y + inset * 0.5, w: b.w - inset * 2, h: b.h - inset * 0.5 };
	const fr = Math.max(6, radius - inset * 0.4);
	roundRect(ctx, face.x, face.y, face.w, face.h, fr);
	ctx.fillStyle = c.surface;
	ctx.fill();
	// Üstten hafif ışık.
	const g = ctx.createLinearGradient(0, face.y, 0, face.y + face.h);
	g.addColorStop(0, 'rgba(255,255,255,0.07)');
	g.addColorStop(1, 'rgba(255,255,255,0)');
	ctx.fillStyle = g;
	ctx.fill();
	ctx.save();
	ctx.globalAlpha = 0.08;
	ctx.strokeStyle = '#ffffff';
	ctx.lineWidth = 1.5;
	roundRect(ctx, face.x + 0.75, face.y + 0.75, face.w - 1.5, face.h - 1.5, fr);
	ctx.stroke();
	ctx.restore();
	return face;
}

/**
 * Kibo logosundaki geometrik "k" (Logo.svelte ile aynı 32×32 geometri), (cx, cy) merkezli.
 * Gövde + kol metin renginde, bacak vurgu renginde.
 */
export function drawLogoK(
	ctx: CanvasRenderingContext2D,
	cx: number,
	cy: number,
	scale: number,
	ink: string,
	accent: string
): void {
	ctx.save();
	ctx.translate(cx - 16.25 * scale, cy - 14.5 * scale);
	ctx.scale(scale, scale);
	ctx.lineWidth = 2.6;
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';
	ctx.strokeStyle = ink;
	ctx.stroke(new Path2D('M12 7.5v14M20 8l-7.2 7.2'));
	ctx.strokeStyle = accent;
	ctx.stroke(new Path2D('M15.4 13.1l5.1 8.4'));
	ctx.restore();
}

/** Metni verilen genişliğe sığdırmak için punto küçültür. */
function fitFont(
	ctx: Ctx,
	text: string,
	weight: number,
	family: string,
	size: number,
	maxW: number
) {
	let s = size;
	ctx.font = `${weight} ${s}px ${family}`;
	while (s > 10 && ctx.measureText(text).width > maxW) {
		s -= 2;
		ctx.font = `${weight} ${s}px ${family}`;
	}
	return s;
}

function legend(ctx: Ctx, text: string, x: number, y: number, c: CardColors, lang: UiLocale) {
	ctx.font = `500 20px ${SANS}`;
	ctx.fillStyle = c.dim;
	ctx.textAlign = 'left';
	ctx.textBaseline = 'top';
	ctx.fillText(text, x, y);
}

export interface ShareCardOptions {
	t: Dict;
	lang: UiLocale;
	/** Verilmezse readThemeColors() kullanılır. */
	colors?: CardColors;
	/** Kartta gösterilecek site adresi (tam URL; protokol gösterilmez). */
	url: string;
}

export async function renderShareCard(
	result: TestResult,
	opts: ShareCardOptions
): Promise<HTMLCanvasElement> {
	await ensureFonts();
	const { t, lang } = opts;
	const c = opts.colors ?? readThemeColors();

	const canvas = document.createElement('canvas');
	canvas.width = CARD_WIDTH;
	canvas.height = CARD_HEIGHT;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('canvas 2d unavailable');

	// Zemin + hafif nokta ızgarası (klavye plakası hissi).
	ctx.fillStyle = c.bg;
	ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
	ctx.save();
	ctx.globalAlpha = 0.05;
	ctx.fillStyle = c.text;
	for (let y = 20; y < CARD_HEIGHT; y += 28) {
		for (let x = 20; x < CARD_WIDTH; x += 28) ctx.fillRect(x, y, 2, 2);
	}
	ctx.restore();

	// Üst sol: logo keycap + ad.
	const logo = keycap(ctx, { x: 64, y: 44, w: 68, h: 64 }, c, 8, 14);
	drawLogoK(ctx, logo.x + logo.w / 2, logo.y + logo.h / 2 - 2, logo.h / 26, c.text, c.accent2);
	ctx.fillStyle = c.text;
	ctx.textAlign = 'left';
	ctx.textBaseline = 'alphabetic';
	ctx.font = `600 36px ${SANS}`;
	ctx.fillText(t.meta.siteName, 156, 82);
	ctx.font = `400 20px ${SANS}`;
	ctx.fillStyle = c.dim;
	ctx.fillText(t.share.cardTagline, 156, 108);

	// Üst sağ: mod etiketi.
	const mode = modeLabel(result.config, t);
	ctx.textAlign = 'right';
	fitFont(ctx, mode, 500, MONO, 24, 560);
	ctx.fillStyle = c.dim;
	ctx.fillText(mode, CARD_WIDTH - 64, 82);
	if (result.failed) {
		ctx.font = `600 20px ${SANS}`;
		ctx.fillStyle = c.error;
		ctx.fillText(t.share.failedBadge, CARD_WIDTH - 64, 110);
	}

	// Sol: büyük WPM keycap.
	const big = keycap(ctx, { x: 64, y: 150, w: 520, h: 360 }, c, 22, 30);
	legend(ctx, t.result.wpm, big.x + 28, big.y + 24, c, lang);
	const wpmText = String(Math.round(result.wpm));
	const size = fitFont(ctx, wpmText, 700, MONO, 200, big.w - 64);
	ctx.fillStyle = c.text;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.fillText(wpmText, big.x + big.w / 2, big.y + big.h / 2 + size * 0.04);
	// F/J kabartması.
	roundRect(ctx, big.x + big.w / 2 - 36, big.y + big.h - 34, 72, 8, 4);
	ctx.fillStyle = c.accent;
	ctx.fill();

	// Sağ: 2×2 küçük keycap'ler.
	const stats: { label: string; value: string; color: string }[] = [
		{ label: t.result.accuracy, value: percent(result.accuracy, t), color: c.accent2 },
		{ label: t.result.raw, value: String(Math.round(result.raw)), color: c.text },
		{ label: t.result.consistency, value: percent(result.consistency, t), color: c.text },
		{
			label: t.result.time,
			value: fmt(t.result.seconds, { n: Math.round(result.duration) }),
			color: c.text
		}
	];
	const gx = 624;
	const colW = 246;
	const gap = 20;
	const rowH = 132;
	stats.forEach((s, i) => {
		const col = i % 2;
		const row = Math.floor(i / 2);
		const face = keycap(
			ctx,
			{ x: gx + col * (colW + gap), y: 150 + row * (rowH + 26), w: colW, h: rowH },
			c,
			12,
			20
		);
		legend(ctx, s.label, face.x + 18, face.y + 16, c, lang);
		const vs = fitFont(ctx, s.value, 600, MONO, 50, face.w - 36);
		ctx.fillStyle = s.color;
		ctx.textAlign = 'left';
		ctx.textBaseline = 'alphabetic';
		ctx.fillText(s.value, face.x + 18, face.y + face.h - 22 - (50 - vs) / 2);
	});

	// Sağ alt: wpm/raw eğrisi.
	const sp = { x: gx, y: 478, w: colW * 2 + gap, h: 58 };
	const spark = sparkline(result.history, sp.w, sp.h);
	if (spark.wpm.length > 1) {
		const path = (pts: [number, number][]) => {
			ctx.beginPath();
			pts.forEach(([x, y], i) =>
				i === 0 ? ctx.moveTo(sp.x + x, sp.y + y) : ctx.lineTo(sp.x + x, sp.y + y)
			);
		};
		ctx.lineJoin = 'round';
		ctx.lineCap = 'round';
		// raw (soluk)
		path(spark.raw);
		ctx.strokeStyle = c.dim;
		ctx.globalAlpha = 0.6;
		ctx.lineWidth = 2;
		ctx.stroke();
		ctx.globalAlpha = 1;
		// wpm alanı + çizgi
		path(spark.wpm);
		ctx.lineTo(sp.x + sp.w, sp.y + sp.h);
		ctx.lineTo(sp.x, sp.y + sp.h);
		ctx.closePath();
		ctx.fillStyle = c.accent;
		ctx.globalAlpha = 0.14;
		ctx.fill();
		ctx.globalAlpha = 1;
		path(spark.wpm);
		ctx.strokeStyle = c.accent;
		ctx.lineWidth = 3.5;
		ctx.stroke();
		// hatalar: taban çizgisinde küçük noktalar
		ctx.fillStyle = c.error;
		for (const x of spark.errors) {
			ctx.beginPath();
			ctx.arc(sp.x + x, sp.y + sp.h + 10, 3, 0, Math.PI * 2);
			ctx.fill();
		}
	}

	// Alt: site adresi.
	ctx.textAlign = 'left';
	ctx.textBaseline = 'alphabetic';
	ctx.font = `500 22px ${MONO}`;
	ctx.fillStyle = c.dim;
	ctx.fillText(displayUrl(opts.url), 64, CARD_HEIGHT - 36);

	return canvas;
}

export function cardToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
	return new Promise((resolve, reject) =>
		canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png')
	);
}
