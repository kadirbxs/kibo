// Paylaşım kartı ve metin özeti için saf yardımcılar (DOM yok, birim testli).
import type { SecondSample, TestConfig, TestResult } from '#lib/engine/types.ts';
import { fmt, type Dict } from '#lib/i18n/index.ts';
import { typingLanguageLabel, typingLanguageName } from '#lib/data/languages.ts';

/** Yüzdeyi dile göre biçimler: TR '%97', EN '97%'. */
export function percent(n: number, t: Dict): string {
	return fmt(t.share.percent, { n: Math.round(n) });
}

/**
 * Kısa mod etiketi: 'süre 30 · turkish 1k', 'alıntı kısa · English', 'zen'. Dil, kelime listesi
 * boyutuyla Monkeytype tarzı kimlik olarak yazılır; alıntıda liste olmadığından yalnız dil adı.
 */
export function modeLabel(cfg: TestConfig, t: Dict): string {
	const modes = t.modes as unknown as Record<string, string | undefined>;
	const name = modes[cfg.mode] ?? cfg.mode;
	const parts: string[] = [];
	if (cfg.mode === 'time') parts.push(`${name} ${cfg.time}`);
	else if (cfg.mode === 'words') parts.push(`${name} ${cfg.words}`);
	else if (cfg.mode === 'quote') parts.push(`${name} ${t.quoteLength[cfg.quoteLength]}`);
	else parts.push(name);
	if (cfg.mode === 'quote') parts.push(typingLanguageName(cfg.language));
	else if (cfg.mode !== 'zen' && cfg.mode !== 'custom') {
		parts.push(typingLanguageLabel(cfg.language, cfg.wordlist ?? '200'));
	}
	if (cfg.punctuation && (cfg.mode === 'time' || cfg.mode === 'words')) {
		parts.push(t.modeBar.punctuation);
	}
	if (cfg.difficulty !== 'normal') parts.push(t.difficulty[cfg.difficulty]);
	return parts.join(' · ');
}

/** Panoya / Web Share'e gidecek kısa düz metin özeti. */
export function shareText(result: TestResult, t: Dict, url: string): string {
	const text = fmt(t.share.text, {
		wpm: Math.round(result.wpm),
		acc: percent(result.accuracy, t),
		mode: modeLabel(result.config, t),
		url
	});
	return result.failed ? `${text} (${t.share.failedBadge})` : text;
}

/** İndirilen PNG'nin adı: kibo-87wpm.png */
export function shareFilename(result: TestResult): string {
	return `kibo-${Math.max(0, Math.round(result.wpm))}wpm.png`;
}

/** Kartta gösterilecek site adresi: protokol ve sondaki '/' olmadan. */
export function displayUrl(url: string): string {
	return url.replace(/^https?:\/\//, '').replace(/\/+$/, '');
}

export interface Spark {
	/** wpm çizgisi noktaları (kutu koordinatlarında) */
	wpm: [number, number][];
	/** raw çizgisi noktaları */
	raw: [number, number][];
	/** hata olan saniyelerin x koordinatları */
	errors: number[];
	max: number;
}

/**
 * Saniyelik seriyi w×h kutusuna ölçekler (y aşağı doğru artar; 0 wpm = h).
 * Tek örnekte düz çizgi çizilebilsin diye nokta iki kez verilir.
 */
export function sparkline(history: SecondSample[], w: number, h: number): Spark {
	const samples = history.filter((s) => Number.isFinite(s.wpm) && Number.isFinite(s.raw));
	if (samples.length === 0) return { wpm: [], raw: [], errors: [], max: 0 };
	const max = Math.max(1, ...samples.map((s) => Math.max(s.wpm, s.raw)));
	const n = samples.length;
	const x = (i: number) => (n === 1 ? (i === 0 ? 0 : w) : (i / (n - 1)) * w);
	const y = (v: number) => h - (Math.max(0, v) / max) * h;
	const series = (pick: (s: SecondSample) => number): [number, number][] => {
		const pts = samples.map((s, i) => [x(i), y(pick(s))] as [number, number]);
		return n === 1 ? [pts[0], [w, pts[0][1]]] : pts;
	};
	return {
		wpm: series((s) => s.wpm),
		raw: series((s) => s.raw),
		errors: samples.flatMap((s, i) => (s.errors > 0 ? [x(i)] : [])),
		max
	};
}
