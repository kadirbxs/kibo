// Tekrar izleme ve PB hayaleti. Saf TS, deterministik.
import type { KeyLogEntry, StopOnError, TestResult } from './types';
import { TypingSession } from './session';

/** Süre modunda hedefler bitince erken bitişi önleyen, yazılmayan yer tutucu kelime. */
const FILLER = '…';

function applyEntry(s: TypingSession, e: KeyLogEntry): void {
	switch (e.k) {
		case 'char':
			if (e.c) s.type(e.c, e.t);
			break;
		case 'space':
			s.space(e.t);
			break;
		case 'backspace':
			s.backspace(e.t);
			break;
		case 'wordDelete':
			s.deleteWord(e.t);
			break;
	}
}

/**
 * Bir sonucu zamana bağlı olarak yeniden kurar: result.config + result.targets ile yeni bir
 * TypingSession açar ve keylog kayıtlarını (t ≤ ms) besler. İleri sarma artımlıdır; geri sarma
 * oturumu baştan kurar. Saat testin başından itibaren ms (ilk tuş = 0).
 */
export class Replay {
	readonly result: TestResult;
	/** toplam süre (ms) */
	readonly duration: number;
	private s!: TypingSession;
	private next = 0;
	private pos = -1;

	constructor(result: TestResult) {
		this.result = result;
		this.duration = Math.round(result.duration * 1000);
		this.reset();
	}

	/** Şu anki oturum (UI görünümü için). */
	get session(): TypingSession {
		return this.s;
	}

	/** Şu anki konum (ms). */
	get time(): number {
		return Math.max(0, this.pos);
	}

	/** Oturumu `ms` anındaki duruma getirir ve döner. ms ≥ duration ise test bitirilir. */
	seek(ms: number): TypingSession {
		if (ms < this.pos) this.reset();
		const log = this.result.keylog;
		// duration 10 ms'ye yuvarlıdır: sona sarınca kalan tüm kayıtlar uygulanır.
		const end = ms >= this.duration;
		while (this.next < log.length && (end || log[this.next].t <= ms)) {
			applyEntry(this.s, log[this.next++]);
		}
		this.pos = ms;
		if (end && !this.s.finished) {
			const lastT = log.length > 0 ? log[log.length - 1].t : 0;
			this.s.finish(Math.max(this.duration, lastT));
		}
		return this.s;
	}

	private reset(): void {
		const r = this.result;
		const targets = (r.targets ?? []).slice();
		if (r.config.mode === 'time') targets.push(FILLER);
		this.s = new TypingSession({ ...r.config }, targets, {
			wordlistVersion: r.wordlistVersion,
			quote: r.quote ? { ...r.quote } : undefined
		});
		this.next = 0;
		this.pos = -1;
	}
}

/** `ms` anındaki oturum durumu (tek seferlik). */
export function replayAt(result: TestResult, ms: number): TypingSession {
	return new Replay(result).seek(ms);
}

/** Tüm günlüğü yeniden oynatıp sonucu yeniden hesaplar (timestamp orijinalden). */
export function replayResult(result: TestResult): TestResult {
	const s = new Replay(result).seek(Number.POSITIVE_INFINITY);
	const r = s.result();
	r.timestamp = result.timestamp;
	return r;
}

// ------------------------------------------------------------------ hayalet

export interface GhostPoint {
	t: number;
	/** o andaki net doğru ilerleme (kelime arası boşluklar dahil karakter) */
	chars: number;
}

/**
 * Günlükten hayalet ilerleme çizelgesi: her kayıttan sonra
 * (önceki kelimelerin yazılan uzunluğu + 1 boşluk) toplamı + aktif kelimenin baştan doğru harfleri.
 * Geri silmeler düşülür. stopOnError ile reddedilen girişler uygulanmaz.
 */
export function ghostTimeline(
	keylog: readonly KeyLogEntry[],
	opts: { stopOnError?: StopOnError } = {}
): GhostPoint[] {
	const soe = opts.stopOnError ?? 'off';
	const words: boolean[][] = [[]];
	let idx = 0;
	let before = 0; // önceki kelimelerin toplam (uzunluk + 1)
	const out: GhostPoint[] = [];
	for (const e of keylog) {
		const cur = words[idx];
		switch (e.k) {
			case 'char':
				if (!(e.ok === false && soe === 'letter')) cur.push(e.ok !== false);
				break;
			case 'space':
				if (e.ok === false && soe !== 'off') break;
				before += cur.length + 1;
				idx++;
				words[idx] = [];
				break;
			case 'backspace':
				if (cur.length > 0) cur.pop();
				else if (idx > 0) {
					idx--;
					before -= words[idx].length + 1;
				}
				break;
			case 'wordDelete':
				if (cur.length === 0 && idx > 0) {
					idx--;
					before -= words[idx].length + 1;
				}
				words[idx] = [];
				break;
		}
		const active = words[idx];
		let lead = 0;
		while (lead < active.length && active[lead]) lead++;
		out.push({ t: e.t, chars: before + lead });
	}
	return out;
}

/** Çizelgede `ms` anındaki ilerleme (ikili arama). */
export function ghostAt(timeline: readonly GhostPoint[], ms: number): number {
	let lo = 0;
	let hi = timeline.length;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if (timeline[mid].t <= ms) lo = mid + 1;
		else hi = mid;
	}
	return lo === 0 ? 0 : timeline[lo - 1].chars;
}

/** PB keylog'undan `ms` anındaki net doğru ilerleme (karakter, boşluklar dahil). */
export function ghostCharsAt(
	keylog: readonly KeyLogEntry[],
	ms: number,
	opts: { stopOnError?: StopOnError } = {}
): number {
	return ghostAt(ghostTimeline(keylog, opts), ms);
}

/** Tekrarlı sorgular için: çizelgeyi bir kez kurar, `(ms) => chars` döner. */
export function createGhost(
	keylog: readonly KeyLogEntry[],
	opts: { stopOnError?: StopOnError } = {}
): (ms: number) => number {
	const tl = ghostTimeline(keylog, opts);
	return (ms) => ghostAt(tl, ms);
}
