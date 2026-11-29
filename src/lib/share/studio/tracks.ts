// Hazır müzik: 5 kısa, özgün, prosedürel döngü (WebAudio OfflineAudioContext ile tarayıcıda
// sentezlenir). Dosya yok, örnek yok → lisans riski sıfır. Her parça ~16 sn.

export type TrackId = 'synthwave' | 'lofi' | 'chiptune' | 'dnb' | 'ambient';
export const TRACK_IDS: readonly TrackId[] = ['synthwave', 'lofi', 'chiptune', 'dnb', 'ambient'];
export const TRACK_SECONDS = 16;

type Ctx = OfflineAudioContext;

/** MIDI nota → Hz */
export function hz(midi: number): number {
	return 440 * 2 ** ((midi - 69) / 12);
}

function noiseBuffer(ctx: Ctx): AudioBuffer {
	const len = ctx.sampleRate;
	const b = ctx.createBuffer(1, len, ctx.sampleRate);
	const d = b.getChannelData(0);
	let s = 1234567;
	for (let i = 0; i < len; i++) {
		s = (s * 1103515245 + 12345) & 0x7fffffff;
		d[i] = (s / 0x7fffffff) * 2 - 1;
	}
	return b;
}

interface Kit {
	ctx: Ctx;
	out: AudioNode;
	noise: AudioBuffer;
}

function env(g: GainNode, t: number, a: number, peak: number, d: number, sustain = 0.0001) {
	g.gain.setValueAtTime(0.0001, t);
	g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + Math.max(0.002, a));
	g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustain), t + a + d);
}

function kick(k: Kit, t: number, level = 1) {
	const o = k.ctx.createOscillator();
	const g = k.ctx.createGain();
	o.frequency.setValueAtTime(160, t);
	o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
	env(g, t, 0.003, 0.9 * level, 0.38);
	o.connect(g).connect(k.out);
	o.start(t);
	o.stop(t + 0.45);
}

function snare(k: Kit, t: number, level = 1, tone = 1800) {
	const n = k.ctx.createBufferSource();
	n.buffer = k.noise;
	const f = k.ctx.createBiquadFilter();
	f.type = 'highpass';
	f.frequency.value = tone;
	const g = k.ctx.createGain();
	env(g, t, 0.002, 0.5 * level, 0.18);
	n.connect(f).connect(g).connect(k.out);
	n.start(t, (t * 0.53) % 0.5);
	n.stop(t + 0.25);
	const o = k.ctx.createOscillator();
	o.type = 'triangle';
	o.frequency.setValueAtTime(220, t);
	o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
	const og = k.ctx.createGain();
	env(og, t, 0.002, 0.35 * level, 0.1);
	o.connect(og).connect(k.out);
	o.start(t);
	o.stop(t + 0.15);
}

function hat(k: Kit, t: number, level = 1, len = 0.04) {
	const n = k.ctx.createBufferSource();
	n.buffer = k.noise;
	const f = k.ctx.createBiquadFilter();
	f.type = 'highpass';
	f.frequency.value = 7500;
	const g = k.ctx.createGain();
	env(g, t, 0.001, 0.22 * level, len);
	n.connect(f).connect(g).connect(k.out);
	n.start(t, (t * 0.37) % 0.9);
	n.stop(t + len + 0.02);
}

function note(
	k: Kit,
	t: number,
	midi: number,
	len: number,
	o: {
		type?: OscillatorType;
		level?: number;
		attack?: number;
		cutoff?: number;
		detune?: number;
		voices?: number;
		release?: number;
		dest?: AudioNode;
	} = {}
) {
	const g = k.ctx.createGain();
	const level = o.level ?? 0.2;
	const a = o.attack ?? 0.01;
	const rel = o.release ?? 0.08;
	g.gain.setValueAtTime(0.0001, t);
	g.gain.linearRampToValueAtTime(level, t + a);
	g.gain.setValueAtTime(level, t + Math.max(a, len - rel));
	g.gain.linearRampToValueAtTime(0.0001, t + len);
	let tail: AudioNode = g;
	if (o.cutoff) {
		const f = k.ctx.createBiquadFilter();
		f.type = 'lowpass';
		f.frequency.value = o.cutoff;
		f.Q.value = 2;
		g.connect(f);
		tail = f;
	}
	tail.connect(o.dest ?? k.out);
	const voices = o.voices ?? 1;
	for (let v = 0; v < voices; v++) {
		const osc = k.ctx.createOscillator();
		osc.type = o.type ?? 'sawtooth';
		osc.frequency.value = hz(midi);
		osc.detune.value = voices > 1 ? ((v / (voices - 1)) * 2 - 1) * (o.detune ?? 12) : 0;
		const vg = k.ctx.createGain();
		vg.gain.value = 1 / voices;
		osc.connect(vg).connect(g);
		osc.start(t);
		osc.stop(t + len + 0.05);
	}
}

/** Basit geri besleme gecikmesi (yankı). */
function delayBus(ctx: Ctx, out: AudioNode, time: number, feedback: number, wet: number): AudioNode {
	const input = ctx.createGain();
	const d = ctx.createDelay(2);
	d.delayTime.value = time;
	const fb = ctx.createGain();
	fb.gain.value = feedback;
	const w = ctx.createGain();
	w.gain.value = wet;
	input.connect(out);
	input.connect(d);
	d.connect(fb).connect(d);
	d.connect(w).connect(out);
	return input;
}

const CHORDS_AM = [
	[57, 60, 64],
	[53, 57, 60],
	[48, 52, 55],
	[55, 59, 62]
]; // Am F C G

function synthwave(k: Kit, dur: number) {
	const beat = 60 / 100;
	const echo = delayBus(k.ctx, k.out, beat * 0.75, 0.35, 0.3);
	for (let bar = 0; bar * beat * 4 < dur; bar++) {
		const t0 = bar * beat * 4;
		const ch = CHORDS_AM[bar % 4];
		for (let b = 0; b < 4; b++) {
			const t = t0 + b * beat;
			kick(k, t, b % 2 === 0 ? 1 : 0.8);
			if (b % 2 === 1) snare(k, t, 0.9, 1400);
			hat(k, t + beat / 2, 0.8);
		}
		for (let e = 0; e < 8; e++) {
			note(k, t0 + e * (beat / 2), ch[0] - 24, beat / 2 - 0.02, { type: 'sawtooth', level: 0.16, cutoff: 600 });
		}
		for (const n of ch) note(k, t0, n, beat * 4, { type: 'sawtooth', level: 0.05, attack: 0.4, cutoff: 1800, voices: 3, detune: 14, release: 0.6 });
		const arp = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[1] + 12];
		for (let s = 0; s < 16; s++) {
			note(k, t0 + s * (beat / 4), arp[s % 4], beat / 4 - 0.02, { type: 'square', level: 0.045, cutoff: 3200, dest: echo });
		}
	}
}

function lofi(k: Kit, dur: number) {
	const beat = 60 / 78;
	const chords = [
		[50, 53, 57, 60],
		[55, 59, 62, 65],
		[48, 52, 55, 59],
		[57, 60, 64, 67]
	]; // Dm7 G7 Cmaj7 Am7
	const swing = beat * 0.08;
	for (let bar = 0; bar * beat * 4 < dur; bar++) {
		const t0 = bar * beat * 4;
		const ch = chords[bar % 4];
		kick(k, t0, 0.7);
		kick(k, t0 + beat * 2.5, 0.6);
		snare(k, t0 + beat, 0.45, 900);
		snare(k, t0 + beat * 3, 0.45, 900);
		for (let e = 0; e < 8; e++) hat(k, t0 + e * (beat / 2) + (e % 2 ? swing : 0), 0.45, 0.03);
		ch.forEach((n, i) => {
			note(k, t0 + i * 0.02, n, beat * 3.6, { type: 'triangle', level: 0.07, attack: 0.02, cutoff: 1400, release: 0.8 });
			note(k, t0 + i * 0.02, n + 12, beat * 1.8, { type: 'sine', level: 0.025, attack: 0.01, release: 0.5 });
		});
		note(k, t0, ch[0] - 12, beat * 1.5, { type: 'sine', level: 0.22 });
		note(k, t0 + beat * 2, ch[0] - 12, beat * 1.5, { type: 'sine', level: 0.2 });
	}
	// vinil cızırtısı
	for (let i = 0; i < dur * 9; i++) {
		const t = (i * 0.1113 + ((i * 7919) % 97) / 970) % dur;
		hat(k, t, 0.15, 0.006);
	}
}

function chiptune(k: Kit, dur: number) {
	const beat = 60 / 140;
	const melody = [76, 79, 81, 79, 76, 74, 72, 74, 76, 76, 79, 83, 81, 79, 76, 74];
	const bass = [45, 45, 41, 41, 48, 48, 43, 43];
	for (let bar = 0; bar * beat * 4 < dur; bar++) {
		const t0 = bar * beat * 4;
		for (let s = 0; s < 8; s++) {
			const t = t0 + s * (beat / 2);
			note(k, t, melody[(bar * 8 + s) % melody.length], beat / 2 - 0.03, { type: 'square', level: 0.07 });
			note(k, t, bass[(bar * 2 + Math.floor(s / 4)) % bass.length], beat / 2 - 0.05, { type: 'triangle', level: 0.22 });
			hat(k, t, 0.5, 0.02);
		}
		kick(k, t0, 0.7);
		kick(k, t0 + beat * 2, 0.7);
		snare(k, t0 + beat, 0.5, 3000);
		snare(k, t0 + beat * 3, 0.5, 3000);
		// arpej süsleme
		for (let s = 0; s < 4; s++) {
			note(k, t0 + beat * 3 + s * (beat / 4), 84 + [0, 4, 7, 12][s], beat / 4 - 0.02, { type: 'square', level: 0.035 });
		}
	}
}

function dnb(k: Kit, dur: number) {
	const beat = 60 / 172;
	// iki ölçülük kırık ritim (16'lık adımlar)
	const K = [0, 10, 16, 26, 27];
	const S = [4, 12, 20, 28, 31];
	const roots = [41, 41, 44, 39];
	for (let bar = 0; bar * beat * 8 < dur; bar++) {
		const t0 = bar * beat * 8;
		for (let s = 0; s < 32; s++) {
			const t = t0 + s * (beat / 4);
			if (K.includes(s)) kick(k, t, 1);
			if (S.includes(s)) snare(k, t, s === 31 ? 0.4 : 1, 1600);
			if (s % 2 === 0) hat(k, t, s % 4 === 2 ? 0.7 : 0.4, 0.025);
		}
		for (let h = 0; h < 2; h++) {
			note(k, t0 + h * beat * 4, roots[(bar * 2 + h) % roots.length] - 12, beat * 4 - 0.05, {
				type: 'sawtooth',
				level: 0.2,
				cutoff: 380,
				voices: 2,
				detune: 22
			});
		}
		note(k, t0, 65, beat * 8, { type: 'sine', level: 0.04, attack: 1.2, release: 1 });
	}
}

function ambient(k: Kit, dur: number) {
	const echo = delayBus(k.ctx, k.out, 0.48, 0.55, 0.45);
	const chords = [
		[50, 57, 62, 66],
		[47, 54, 59, 62],
		[43, 50, 55, 59],
		[45, 52, 57, 61]
	];
	const len = 4;
	for (let i = 0; i * len < dur; i++) {
		const ch = chords[i % 4];
		for (const n of ch) note(k, i * len, n, len + 0.8, { type: 'sawtooth', level: 0.035, attack: 1.4, release: 1.4, cutoff: 900, voices: 3, detune: 9 });
		note(k, i * len, ch[0] - 12, len, { type: 'sine', level: 0.14, attack: 0.8, release: 1 });
	}
	const bells = [74, 78, 81, 86, 85, 81, 78, 76];
	for (let j = 0; j * 0.75 < dur; j++) {
		if (j % 3 === 2) continue;
		note(k, j * 0.75, bells[j % bells.length], 0.6, { type: 'sine', level: 0.05, attack: 0.005, release: 0.5, dest: echo });
	}
}

const TRACKS: Record<TrackId, (k: Kit, dur: number) => void> = { synthwave, lofi, chiptune, dnb, ambient };

const cache = new Map<string, Promise<AudioBuffer>>();

/** Parçayı sentezler (önbellekli). */
export function renderTrack(id: TrackId, sampleRate = 48000, dur = TRACK_SECONDS): Promise<AudioBuffer> {
	const key = `${id}:${sampleRate}:${dur}`;
	let p = cache.get(key);
	if (!p) {
		p = (async () => {
			const ctx = new OfflineAudioContext(2, Math.ceil(dur * sampleRate), sampleRate);
			const comp = ctx.createDynamicsCompressor();
			comp.threshold.value = -14;
			comp.ratio.value = 4;
			const master = ctx.createGain();
			master.gain.value = 0.8;
			master.connect(comp).connect(ctx.destination);
			TRACKS[id]({ ctx, out: master, noise: noiseBuffer(ctx) }, dur);
			return ctx.startRendering();
		})();
		cache.set(key, p);
		p.catch(() => cache.delete(key));
	}
	return p;
}
