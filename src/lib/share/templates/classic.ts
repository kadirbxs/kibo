// Klasik: keycap kartı. Sağ üstte marka + adres; ortada wpm eğrisi; sol altta dev wpm keycap'i,
// istatistik keycap'leri ve mod etiketi. Kartlar sırayla yükselir, wpm sayar, eğri soldan sağa çizilir.
import { keycap, type Box } from '../card.ts';
import {
	DISPLAY,
	MONO,
	SANS,
	alpha,
	cornerBrand,
	drawSpark,
	fitFont,
	glassPanel,
	infoScrim,
	pill,
	setFont,
	shadowText
} from './draw.ts';
import type { Ctx } from './draw.ts';
import { countUp, easeOutBack, easeOutCubic, frameInsets, isTall, progress, stackUp, unit } from './layout.ts';
import type { CardData, CardStyle, Frame, Template } from './types.ts';

function rise(ctx: Ctx, k: number, dist: number, draw: () => void): void {
	if (k <= 0) return;
	ctx.save();
	ctx.globalAlpha *= easeOutCubic(k);
	ctx.translate(0, (1 - easeOutCubic(k)) * dist);
	draw();
	ctx.restore();
}

function legend(ctx: Ctx, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign, maxW = 1e9) {
	fitFont(ctx, text, 500, SANS, size, maxW);
	ctx.fillStyle = color;
	ctx.textAlign = align;
	ctx.textBaseline = 'top';
	ctx.fillText(text, x, y);
}

export const classic: Template = {
	id: 'classic',
	duration: () => 6,
	drawFrame(ctx, frame, d, style) {
		const { w, h } = frame;
		const u = unit(w);
		const tall = isTall(w, h);
		const rtl = d.uiDir === 'rtl';
		const c = { ...style.colors, accent: style.accent };
		// Zamanlar 6 sn'ye göre; kısa animasyonda (GIF) orantılı sıkışır, sonra son karede durur.
		const A = Math.max(0.01, frame.animDuration);
		const ts = Math.min(1, A / 6);
		const t = Math.min(frame.t, A) / ts;
		const enter = (i: number) => progress(t, 0.05 + i * 0.09, 0.6 + i * 0.09);
		ctx.direction = d.uiDir;
		const capAlpha = style.busyBackground ? 0.94 : 1;
		const sh = style.busyBackground ? 22 * u : 6 * u;
		const { M, top, bottom } = frameInsets(w, h);
		const inner = w - 2 * M;
		const box = (x: number, yy: number, bw: number, bh: number): Box =>
			rtl ? { x: w - x - bw, y: yy, w: bw, h: bh } : { x, y: yy, w: bw, h: bh };

		// --- sol alt yığın (yukarıdan aşağı): başlık, dev keycap, istatistik satırı, mod
		const capSize = (tall ? 54 : 42) * u;
		const bigH = (tall ? 420 : 300) * u;
		const statH = (tall ? 190 : 150) * u;
		const modeSize = 30 * u;
		const tops = stackUp(bottom, [d.caption ? capSize * 1.1 : 0, bigH, statH, modeSize], 24 * u);
		const blockTop = (d.caption ? tops[0] : tops[1]) - 40 * u;
		infoScrim(ctx, w, h, blockTop, rtl, style.busyBackground ? 0.55 : 0.25);

		// --- sağ üst: marka + adres
		rise(ctx, enter(0), -30 * u, () => {
			cornerBrand(ctx, rtl ? M : w - M, top, u, {
				ink: c.text,
				accent: c.accent2,
				cap: c.surface,
				edge: c.edge,
				name: d.siteName,
				url: d.url,
				urlColor: alpha(c.text, 0.8),
				rtl,
				shadow: sh
			});
		});

		// --- eğri (ortada; karede dev keycap'in sağında)
		const bigW = (tall ? 600 : 470) * u;
		const spBox = tall
			? { x: M + 28 * u, y: top + 220 * u, w: inner - 56 * u, h: Math.max(120 * u, tops[1] - top - 380 * u) }
			: { x: rtl ? M + 28 * u : M + bigW + 64 * u, y: tops[1] + 28 * u, w: inner - bigW - 92 * u, h: bigH - 72 * u };
		rise(ctx, enter(1), 30 * u, () => {
			// Hareketli/medya arka planda eğri cam panel üstünde okunur kalsın.
			const p = 28 * u;
			glassPanel(ctx, spBox.x - p, spBox.y - p, spBox.w + 2 * p, spBox.h + 2 * p + 16 * u, 26 * u, alpha(c.bg, style.busyBackground ? 0.6 : 0.4));
			drawSpark(ctx, d.history, spBox.x, spBox.y, spBox.w, spBox.h, {
				line: c.accent,
				raw: alpha(c.dim, 0.55),
				error: c.error,
				width: 7 * u,
				k: easeOutCubic(progress(t, 1.0, 2.4))
			});
		});

		if (d.caption) {
			rise(ctx, enter(2), 20 * u, () => {
				fitFont(ctx, d.caption, 700, SANS, capSize, inner);
				ctx.fillStyle = c.text;
				ctx.textAlign = rtl ? 'right' : 'left';
				ctx.textBaseline = 'top';
				shadowText(ctx, d.caption, rtl ? w - M : M, tops[0], sh + 4 * u);
			});
		}

		// --- dev wpm keycap
		const big = box(M, tops[1], bigW, bigH);
		rise(ctx, enter(3), 60 * u, () => {
			ctx.globalAlpha *= capAlpha;
			const face = keycap(ctx, big, c, 22 * u, 34 * u);
			ctx.globalAlpha /= capAlpha;
			const lx = rtl ? face.x + face.w - 32 * u : face.x + 32 * u;
			legend(ctx, d.labels.wpm, lx, face.y + 26 * u, 34 * u, c.dim, rtl ? 'right' : 'left');
			const n = countUp(d.wpm, t, 0.35, 1.7);
			const finalTxt = String(Math.round(d.wpm));
			// Punto son değere göre sabit (sayarken zıplamasın).
			const size = fitFont(ctx, finalTxt, 900, DISPLAY, (tall ? 300 : 210) * u, face.w - 80 * u);
			setFont(ctx, 900, size, DISPLAY);
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			const pop = 1 + 0.06 * Math.sin(Math.PI * progress(t, 1.6, 2.0));
			ctx.save();
			ctx.translate(face.x + face.w / 2, face.y + face.h / 2 + 18 * u);
			ctx.scale(pop, pop);
			ctx.fillStyle = d.failed ? c.error : c.text;
			ctx.fillText(String(n), 0, 0);
			ctx.restore();
			// F/J kabartması
			ctx.fillStyle = c.accent;
			const bw = 100 * u;
			ctx.beginPath();
			ctx.roundRect(face.x + face.w / 2 - bw / 2, face.y + face.h - 40 * u, bw, 11 * u, 5 * u);
			ctx.fill();
			// PB rozeti
			if (d.isPb || d.failed) {
				const k = easeOutBack(progress(t, 1.7, 2.1));
				if (k > 0) {
					const label = d.failed
						? d.labels.failed
						: d.pbDiff != null && d.pbDiff > 0
							? `${d.labels.newPb} +${Math.round(d.pbDiff)}`
							: d.labels.newPb;
					ctx.save();
					const px = rtl ? face.x + 26 * u : face.x + face.w - 26 * u;
					ctx.translate(px, face.y + 24 * u);
					ctx.scale(k, k);
					pill(ctx, label, 0, 0, 28 * u, {
						bg: d.failed ? c.error : c.accent2,
						fg: c.bg,
						align: rtl ? 'left' : 'right',
						weight: 700
					});
					ctx.restore();
				}
			}
		});

		// --- istatistik keycap satırı
		const stats = [
			{ label: d.labels.accuracy, value: d.accText, color: c.accent2 },
			{ label: d.labels.raw, value: String(Math.round(d.raw)), color: c.text },
			{ label: d.labels.consistency, value: d.consText, color: c.text },
			{ label: d.labels.time, value: d.timeText, color: c.text }
		];
		const gap = 20 * u;
		const cw = (inner - gap * 3) / 4;
		stats.forEach((st, i) => {
			const b = box(M + i * (cw + gap), tops[2], cw, statH);
			rise(ctx, enter(4 + i), 40 * u, () => {
				ctx.globalAlpha *= capAlpha;
				const face = keycap(ctx, b, c, 12 * u, 22 * u);
				ctx.globalAlpha /= capAlpha;
				const lx = rtl ? face.x + face.w - 20 * u : face.x + 20 * u;
				legend(ctx, st.label, lx, face.y + 16 * u, 24 * u, c.dim, rtl ? 'right' : 'left', face.w - 40 * u);
				const vs = fitFont(ctx, st.value, 800, DISPLAY, (tall ? 70 : 54) * u, face.w - 40 * u);
				setFont(ctx, 800, vs, DISPLAY);
				ctx.fillStyle = st.color;
				ctx.textAlign = rtl ? 'right' : 'left';
				ctx.textBaseline = 'alphabetic';
				ctx.fillText(st.value, lx, face.y + face.h - 22 * u);
			});
		});

		// --- mod etiketi
		rise(ctx, enter(8), 20 * u, () => {
			fitFont(ctx, d.modeLabel, 500, MONO, modeSize, inner);
			ctx.fillStyle = alpha(c.text, 0.75);
			ctx.textAlign = rtl ? 'right' : 'left';
			ctx.textBaseline = 'alphabetic';
			shadowText(ctx, d.modeLabel, rtl ? w - M : M, bottom, sh);
		});
	}
};

export type { CardData, CardStyle, Frame };
