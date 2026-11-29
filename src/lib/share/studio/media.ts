// Kullanıcı arka plan medyası: görsel, hareketli GIF, video. Hepsi tarayıcıda çözülür; hiçbir
// dosya sunucuya gitmez. GIF: ImageDecoder (varsa) → yoksa gifuct-js (tembel).

export const MAX_MEDIA_MB = 200;
const MAX_GIF_FRAMES = 240;
/** Çözülen kareler bu genişliği aşmasın (bellek). */
const MAX_DIM = 1280;

export type UserMedia =
	| { kind: 'image'; image: CanvasImageSource; width: number; height: number; close(): void }
	| {
			kind: 'gif';
			frames: { image: CanvasImageSource; end: number }[];
			/** Toplam süre (sn) */
			total: number;
			width: number;
			height: number;
			close(): void;
	  }
	| {
			kind: 'video';
			el: HTMLVideoElement;
			width: number;
			height: number;
			duration: number;
			close(): void;
	  };

export class MediaLoadError extends Error {
	constructor(
		public code: 'unsupported' | 'decode' | 'tooLarge',
		message?: string
	) {
		super(message ?? code);
	}
}

function scaleDims(w: number, h: number): { w: number; h: number } {
	const k = Math.min(1, MAX_DIM / Math.max(w, h));
	return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

export async function loadMedia(file: File): Promise<UserMedia> {
	if (file.size > MAX_MEDIA_MB * 1024 * 1024) throw new MediaLoadError('tooLarge');
	const type = file.type || guessType(file.name);
	if (type === 'image/gif') return loadGif(file);
	if (type.startsWith('image/')) return loadImage(file);
	if (type.startsWith('video/')) return loadVideo(file);
	throw new MediaLoadError('unsupported');
}

function guessType(name: string): string {
	const ext = name.split('.').pop()?.toLowerCase() ?? '';
	if (ext === 'gif') return 'image/gif';
	if (['png', 'jpg', 'jpeg', 'webp', 'avif'].includes(ext)) return `image/${ext}`;
	if (['mp4', 'm4v', 'mov', 'webm'].includes(ext)) return `video/${ext === 'mov' ? 'quicktime' : ext}`;
	return '';
}

async function loadImage(file: File): Promise<UserMedia> {
	try {
		const bmp = await createImageBitmap(file);
		const d = scaleDims(bmp.width, bmp.height);
		let image: ImageBitmap = bmp;
		if (d.w !== bmp.width) {
			image = await createImageBitmap(bmp, { resizeWidth: d.w, resizeHeight: d.h, resizeQuality: 'high' });
			bmp.close();
		}
		return { kind: 'image', image, width: image.width, height: image.height, close: () => image.close() };
	} catch {
		throw new MediaLoadError('decode');
	}
}

async function loadGif(file: File): Promise<UserMedia> {
	const buf = await file.arrayBuffer();
	if (typeof ImageDecoder !== 'undefined') {
		try {
			return await gifWithImageDecoder(buf);
		} catch {
			/* gifuct-js yedeğine düş */
		}
	}
	try {
		return await gifWithGifuct(buf);
	} catch {
		throw new MediaLoadError('decode');
	}
}

async function gifWithImageDecoder(buf: ArrayBuffer): Promise<UserMedia> {
	const dec = new ImageDecoder({ data: buf, type: 'image/gif' });
	await dec.tracks.ready;
	const track = dec.tracks.selectedTrack;
	await dec.completed;
	const count = Math.min(track?.frameCount ?? 1, MAX_GIF_FRAMES);
	const frames: { image: ImageBitmap; end: number }[] = [];
	let time = 0;
	for (let i = 0; i < count; i++) {
		const { image } = await dec.decode({ frameIndex: i });
		const d = scaleDims(image.displayWidth, image.displayHeight);
		const bmp = await createImageBitmap(image, { resizeWidth: d.w, resizeHeight: d.h });
		const durUs = image.duration ?? 100_000;
		image.close();
		time += Math.max(0.02, (durUs || 100_000) / 1e6);
		frames.push({ image: bmp, end: time });
	}
	dec.close();
	if (!frames.length) throw new Error('no frames');
	const first = frames[0].image;
	return {
		kind: 'gif',
		frames,
		total: time,
		width: first.width,
		height: first.height,
		close: () => frames.forEach((f) => f.image.close())
	};
}

async function gifWithGifuct(buf: ArrayBuffer): Promise<UserMedia> {
	const { parseGIF, decompressFrames } = await import('gifuct-js');
	const gif = parseGIF(buf);
	const raw = decompressFrames(gif, true).slice(0, MAX_GIF_FRAMES);
	if (!raw.length) throw new Error('no frames');
	const W = gif.lsd.width;
	const H = gif.lsd.height;
	const full = document.createElement('canvas');
	full.width = W;
	full.height = H;
	const fctx = full.getContext('2d')!;
	const patch = document.createElement('canvas');
	const pctx = patch.getContext('2d')!;
	const d = scaleDims(W, H);
	const frames: { image: ImageBitmap; end: number }[] = [];
	let time = 0;
	for (const f of raw) {
		const { width, height, top, left } = f.dims;
		patch.width = width;
		patch.height = height;
		pctx.putImageData(new ImageData(new Uint8ClampedArray(f.patch), width, height), 0, 0);
		fctx.drawImage(patch, left, top);
		frames.push({
			image: await createImageBitmap(full, { resizeWidth: d.w, resizeHeight: d.h }),
			end: (time += Math.max(0.02, (f.delay || 100) / 1000))
		});
		if (f.disposalType === 2) fctx.clearRect(left, top, width, height);
	}
	return {
		kind: 'gif',
		frames,
		total: time,
		width: d.w,
		height: d.h,
		close: () => frames.forEach((f) => f.image.close())
	};
}

async function loadVideo(file: File): Promise<UserMedia> {
	const url = URL.createObjectURL(file);
	const el = document.createElement('video');
	el.muted = true;
	el.playsInline = true;
	el.loop = true;
	el.preload = 'auto';
	el.crossOrigin = 'anonymous';
	el.src = url;
	try {
		await new Promise<void>((resolve, reject) => {
			const timer = setTimeout(() => reject(new Error('timeout')), 15000);
			el.addEventListener('loadeddata', () => (clearTimeout(timer), resolve()), { once: true });
			el.addEventListener('error', () => (clearTimeout(timer), reject(new Error('error'))), { once: true });
		});
		if (!el.videoWidth || !el.videoHeight) throw new Error('no video track');
	} catch {
		URL.revokeObjectURL(url);
		throw new MediaLoadError('decode');
	}
	return {
		kind: 'video',
		el,
		width: el.videoWidth,
		height: el.videoHeight,
		duration: Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 1,
		close: () => {
			el.pause();
			el.removeAttribute('src');
			el.load();
			URL.revokeObjectURL(url);
		}
	};
}

/** Videoyu (döngüsel) t anına sarar ve kare hazır olunca döner — dışa aktarımda kare doğruluğu. */
export function seekVideo(el: HTMLVideoElement, t: number, duration: number): Promise<void> {
	const target = duration > 0 ? t % duration : 0;
	if (Math.abs(el.currentTime - target) < 0.001 && el.readyState >= 2) return Promise.resolve();
	return new Promise((resolve) => {
		const done = () => {
			clearTimeout(timer);
			el.removeEventListener('seeked', done);
			resolve();
		};
		const timer = setTimeout(done, 1500);
		el.addEventListener('seeked', done);
		el.currentTime = target;
	});
}

/** GIF karesi: t anında (döngüsel) gösterilecek kare. */
export function gifFrameAt<T>(frames: readonly { image: T; end: number }[], total: number, t: number): T {
	const x = total > 0 ? ((t % total) + total) % total : 0;
	let lo = 0;
	let hi = frames.length - 1;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if (frames[mid].end > x) hi = mid;
		else lo = mid + 1;
	}
	return frames[lo].image;
}

export interface MediaView {
	/** 1 = kapla (cover); > 1 yakınlaştırır. */
	zoom: number;
	/** -1..1: kaplama payı içinde yatay/dikey kaydırma. */
	ox: number;
	oy: number;
}

/** Kapla (cover) + yakınlaştırma + kaydırma dikdörtgeni (saf). Kaydırma boşluk bırakmaz. */
export function coverRect(
	mw: number,
	mh: number,
	w: number,
	h: number,
	view: MediaView
): { x: number; y: number; w: number; h: number } {
	const s = Math.max(w / mw, h / mh) * Math.max(1, view.zoom);
	const dw = mw * s;
	const dh = mh * s;
	const slackX = (dw - w) / 2;
	const slackY = (dh - h) / 2;
	const ox = Math.max(-1, Math.min(1, view.ox));
	const oy = Math.max(-1, Math.min(1, view.oy));
	return { x: -slackX + ox * slackX, y: -slackY + oy * slackY, w: dw, h: dh };
}

export function drawMedia(
	ctx: CanvasRenderingContext2D,
	media: UserMedia,
	t: number,
	w: number,
	h: number,
	view: MediaView
): void {
	const r = coverRect(media.width, media.height, w, h, view);
	const img =
		media.kind === 'image'
			? media.image
			: media.kind === 'gif'
				? gifFrameAt(media.frames, media.total, t)
				: media.el;
	ctx.imageSmoothingQuality = 'high';
	ctx.drawImage(img, r.x, r.y, r.w, r.h);
}
