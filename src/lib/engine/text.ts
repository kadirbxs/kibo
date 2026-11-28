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
