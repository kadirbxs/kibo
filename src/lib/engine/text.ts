// Metin yardımcıları: normalizasyon ve karakter karşılaştırma.
// Not: locale'siz toLowerCase/toUpperCase kullanılmaz ('İ'.toLowerCase() iki karakter döner).

export function nfc(s: string): string {
	return s.normalize('NFC');
}

const ASCII_FOLD: Record<string, string> = {
	ı: 'i',
	İ: 'I',
	ş: 's',
	Ş: 'S',
	ğ: 'g',
	Ğ: 'G',
	ü: 'u',
	Ü: 'U',
	ö: 'o',
	Ö: 'O',
	ç: 'c',
	Ç: 'C',
	â: 'a',
	Â: 'A',
	î: 'i',
	Î: 'I',
	û: 'u',
	Û: 'U'
};

/** Türkçe karakteri ASCII karşılığına indirger; karşılığı yoksa aynen döner. */
export function asciiFold(ch: string): string {
	return ASCII_FOLD[ch] ?? ch;
}

/**
 * Yazılan karakter hedefle eşleşiyor mu? Büyük/küçük harfe duyarlı, NFC.
 * asciiTolerant: hedef Türkçe karakter yerine ASCII karşılığı kabul edilir (ş yerine s gibi).
 */
export function charsEqual(typed: string, target: string, asciiTolerant: boolean): boolean {
	if (typed === target) return true;
	const a = nfc(typed);
	const b = nfc(target);
	if (a === b) return true;
	return asciiTolerant && a === asciiFold(b);
}

/** Alıntı/özel metni klavyeyle yazılabilir biçime getirir. */
export function normalizeTypable(text: string): string {
	return nfc(text)
		.replace(/[‘’‚‛′´`]/g, "'")
		.replace(/[“”„‟″«»]/g, '"')
		.replace(/…/g, '...')
		.replace(/[‐‑‒–—―−]/g, '-')
		.replace(/[    - 　]/g, ' ')
		.replace(/[​‌‍⁠﻿­]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

const MARK = /^\p{M}$/u;

/**
 * Birleşik işaret `mark`, önceki kod noktası `prev` ile NFC'de TEK kod noktasına birleşiyorsa onu
 * döner (ে + া → ো, न + ़ → ऩ, e + ́ → é); birleşmiyorsa null. Karşılaştırma kod noktası
 * düzeyinde kalır; bu yalnızca klavyenin iki vuruşla ürettiği kanonik eşdeğerleri birleştirir.
 */
export function composeWith(prev: string, mark: string): string | null {
	if (!MARK.test(mark)) return null;
	const composed = (prev + mark).normalize('NFC');
	return Array.from(composed).length === 1 && composed !== prev ? composed : null;
}

const ALPHABETIC = /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}]/u;

/**
 * `typed`, tek kod noktalı `target`ın kanonik ayrışımının (NFD) baş kısmı mı? (ে ← ো, न ← ऩ).
 * İki vuruşla yazılan birleşik karakterin ilk vuruşu hata sayılmasın diye. Latin/Yunan/Kiril
 * hariç: orada aksanlı harfler ölü tuşla composition olayı içinde tek parça gelir; 'é' yerine
 * 'e' yazmak gerçek bir hatadır.
 */
export function isDecompositionPrefix(typed: string, target: string): boolean {
	if (ALPHABETIC.test(target)) return false;
	const d = Array.from(target.normalize('NFD'));
	if (d.length < 2) return false;
	const t = Array.from(typed.normalize('NFD'));
	return t.length < d.length && t.every((c, i) => c === d[i]);
}

/**
 * Görsel küme (grapheme) sınırları — YALNIZ çizim/caret için; karşılaştırma kod noktasıdır.
 * Intl.Segmenter yoksa her kod noktası ayrı küme sayılır.
 */
let segmenter: Intl.Segmenter | null | undefined;

export function graphemes(s: string): string[] {
	if (segmenter === undefined) {
		const Seg = (Intl as unknown as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
		segmenter = Seg ? new Seg(undefined, { granularity: 'grapheme' }) : null;
	}
	if (!segmenter) return Array.from(s);
	return Array.from(segmenter.segment(s), (x) => x.segment);
}
