// Hazır arka plan paketi: 8 prosedürel canvas animasyonu (ikili dosya yok, telif sorunu yok).
// Her çizim zamanın saf fonksiyonudur (aynı t → aynı kare) — dışa aktarımda kare kare doğru.
import { alpha, mix } from '../templates/draw.ts';
import { hash01 } from '../templates/layout.ts';

export type BackgroundId =
	| 'theme'
	| 'gradient'
	| 'starfield'
	| 'synthwave'
	| 'keyrain'
	| 'particles'
	| 'aurora'
	| 'neon'
	| 'confetti';

export interface BgPalette {
	bg: string;
	accent: string;
	accent2: string;
	text: string;
	error: string;
}

type Ctx = CanvasRenderingContext2D;
type Draw = (ctx: Ctx, t: number, w: number, h: number, p: BgPalette) => void;

const TAU = Math.PI * 2;

const theme: Draw = (ctx, _t, w, h, p) => {
	ctx.fillStyle = p.bg;
	ctx.fillRect(0, 0, w, h);
	const step = w / 38;
	ctx.fillStyle = alpha(p.text, 0.06);
	const s = Math.max(1.5, w / 540);
	for (let y = step / 2; y < h; y += step) {
		for (let x = step / 2; x < w; x += step) ctx.fillRect(x, y, s, s);
	}
	const g = ctx.createRadialGradient(w * 0.5, h * 0.35, 0, w * 0.5, h * 0.35, Math.max(w, h) * 0.7);
	g.addColorStop(0, alpha(p.accent, 0.16));
	g.addColorStop(1, alpha(p.accent, 0));
	ctx.fillStyle = g;
	ctx.fillRect(0, 0, w, h);
};

const gradient: Draw = (ctx, t, w, h, p) => {
	ctx.fillStyle = '#07060d';
	ctx.fillRect(0, 0, w, h);
	const blobs = [
		{ c: p.accent, r: 0.62, sp: 0.35, ph: 0 },
		{ c: '#6b2bff', r: 0.55, sp: -0.27, ph: 2 },
		{ c: '#ff2e7e', r: 0.5, sp: 0.22, ph: 4 },
		{ c: p.accent2, r: 0.42, sp: -0.4, ph: 1 }
	];
	const R = Math.max(w, h);
	for (const b of blobs) {
		const a = t * b.sp + b.ph;
		const x = w * (0.5 + 0.42 * Math.cos(a));
		const y = h * (0.5 + 0.38 * Math.sin(a * 1.3));
		const g = ctx.createRadialGradient(x, y, 0, x, y, R * b.r);
		g.addColorStop(0, alpha(b.c, 0.5));
		g.addColorStop(0.5, alpha(b.c, 0.16));
		g.addColorStop(1, alpha(b.c, 0));
		ctx.fillStyle = g;
		ctx.fillRect(0, 0, w, h);
	}
	// İnce film greni yerine ızgara dokusu: derinlik.
	ctx.fillStyle = 'rgba(255,255,255,0.035)';
	const step = w / 27;
	const s = Math.max(1, w / 700);
	for (let y = step / 2; y < h; y += step) for (let x = step / 2; x < w; x += step) ctx.fillRect(x, y, s, s);
};

const starfield: Draw = (ctx, t, w, h, p) => {
	ctx.fillStyle = '#05060c';
	ctx.fillRect(0, 0, w, h);
	const cx = w / 2;
	const cy = h * 0.42;
	const R = Math.hypot(w, h) * 0.6;
	const s = w / 1080;
	ctx.lineCap = 'round';
	for (let i = 0; i < 260; i++) {
		const a = hash01(i) * TAU;
		const sp = 0.12 + hash01(i + 999) * 0.25;
		const z = (hash01(i + 77) + t * sp) % 1;
		const d = z ** 2.2 * R;
		const d0 = Math.max(0, z - 0.04) ** 2.2 * R;
		const x = cx + Math.cos(a) * d;
		const y = cy + Math.sin(a) * d;
		ctx.strokeStyle = i % 9 === 0 ? alpha(p.accent, z) : `rgba(255,255,255,${0.15 + z * 0.85})`;
		ctx.lineWidth = (0.6 + z * 4) * s;
		ctx.beginPath();
		ctx.moveTo(cx + Math.cos(a) * d0, cy + Math.sin(a) * d0);
		ctx.lineTo(x, y);
		ctx.stroke();
	}
	const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 0.5);
	g.addColorStop(0, alpha(p.accent, 0.18));
	g.addColorStop(1, alpha(p.accent, 0));
	ctx.fillStyle = g;
	ctx.fillRect(0, 0, w, h);
};

const synthwave: Draw = (ctx, t, w, h, p) => {
	const horizon = h * 0.56;
	const sky = ctx.createLinearGradient(0, 0, 0, horizon);
	sky.addColorStop(0, '#0d0221');
	sky.addColorStop(0.6, '#2b0b4a');
	sky.addColorStop(1, '#7a1e6c');
	ctx.fillStyle = sky;
	ctx.fillRect(0, 0, w, horizon);
	// güneş
	const sr = w * 0.3;
	const sx = w / 2;
	const sy = horizon - sr * 0.35;
	ctx.save();
	ctx.beginPath();
	ctx.arc(sx, sy, sr, 0, TAU);
	ctx.clip();
	const sun = ctx.createLinearGradient(0, sy - sr, 0, sy + sr);
	sun.addColorStop(0, '#ffd23f');
	sun.addColorStop(0.55, '#ff6b6b');
	sun.addColorStop(1, '#c2187a');
	ctx.fillStyle = sun;
	ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
	ctx.fillStyle = '#2b0b4a';
	for (let i = 0; i < 7; i++) {
		const k = i / 7;
		const y = sy + sr * (0.05 + k * 0.95) + ((t * 18 * (w / 1080)) % (sr / 7));
		ctx.fillRect(sx - sr, y, sr * 2, (2 + k * 14) * (w / 1080));
	}
	ctx.restore();
	// zemin
	const ground = ctx.createLinearGradient(0, horizon, 0, h);
	ground.addColorStop(0, '#1a0633');
	ground.addColorStop(1, '#05010d');
	ctx.fillStyle = ground;
	ctx.fillRect(0, horizon, w, h - horizon);
	ctx.save();
	ctx.strokeStyle = mix(p.accent, '#ff2bd6', 0.5);
	ctx.lineWidth = Math.max(1, 3 * (w / 1080));
	ctx.shadowColor = ctx.strokeStyle;
	ctx.shadowBlur = 12 * (w / 1080);
	const vx = w / 2;
	for (let i = -14; i <= 14; i++) {
		ctx.beginPath();
		ctx.moveTo(vx + i * w * 0.02, horizon);
		ctx.lineTo(vx + i * w * 0.32, h);
		ctx.stroke();
	}
	const phase = (t * 0.9) % 1;
	for (let i = 0; i < 14; i++) {
		const z = (i + phase) / 14;
		const y = horizon + (h - horizon) * z ** 2.4;
		ctx.globalAlpha = Math.min(1, z * 3);
		ctx.beginPath();
		ctx.moveTo(0, y);
		ctx.lineTo(w, y);
		ctx.stroke();
	}
	ctx.restore();
	ctx.fillStyle = alpha('#ff2bd6', 0.25);
	ctx.fillRect(0, horizon - 2 * (w / 1080), w, 4 * (w / 1080));
};

const KEYS = 'asdfjkl;qwertyuiopzxcvbnm0123456789ğüşıöç'.split('');

const keyrain: Draw = (ctx, t, w, h, p) => {
	ctx.fillStyle = mix(p.bg, '#000000', 0.55);
	ctx.fillRect(0, 0, w, h);
	const size = w / 18;
	const cols = Math.ceil(w / size);
	ctx.font = `600 ${Math.round(size * 0.62)}px "JetBrains Mono", monospace`;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	for (let c = 0; c < cols; c++) {
		const sp = 0.25 + hash01(c * 31) * 0.55;
		const len = 6 + Math.floor(hash01(c * 7) * 12);
		const span = h / size + len;
		const head = ((hash01(c * 3) * span + t * sp * 10) % span) - len * 0;
		for (let j = 0; j < len; j++) {
			const row = Math.floor(head) - j;
			const y = row * size + size / 2;
			if (y < -size || y > h + size) continue;
			const k = 1 - j / len;
			const ch = KEYS[Math.floor(hash01(c * 101 + row * 13 + Math.floor(t * 3 + c)) * KEYS.length)];
			const x = c * size + size / 2;
			if (j === 0) {
				ctx.fillStyle = alpha(p.text, 0.95);
			} else {
				ctx.fillStyle = alpha(j % 5 === 0 ? p.accent2 : p.accent, k * 0.75);
			}
			ctx.fillText(ch, x, y);
		}
	}
};

const particles: Draw = (ctx, t, w, h, p) => {
	const g = ctx.createLinearGradient(0, 0, w, h);
	g.addColorStop(0, mix(p.bg, '#000000', 0.3));
	g.addColorStop(1, mix(p.bg, p.accent, 0.18));
	ctx.fillStyle = g;
	ctx.fillRect(0, 0, w, h);
	const n = 46;
	const pts: [number, number][] = [];
	for (let i = 0; i < n; i++) {
		const a = t * (0.15 + hash01(i) * 0.3) + hash01(i + 50) * TAU;
		const x = w * (hash01(i + 100) + 0.08 * Math.cos(a));
		const y = h * (hash01(i + 200) + 0.05 * Math.sin(a * 1.2));
		pts.push([x, y]);
	}
	const maxD = w * 0.22;
	ctx.lineWidth = Math.max(1, w / 700);
	for (let i = 0; i < n; i++) {
		for (let j = i + 1; j < n; j++) {
			const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
			if (d < maxD) {
				ctx.strokeStyle = alpha(p.accent, (1 - d / maxD) * 0.5);
				ctx.beginPath();
				ctx.moveTo(pts[i][0], pts[i][1]);
				ctx.lineTo(pts[j][0], pts[j][1]);
				ctx.stroke();
			}
		}
	}
	for (let i = 0; i < n; i++) {
		ctx.fillStyle = i % 4 === 0 ? p.accent2 : p.accent;
		ctx.beginPath();
		ctx.arc(pts[i][0], pts[i][1], (2 + hash01(i + 9) * 5) * (w / 1080), 0, TAU);
		ctx.fill();
	}
};

const aurora: Draw = (ctx, t, w, h, p) => {
	ctx.fillStyle = '#040814';
	ctx.fillRect(0, 0, w, h);
	ctx.save();
	ctx.globalCompositeOperation = 'lighter';
	const bands = [p.accent, mix(p.accent, '#4dffb5', 0.6), p.accent2, mix(p.accent, '#7a5cff', 0.6)];
	bands.forEach((col, b) => {
		const base = h * (0.22 + b * 0.13);
		const amp = h * 0.06;
		ctx.beginPath();
		const step = w / 40;
		ctx.moveTo(0, h);
		for (let x = 0; x <= w + step; x += step) {
			const y =
				base +
				Math.sin(x / w * 3.2 + t * (0.6 + b * 0.17) + b) * amp +
				Math.sin(x / w * 7.1 - t * 0.9 + b * 2) * amp * 0.35;
			ctx.lineTo(x, y);
		}
		ctx.lineTo(w, h);
		ctx.closePath();
		const g = ctx.createLinearGradient(0, base - amp, 0, base + h * 0.35);
		g.addColorStop(0, alpha(col, 0));
		g.addColorStop(0.08, alpha(col, 0.45));
		g.addColorStop(0.5, alpha(col, 0.08));
		g.addColorStop(1, alpha(col, 0));
		ctx.fillStyle = g;
		ctx.fill();
	});
	ctx.restore();
	for (let i = 0; i < 90; i++) {
		const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * (1 + hash01(i) * 2) + i));
		ctx.fillStyle = `rgba(255,255,255,${0.5 * tw})`;
		const s = (1 + hash01(i + 3) * 2) * (w / 1080);
		ctx.fillRect(hash01(i + 11) * w, hash01(i + 23) * h * 0.6, s, s);
	}
};

const neon: Draw = (ctx, t, w, h, p) => {
	ctx.fillStyle = '#07040f';
	ctx.fillRect(0, 0, w, h);
	const beat = (t * 2) % 1; // 120 bpm
	const pulse = Math.exp(-beat * 5);
	const cx = w / 2;
	const cy = h / 2;
	ctx.save();
	ctx.globalCompositeOperation = 'lighter';
	for (let i = 0; i < 9; i++) {
		const k = ((i / 9 + t * 0.18) % 1);
		const r = Math.max(w, h) * (0.08 + k * 0.75);
		const col = i % 2 ? p.accent : mix(p.accent2, '#ff2bd6', 0.4);
		ctx.strokeStyle = alpha(col, (1 - k) * (0.35 + pulse * 0.5));
		ctx.lineWidth = (6 + pulse * 10) * (w / 1080) * (1 - k * 0.5);
		const rw = r * (w / Math.max(w, h)) * 1.1;
		const rh = r * (h / Math.max(w, h)) * 1.1;
		ctx.beginPath();
		ctx.roundRect(cx - rw, cy - rh, rw * 2, rh * 2, rw * 0.18);
		ctx.stroke();
	}
	const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.5);
	g.addColorStop(0, alpha(p.accent, 0.12 + pulse * 0.2));
	g.addColorStop(1, alpha(p.accent, 0));
	ctx.fillStyle = g;
	ctx.fillRect(0, 0, w, h);
	ctx.restore();
};

const CONFETTI = ['#ff4d6d', '#ffd23f', '#3ddc97', '#4dabff', '#b06bff', '#ff8c42'];

const confetti: Draw = (ctx, t, w, h, p) => {
	const g = ctx.createLinearGradient(0, 0, 0, h);
	g.addColorStop(0, mix(p.bg, '#000000', 0.2));
	g.addColorStop(1, mix(p.bg, p.accent, 0.25));
	ctx.fillStyle = g;
	ctx.fillRect(0, 0, w, h);
	const s = w / 1080;
	for (let i = 0; i < 140; i++) {
		const sp = 0.08 + hash01(i) * 0.12;
		const y = ((hash01(i + 5) + t * sp) % 1.1) * h * 1.0 - h * 0.05;
		const x = hash01(i + 9) * w + Math.sin(t * 2 + i) * 30 * s;
		const rot = t * (2 + hash01(i + 2) * 4) + i;
		const cw = (14 + hash01(i + 3) * 16) * s;
		const ch = cw * 0.45;
		ctx.save();
		ctx.translate(x, y);
		ctx.rotate(rot);
		ctx.scale(1, Math.cos(rot * 1.7));
		ctx.fillStyle = i % 7 === 0 ? p.accent : CONFETTI[i % CONFETTI.length];
		ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
		ctx.restore();
	}
};

const DRAWS: Record<BackgroundId, Draw> = {
	theme,
	gradient,
	starfield,
	synthwave,
	keyrain,
	particles,
	aurora,
	neon,
	confetti
};

export const BACKGROUND_IDS = Object.keys(DRAWS) as BackgroundId[];

export function drawBackground(
	ctx: Ctx,
	id: BackgroundId,
	t: number,
	w: number,
	h: number,
	p: BgPalette
): void {
	ctx.save();
	(DRAWS[id] ?? theme)(ctx, t, w, h, p);
	ctx.restore();
}
