// Hype (axiom tarzı PnL kartı): sağ üstte marka + adres, sol altta dev wpm sayacı (vuruş anında
// patlama + hız çizgileri), PB rozeti, doğruluk · süre ve mod etiketi. Arka plan görünür kalır.
import { alpha, cornerBrand, drawInfo, infoLayout, infoScrim, type InfoBlock } from './draw.ts';
import type { Ctx } from './draw.ts';
import {
	countUp,
	easeOutBack,
	easeOutCubic,
	frameInsets,
	hash01,
	isTall,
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

function speedLines(ctx: Ctx, w: number, cy: number, band: number, t: number, color: string, u: number, fade = 1) {
	if (fade <= 0) return;
	ctx.save();
	ctx.lineCap = 'round';
	for (let i = 0; i < 26; i++) {
		const y = cy + (hash01(i * 7) - 0.5) * band;
		const len = (120 + hash01(i * 13) * 380) * u;
		const speed = (900 + hash01(i * 3) * 1600) * u;
		const x = ((hash01(i * 5) * (w + len) + t * speed) % (w + len)) - len;
		ctx.globalAlpha = (0.08 + hash01(i * 11) * 0.18) * fade;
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
		const c = { ...style.colors, accent: style.accent };
		// Zamanlar 6 sn'ye göre; kısa animasyonda (GIF) orantılı sıkışır, sonra son karede durur.
		const A = Math.max(0.01, frame.animDuration);
		const ts = Math.min(1, A / 6);
		const t = Math.min(frame.t, A) / ts;
		ctx.direction = d.uiDir;
		const { M, top, bottom } = frameInsets(w, h);
		const sh = style.busyBackground ? 22 * u : 6 * u;

		// --- sağ üst: marka + adres
		ctx.save();
		ctx.globalAlpha = easeOutCubic(progress(t, 0, 0.5));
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
		ctx.restore();

		// --- sol alt: bilgi bloğu
		const n = countUp(d.wpm, t, 0.2, LAND);
		const badge =
			d.isPb && !d.failed
				? {
						text: `🔥 ${d.pbDiff != null && d.pbDiff > 0 ? `${d.labels.newPb}  +${Math.round(d.pbDiff)}` : d.labels.newPb}`,
						bg: c.accent2,
						fg: c.bg
					}
				: d.failed
					? { text: d.labels.failed, bg: c.error, fg: c.bg }
					: null;
		const info: InfoBlock = {
			x: rtl ? w - M : M,
			bottom,
			maxW: w - 2 * M,
			u,
			rtl,
			shadow: sh,
			value: String(n),
			finalValue: String(Math.round(d.wpm)),
			valueSize: (tall ? 400 : 300) * u,
			valueColor: d.failed ? c.error : c.text,
			glow: alpha(c.accent, 0.7),
			unit: d.labels.wpm.toUpperCase(),
			unitColor: c.accent,
			badge,
			caption: d.caption,
			captionColor: c.text,
			stats: `${d.accText} ${d.labels.accuracy}  ·  ${d.timeText}`,
			statsColor: c.text,
			mode: d.modeLabel,
			modeColor: alpha(c.text, 0.75)
		};
		const L = infoLayout(ctx, info);
		infoScrim(ctx, w, h, L.top, rtl, style.busyBackground ? 0.62 : 0.3);

		// Sayı bandında hız çizgileri ve vuruş patlaması
		const kLand = progress(t, LAND, LAND + 0.5);
		const cy = L.valueBase - L.valueSize * 0.37;
		const cx = rtl ? info.x - L.valueW / 2 : info.x + L.valueW / 2;
		speedLines(ctx, w, cy, L.valueSize * 0.8, t, c.accent, u, 1 - progress(t, LAND, LAND + 1.2));
		burst(ctx, cx, cy, kLand, L.valueSize * 0.8, c.accent);
		const punch =
			t < LAND
				? 0.9 + 0.1 * easeOutCubic(progress(t, 0.2, LAND))
				: 1 + 0.12 * (1 - easeOutBack(kLand, 3));
		const shake = t >= LAND && kLand < 1 ? Math.sin(t * 80) * (1 - kLand) * 10 * u : 0;
		ctx.save();
		ctx.translate(shake, 0);
		drawInfo(ctx, info, L, {
			caption: easeOutCubic(progress(t, 0.1, 0.6)),
			badge: easeOutBack(progress(t, LAND, LAND + 0.4)),
			value: easeOutCubic(progress(t, 0.05, 0.4)),
			scale: punch,
			stats: easeOutCubic(progress(t, LAND + 0.15, LAND + 0.6)),
			mode: easeOutCubic(progress(t, LAND + 0.3, LAND + 0.8))
		});
		ctx.restore();
	}
};
