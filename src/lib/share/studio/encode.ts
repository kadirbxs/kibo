// Dışa aktarım: MP4/WebM (mediabunny WebCodecs ya da MediaRecorder), GIF (gifenc, Worker), PNG.
// Hepsi tarayıcıda; hiçbir şey yüklenmez.
import { prepareFrame, renderFrame, type Scene } from './compose.ts';
import {
	GIF_FPS,
	GIF_MAX_SECONDS,
	GIF_TARGET_BYTES,
	RECORDER_MP4,
	RECORDER_WEBM,
	chooseVideoPlan,
	firstSupported,
	gifFrameCount,
	videoBitrate,
	type EncodeCaps,
	type VideoPlan
} from './plan.ts';
import type { GifWorkerIn, GifWorkerOut } from './gif.worker.ts';

export interface ExportResult {
	blob: Blob;
	ext: 'mp4' | 'webm' | 'gif' | 'png';
	mime: string;
	/** Müzik istendi ama ses kodlanamadı. */
	silentFallback?: boolean;
}

export interface ExportJob {
	scene: Scene;
	w: number;
	h: number;
	/** Klip süresi (sn). */
	duration: number;
	/** Şablon animasyonunun süresi (sn); sonrasında son kare tutulur. */
	animDuration: number;
	fps: number;
	/** Hazır klip (fade/ses uygulanmış); yoksa sessiz. */
	audio: AudioBuffer | null;
	signal: AbortSignal;
	onProgress: (p: number) => void;
}

function abortError(): DOMException {
	return new DOMException('Export cancelled', 'AbortError');
}

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext('2d', { willReadFrequently: false });
	if (!ctx) throw new Error('canvas 2d unavailable');
	return { canvas, ctx };
}

/** Tarayıcının kodlama yeteneklerini ölçer (codec başına isConfigSupported). */
export async function detectCaps(w: number, h: number, fps: number): Promise<EncodeCaps> {
	const rec = typeof MediaRecorder !== 'undefined' ? (m: string) => MediaRecorder.isTypeSupported(m) : () => false;
	const caps: EncodeCaps = {
		avc: false,
		aac: false,
		vp9: false,
		vp8: false,
		opus: false,
		recorderMp4: firstSupported(RECORDER_MP4, rec),
		recorderWebm: firstSupported(RECORDER_WEBM, rec)
	};
	if (typeof VideoEncoder === 'undefined') return caps;
	try {
		const mb = await import('mediabunny');
		const bitrate = videoBitrate(w, h, fps);
		const v = { width: w, height: h, bitrate, frameRate: fps };
		const a = { numberOfChannels: 2, sampleRate: 48000, bitrate: 128000 };
		const [avc, aac, vp9, vp8, opus] = await Promise.all([
			mb.canEncodeVideo('avc', v).catch(() => false),
			typeof AudioEncoder === 'undefined' ? false : mb.canEncodeAudio('aac', a).catch(() => false),
			mb.canEncodeVideo('vp9', v).catch(() => false),
			mb.canEncodeVideo('vp8', v).catch(() => false),
			typeof AudioEncoder === 'undefined' ? false : mb.canEncodeAudio('opus', a).catch(() => false)
		]);
		Object.assign(caps, { avc, aac, vp9, vp8, opus });
	} catch {
		/* WebCodecs yok/bozuk: yalnız MediaRecorder */
	}
	return caps;
}

export async function planVideo(w: number, h: number, fps: number, wantAudio: boolean): Promise<VideoPlan> {
	return chooseVideoPlan(await detectCaps(w, h, fps), wantAudio);
}

export async function exportVideo(job: ExportJob, plan: VideoPlan): Promise<ExportResult> {
	if (plan.kind === 'none') throw new Error('no-video-encoder');
	if (job.signal.aborted) throw abortError();
	if (plan.kind === 'recorder') return recordRealtime(job, plan);
	const mb = await import('mediabunny');
	const { canvas, ctx } = makeCanvas(job.w, job.h);
	const format =
		plan.container === 'mp4' ? new mb.Mp4OutputFormat({ fastStart: 'in-memory' }) : new mb.WebMOutputFormat();
	const output = new mb.Output({ format, target: new mb.BufferTarget() });
	const video = new mb.CanvasSource(canvas, {
		codec: plan.video,
		bitrate: videoBitrate(job.w, job.h, job.fps),
		keyFrameInterval: 2
	});
	output.addVideoTrack(video, { frameRate: job.fps });
	let audio: InstanceType<typeof mb.AudioBufferSource> | null = null;
	if (plan.audio && job.audio) {
		audio = new mb.AudioBufferSource({ codec: plan.audio, bitrate: 160000 });
		output.addAudioTrack(audio);
	}
	const onAbort = () => void output.cancel().catch(() => {});
	job.signal.addEventListener('abort', onAbort, { once: true });
	try {
		await output.start();
		if (audio && job.audio) {
			await audio.add(job.audio);
			audio.close();
		}
		const frames = Math.round(job.duration * job.fps);
		for (let i = 0; i < frames; i++) {
			if (job.signal.aborted) throw abortError();
			const t = i / job.fps;
			await prepareFrame(job.scene, t);
			renderFrame(ctx, { t, duration: job.duration, animDuration: job.animDuration, w: job.w, h: job.h }, job.scene);
			await video.add(t, 1 / job.fps);
			job.onProgress((i + 1) / frames);
		}
		video.close();
		await output.finalize();
	} catch (e) {
		if (job.signal.aborted) throw abortError();
		throw e;
	} finally {
		job.signal.removeEventListener('abort', onAbort);
	}
	const buf = (output.target as InstanceType<typeof mb.BufferTarget>).buffer;
	if (!buf) throw new Error('empty-output');
	const mime = plan.container === 'mp4' ? 'video/mp4' : 'video/webm';
	return {
		blob: new Blob([buf], { type: mime }),
		ext: plan.container,
		mime,
		silentFallback: plan.silentFallback
	};
}

/** Safari/WebCodecs'siz yedek: canvas.captureStream + MediaRecorder, gerçek zamanlı. */
async function recordRealtime(
	job: ExportJob,
	plan: Extract<VideoPlan, { kind: 'recorder' }>
): Promise<ExportResult> {
	const { canvas, ctx } = makeCanvas(job.w, job.h);
	renderFrame(ctx, { t: 0, duration: job.duration, animDuration: job.animDuration, w: job.w, h: job.h }, job.scene);
	const stream = canvas.captureStream(job.fps);
	let actx: AudioContext | null = null;
	let src: AudioBufferSourceNode | null = null;
	if (plan.audio && job.audio) {
		actx = new AudioContext({ sampleRate: job.audio.sampleRate });
		const dest = actx.createMediaStreamDestination();
		src = actx.createBufferSource();
		src.buffer = job.audio;
		src.connect(dest);
		for (const tr of dest.stream.getAudioTracks()) stream.addTrack(tr);
	}
	const rec = new MediaRecorder(stream, {
		mimeType: plan.mime,
		videoBitsPerSecond: videoBitrate(job.w, job.h, job.fps)
	});
	const chunks: Blob[] = [];
	rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
	const stopped = new Promise<void>((r) => (rec.onstop = () => r()));
	const bg = job.scene.background;
	if (bg.kind === 'media' && bg.media.kind === 'video') {
		bg.media.el.currentTime = 0;
		void bg.media.el.play().catch(() => {});
	}
	rec.start(250);
	await actx?.resume();
	src?.start();
	const start = performance.now();
	await new Promise<void>((resolve) => {
		const step = () => {
			const t = (performance.now() - start) / 1000;
			if (job.signal.aborted || t >= job.duration) return resolve();
			renderFrame(ctx, { t, duration: job.duration, animDuration: job.animDuration, w: job.w, h: job.h }, job.scene);
			job.onProgress(t / job.duration);
			requestAnimationFrame(step);
		};
		requestAnimationFrame(step);
	});
	rec.stop();
	src?.stop();
	await stopped;
	stream.getTracks().forEach((tr) => tr.stop());
	await actx?.close();
	if (job.signal.aborted) throw abortError();
	const mime = plan.mime.split(';')[0];
	return { blob: new Blob(chunks, { type: mime }), ext: plan.container, mime, silentFallback: false };
}

interface GifAttempt {
	colors: number;
	fps: number;
}

const GIF_ATTEMPTS: GifAttempt[] = [
	{ colors: 256, fps: GIF_FPS },
	{ colors: 128, fps: 12 },
	{ colors: 64, fps: 10 }
];

/**
 * GIF: klibin ilk ≤ 6 sn'si, ≤ 15 fps, 480 px, sessiz; 8 MB'ı aşarsa daha az renk/fps ile yeniden
 * dener. Şablon animasyonu 6 sn'den uzunsa (Tekrar) GIF'e sığacak şekilde sıkışır.
 */
export async function exportGif(job: Omit<ExportJob, 'audio' | 'fps'>): Promise<ExportResult> {
	const duration = Math.min(job.duration, GIF_MAX_SECONDS);
	for (let a = 0; a < GIF_ATTEMPTS.length; a++) {
		const att = GIF_ATTEMPTS[a];
		// Yeniden denemede çubuk baştan dolar (daha düşük ayarla ikinci tur).
		const bytes = await encodeGif(job, duration, att, job.onProgress);
		if (bytes.length <= GIF_TARGET_BYTES || a === GIF_ATTEMPTS.length - 1) {
			return { blob: new Blob([bytes as BlobPart], { type: 'image/gif' }), ext: 'gif', mime: 'image/gif' };
		}
	}
	throw new Error('unreachable');
}

function encodeGif(
	job: Omit<ExportJob, 'audio' | 'fps'>,
	duration: number,
	att: GifAttempt,
	onProgress: (p: number) => void
): Promise<Uint8Array> {
	if (job.signal.aborted) return Promise.reject(abortError());
	const worker = new Worker(new URL('./gif.worker.ts', import.meta.url), { type: 'module' });
	const send = (m: GifWorkerIn, tr: Transferable[] = []) => worker.postMessage(m, tr);
	const frames = gifFrameCount(duration, att.fps);
	const delay = Math.round(1000 / att.fps);
	const { ctx } = makeCanvas(job.w, job.h);
	return new Promise<Uint8Array>((resolve, reject) => {
		let sent = 0;
		let acked = 0;
		let pumping = false;
		let settled = false;
		const fail = (e: unknown) => {
			if (settled) return;
			settled = true;
			worker.terminate();
			job.signal.removeEventListener('abort', onAbort);
			reject(e);
		};
		const onAbort = () => fail(abortError());
		job.signal.addEventListener('abort', onAbort, { once: true });
		worker.onerror = (e) => fail(e);
		worker.onmessage = (e: MessageEvent<GifWorkerOut>) => {
			const m = e.data;
			if (m.type === 'ack') {
				acked++;
				onProgress(acked / frames);
				void pump();
			} else if (m.type === 'done') {
				if (settled) return;
				settled = true;
				worker.terminate();
				job.signal.removeEventListener('abort', onAbort);
				resolve(m.bytes);
			}
		};
		// En fazla 2 kare kuyrukta (bellek), işçi kodlarken ana iş parçacığı sonrakini çizer.
		// Tek döngü: prepareFrame beklenirken gelen 'ack'ler yeni döngü başlatmaz (kare çoğalmaz);
		// döngü her turda koşulu yeniden değerlendirir.
		const pump = async () => {
			if (pumping) return;
			pumping = true;
			try {
				while (!settled && sent < frames && sent - acked < 2) {
					if (job.signal.aborted) return;
					const i = sent++; // kare dizinini beklemeden önce ayır
					const t = i / att.fps;
					await prepareFrame(job.scene, t);
					if (settled) return;
					renderFrame(ctx, { t, duration, animDuration: Math.min(job.animDuration, duration), w: job.w, h: job.h }, job.scene);
					const img = ctx.getImageData(0, 0, job.w, job.h);
					send({ type: 'frame', data: img.data.buffer, w: job.w, h: job.h, delay }, [img.data.buffer]);
				}
				if (!settled && sent === frames && acked === frames) send({ type: 'finish' });
			} catch (e) {
				fail(e);
			} finally {
				pumping = false;
			}
		};
		send({ type: 'start', colors: att.colors });
		void pump();
	});
}

/** PNG: animasyonların oturduğu kare (animasyon sonu), tam çözünürlük. */
export async function exportPng(
	scene: Scene,
	w: number,
	h: number,
	duration: number,
	animDuration = duration
): Promise<ExportResult> {
	const { canvas, ctx } = makeCanvas(w, h);
	const t = Math.max(0, Math.min(duration, animDuration) - 0.05);
	await prepareFrame(scene, t);
	renderFrame(ctx, { t, duration, animDuration, w, h }, scene);
	const blob = await new Promise<Blob>((res, rej) =>
		canvas.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/png')
	);
	return { blob, ext: 'png', mime: 'image/png' };
}
