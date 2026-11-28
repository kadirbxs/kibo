// Yazı tipleri — @fontsource paketlerinden self-host (OFL), yalnızca latin + latin-ext (Türkçe).
// Arayüz: IBM Plex Sans (400/500/600). Test metni varsayılanı: JetBrains Mono 400.
// İkisi `./fonts/core.css` ile (app.css'ten) her sayfada yüklenir. Diğer test yazı tipleri
// (Roboto Mono, IBM Plex Mono, Lexend) yalnızca seçildiklerinde tembel yüklenir.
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

/** Varsayılan pakette olmayan yazı tiplerinin @font-face dosyaları (Vite ayrı CSS parçası üretir). */
const LAZY_FONTS: Partial<Record<FontId, () => Promise<unknown>>> = {
	roboto: () => import('./fonts/roboto-mono.css'),
	plex: () => import('./fonts/ibm-plex-mono.css'),
	lexend: () => import('./fonts/lexend.css')
};

const loaded = new Set<FontId>();

function ensureFontLoaded(font: FontId): void {
	const load = LAZY_FONTS[font];
	if (!load || loaded.has(font)) return;
	loaded.add(font);
	load().catch(() => loaded.delete(font));
}

export const FONT_CACHE_KEY = 'tusla:font-vars';

/** Yazı tipini ve boyutunu `:root`'a uygular (`--font-mono`, `--test-font-size`). SSR'de no-op. */
export function applyFont(font: FontId, sizeRem: number): void {
	if (typeof document === 'undefined') return;
	ensureFontLoaded(font);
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
