// Müzik klibi parametreleri (saf matematik, birim testli) ve OfflineAudioContext ile kesit üretimi.

export const CLIP_MIN = 5;
/** Klip en fazla 60 sn: daha uzun müzik/video yalnız bu durumda kırpılır. */
export const CLIP_MAX = 60;

export interface ClipLength {
	/** Kısaltma kaydırıcısının alt sınırı (şablon animasyonu). */
	min: number;
	/** Varsayılan ve üst sınır: en uzun kaynak, ≤ 60 sn. */
	max: number;
	/** Seçilen süre. */
	value: number;
}

/**
 * Klip süresi = min(60, max(şablon, yüklenen video, seçili kullanıcı sesi)). Hazır (sentez)
 * parçalar ve yordamsal arka planlar süreyi uzatmaz. `trim` verilirse [şablon, max]'a sıkıştırılır.
 */
export function clipLength(o: {
	template: number;
	video?: number | null;
	audio?: number | null;
	trim?: number | null;
}): ClipLength {
	const pos = (x: number | null | undefined) => (x != null && Number.isFinite(x) && x > 0 ? x : 0);
	const template = Math.min(CLIP_MAX, pos(o.template));
	const max = Math.min(CLIP_MAX, Math.max(template, pos(o.video), pos(o.audio)));
	const min = Math.min(template, max);
	const value = o.trim != null && Number.isFinite(o.trim) ? Math.min(max, Math.max(min, o.trim)) : max;
	return { min, max, value };
}

export interface ClipParams {
	/** Kaynak içinde başlangıç (sn). */
	start: number;
	/** Klip süresi (sn), 5–60. */
	duration: number;
	/**
	 * Sesin duyulduğu süre (sn): döngüde klip süresi, döngüsüzde kaynağın kalan kısmıyla sınırlı
	 * (kısa şarkı klibi doldurmazsa tekrar etmez; fade-out şarkının sonuna uygulanır).
	 */
	length: number;
	/** Kaynak klipten kısaysa başa sarar mı (hazır parçalar evet, kullanıcı sesi hayır). */
	loop: boolean;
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
 * Parametreleri kaynağa ve klip süresine göre düzeltir: süre 5–60, başlangıç kaynağın sonunu
 * aşmaz (kaynak klipten kısaysa 0), fade'ler toplamda duyulan süreyi aşmaz, ses 0–1.
 * `loop` false ise kısa kaynak tekrar etmez; duyulan süre (`length`) kaynağın kalanı olur.
 */
export function normalizeClip(
	p: Partial<ClipParams>,
	sourceDuration: number,
	clipDuration: number,
	loop = true
): ClipParams {
	const duration = clamp(clipDuration, CLIP_MIN, CLIP_MAX);
	const src = Math.max(0, Number.isFinite(sourceDuration) ? sourceDuration : 0);
	const start = clamp(p.start ?? 0, 0, Math.max(0, src - duration));
	const length = loop || src <= 0 ? duration : Math.min(duration, src - start);
	let fadeIn = clamp(p.fadeIn ?? 0.5, 0, length);
	let fadeOut = clamp(p.fadeOut ?? 1, 0, length);
	if (fadeIn + fadeOut > length) {
		const k = length / Math.max(1e-9, fadeIn + fadeOut);
		fadeIn *= k;
		fadeOut *= k;
	}
	return { start, duration, length, loop, volume: clamp(p.volume ?? 0.8, 0, 1), fadeIn, fadeOut };
}

/** Klipteki t anında kazanç (ses × fade zarfı). */
export function gainAt(t: number, p: ClipParams): number {
	if (t < 0 || t > p.length) return 0;
	let g = p.volume;
	if (p.fadeIn > 0 && t < p.fadeIn) g *= t / p.fadeIn;
	const left = p.length - t;
	if (p.fadeOut > 0 && left < p.fadeOut) g *= left / p.fadeOut;
	return g;
}

/** Klipteki t anına karşılık gelen kaynak zamanı (kaynak kısaysa döngü; döngüsüz klipte sınırlı). */
export function sourceTimeAt(t: number, p: ClipParams, sourceDuration: number): number {
	if (sourceDuration <= 0) return 0;
	if (!p.loop) return Math.min(sourceDuration, p.start + t);
	return (p.start + t) % sourceDuration;
}

/** Kaynak sesten fade'li, ses düzeyi uygulanmış kesit üretir (stereo, `sampleRate`). */
export async function renderClip(source: AudioBuffer, p: ClipParams, sampleRate = 48000): Promise<AudioBuffer> {
	const len = Math.ceil(p.duration * sampleRate);
	const ctx = new OfflineAudioContext(2, len, sampleRate);
	const src = ctx.createBufferSource();
	src.buffer = source;
	if (p.loop && source.duration < p.start + p.duration) {
		src.loop = true;
		src.loopStart = 0;
		src.loopEnd = source.duration;
	}
	const g = ctx.createGain();
	applyEnvelope(g.gain, p, 0);
	src.connect(g).connect(ctx.destination);
	if (p.loop) src.start(0, p.start % Math.max(0.001, source.duration));
	else src.start(0, Math.min(p.start, source.duration), p.length);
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
		param.setValueAtTime(p.volume, at + p.length - p.fadeOut);
		param.linearRampToValueAtTime(0, at + p.length);
	}
}

/** Kullanıcı ses dosyasını (ya da videonun ses izini) çözer; ses izi yoksa fırlatır. */
export async function decodeAudioFile(file: File): Promise<AudioBuffer> {
	const buf = await file.arrayBuffer();
	const ctx = new OfflineAudioContext(2, 1, 48000);
	return ctx.decodeAudioData(buf);
}
