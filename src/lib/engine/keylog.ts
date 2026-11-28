// Tuş günlüğü: kompakt kodlama ve tekrar oynatma.
//
// Biçim: "1:" sürüm öneki + art arda kayıtlar. Her kayıt:
//   <önceki kayda göre ms farkı, base36> <tür işareti> [karakter]
// Tür işaretleri: '+' doğru karakter, '!' yanlış karakter (ardından tek kod noktası),
// '?' yanlış karakter + beklenen karakter (iki kod noktası),
// '_' doğru boşluk, '~' yanlış boşluk, '<' geri silme, '^' kelime silme.
// Karakter herhangi bir kod noktası olabilir; işaret ondan önce geldiği için ayrıştırma tektir.
import type { KeyLogEntry, StopOnError } from './types';

const PREFIX = '1:';
const KIND_CHARS = '+!?_~<^';

export function encodeKeylog(log: KeyLogEntry[]): string {
	let out = PREFIX;
	let prev = 0;
	for (const e of log) {
		const t = Math.max(0, Math.round(e.t));
		out += Math.max(0, t - prev).toString(36);
		prev = Math.max(prev, t);
		switch (e.k) {
			case 'char':
				if (e.ok === false && e.e) out += '?' + (e.c ?? '') + e.e;
				else out += (e.ok === false ? '!' : '+') + (e.c ?? '');
				break;
			case 'space':
				out += e.ok === false ? '~' : '_';
				break;
			case 'backspace':
				out += '<';
				break;
			case 'wordDelete':
				out += '^';
				break;
		}
	}
	return out;
}

export function decodeKeylog(s: string): KeyLogEntry[] {
	if (!s.startsWith(PREFIX)) throw new Error('Unsupported keylog format');
	const cps = Array.from(s.slice(PREFIX.length));
	const out: KeyLogEntry[] = [];
	let t = 0;
	let i = 0;
	while (i < cps.length) {
		let num = '';
		while (i < cps.length && !KIND_CHARS.includes(cps[i])) num += cps[i++];
		if (i >= cps.length || num === '') throw new Error('Corrupt keylog');
		const delta = parseInt(num, 36);
		if (!Number.isFinite(delta)) throw new Error('Corrupt keylog');
		t += delta;
		const kind = cps[i++];
		switch (kind) {
			case '+':
			case '!': {
				if (i >= cps.length) throw new Error('Corrupt keylog');
				out.push({ t, k: 'char', c: cps[i++], ok: kind === '+' });
				break;
			}
			case '?': {
				if (i + 1 >= cps.length) throw new Error('Corrupt keylog');
				out.push({ t, k: 'char', c: cps[i++], ok: false, e: cps[i++] });
				break;
			}
			case '_':
				out.push({ t, k: 'space', ok: true });
				break;
			case '~':
				out.push({ t, k: 'space', ok: false });
				break;
			case '<':
				out.push({ t, k: 'backspace' });
				break;
			case '^':
				out.push({ t, k: 'wordDelete' });
				break;
		}
	}
	return out;
}

export interface ReplayFrame {
	/** testin başından itibaren ms */
	t: number;
	/** olaydan sonraki aktif kelime indeksi */
	wordIndex: number;
	/** olaydan sonra aktif kelimenin yazılanı */
	typed: string;
}

/**
 * Günlükten zaman çizelgesi üretir: her kayıt için olaydan sonraki aktif kelime durumu.
 * Reddedilen girişler stopOnError kuralına göre çıkarılır (letter: yanlış karakter ve yanlış
 * boşluk uygulanmaz; word: yanlış boşluk uygulanmaz). Oturum yalnızca etkili olan geri
 * silmeleri günlüğe yazdığından, boş kelimede geri silme önceki kelimeye dönüş demektir.
 */
export function replayTimeline(
	log: KeyLogEntry[],
	opts: { stopOnError?: StopOnError } = {}
): ReplayFrame[] {
	const soe = opts.stopOnError ?? 'off';
	const typed: string[][] = [[]];
	let idx = 0;
	const frames: ReplayFrame[] = [];
	for (const e of log) {
		const cur = typed[idx];
		switch (e.k) {
			case 'char':
				if (!(e.ok === false && soe === 'letter') && e.c) cur.push(e.c);
				break;
			case 'space':
				if (e.ok === false && soe !== 'off') break;
				idx++;
				if (!typed[idx]) typed[idx] = [];
				break;
			case 'backspace':
				if (cur.length > 0) cur.pop();
				else if (idx > 0) idx--;
				break;
			case 'wordDelete':
				if (cur.length === 0 && idx > 0) idx--;
				typed[idx] = [];
				break;
		}
		frames.push({ t: e.t, wordIndex: idx, typed: typed[idx].join('') });
	}
	return frames;
}
