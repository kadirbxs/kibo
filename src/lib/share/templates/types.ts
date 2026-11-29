// Paylaşım Stüdyosu şablon sözleşmesi. Şablonlar yalnızca ön planı çizer; arka plan (hazır
// animasyon ya da kullanıcı medyası), karartma ve çıkartmalar compose.ts'de katmanlanır.
import type { SecondSample, WordState } from '#lib/engine/types.ts';
import type { CardColors } from '../card.ts';

export interface Frame {
	/** Klibin başından itibaren saniye. */
	t: number;
	/** Klip süresi (sn): uzun müzik/videoyla şablon animasyonundan uzun olabilir (≤ 60). */
	duration: number;
	/**
	 * Şablon animasyonunun süresi (sn; normalde `Template.duration`, GIF'te daha kısa olabilir).
	 * Şablonlar zamanlamayı buna ölçekler, sonrasında son karede (bitmiş metin, son wpm) durur.
	 */
	animDuration: number;
	w: number;
	h: number;
}

export interface ReplayView {
	words: readonly WordState[];
	index: number;
}

/** Tuş günlüğünden yeniden yazım akışı (ms → o anki kelimeler). */
export interface ReplayFeed {
	/** Testin süresi (ms). */
	durationMs: number;
	at(ms: number): ReplayView;
}

export interface CardLabels {
	wpm: string;
	accuracy: string;
	raw: string;
	consistency: string;
	time: string;
	newPb: string;
	failed: string;
	tagline: string;
	replay: string;
}

/** Şablonların çizdiği veri (sonuçtan ve sözlükten türetilmiş, hazır biçimli). */
export interface CardData {
	wpm: number;
	raw: number;
	accuracy: number;
	consistency: number;
	/** sn */
	duration: number;
	failed: boolean;
	history: readonly SecondSample[];
	/** 'time 30 · English' */
	modeLabel: string;
	/** '97%' (dile göre) */
	accText: string;
	consText: string;
	/** '30 s' */
	timeText: string;
	siteName: string;
	/** Protokolsüz site adresi. */
	url: string;
	labels: CardLabels;
	isPb: boolean;
	/** Önceki rekora göre fark (wpm); yoksa null. */
	pbDiff: number | null;
	/** Kullanıcının başlık metni (boş olabilir). */
	caption: string;
	/** Arayüz yönü (etiket yerleşimi). */
	uiDir: 'ltr' | 'rtl';
	/** Yazılan metnin yönü (test dili). */
	textDir: 'ltr' | 'rtl';
	/** Test dili BCP 47 kodu (büyük/küçük harf, ölçüm). */
	textLang: string;
	replay: ReplayFeed | null;
}

export interface CardStyle {
	colors: CardColors;
	/** Vurgu rengi (kullanıcı seçer; varsayılan tema vurgusu). */
	accent: string;
	/** Arka plan medya mı (true → paneller daha opak, metne gölge). */
	busyBackground: boolean;
}

export type TemplateId = 'classic' | 'hype' | 'replay';

export interface Template {
	id: TemplateId;
	/** Animasyon süresi (sn), 5–15. Klip müzik/videoyla daha uzun olabilir. */
	duration(data: CardData): number;
	/** Bir kareyi çizer. Saf: aynı (frame, data, style) → aynı görüntü. */
	drawFrame(ctx: CanvasRenderingContext2D, frame: Frame, data: CardData, style: CardStyle): void;
}
