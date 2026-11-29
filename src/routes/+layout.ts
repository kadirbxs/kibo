import { loadLocale } from '#lib/i18n/index.ts';
import { pageLocale } from '#lib/i18n/links.ts';
import type { LayoutLoad } from './$types';

// Tüm statik sayfalar derleme anında HTML'e dönüştürülür (GitHub Pages'te 200 yanıtı + SEO).
export const prerender = true;
export const trailingSlash = 'always';

// Hata / 404 sayfaları `[[lang]]` layout'una girmeyebilir: sözlüğü burada da yükle.
export const load: LayoutLoad = async ({ params, url }) => {
	await loadLocale(pageLocale(params as Record<string, string | undefined>, url.pathname));
};
