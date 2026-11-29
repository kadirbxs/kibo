// Hype: dev wpm sayacı, vuruş anında patlama + hız çizgileri, iri doğruluk ve kışkırtıcı çağrı.
import { DISPLAY, MONO, SANS, alpha, brand, ellipsize, fitFont, pill, setFont, shadowText } from './draw.ts';
import type { Ctx } from './draw.ts';
import {
	countUp,
	easeOutBack,
	easeOutCubic,
	hash01,
	isTall,
	mirror,
	progress,
	unit
} from './layout.ts';
import type { Template } from './types.ts';

/** Sayaç bitiş anı (6 sn'lik ölçekte). */
const LAND = 1.9;

function burst(ctx: Ctx, cx: number, cy: number, k: number, r: number, color: string): void {
	if (k <= 0 || k >= 1) return;
	const e = easeOutCubic(k);
	ctx.save();
	ctx.globalAlpha = (1 - k) * 0.9;
	ctx.strokeStyle = color;
	ctx.lineWidth = r * 0.04 * (1 - k) + 1;
	ctx.beginPath();
	ctx.arc(cx, cy, r * (0.4 + e * 0.9), 0, Math.PI * 2);
	ctx.stroke();
	// Işınlar
	ctx.lineCap = 'round';
	for (let i = 0; i < 18; i++) {
		const a = (i / 18) * Math.PI * 2 + hash01(i) * 0.3;
		const r0 = r * (0.55 + e * 0.6);
		const r1 = r0 + r * (0.15 + hash01(i + 40) * 0.25) * (1 - k);
		ctx.beginPath();
		ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.7);
		ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.7);
		ctx.stroke();
	}
	ctx.restore();
}

function speedLines(ctx: Ctx, w: number, cy: number, band: number, t: number, color: string, u: number) {
	ctx.save();
	ctx.lineCap = 'round';
	for (let i = 0; i < 26; i++) {
		const y = cy + (hash01(i * 7) - 0.5) * band;
		const len = (120 + hash01(i * 13) * 380) * u;
		const speed = (900 + hash01(i * 3) * 1600) * u;
		const x = ((hash01(i * 5) * (w + len) + t * speed) % (w + len)) - len;
		ctx.globalAlpha = 0.08 + hash01(i * 11) * 0.18;
		ctx.strokeStyle = color;
		ctx.lineWidth = (3 + hash01(i * 17) * 6) * u;
		ctx.beginPath();
		ctx.moveTo(x, y);
		ctx.lineTo(x + len, y);
		ctx.stroke();
	}
	ctx.restore();
}

export const hype: Template = {
	id: 'hype',
	duration: () => 6,
	drawFrame(ctx, frame, d, style) {
		const { w, h } = frame;
		const u = unit(w);
		const tall = isTall(w, h);
		const rtl = d.uiDir === 'rtl';
		const m = mirror(w, rtl);
		const c = { ...style.colors, accent: style.accent };
		const ts = Math.min(1, frame.duration / 6);
		const t = frame.t / ts;
		ctx.direction = d.uiDir;
		const M = 72 * u;
		const inner = w - 2 * M;
		const sh = style.busyBackground ? 28 * u : 0;

		// --- üst: marka + mod
		const top = tall ? 150 * u : 90 * u;
		const kTop = easeOutCubic(progress(t, 0, 0.5));
		ctx.save();
		ctx.globalAlpha = kTop;
		brand(ctx, m.x(M), top, 72 * u, {
			ink: c.text,
			accent: c.accent2,
			cap: c.surface,
			edge: c.edge,
			name: d.siteName,
			align: rtl ? 'right' : 'left'
		});
		setFont(ctx, 500, 30 * u, MONO);
		pill(ctx, ellipsize(ctx, d.modeLabel, inner * 0.55), m.x(w - M), top - 29 * u, 30 * u, {
			bg: alpha(c.bg, 0.72),
			fg: c.text,
			align: rtl ? 'left' : 'right',
			weight: 500,
			font: MONO
		});
		ctx.restore();

		// --- başlık / PB vurgusu
		const headY = tall ? 420 * u : 200 * u;
		const kHead = easeOutBack(progress(t, 0.15, 0.65));
		if (kHead > 0) {
			ctx.save();
			ctx.translate(w / 2, headY);
			ctx.scale(kHead, kHead);
			if (d.isPb && !d.failed) {
				const flash = 0.85 + 0.15 * Math.sin(t * 9);
				const label =
					d.pbDiff != null && d.pbDiff > 0
						? `${d.labels.newPb}  +${Math.round(d.pbDiff)}`
						: d.labels.newPb;
				ctx.globalAlpha = flash;
				pill(ctx, `🔥 ${label}`, 0, -40 * u, 44 * u, {
					bg: c.accent2,
					fg: c.bg,
					align: 'center',
					weight: 700
				});
			} else if (d.caption) {
				const s = fitFont(ctx, d.caption, 700, SANS, 70 * u, inner);
				ctx.fillStyle = c.text;
				ctx.textAlign = 'center';
				ctx.textBaseline = 'middle';
				shadowText(ctx, d.caption, 0, 0, sh + 2 * u);
				void s;
			} else if (d.failed) {
				pill(ctx, d.labels.failed, 0, -40 * u, 44 * u, {
					bg: c.error,
					fg: c.bg,
					align: 'center',
					weight: 700
				});
			}
			ctx.restore();
		}
		if (d.isPb && d.caption) {
			// PB rozeti varken başlık altına küçük
			ctx.save();
			ctx.globalAlpha = easeOutCubic(progress(t, 0.5, 0.9));
			fitFont(ctx, d.caption, 600, SANS, 50 * u, inner);
			ctx.fillStyle = c.text;
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			shadowText(ctx, d.caption, w / 2, headY + 90 * u, sh + 2 * u);
			ctx.restore();
		}

		// --- dev sayaç
		const cy = tall ? 850 * u : 450 * u;
		const finalTxt = String(Math.round(d.wpm));
		const size = fitFont(ctx, finalTxt, 900, DISPLAY, (tall ? 560 : 360) * u, inner + 20 * u);
		const kLand = progress(t, LAND, LAND + 0.5);
		const n = countUp(d.wpm, t, 0.2, LAND);
		speedLines(ctx, w, cy, size * 0.9, t, c.accent, u);
		burst(ctx, w / 2, cy, kLand, size * 0.95, c.accent);
		const punch = t < LAND ? 0.88 + 0.12 * easeOutCubic(progress(t, 0.2, LAND)) : 1 + 0.18 * (1 - easeOutBack(kLand, 3));
		const shake = t >= LAND && kLand < 1 ? Math.sin(t * 80) * (1 - kLand) * 14 * u : 0;
		ctx.save();
		ctx.translate(w / 2 + shake, cy);
		ctx.scale(punch, punch);
		setFont(ctx, 900, size, DISPLAY);
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		// Arka "yankı" katmanları
		ctx.fillStyle = alpha(c.accent, 0.22);
		ctx.fillText(String(n), 10 * u, 14 * u);
		ctx.shadowColor = alpha(c.accent, 0.85);
		ctx.shadowBlur = 60 * u * (0.5 + 0.5 * (t >= LAND ? 1 - kLand * 0.6 : 0.3));
		ctx.fillStyle = d.failed ? c.error : c.text;
		ctx.fillText(String(n), 0, 0);
		ctx.restore();

		// "WPM"
		const kUnit = easeOutBack(progress(t, 0.4, 0.9));
		ctx.save();
		ctx.translate(w / 2, cy + size * 0.36 + (tall ? 100 : 60) * u);
		ctx.scale(kUnit, kUnit);
		setFont(ctx, 900, (tall ? 120 : 88) * u, DISPLAY);
		ctx.letterSpacing = `${18 * u}px`;
		ctx.fillStyle = c.accent;
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		shadowText(ctx, d.labels.wpm.toUpperCase(), 9 * u, 0, sh);
		ctx.restore();
		ctx.letterSpacing = '0px';

		// --- doğruluk + çipler
		const accY = tall ? 1400 * u : 800 * u;
		const kAcc = easeOutCubic(progress(t, LAND + 0.1, LAND + 0.6));
		if (kAcc > 0) {
			ctx.save();
			ctx.globalAlpha = kAcc;
			ctx.translate(0, (1 - kAcc) * 40 * u);
			const accSize = tall ? 150 : 100;
			setFont(ctx, 900, accSize * u, DISPLAY);
			const accW = ctx.measureText(d.accText).width;
			setFont(ctx, 600, 44 * u, SANS);
			const labW = ctx.measureText(d.labels.accuracy).width;
			const total = accW + 24 * u + labW;
			const x0 = w / 2 - total / 2;
			setFont(ctx, 900, accSize * u, DISPLAY);
			ctx.fillStyle = c.accent2;
			ctx.textBaseline = 'alphabetic';
			ctx.textAlign = 'left';
			const ax = rtl ? x0 + labW + 24 * u : x0;
			shadowText(ctx, d.accText, ax, accY, sh);
			setFont(ctx, 600, 44 * u, SANS);
			ctx.fillStyle = c.text;
			shadowText(ctx, d.labels.accuracy, rtl ? x0 : x0 + accW + 24 * u, accY, sh);
			ctx.restore();
		}
		const chips = [
			`${d.labels.raw} ${Math.round(d.raw)}`,
			`${d.labels.consistency} ${d.consText}`,
			d.timeText
		];
		const chipY = accY + (tall ? 60 : 26) * u;
		setFont(ctx, 600, 34 * u, SANS);
		const pad = 0.75 * 34 * u * 2;
		const widths = chips.map((s) => ctx.measureText(s).width + pad);
		const gap = 20 * u;
		const rowW = widths.reduce((a, b) => a + b, 0) + gap * (chips.length - 1);
		let cx = w / 2 - rowW / 2;
		const order = rtl ? [...chips.keys()].reverse() : [...chips.keys()];
		for (const [j, i] of order.entries()) {
			const k = easeOutBack(progress(t, LAND + 0.35 + j * 0.1, LAND + 0.75 + j * 0.1));
			if (k > 0) {
				ctx.save();
				ctx.translate(cx + widths[i] / 2, chipY + 32 * u);
				ctx.scale(k, k);
				pill(ctx, chips[i], 0, -32 * u, 34 * u, {
					bg: alpha(c.surface, 0.88),
					fg: c.text,
					align: 'center',
					weight: 600
				});
				ctx.restore();
			}
			cx += widths[i] + gap;
		}

		// --- alt çağrı
		const kCta = easeOutCubic(progress(t, LAND + 0.9, LAND + 1.4));
		if (kCta > 0) {
			const ctaY = tall ? h - 270 * u : h - 120 * u;
			ctx.save();
			ctx.globalAlpha = kCta;
			const wobble = 1 + 0.03 * Math.sin(t * 5);
			ctx.translate(w / 2, ctaY);
			ctx.scale(wobble, wobble);
			fitFont(ctx, d.labels.yourTurn, 800, DISPLAY, (tall ? 76 : 58) * u, inner);
			ctx.fillStyle = c.text;
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			shadowText(ctx, d.labels.yourTurn, 0, 0, sh + 6 * u);
			ctx.restore();
			ctx.save();
			ctx.globalAlpha = kCta;
			setFont(ctx, 500, 34 * u, MONO);
			ctx.fillStyle = c.accent;
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			shadowText(ctx, d.url, w / 2, ctaY + (tall ? 90 : 70) * u, sh);
			ctx.restore();
		}
	}
};
