// Paylaşım metinleri ve sosyal ağ niyet (intent) bağlantıları (saf, birim testli).
import type { TestResult } from '#lib/engine/types.ts';
import { fmt, type Dict } from '#lib/i18n/index.ts';
import { modeLabel } from '../format.ts';

/** Kışkırtıcı paylaşım metni: "142 wpm in english 1k. Your turn 👀 {url}" (rakamlar Latin). */
export function hypeText(result: TestResult, t: Dict, url: string, isPb = false): string {
	const vars = {
		wpm: String(Math.max(0, Math.round(result.wpm))),
		mode: modeLabel(result.config, t),
		url
	};
	return fmt(isPb && !result.failed ? t.studio.hypePb : t.studio.hype, vars).trim();
}

export type IntentId = 'x' | 'reddit' | 'whatsapp' | 'telegram';
export const INTENT_IDS: readonly IntentId[] = ['x', 'whatsapp', 'telegram', 'reddit'];
export const INTENT_NAMES: Record<IntentId, string> = {
	x: 'X',
	reddit: 'Reddit',
	whatsapp: 'WhatsApp',
	telegram: 'Telegram'
};

/** Metin içindeki adresi ayırır (Telegram/Reddit adresi ayrı alır). */
function withoutUrl(text: string, url: string): string {
	return url ? text.replace(url, '').replace(/\s+$/, '').trim() : text;
}

export function intentUrl(id: IntentId, text: string, url: string): string {
	const e = encodeURIComponent;
	switch (id) {
		case 'x':
			return `https://x.com/intent/post?text=${e(text)}`;
		case 'whatsapp':
			return `https://wa.me/?text=${e(text)}`;
		case 'telegram':
			return `https://t.me/share/url?url=${e(url)}&text=${e(withoutUrl(text, url))}`;
		case 'reddit':
			return `https://www.reddit.com/submit?url=${e(url)}&title=${e(withoutUrl(text, url))}`;
	}
}

/** Dışa aktarılan dosyanın adı: kibo-142wpm-hype.mp4 */
export function exportFilename(result: TestResult, template: string, ext: string): string {
	return `kibo-${Math.max(0, Math.round(result.wpm))}wpm-${template}.${ext}`;
}
