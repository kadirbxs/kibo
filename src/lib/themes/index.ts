// Tuşla renk takımları ("colourway") — tamamı özgün. Bir tema yalnızca CSS değişkenlerini değiştirir.
// Her takım: bir "plaka" (bg), üzerinde tuş kapakları (surface) ve kapakların alt kenarı
// (keycapEdge); iki vurgu tonu: accent (mod tuşları, seçili durum) ve accent2 (imleç, rekor, LED).
// Kontrast kuralları (tests/unit/platform/themes.test.ts doğrular):
//   text/bg ≥ 7, text/surface ≥ 7, textDim/bg ≥ 4.5, accent/bg ≥ 3, accent/surface ≥ 3,
//   accent2/bg ≥ 3, accent2/surface ≥ 3, error/bg ≥ 3, caret/bg ≥ 3,
//   türetilen --legend-dim/surface ≥ 4.5, --on-accent/accent ≥ 4.5,
//   keycapEdge surface'ten koyu ve ondan ayırt edilebilir (≥ 1.15).

export interface ThemeColors {
	/** plaka / sayfa zemini */
	bg: string;
	/** tuş kapağı yüzü, paneller */
	surface: string;
	/** tuş kapağının alt kenarı (basılınca kısalan gölge) */
	keycapEdge: string;
	/** legend: ana metin */
	text: string;
	/** soluk metin (yalnızca bg üzerinde; kapak üstünde --legend-dim kullanılır) */
	textDim: string;
	/** vurgu 1: mod tuşu rengi, seçili durum, bağlantılar */
	accent: string;
	/** vurgu 2: imleç, rekor, LED */
	accent2: string;
	error: string;
	errorExtra: string;
	caret: string;
}

export interface Theme {
	id: string;
	name: { tr: string; en: string };
	dark: boolean;
	colors: ThemeColors;
}

export const DEFAULT_THEME = 'grafit';

export const themes: Theme[] = [
	{
		id: 'grafit',
		name: { tr: 'grafit', en: 'graphite' },
		dark: true,
		colors: {
			bg: '#202227',
			surface: '#2c2f36',
			keycapEdge: '#17191d',
			text: '#e8e2d4',
			textDim: '#8a8f99',
			accent: '#5aa9b5',
			accent2: '#e2b44b',
			error: '#ef6b67',
			errorExtra: '#b84f4c',
			caret: '#e2b44b'
		}
	},
	{
		id: 'gece',
		name: { tr: 'gece', en: 'night' },
		dark: true,
		colors: {
			bg: '#161b26',
			surface: '#222939',
			keycapEdge: '#0d1118',
			text: '#e4e9f2',
			textDim: '#8a96ab',
			accent: '#7fb4f0',
			accent2: '#f2c879',
			error: '#ff7f8c',
			errorExtra: '#c4606b',
			caret: '#7fb4f0'
		}
	},
	{
		id: 'kagit',
		name: { tr: 'kağıt', en: 'paper' },
		dark: false,
		colors: {
			bg: '#eceef0',
			surface: '#fbfbfa',
			keycapEdge: '#b9bec6',
			text: '#1f232a',
			textDim: '#5f6670',
			accent: '#1f6f7a',
			accent2: '#a86b00',
			error: '#b8322a',
			errorExtra: '#8a241e',
			caret: '#1f6f7a'
		}
	},
	{
		id: 'lale',
		name: { tr: 'lale', en: 'tulip' },
		dark: true,
		colors: {
			bg: '#24121b',
			surface: '#341a27',
			keycapEdge: '#160a10',
			text: '#f6e6ec',
			textDim: '#ad8797',
			accent: '#ff86a8',
			accent2: '#9fd8a0',
			error: '#ffb35c',
			errorExtra: '#c98a43',
			caret: '#ff86a8'
		}
	},
	{
		id: 'cini',
		name: { tr: 'çini', en: 'iznik' },
		dark: false,
		colors: {
			bg: '#eef3f8',
			surface: '#ffffff',
			keycapEdge: '#b4c3d6',
			text: '#11264a',
			textDim: '#586a85',
			accent: '#1a56b0',
			accent2: '#0f7c80',
			error: '#c0362c',
			errorExtra: '#8f2820',
			caret: '#0f7c80'
		}
	},
	{
		id: 'kahve',
		name: { tr: 'kahve', en: 'coffee' },
		dark: true,
		colors: {
			bg: '#1f1712',
			surface: '#2d221b',
			keycapEdge: '#130d09',
			text: '#f1e5d5',
			textDim: '#a38d78',
			accent: '#e0a96d',
			accent2: '#8fc1b5',
			error: '#ff7d6b',
			errorExtra: '#c55f51',
			caret: '#f1e5d5'
		}
	},
	{
		id: 'deniz',
		name: { tr: 'deniz', en: 'sea' },
		dark: true,
		colors: {
			bg: '#08262e',
			surface: '#0f3540',
			keycapEdge: '#041519',
			text: '#e0f3f4',
			textDim: '#7aa9b0',
			accent: '#ffa384',
			accent2: '#7fe0d0',
			error: '#ff6f7d',
			errorExtra: '#d14f5e',
			caret: '#ffa384'
		}
	},
	{
		id: 'orman',
		name: { tr: 'orman', en: 'forest' },
		dark: true,
		colors: {
			bg: '#131f19',
			surface: '#1d2c24',
			keycapEdge: '#0a120e',
			text: '#e1eee3',
			textDim: '#84a08c',
			accent: '#a3d47a',
			accent2: '#e8c46a',
			error: '#ff8a6e',
			errorExtra: '#cc6a53',
			caret: '#a3d47a'
		}
	},
	{
		id: 'gun-batimi',
		name: { tr: 'gün batımı', en: 'sunset' },
		dark: true,
		colors: {
			bg: '#2a1632',
			surface: '#3a2044',
			keycapEdge: '#1a0b20',
			text: '#fbeae1',
			textDim: '#b393a8',
			accent: '#ffa062',
			accent2: '#ffd36e',
			error: '#ff6b8b',
			errorExtra: '#d04f6f',
			caret: '#ffa062'
		}
	},
	{
		id: 'murekkep',
		name: { tr: 'mürekkep', en: 'ink' },
		dark: false,
		colors: {
			bg: '#f7f7f5',
			surface: '#ffffff',
			keycapEdge: '#c4c4c0',
			text: '#121212',
			textDim: '#636363',
			accent: '#3b3fc0',
			accent2: '#a05a00',
			error: '#c22a2a',
			errorExtra: '#8c1f1f',
			caret: '#3b3fc0'
		}
	},
	{
		id: 'lavanta',
		name: { tr: 'lavanta', en: 'lavender' },
		dark: false,
		colors: {
			bg: '#efeaf6',
			surface: '#fbf9fe',
			keycapEdge: '#c3b8d6',
			text: '#271f3d',
			textDim: '#685e80',
			accent: '#6a42c2',
			accent2: '#2f7d6d',
			error: '#c2335b',
			errorExtra: '#8f2544',
			caret: '#6a42c2'
		}
	},
	{
		id: 'kum',
		name: { tr: 'kum', en: 'sand' },
		dark: false,
		colors: {
			bg: '#e8dfcc',
			surface: '#f5efe2',
			keycapEdge: '#c2b597',
			text: '#2e2414',
			textDim: '#6c5d44',
			accent: '#1d6670',
			accent2: '#9a5b12',
			error: '#b3202f',
			errorExtra: '#801722',
			caret: '#1d6670'
		}
	},
	{
		id: 'berrak',
		name: { tr: 'berrak (renk körü dostu)', en: 'clear (colour-blind friendly)' },
		dark: true,
		colors: {
			// Okabe–Ito paletinden: doğru = metin, hata = turuncu, vurgu = gök mavisi, vurgu 2 = sarı.
			bg: '#17191f',
			surface: '#232730',
			keycapEdge: '#0e1014',
			text: '#f2f2f2',
			textDim: '#949ba7',
			accent: '#56b4e9',
			accent2: '#f0e442',
			error: '#e69f00',
			errorExtra: '#b07a00',
			caret: '#56b4e9'
		}
	},
	{
		id: 'yuksek-kontrast-koyu',
		name: { tr: 'yüksek kontrast koyu', en: 'high contrast dark' },
		dark: true,
		colors: {
			bg: '#000000',
			surface: '#1c1c1c',
			keycapEdge: '#000000',
			text: '#ffffff',
			textDim: '#b3b3b3',
			accent: '#3ff0ff',
			accent2: '#ffd400',
			error: '#ff6b6b',
			errorExtra: '#ff9e9e',
			caret: '#3ff0ff'
		}
	},
	{
		id: 'yuksek-kontrast-acik',
		name: { tr: 'yüksek kontrast açık', en: 'high contrast light' },
		dark: false,
		colors: {
			bg: '#ffffff',
			surface: '#f0f0f0',
			keycapEdge: '#767676',
			text: '#000000',
			textDim: '#555555',
			accent: '#0030c2',
			accent2: '#8a4b00',
			error: '#b00020',
			errorExtra: '#6e0014',
			caret: '#000000'
		}
	}
];

/** Kimliğe göre tema; bilinmeyen kimlikte varsayılan (grafit). */
export function getTheme(id: string): Theme {
	return themes.find((t) => t.id === id) ?? themes.find((t) => t.id === DEFAULT_THEME)!;
}

// — renk yardımcıları —

function parseHex(hex: string): [number, number, number] {
	const m = /^#?([0-9a-f]{6})$/i.exec(hex);
	if (!m) throw new Error(`geçersiz renk: ${hex}`);
	const n = parseInt(m[1], 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** sRGB'de a ile b'yi karıştırır (k = a'nın payı, 0–1); CSS `color-mix(in srgb, …)` ile aynı. */
export function mixHex(a: string, b: string, k: number): string {
	const pa = parseHex(a);
	const pb = parseHex(b);
	return (
		'#' +
		pa
			.map((v, i) =>
				Math.round(v * k + pb[i] * (1 - k))
					.toString(16)
					.padStart(2, '0')
			)
			.join('')
	);
}

/** Tuş kapağı üzerindeki ikincil legend rengi (seçili olmayan tuşlar, kapak üstü açıklamalar). */
export function legendDim(c: ThemeColors): string {
	return mixHex(c.text, c.surface, 0.66);
}

/** Vurgu renginde dolgulu öğenin üstündeki metin: bg veya text'ten hangisi daha okunaklıysa. */
export function onAccent(c: ThemeColors): string {
	return contrast(c.bg, c.accent) >= contrast(c.text, c.accent) ? c.bg : c.text;
}

/** Tema renklerini CSS değişkeni haritasına çevirir. */
export function themeVars(theme: Theme): Record<string, string> {
	const c = theme.colors;
	return {
		'--bg': c.bg,
		'--surface': c.surface,
		'--keycap-edge': c.keycapEdge,
		'--text': c.text,
		'--text-dim': c.textDim,
		'--legend-dim': legendDim(c),
		'--accent': c.accent,
		'--accent-2': c.accent2,
		'--on-accent': onAccent(c),
		'--error': c.error,
		'--error-extra': c.errorExtra,
		'--caret': c.caret
	};
}

/** app.html'deki satır içi betik ilk boyamadan önce bu anahtarı okur (FOUC yok). */
export const THEME_CACHE_KEY = 'tusla:theme-vars';

/** Temayı `:root`'a uygular ve ilk boyama önbelleğine yazar. SSR'de no-op. */
export function applyTheme(id: string): void {
	if (typeof document === 'undefined') return;
	const theme = getTheme(id);
	const vars = themeVars(theme);
	const root = document.documentElement;
	for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
	root.dataset.theme = theme.id;
	root.style.colorScheme = theme.dark ? 'dark' : 'light';
	document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.colors.bg);
	try {
		localStorage.setItem(THEME_CACHE_KEY, JSON.stringify({ id: theme.id, dark: theme.dark, vars }));
	} catch {
		/* yok say */
	}
}

// — Kontrast hesapları (WCAG 2.x) —

function channel(v: number): number {
	const s = v / 255;
	return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
	const [r, g, b] = parseHex(hex);
	return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a: string, b: string): number {
	const la = luminance(a);
	const lb = luminance(b);
	return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
