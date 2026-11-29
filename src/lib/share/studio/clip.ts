// Müzik klibi parametreleri (saf matematik, birim testli) ve OfflineAudioContext ile kesit üretimi.

export const CLIP_MIN = 5;
export const CLIP_MAX = 15;

export interface ClipParams {
	/** Kaynak içinde başlangıç (sn). */
	start: number;
	/** Klip süresi (sn), 5–15. */
	duration: number;
	/** 0–1 */
	volume: number;
	/** sn */
	fadeIn: number;
	/** sn */
	fadeOut: number;
}

const clamp = (x: number, a: number, b: number) =>
	Math.min(b, Math.max(a, Number.isFinite(x) ? x : a));

/**
 * Parametreleri kaynağa ve klip süresine göre düzeltir: süre 5–15, başlangıç kaynağın sonunu
 * aşmaz (kaynak klipten kısaysa 0 ve döngü), fade'ler toplamda klibi aşmaz, ses 0–1.
 */
export function normalizeClip(p: Partial<ClipParams>, sourceDuration: number, clipDuration: number): ClipParams {
	const duration = clamp(clipDuration, CLIP_MIN, CLIP_MAX);
	const src = Math.max(0, Number.isFinite(sourceDuration) ? sourceDuration : 0);
	const start = clamp(p.start ?? 0, 0, Math.max(0, src - duration));
	let fadeIn = clamp(p.fadeIn ?? 0.5, 0, duration);
	let fadeOut = clamp(p.fadeOut ?? 1, 0, duration);
	if (fadeIn + fadeOut > duration) {
		const k = duration / (fadeIn + fadeOut);
		fadeIn *= k;
		fadeOut *= k;
	}
	return { start, duration, volume: clamp(p.volume ?? 0.8, 0, 1), fadeIn, fadeOut };
}

/** Klipteki t anında kazanç (ses × fade zarfı). */
export function gainAt(t: number, p: ClipParams): number {
	if (t < 0 || t > p.duration) return 0;
	let g = p.volume;
	if (p.fadeIn > 0 && t < p.fadeIn) g *= t / p.fadeIn;
	const left = p.duration - t;
	if (p.fadeOut > 0 && left < p.fadeOut) g *= left / p.fadeOut;
	return g;
}

/** Klipteki t anına karşılık gelen kaynak zamanı (kaynak kısaysa döngü). */
export function sourceTimeAt(t: number, p: ClipParams, sourceDuration: number): number {
	if (sourceDuration <= 0) return 0;
	return (p.start + t) % sourceDuration;
}

/** Kaynak sesten fade'li, ses düzeyi uygulanmış kesit üretir (stereo, `sampleRate`). */
export async function renderClip(source: AudioBuffer, p: ClipParams, sampleRate = 48000): Promise<AudioBuffer> {
	const len = Math.ceil(p.duration * sampleRate);
	const ctx = new OfflineAudioContext(2, len, sampleRate);
	const src = ctx.createBufferSource();
	src.buffer = source;
	if (source.duration < p.start + p.duration) {
		src.loop = true;
		src.loopStart = 0;
		src.loopEnd = source.duration;
	}
	const g = ctx.createGain();
	applyEnvelope(g.gain, p, 0);
	src.connect(g).connect(ctx.destination);
	src.start(0, p.start % Math.max(0.001, source.duration));
	return ctx.startRendering();
}

/** Kazanç zarfını bir AudioParam'a yazar (`at` = klibin bağlam zamanındaki başlangıcı). */
export function applyEnvelope(param: AudioParam, p: ClipParams, at: number): void {
	param.cancelScheduledValues(at);
	if (p.fadeIn > 0) {
		param.setValueAtTime(0, at);
		param.linearRampToValueAtTime(p.volume, at + p.fadeIn);
	} else {
		param.setValueAtTime(p.volume, at);
	}
	if (p.fadeOut > 0) {
		param.setValueAtTime(p.volume, at + p.duration - p.fadeOut);
		param.linearRampToValueAtTime(0, at + p.duration);
	}
}

/** Kullanıcı ses dosyasını çözer. */
export async function decodeAudioFile(file: File): Promise<AudioBuffer> {
	const buf = await file.arrayBuffer();
	const ctx = new OfflineAudioContext(2, 1, 48000);
	return ctx.decodeAudioData(buf);
}
