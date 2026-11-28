// Tuşla temaları — tamamı özgün. Bir tema yalnızca CSS değişkenlerini değiştirir.
// Kontrast kuralları (tests/unit/platform/themes.test.ts doğrular):
//   text/bg ≥ 7, textDim/bg ≥ 3, accent/bg ≥ 3, error/bg ≥ 3, caret/bg ≥ 3.

export interface ThemeColors {
	bg: string;
	surface: string;
	text: string;
	textDim: string;
	accent: string;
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

export const DEFAULT_THEME = 'gece';

export const themes: Theme[] = [
	{
		id: 'gece',
		name: { tr: 'gece', en: 'night' },
		dark: true,
		colors: {
			bg: '#0e1726',
			surface: '#16223a',
			text: '#e3ebf3',
			textDim: '#7489a3',
			accent: '#5fe3c4',
			error: '#ff7b8a',
			errorExtra: '#c75d6c',
			caret: '#5fe3c4'
		}
	},
	{
		id: 'kagit',
		name: { tr: 'kağıt', en: 'paper' },
		dark: false,
		colors: {
			bg: '#f6f2e9',
			surface: '#ebe5d7',
			text: '#25221d',
			textDim: '#857c6e',
			accent: '#1d6b73',
			error: '#b4321f',
			errorExtra: '#8a2a1b',
			caret: '#1d6b73'
		}
	},
	{
		id: 'lale',
		name: { tr: 'lale', en: 'tulip' },
		dark: true,
		colors: {
			bg: '#260d18',
			surface: '#361526',
			text: '#f7e6ec',
			textDim: '#a27b8a',
			accent: '#ff7aa0',
			error: '#ffb35c',
			errorExtra: '#c98a43',
			caret: '#ff7aa0'
		}
	},
	{
		id: 'cini',
		name: { tr: 'çini', en: 'iznik' },
		dark: false,
		colors: {
			bg: '#f1f5f9',
			surface: '#e1e9f2',
			text: '#11264a',
			textDim: '#62738c',
			accent: '#1857b8',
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
			bg: '#1e1510',
			surface: '#2b2019',
			text: '#f1e5d5',
			textDim: '#9a8470',
			accent: '#e0a96d',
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
			bg: '#062a33',
			surface: '#0b3741',
			text: '#e0f3f4',
			textDim: '#6c9ea6',
			accent: '#ffa384',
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
			bg: '#111f18',
			surface: '#1a2c22',
			text: '#e1eee3',
			textDim: '#7a9682',
			accent: '#9ad46f',
			error: '#ff8a6e',
			errorExtra: '#cc6a53',
			caret: '#9ad46f'
		}
	},
	{
		id: 'gun-batimi',
		name: { tr: 'gün batımı', en: 'sunset' },
		dark: true,
		colors: {
			bg: '#2a1532',
			surface: '#3a1f44',
			text: '#fbeae1',
			textDim: '#ac8aa0',
			accent: '#ffa062',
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
			bg: '#fbfbf9',
			surface: '#eeeeea',
			text: '#121212',
			textDim: '#707070',
			accent: '#3b3fc0',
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
			bg: '#f2eef8',
			surface: '#e4ddf0',
			text: '#271f3d',
			textDim: '#776d8c',
			accent: '#6a42c2',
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
			bg: '#efe4cf',
			surface: '#e3d5ba',
			text: '#2e2414',
			textDim: '#7d6c50',
			accent: '#a0461c',
			error: '#b3202f',
			errorExtra: '#801722',
			caret: '#a0461c'
		}
	},
	{
		id: 'berrak',
		name: { tr: 'berrak (renk körü dostu)', en: 'clear (colour-blind friendly)' },
		dark: true,
		colors: {
			// Okabe–Ito paletinden: doğru = metin, hata = turuncu, vurgu = gök mavisi.
			bg: '#15181e',
			surface: '#20242c',
			text: '#f2f2f2',
			textDim: '#8c939f',
			accent: '#56b4e9',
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
			surface: '#141414',
			text: '#ffffff',
			textDim: '#b3b3b3',
			accent: '#3ff0ff',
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
			surface: '#ededed',
			text: '#000000',
			textDim: '#555555',
			accent: '#0030c2',
			error: '#b00020',
			errorExtra: '#6e0014',
			caret: '#000000'
		}
	}
];

export function getTheme(id: string): Theme {
	return themes.find((t) => t.id === id) ?? themes[0];
}

/** Tema renklerini CSS değişkeni haritasına çevirir. */
export function themeVars(theme: Theme): Record<string, string> {
	const c = theme.colors;
	return {
		'--bg': c.bg,
		'--surface': c.surface,
		'--text': c.text,
		'--text-dim': c.textDim,
		'--accent': c.accent,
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
	const m = /^#?([0-9a-f]{6})$/i.exec(hex);
	if (!m) throw new Error(`geçersiz renk: ${hex}`);
	const n = parseInt(m[1], 16);
	return (
		0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
	);
}

export function contrast(a: string, b: string): number {
	const la = luminance(a);
	const lb = luminance(b);
	return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
