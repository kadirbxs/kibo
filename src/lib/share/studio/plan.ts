// Video kodlama yedek sırası (saf karar mantığı, birim testli):
// WebCodecs MP4 (H.264+AAC) → MediaRecorder MP4 (Safari) → sessiz WebCodecs MP4 → WebM.

export interface EncodeCaps {
	/** WebCodecs H.264 bu boyutta kodlanabilir mi (isConfigSupported) */
	avc: boolean;
	/** WebCodecs AAC kodlanabilir mi */
	aac: boolean;
	vp9: boolean;
	vp8: boolean;
	opus: boolean;
	/** MediaRecorder'ın desteklediği MP4 MIME türü (sesli tercih) */
	recorderMp4: string | null;
	/** MediaRecorder'ın desteklediği WebM MIME türü */
	recorderWebm: string | null;
}

export type VideoPlan =
	| { kind: 'webcodecs'; container: 'mp4'; video: 'avc'; audio: 'aac' | null; silentFallback: boolean }
	| { kind: 'webcodecs'; container: 'webm'; video: 'vp9' | 'vp8'; audio: 'opus' | null; silentFallback: boolean }
	| { kind: 'recorder'; container: 'mp4' | 'webm'; mime: string; audio: boolean; silentFallback: boolean }
	| { kind: 'none' };

export function chooseVideoPlan(caps: EncodeCaps, wantAudio: boolean): VideoPlan {
	if (caps.avc && (caps.aac || !wantAudio)) {
		return { kind: 'webcodecs', container: 'mp4', video: 'avc', audio: wantAudio ? 'aac' : null, silentFallback: false };
	}
	if (caps.recorderMp4) {
		return { kind: 'recorder', container: 'mp4', mime: caps.recorderMp4, audio: wantAudio, silentFallback: false };
	}
	if (caps.avc) {
		return { kind: 'webcodecs', container: 'mp4', video: 'avc', audio: null, silentFallback: wantAudio };
	}
	const vp = caps.vp9 ? 'vp9' : caps.vp8 ? 'vp8' : null;
	if (vp) {
		const audio = wantAudio && caps.opus ? 'opus' : null;
		return { kind: 'webcodecs', container: 'webm', video: vp, audio, silentFallback: wantAudio && !audio };
	}
	if (caps.recorderWebm) {
		return { kind: 'recorder', container: 'webm', mime: caps.recorderWebm, audio: wantAudio, silentFallback: false };
	}
	return { kind: 'none' };
}

/** MediaRecorder için denenecek MIME türleri (öncelik sırasıyla). */
export const RECORDER_MP4 = [
	'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
	'video/mp4;codecs=avc1,mp4a',
	'video/mp4'
];
export const RECORDER_WEBM = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

export function firstSupported(list: readonly string[], isSupported: (m: string) => boolean): string | null {
	for (const m of list) {
		try {
			if (isSupported(m)) return m;
		} catch {
			/* bazı tarayıcılar geçersiz türde fırlatır */
		}
	}
	return null;
}

/** GIF sınırları: ≤ 6 sn, ≤ 15 fps, 480 px. */
export const GIF_MAX_SECONDS = 6;
export const GIF_FPS = 15;
export const GIF_TARGET_BYTES = 8 * 1024 * 1024;

export function gifFrameCount(duration: number, fps = GIF_FPS): number {
	return Math.max(1, Math.round(Math.min(duration, GIF_MAX_SECONDS) * Math.min(fps, GIF_FPS)));
}

/** Video bit hızı (bps): piksel × fps'e göre, makul sınırlar içinde. */
export function videoBitrate(w: number, h: number, fps: number): number {
	const bpp = 0.09;
	return Math.round(Math.min(16_000_000, Math.max(2_000_000, w * h * fps * bpp)));
}

/** İnsan okunur dosya boyutu. */
export function formatBytes(n: number): string {
	if (n < 1024) return `${n} B`;
	if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
	return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
