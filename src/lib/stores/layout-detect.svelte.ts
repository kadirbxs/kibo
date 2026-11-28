// Klavye düzeni algılama durumu: yazma sırasında toplanan keydown örneklerinden (code, key)
// kayan bir pencereyle detectLayout çalıştırır. UI `layoutDetect.detected` değerini okuyup
// ayardan farklıysa öneri gösterebilir. Bellekte tutulur (kalıcı değil).
import { detectLayout, type KeySample } from '#lib/engine/layout.ts';
import type { KeyboardLayout } from '#lib/engine/types.ts';

/** Penceredeki en fazla örnek. */
export const SAMPLE_WINDOW = 60;

export const layoutDetect: { detected: KeyboardLayout | null; samples: number } = $state({
	detected: null,
	samples: 0
});

let buf: KeySample[] = [];

/** Bir örnek ekler ve algılamayı günceller (karar değişmediyse durum aynı kalır). */
export function addKeySample(code: string, key: string): void {
	buf.push({ code, key });
	if (buf.length > SAMPLE_WINDOW) buf = buf.slice(buf.length - SAMPLE_WINDOW);
	layoutDetect.samples = buf.length;
	const d = detectLayout(buf);
	if (d && d !== layoutDetect.detected) layoutDetect.detected = d;
}

export function resetKeySamples(): void {
	buf = [];
	layoutDetect.samples = 0;
	layoutDetect.detected = null;
}
