// Kare birleştirici: arka plan (hazır/medya) → bulanıklık → karartma → şablon → çıkartmalar.
import { drawBackground, type BackgroundId, type BgPalette } from './backgrounds.ts';
import { drawMedia, seekVideo, type MediaView, type UserMedia } from './media.ts';
import type { CardData, CardStyle, Frame, Template } from '../templates/types.ts';
import { hash01, isTall, unit } from '../templates/layout.ts';

export type SceneBackground =
	| { kind: 'preset'; id: BackgroundId }
	| { kind: 'media'; media: UserMedia; view: MediaView };

export interface Scene {
	template: Template;
	data: CardData;
	style: CardStyle;
	background: SceneBackground;
	palette: BgPalette;
	/** 0–0.85 siyah karartma */
	dim: number;
	/** 0–1 bulanıklık gücü */
	blur: number;
	stickers: readonly string[];
}

export const STICKERS = ['🔥', '⚡', '🚀', '👑', '💯', '😎', '🏆', '⌨️', '💀', '🎯', '✨', '🥇'];

/** Çıkartma yerleşimi (1080 genişliğe göre, kenarlarda; içerik ortası boş kalır). */
export function stickerSpots(tall: boolean): { x: number; y: number; r: number }[] {
	return tall
		? [
				{ x: 930, y: 560, r: 0.25 },
				{ x: 140, y: 1170, r: -0.2 },
				{ x: 945, y: 1180, r: 0.15 },
				{ x: 150, y: 570, r: -0.3 }
			]
		: [
				{ x: 975, y: 250, r: 0.25 },
				{ x: 105, y: 640, r: -0.2 },
				{ x: 975, y: 640, r: 0.15 },
				{ x: 105, y: 250, r: -0.3 }
			];
}

let scratch: HTMLCanvasElement | null = null;
let scratch2: HTMLCanvasElement | null = null;

function canvas(c: HTMLCanvasElement | null, w: number, h: number): HTMLCanvasElement {
	const el = c ?? document.createElement('canvas');
	if (el.width !== w) el.width = w;
	if (el.height !== h) el.height = h;
	return el;
}

/** Arka planı küçültüp büyüterek bulanıklaştırır (ctx.filter'ı olmayan Safari'de de çalışır). */
function drawBlurred(ctx: CanvasRenderingContext2D, w: number, h: number, blur: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
	const f = Math.max(0.04, 1 - blur * 0.94) ** 1.6;
	const sw = Math.max(8, Math.round(w * f));
	const sh = Math.max(8, Math.round(h * f));
	scratch = canvas(scratch, sw, sh);
	const sctx = scratch.getContext('2d')!;
	sctx.save();
	sctx.scale(sw / w, sh / h);
	draw(sctx, w, h);
	sctx.restore();
	// İki aşamalı büyütme daha yumuşak sonuç verir.
	const mw = Math.min(w, sw * 4);
	const mh = Math.min(h, sh * 4);
	scratch2 = canvas(scratch2, mw, mh);
	const m = scratch2.getContext('2d')!;
	m.imageSmoothingEnabled = true;
	m.imageSmoothingQuality = 'high';
	m.drawImage(scratch, 0, 0, mw, mh);
	ctx.save();
	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = 'high';
	// Kenarlarda saydam şerit olmasın diye hafifçe taşır.
	const pad = Math.max(w, h) * 0.02 * blur;
	ctx.drawImage(scratch2, -pad, -pad, w + pad * 2, h + pad * 2);
	ctx.restore();
}

/** Dışa aktarımda kareden önce: video arka planı doğru zamana sarılır. */
export async function prepareFrame(scene: Scene, t: number): Promise<void> {
	const bg = scene.background;
	if (bg.kind === 'media' && bg.media.kind === 'video') {
		await seekVideo(bg.media.el, t, bg.media.duration);
	}
}

export function renderFrame(ctx: CanvasRenderingContext2D, frame: Frame, scene: Scene): void {
	const { w, h, t } = frame;
	ctx.save();
	ctx.setTransform(1, 0, 0, 1, 0, 0);
	ctx.clearRect(0, 0, w, h);
	const bg = scene.background;
	const paint = (c: CanvasRenderingContext2D, ww: number, hh: number) => {
		if (bg.kind === 'media') {
			c.fillStyle = '#000';
			c.fillRect(0, 0, ww, hh);
			drawMedia(c, bg.media, t, ww, hh, bg.view);
		} else {
			drawBackground(c, bg.id, t, ww, hh, scene.palette);
		}
	};
	if (scene.blur > 0.01) drawBlurred(ctx, w, h, scene.blur, paint);
	else paint(ctx, w, h);
	if (scene.dim > 0) {
		ctx.fillStyle = `rgba(0,0,0,${Math.min(0.85, scene.dim)})`;
		ctx.fillRect(0, 0, w, h);
	}
	ctx.restore();

	ctx.save();
	scene.template.drawFrame(ctx, frame, scene.data, scene.style);
	ctx.restore();

	if (scene.stickers.length) drawStickers(ctx, frame, scene.stickers);
}

function drawStickers(ctx: CanvasRenderingContext2D, frame: Frame, stickers: readonly string[]) {
	const { w, h, t } = frame;
	const u = unit(w);
	const spots = stickerSpots(isTall(w, h));
	ctx.save();
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	stickers.slice(0, spots.length).forEach((s, i) => {
		const sp = spots[i];
		const appear = Math.min(1, Math.max(0, (t - 0.6 - i * 0.15) / 0.35));
		if (appear <= 0) return;
		const k = 1 + 0.25 * Math.sin(Math.PI * appear) * (1 - appear);
		const bob = Math.sin(t * 2.4 + i * 1.7) * 10 * u;
		ctx.save();
		ctx.translate(sp.x * u, sp.y * u + bob);
		ctx.rotate(sp.r + Math.sin(t * 1.3 + hash01(i) * 6) * 0.08);
		ctx.scale(appear * k, appear * k);
		ctx.font = `${Math.round(130 * u)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
		ctx.shadowColor = 'rgba(0,0,0,0.4)';
		ctx.shadowBlur = 20 * u;
		ctx.fillText(s, 0, 0);
		ctx.restore();
	});
	ctx.restore();
}
