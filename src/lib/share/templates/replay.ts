// Replay: yazılan metin tuş günlüğünden canlı yeniden yazılır, wpm sayacı akar; sonda kapanış
// kartı. Rakiplerde olmayan kanca. RTL test dillerinde kelimeler sağdan sola dizilir ve kelime
// bütün çizilir (Arapça bitişmesi bozulmasın); yazılan kısım kırpma ile boyanır.
import type { WordState } from '#lib/engine/types.ts';
import {
	DISPLAY,
	MONO,
	SANS,
	TEXT,
	alpha,
	brand,
	drawSpark,
	ellipsize,
	fitFont,
	glassPanel,
	pill,
	setFont,
	shadowText
} from './draw.ts';
import type { Ctx } from './draw.ts';
import {
	easeOutBack,
	firstVisibleLine,
	isTall,
	mirror,
	progress,
	replayTiming,
	speedLabel,
	unit,
	wpmAt,
	wrapWords
} from './layout.ts';
import type { CardData, Template } from './types.ts';

const FILLER = '…';

interface Colors {
	text: string;
	dim: string;
	error: string;
	extra: string;
	caret: string;
}

/** Bir kelimenin görünen metni: hedef + fazla yazılan harfler. */
export function wordDisplay(w: Pick<WordState, 'target' | 'typed'>): string {
	return w.target + w.typed.slice(w.target.length);
}

function drawWordLtr(ctx: Ctx, w: WordState, x: number, y: number, col: Colors): number {
	const shown = wordDisplay(w);
	let cx = x;
	const chars = [...shown];
	for (let i = 0; i < chars.length; i++) {
		const st = w.chars[i] ?? 'pending';
		ctx.fillStyle =
			st === 'correct'
				? col.text
				: st === 'incorrect'
					? col.error
					: st === 'extra'
						? col.extra
						: st === 'missed'
							? alpha(col.error, 0.55)
							: col.dim;
		ctx.fillText(chars[i], cx, y);
		cx += ctx.measureText(chars[i]).width;
	}
	return cx - x;
}

function drawWordRtl(ctx: Ctx, w: WordState, right: number, y: number, h: number, col: Colors) {
	const shown = wordDisplay(w);
	const full = ctx.measureText(shown).width;
	ctx.textAlign = 'right';
	ctx.fillStyle = col.dim;
	ctx.fillText(shown, right, y);
	const typedLen = Math.min(w.typed.length, shown.length);
	if (typedLen === 0) return;
	const pre = typedLen >= shown.length ? full : ctx.measureText(shown.slice(0, typedLen)).width;
	const bad = w.chars.some((s) => s === 'incorrect' || s === 'extra');
	ctx.save();
	ctx.beginPath();
	ctx.rect(right - pre, y - h, pre, h * 2);
	ctx.clip();
	ctx.fillStyle = bad ? col.error : col.text;
	ctx.fillText(shown, right, y);
	ctx.restore();
}

function drawText(
	ctx: Ctx,
	d: CardData,
	ms: number,
	box: { x: number; y: number; w: number; h: number },
	size: number,
	lines: number,
	col: Colors,
	blink: boolean
): void {
	const feed = d.replay;
	if (!feed) return;
	const view = feed.at(ms);
	const rtl = d.textDir === 'rtl';
	const words = view.words.slice(0, Math.min(view.words.length, view.index + 60)).filter((w) => w.target !== FILLER || w.typed.length > 0);
	setFont(ctx, 400, size, TEXT);
	ctx.direction = d.textDir;
	ctx.textBaseline = 'alphabetic';
	const space = ctx.measureText(' ').width;
	const widths = words.map((w) => ctx.measureText(wordDisplay(w)).width);
	const wrapped = wrapWords(widths, box.w, space);
	const lineOf = (wi: number) => wrapped.findIndex((l) => l.includes(wi));
	const active = Math.max(0, Math.min(view.index, words.length - 1));
	const first = firstVisibleLine(Math.max(0, lineOf(active)), wrapped.length, lines);
	const lh = size * 1.5;
	ctx.save();
	ctx.beginPath();
	ctx.rect(box.x - size, box.y - size * 0.2, box.w + size * 2, lh * lines + size * 0.4);
	ctx.clip();
	for (let li = first; li < Math.min(wrapped.length, first + lines); li++) {
		const y = box.y + (li - first) * lh + size * 1.05;
		let x = rtl ? box.x + box.w : box.x;
		for (const wi of wrapped[li]) {
			const w = words[wi];
			if (rtl) {
				drawWordRtl(ctx, w, x, y, size, col);
				if (wi === active && blink) {
					const shown = wordDisplay(w);
					const pre = ctx.measureText(shown.slice(0, Math.min(w.typed.length, shown.length))).width;
					caret(ctx, x - pre, y, size, col.caret);
				}
				x -= widths[wi] + space;
			} else {
				ctx.textAlign = 'left';
				drawWordLtr(ctx, w, x, y, col);
				if (wi === active && blink) {
					const shown = wordDisplay(w);
					const pre = ctx.measureText(shown.slice(0, Math.min(w.typed.length, shown.length))).width;
					caret(ctx, x + pre, y, size, col.caret);
				}
				x += widths[wi] + space;
			}
		}
	}
	ctx.restore();
}

function caret(ctx: Ctx, x: number, y: number, size: number, color: string) {
	ctx.save();
	ctx.fillStyle = color;
	ctx.shadowColor = color;
	ctx.shadowBlur = size * 0.4;
	ctx.fillRect(x - size * 0.04, y - size * 0.95, Math.max(2, size * 0.075), size * 1.15);
	ctx.restore();
}

export const replay: Template = {
	id: 'replay',
	duration: (d) => replayTiming(d.duration).total,
	drawFrame(ctx, frame, d, style) {
		const { w, h } = frame;
		const u = unit(w);
		const tall = isTall(w, h);
		const rtl = d.uiDir === 'rtl';
		const m = mirror(w, rtl);
		const c = { ...style.colors, accent: style.accent };
		const timing = replayTiming(d.duration);
		const ts = frame.duration / timing.total;
		const t = frame.t / ts;
		const M = 64 * u;
		const inner = w - 2 * M;
		const sh = style.busyBackground ? 24 * u : 0;
		ctx.direction = d.uiDir;

		// Tekrar saati (kaynak test ms'i)
		const kRep = progress(t, 0.4, 0.4 + timing.replaySec);
		const srcMs = kRep * d.duration * 1000;
		const outro = progress(t, 0.4 + timing.replaySec, 0.4 + timing.replaySec + 0.6);

		// --- üst
		const top = tall ? 140 * u : 80 * u;
		brand(ctx, m.x(M), top, 68 * u, {
			ink: c.text,
			accent: c.accent2,
			cap: c.surface,
			edge: c.edge,
			name: d.siteName,
			align: rtl ? 'right' : 'left'
		});
		setFont(ctx, 500, 28 * u, MONO);
		const pillW = pill(ctx, ellipsize(ctx, d.modeLabel, inner * 0.5), m.x(w - M), top - 27 * u, 28 * u, {
			bg: alpha(c.bg, 0.75),
			fg: c.text,
			align: rtl ? 'left' : 'right',
			weight: 500,
			font: MONO
		});
		const sp = speedLabel(timing.speed);
		pill(ctx, `▶ ${d.labels.replay}${sp ? ' ' + sp : ''}`, m.x(w - M - pillW - 14 * u), top - 27 * u, 28 * u, {
			bg: c.accent,
			fg: c.bg,
			align: rtl ? 'left' : 'right',
			weight: 700
		});

		// --- canlı sayaç
		const liveY = tall ? 300 * u : 165 * u;
		const live = Math.round(outro > 0 ? d.wpm : wpmAt(d.history, srcMs / 1000));
		const fade = 1 - outro;
		if (fade > 0) {
			ctx.save();
			ctx.globalAlpha = fade;
			const liveSize = (tall ? 230 : 150) * u;
			setFont(ctx, 900, liveSize, DISPLAY);
			ctx.fillStyle = c.text;
			ctx.textAlign = m.align('left');
			ctx.textBaseline = 'alphabetic';
			const numW = ctx.measureText(String(live)).width;
			ctx.save();
			ctx.shadowColor = alpha(c.accent, 0.6);
			ctx.shadowBlur = 40 * u;
			ctx.fillText(String(live), m.x(M), liveY + liveSize * 0.78);
			ctx.restore();
			setFont(ctx, 800, liveSize * 0.3, DISPLAY);
			ctx.fillStyle = c.accent;
			shadowText(ctx, d.labels.wpm, m.x(M + numW + 18 * u), liveY + liveSize * 0.78, sh);
			// zaman
			const sec = (srcMs / 1000).toFixed(1);
			setFont(ctx, 500, 40 * u, MONO);
			ctx.fillStyle = alpha(c.text, 0.8);
			ctx.textAlign = m.align('right');
			// Sayısal metin RTL arayüzde de soldan sağa (yoksa "6.2 / 17s" ters dizilir).
			ctx.direction = 'ltr';
			shadowText(ctx, `${sec} / ${Math.round(d.duration)}s`, m.x(w - M), liveY + liveSize * 0.78, sh);
			ctx.direction = d.uiDir;
			// ilerleme
			const barY = liveY + liveSize + 6 * u;
			ctx.fillStyle = alpha(c.text, 0.14);
			ctx.beginPath();
			ctx.roundRect(M, barY, inner, 10 * u, 5 * u);
			ctx.fill();
			ctx.fillStyle = c.accent;
			ctx.beginPath();
			const bw = Math.max(10 * u, inner * kRep);
			ctx.roundRect(rtl ? M + inner - bw : M, barY, bw, 10 * u, 5 * u);
			ctx.fill();
			ctx.restore();
		}

		// --- metin paneli
		const panelY = tall ? 640 * u : 380 * u;
		const panelH = tall ? 820 * u : 470 * u;
		const size = (tall ? 62 : 46) * u;
		const lines = tall ? 7 : 5;
		ctx.save();
		ctx.globalAlpha = 1 - outro;
		glassPanel(ctx, M, panelY, inner, panelH, 34 * u, alpha(c.bg, style.busyBackground ? 0.9 : 0.7), {
			shadow: 40 * u
		});
		const pad = 48 * u;
		if (d.replay) {
			const blink = srcMs <= 0 || kRep >= 1 ? Math.floor(t * 2) % 2 === 0 : true;
			drawText(
				ctx,
				d,
				srcMs,
				{ x: M + pad, y: panelY + pad * 0.7, w: inner - pad * 2, h: panelH - pad * 2 },
				size,
				lines,
				{ text: c.text, dim: alpha(c.dim, 0.75), error: c.error, extra: alpha(c.error, 0.6), caret: c.accent },
				blink
			);
		} else {
			drawSpark(ctx, d.history, M + pad, panelY + pad, inner - pad * 2, panelH - pad * 2, {
				line: c.accent,
				raw: alpha(c.dim, 0.5),
				width: 7 * u,
				k: kRep
			});
		}
		ctx.restore();

		// --- canlı eğri (dikeyde panelin altı)
		if (tall && d.replay && fade > 0) {
			ctx.save();
			ctx.globalAlpha = fade;
			drawSpark(ctx, d.history, M + 8 * u, panelY + panelH + 150 * u, inner - 16 * u, 130 * u, {
				line: c.accent,
				raw: alpha(c.text, 0.25),
				error: c.error,
				width: 6 * u,
				k: kRep
			});
			ctx.restore();
		}

		// --- kapanış kartı
		if (outro > 0) {
			ctx.save();
			ctx.fillStyle = alpha('#000000', 0.25 * outro);
			ctx.fillRect(0, 0, w, h);
			const k = easeOutBack(outro);
			const cy = tall ? h * 0.44 : h * 0.47;
			ctx.translate(w / 2, cy);
			ctx.scale(k, k);
			const txt = String(Math.round(d.wpm));
			const size2 = fitFont(ctx, txt, 900, DISPLAY, (tall ? 480 : 340) * u, inner);
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.shadowColor = alpha(c.accent, 0.9);
			ctx.shadowBlur = 70 * u;
			ctx.fillStyle = d.failed ? c.error : c.text;
			ctx.fillText(txt, 0, 0);
			ctx.shadowBlur = 0;
			setFont(ctx, 900, 96 * u, DISPLAY);
			ctx.fillStyle = c.accent;
			ctx.letterSpacing = `${14 * u}px`;
			ctx.fillText(d.labels.wpm.toUpperCase(), 7 * u, size2 * 0.5 + 40 * u);
			ctx.letterSpacing = '0px';
			setFont(ctx, 700, 54 * u, SANS);
			ctx.fillStyle = c.accent2;
			shadowText(ctx, `${d.accText} ${d.labels.accuracy}`, 0, size2 * 0.5 + 175 * u, sh);
			if (d.isPb && !d.failed) {
				pill(ctx, `🔥 ${d.labels.newPb}`, 0, -size2 * 0.5 - 110 * u, 40 * u, {
					bg: c.accent2,
					fg: c.bg,
					align: 'center',
					weight: 700
				});
			}
			ctx.restore();
		}

		// --- alt: başlık + adres
		const footY = h - (tall ? 110 : 56) * u;
		if (d.caption && outro === 0) {
			fitFont(ctx, d.caption, 600, SANS, (tall ? 50 : 38) * u, inner);
			ctx.fillStyle = c.text;
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			shadowText(ctx, d.caption, w / 2, panelY + panelH + (tall ? 70 : 40) * u, sh + 4 * u);
		}
		ctx.save();
		const kc = outro > 0 ? outro : 1;
		ctx.globalAlpha = kc;
		if (outro > 0) {
			setFont(ctx, 800, (tall ? 70 : 52) * u, DISPLAY);
			ctx.fillStyle = c.text;
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			shadowText(ctx, d.labels.yourTurn, w / 2, footY - (tall ? 90 : 66) * u, sh + 6 * u);
		}
		setFont(ctx, 500, 32 * u, MONO);
		ctx.fillStyle = outro > 0 ? c.accent : alpha(c.text, 0.75);
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		shadowText(ctx, d.url, w / 2, footY, sh);
		ctx.restore();
	}
};
