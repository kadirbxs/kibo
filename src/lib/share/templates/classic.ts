// Klasik: mevcut keycap kartının dikey/kare uyarlaması. Kartlar sırayla yükselir, wpm sayar,
// eğri soldan sağa çizilir.
import { keycap, type Box } from '../card.ts';
import { DISPLAY, MONO, SANS, alpha, brand, drawSpark, ellipsize, fitFont, pill, setFont } from './draw.ts';
import type { Ctx } from './draw.ts';
import { countUp, easeOutBack, easeOutCubic, isTall, mirror, progress, unit } from './layout.ts';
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
		const m = mirror(w, rtl);
		const c = { ...style.colors, accent: style.accent };
		// Zamanlar 6 sn'ye göre; kısa kliplerde (GIF) orantılı sıkışır.
		const ts = Math.min(1, frame.duration / 6);
		const t = frame.t / ts;
		const enter = (i: number) => progress(t, 0.05 + i * 0.09, 0.6 + i * 0.09);
		ctx.direction = d.uiDir;
		const capAlpha = style.busyBackground ? 0.94 : 1;

		const M = 72 * u;
		const inner = w - 2 * M;

		// --- üst satır: marka + mod
		const brandY = tall ? 150 * u : 92 * u;
		rise(ctx, enter(0), -30 * u, () => {
			brand(ctx, m.x(M), brandY, 74 * u, {
				ink: c.text,
				accent: c.accent2,
				cap: c.surface,
				edge: c.edge,
				name: d.siteName,
				align: rtl ? 'right' : 'left'
			});
			setFont(ctx, 500, 30 * u, MONO);
			const mode = ellipsize(ctx, d.modeLabel, inner * 0.55);
			pill(ctx, mode, m.x(w - M), brandY - 29 * u, 30 * u, {
				bg: alpha(c.surface, 0.9),
				fg: c.text,
				align: rtl ? 'left' : 'right',
				weight: 500,
				font: MONO
			});
		});

		let y = tall ? 250 * u : 160 * u;
		if (d.caption) {
			rise(ctx, enter(1), 20 * u, () => {
				const size = fitFont(ctx, d.caption, 600, SANS, (tall ? 60 : 46) * u, inner);
				ctx.fillStyle = c.text;
				ctx.textAlign = m.align('left');
				ctx.textBaseline = 'top';
				ctx.fillText(d.caption, m.x(M), y + ((tall ? 60 : 46) * u - size) / 2);
			});
			y += (tall ? 110 : 70) * u;
		} else if (tall) {
			y += 30 * u;
		}

		const box = (x: number, yy: number, bw: number, bh: number): Box =>
			rtl ? { x: w - x - bw, y: yy, w: bw, h: bh } : { x, y: yy, w: bw, h: bh };

		// --- dev wpm keycap
		const big = tall ? box(M, y, inner, 600 * u) : box(M, y, 500 * u, h - y - 300 * u);
		rise(ctx, enter(2), 60 * u, () => {
			ctx.globalAlpha *= capAlpha;
			const face = keycap(ctx, big, c, 26 * u, 40 * u);
			ctx.globalAlpha /= capAlpha;
			const lx = rtl ? face.x + face.w - 36 * u : face.x + 36 * u;
			legend(ctx, d.labels.wpm, lx, face.y + 30 * u, 38 * u, c.dim, rtl ? 'right' : 'left');
			const n = countUp(d.wpm, t, 0.35, 1.7);
			const txt = String(n);
			const finalTxt = String(Math.round(d.wpm));
			// Punto son değere göre sabit (sayarken zıplamasın).
			const size = fitFont(ctx, finalTxt, 900, DISPLAY, (tall ? 400 : 300) * u, face.w - 90 * u);
			setFont(ctx, 900, size, DISPLAY);
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			const pop = 1 + 0.06 * Math.sin(Math.PI * progress(t, 1.6, 2.0));
			ctx.save();
			ctx.translate(face.x + face.w / 2, face.y + face.h / 2 + 20 * u);
			ctx.scale(pop, pop);
			ctx.fillStyle = d.failed ? c.error : c.text;
			ctx.fillText(txt, 0, 0);
			ctx.restore();
			// F/J kabartması
			ctx.fillStyle = c.accent;
			const bw = 110 * u;
			ctx.beginPath();
			ctx.roundRect(face.x + face.w / 2 - bw / 2, face.y + face.h - 46 * u, bw, 12 * u, 6 * u);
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
					const px = rtl ? face.x + 30 * u : face.x + face.w - 30 * u;
					ctx.translate(px, face.y + 30 * u);
					ctx.scale(k, k);
					pill(ctx, label, 0, 0, 30 * u, {
						bg: d.failed ? c.error : c.accent2,
						fg: c.bg,
						align: rtl ? 'left' : 'right',
						weight: 700
					});
					ctx.restore();
				}
			}
		});

		// --- 2×2 istatistik keycap'leri
		const stats = [
			{ label: d.labels.accuracy, value: d.accText, color: c.accent2 },
			{ label: d.labels.raw, value: String(Math.round(d.raw)), color: c.text },
			{ label: d.labels.consistency, value: d.consText, color: c.text },
			{ label: d.labels.time, value: d.timeText, color: c.text }
		];
		const gap = 24 * u;
		let gx: number, gy: number, cw: number, ch: number;
		if (tall) {
			gx = M;
			gy = big.y + big.h + 26 * u + 36 * u;
			cw = (inner - gap) / 2;
			ch = 230 * u;
		} else {
			gx = M + big.w + 36 * u;
			gy = big.y;
			cw = (w - M - gx - gap) / 2;
			ch = (big.h - gap) / 2;
		}
		stats.forEach((s, i) => {
			const col = i % 2;
			const row = Math.floor(i / 2);
			const b = box(gx + col * (cw + gap), gy + row * (ch + gap + 10 * u), cw, ch - 10 * u);
			rise(ctx, enter(3 + i), 50 * u, () => {
				ctx.globalAlpha *= capAlpha;
				const face = keycap(ctx, b, c, 14 * u, 26 * u);
				ctx.globalAlpha /= capAlpha;
				const lx = rtl ? face.x + face.w - 26 * u : face.x + 26 * u;
				legend(ctx, s.label, lx, face.y + 20 * u, 28 * u, c.dim, rtl ? 'right' : 'left', face.w - 52 * u);
				const vs = fitFont(ctx, s.value, 800, DISPLAY, (tall ? 96 : 70) * u, face.w - 52 * u);
				setFont(ctx, 800, vs, DISPLAY);
				ctx.fillStyle = s.color;
				ctx.textAlign = rtl ? 'right' : 'left';
				ctx.textBaseline = 'alphabetic';
				ctx.fillText(s.value, lx, face.y + face.h - 26 * u);
			});
		});

		// --- eğri
		const spY = tall ? gy + 2 * (ch + gap + 10 * u) + 30 * u : big.y + big.h + 70 * u;
		const spH = tall ? 210 * u : h - spY - 150 * u;
		rise(ctx, enter(7), 30 * u, () => {
			drawSpark(ctx, d.history, M + 8 * u, spY, inner - 16 * u, spH, {
				line: c.accent,
				raw: alpha(c.dim, 0.55),
				error: c.error,
				width: 7 * u,
				k: easeOutCubic(progress(t, 1.0, 2.4))
			});
		});

		// --- alt: adres
		rise(ctx, enter(8), 20 * u, () => {
			setFont(ctx, 500, 32 * u, MONO);
			ctx.fillStyle = c.dim;
			ctx.textAlign = m.align('left');
			ctx.textBaseline = 'alphabetic';
			ctx.fillText(d.url, m.x(M), h - (tall ? 80 : 46) * u);
			setFont(ctx, 500, 32 * u, SANS);
			ctx.textAlign = m.align('right');
			ctx.fillStyle = c.accent;
			ctx.fillText(d.labels.yourTurn, m.x(w - M), h - (tall ? 80 : 46) * u);
		});
	}
};

export type { CardData, CardStyle, Frame };
