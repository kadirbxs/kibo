// Replay: yazılan metin tuş günlüğünden canlı yeniden yazılır, sol alttaki wpm sayacı akar; sonda
// kapanış bilgileri belirir
// (sol altta son wpm, rekor, doğruluk). Rakiplerde olmayan kanca. RTL test dillerinde kelimeler sağdan sola dizilir ve kelime
// bütün çizilir (Arapça bitişmesi bozulmasın); yazılan kısım kırpma ile boyanır.
import type { WordState } from '#lib/engine/types.ts';
import {
	MONO,
	TEXT,
	alpha,
	cornerBrand,
	drawInfo,
	drawSpark,
	glassPanel,
	infoLayout,
	infoScrim,
	pill,
	setFont,
	shadowText,
	type InfoBlock
} from './draw.ts';
import type { Ctx } from './draw.ts';
import {
	easeOutBack,
	easeOutCubic,
	firstVisibleLine,
	frameInsets,
	isTall,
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
		const c = { ...style.colors, accent: style.accent };
		const timing = replayTiming(d.duration);
		// Animasyon kendi süresine ölçeklenir; sonrasında bitmiş metin ve son wpm'de durur.
		const A = Math.max(0.01, frame.animDuration);
		const ts = A / timing.total;
		const t = Math.min(frame.t, A) / ts;
		const { M, top, bottom } = frameInsets(w, h);
		const inner = w - 2 * M;
		const sh = style.busyBackground ? 22 * u : 6 * u;
		ctx.direction = d.uiDir;

		// Tekrar saati (kaynak test ms'i)
		const kRep = progress(t, 0.4, 0.4 + timing.replaySec);
		const srcMs = kRep * d.duration * 1000;
		const outro = progress(t, 0.4 + timing.replaySec, 0.4 + timing.replaySec + 0.6);

		// --- sol alt bilgi bloğu (ölçüm önce: karartma metin panelinden önce çizilsin)
		const live = Math.round(outro > 0 ? d.wpm : wpmAt(d.history, srcMs / 1000));
		const badge =
			d.isPb && !d.failed
				? { text: `🔥 ${d.labels.newPb}`, bg: c.accent2, fg: c.bg }
				: d.failed
					? { text: d.labels.failed, bg: c.error, fg: c.bg }
					: null;
		const info: InfoBlock = {
			x: rtl ? w - M : M,
			bottom,
			maxW: inner,
			u,
			rtl,
			shadow: sh,
			value: String(live),
			finalValue: String(Math.max(live, Math.round(d.wpm))),
			valueSize: (tall ? 300 : 220) * u,
			valueColor: outro > 0 && d.failed ? c.error : c.text,
			glow: alpha(c.accent, 0.6),
			unit: d.labels.wpm.toUpperCase(),
			unitColor: c.accent,
			badge: tall ? badge : null,
			caption: tall ? d.caption : '',
			captionColor: c.text,
			stats: `${d.accText} ${d.labels.accuracy}  ·  ${d.timeText}`,
			statsColor: c.text,
			mode: d.modeLabel,
			modeColor: alpha(c.text, 0.75)
		};
		const L = infoLayout(ctx, info);
		infoScrim(ctx, w, h, L.top, rtl, style.busyBackground ? 0.6 : 0.28);

		// --- üst: sağda marka + adres, solda "▶ tekrar" etiketi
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
		const sp = speedLabel(timing.speed);
		ctx.save();
		if (style.busyBackground) {
			ctx.shadowColor = 'rgba(0,0,0,0.4)';
			ctx.shadowBlur = sh;
		}
		pill(ctx, `▶ ${d.labels.replay}${sp ? ' ' + sp : ''}`, rtl ? w - M : M, top - 27 * u, 28 * u, {
			bg: c.accent,
			fg: c.bg,
			align: rtl ? 'right' : 'left',
			weight: 700
		});
		ctx.restore();

		// --- metin paneli (üst/orta)
		const panelY = top + (tall ? 130 : 95) * u;
		const size = (tall ? 58 : 40) * u;
		const lines = tall ? 7 : 5;
		const pad = (tall ? 46 : 34) * u;
		const panelH = lines * size * 1.5 + pad * 1.4 + size * 0.3;
		glassPanel(ctx, M, panelY, inner, panelH, 30 * u, alpha(c.bg, style.busyBackground ? 0.82 : 0.7), {
			shadow: 40 * u
		});
		if (d.replay) {
			// Bitince imleç yanıp söner (kare zamanına göre; animasyon sonrasında da).
			const blink = srcMs <= 0 || kRep >= 1 ? Math.floor(frame.t * 2) % 2 === 0 : true;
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

		// --- ilerleme çubuğu + zaman
		const barY = panelY + panelH + 26 * u;
		ctx.fillStyle = alpha(c.text, 0.18);
		ctx.beginPath();
		ctx.roundRect(M, barY, inner, 10 * u, 5 * u);
		ctx.fill();
		ctx.fillStyle = c.accent;
		ctx.beginPath();
		const bw = Math.max(10 * u, inner * kRep);
		ctx.roundRect(rtl ? M + inner - bw : M, barY, bw, 10 * u, 5 * u);
		ctx.fill();
		setFont(ctx, 500, 30 * u, MONO);
		ctx.fillStyle = alpha(c.text, 0.85);
		ctx.textAlign = rtl ? 'left' : 'right';
		ctx.textBaseline = 'top';
		// Sayısal metin RTL arayüzde de soldan sağa (yoksa "6.2 / 17s" ters dizilir).
		ctx.direction = 'ltr';
		shadowText(ctx, `${(srcMs / 1000).toFixed(1)} / ${Math.round(d.duration)}s`, rtl ? M : w - M, barY + 24 * u, sh);
		// Karede rozet sayının yanında değil, çubuğun altında (yer dar).
		if (!tall && badge && outro > 0) {
			ctx.save();
			ctx.globalAlpha = easeOutCubic(outro);
			pill(ctx, badge.text, rtl ? w - M : M, barY + 22 * u, 26 * u, {
				bg: badge.bg,
				fg: badge.fg,
				align: rtl ? 'right' : 'left',
				weight: 700
			});
			ctx.restore();
		}
		ctx.direction = d.uiDir;

		// --- sol alt: canlı sayaç; kapanışta rozet, doğruluk ve mod belirir
		const pop = outro > 0 ? 1 + 0.12 * (1 - easeOutBack(outro, 3)) : 1;
		drawInfo(ctx, info, L, {
			caption: 1,
			badge: easeOutBack(outro),
			value: 1,
			scale: pop,
			stats: easeOutCubic(outro),
			mode: 1
		});
	}
};
