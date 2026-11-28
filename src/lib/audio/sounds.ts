// Tuş sesleri — tamamen WebAudio ile sentezlenir (ses dosyası yok, lisans sorunu yok).
// AudioContext ilk kullanımda (bir kullanıcı etkileşimi sırasında) tembelce oluşturulur.
import type { SoundPack } from '#lib/stores/settings.svelte.ts';

export type SoundKind = Exclude<SoundPack, 'off'>;
/** Hangi tuşa basıldığı: ses rengini hafifçe değiştirir. */
export type KeyVariant = 'char' | 'space' | 'backspace';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let volume = 0.5;

function getCtx(): AudioContext | null {
	if (typeof window === 'undefined') return null;
	if (!ctx) {
		const Ctor =
			window.AudioContext ??
			(window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
		if (!Ctor) return null;
		try {
			ctx = new Ctor({ latencyHint: 'interactive' });
		} catch {
			return null;
		}
		master = ctx.createGain();
		master.gain.value = volume;
		master.connect(ctx.destination);
	}
	if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
	return ctx;
}

function getNoise(ac: AudioContext): AudioBuffer {
	if (noise) return noise;
	const len = Math.floor(ac.sampleRate * 0.25);
	noise = ac.createBuffer(1, len, ac.sampleRate);
	const data = noise.getChannelData(0);
	// Deterministik olması gerekmez; basit beyaz gürültü.
	for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
	return noise;
}

/** 0–1 arası ana ses düzeyi. */
export function setVolume(v: number): void {
	volume = Math.min(1, Math.max(0, v));
	if (master) master.gain.value = volume;
}

/** Kullanıcı etkileşiminde çağrılabilir; bağlamı hazırlar (iOS/Safari kilidini açar). */
export function unlockAudio(): void {
	getCtx();
}

function envGain(ac: AudioContext, t: number, peak: number, attack: number, decay: number) {
	const g = ac.createGain();
	g.gain.setValueAtTime(0.0001, t);
	g.gain.exponentialRampToValueAtTime(peak, t + attack);
	g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
	g.connect(master!);
	return g;
}

function noiseBurst(
	ac: AudioContext,
	t: number,
	opts: { freq: number; q: number; peak: number; decay: number; type?: BiquadFilterType }
) {
	const src = ac.createBufferSource();
	src.buffer = getNoise(ac);
	src.playbackRate.value = 0.9 + Math.random() * 0.2;
	const filter = ac.createBiquadFilter();
	filter.type = opts.type ?? 'bandpass';
	filter.frequency.value = opts.freq;
	filter.Q.value = opts.q;
	const g = envGain(ac, t, opts.peak, 0.002, opts.decay);
	src.connect(filter).connect(g);
	src.start(t, Math.random() * 0.1);
	src.stop(t + opts.decay + 0.05);
}

function tone(
	ac: AudioContext,
	t: number,
	opts: { freq: number; to?: number; peak: number; decay: number; type?: OscillatorType }
) {
	const osc = ac.createOscillator();
	osc.type = opts.type ?? 'sine';
	osc.frequency.setValueAtTime(opts.freq, t);
	if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t + opts.decay);
	const g = envGain(ac, t, opts.peak, 0.003, opts.decay);
	osc.connect(g);
	osc.start(t);
	osc.stop(t + opts.decay + 0.05);
}

/** Bir tuş sesi çalar. `kind` ayarlardaki ses paketi; 'off' için çağırmayın. */
export function playKey(kind: SoundKind, variant: KeyVariant = 'char'): void {
	const ac = getCtx();
	if (!ac || !master) return;
	const t = ac.currentTime + 0.001;
	const low = variant === 'space' ? 0.7 : variant === 'backspace' ? 0.85 : 1;
	const jitter = 0.94 + Math.random() * 0.12;

	switch (kind) {
		case 'click':
			noiseBurst(ac, t, { freq: 3800 * low * jitter, q: 1.2, peak: 0.5, decay: 0.03 });
			tone(ac, t, { freq: 1900 * low * jitter, peak: 0.08, decay: 0.02, type: 'triangle' });
			break;
		case 'soft':
			tone(ac, t, {
				freq: 520 * low * jitter,
				to: 380 * low,
				peak: 0.22,
				decay: 0.07,
				type: 'sine'
			});
			noiseBurst(ac, t, { freq: 900 * low, q: 0.7, peak: 0.08, decay: 0.04, type: 'lowpass' });
			break;
		case 'typewriter':
			noiseBurst(ac, t, { freq: 2400 * low * jitter, q: 2.5, peak: 0.7, decay: 0.045 });
			tone(ac, t, { freq: 160 * low, to: 90, peak: 0.25, decay: 0.06, type: 'square' });
			if (variant === 'space') {
				noiseBurst(ac, t + 0.02, { freq: 700, q: 1, peak: 0.25, decay: 0.08 });
			}
			break;
	}
}

/** Yanlış tuş uyarısı: kısa, alçalan, yumuşak bir "bıp". */
export function playError(): void {
	const ac = getCtx();
	if (!ac || !master) return;
	const t = ac.currentTime + 0.001;
	tone(ac, t, { freq: 330, to: 220, peak: 0.18, decay: 0.12, type: 'triangle' });
}
