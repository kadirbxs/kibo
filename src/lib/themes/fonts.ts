// Yazı tipi yığınları. Şimdilik font dosyası indirilmiyor: kullanıcıda kuruluysa adıyla,
// değilse sistemdeki en yakın eş-aralıklı yazı tipiyle gösterilir. (Self-host sonraki faz.)
import type { FontId } from '#lib/stores/settings.svelte.ts';

const MONO_FALLBACK =
	"ui-monospace, 'Cascadia Mono', 'SF Mono', Menlo, Consolas, 'Liberation Mono', 'DejaVu Sans Mono', monospace";

export const FONT_STACKS: Record<FontId, string> = {
	jetbrains: `'JetBrains Mono', ${MONO_FALLBACK}`,
	roboto: `'Roboto Mono', ${MONO_FALLBACK}`,
	plex: `'IBM Plex Mono', ${MONO_FALLBACK}`,
	system: MONO_FALLBACK,
	lexend: "'Lexend', 'Atkinson Hyperlegible', 'Segoe UI', system-ui, -apple-system, sans-serif"
};

export const FONT_CACHE_KEY = 'tusla:font-vars';

/** Yazı tipini ve boyutunu `:root`'a uygular (`--font-mono`, `--test-font-size`). SSR'de no-op. */
export function applyFont(font: FontId, sizeRem: number): void {
	if (typeof document === 'undefined') return;
	const vars: Record<string, string> = {
		'--font-mono': FONT_STACKS[font] ?? FONT_STACKS.jetbrains,
		'--test-font-size': `${sizeRem}rem`
	};
	const root = document.documentElement;
	for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
	try {
		localStorage.setItem(FONT_CACHE_KEY, JSON.stringify({ vars }));
	} catch {
		/* yok say */
	}
}
