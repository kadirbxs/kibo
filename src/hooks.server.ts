// Prerender sırasında <html lang dir> özniteliklerini sayfanın arayüz diline göre yazar.
// app.html'deki `%kibo.lang%` / `%kibo.dir%` yer tutucuları burada doldurulur (adapter-static ile çalışır).
import type { Handle } from '@sveltejs/kit/hooks';
import { localeDir } from '#lib/i18n/locales.ts';
import { pageLocale } from '#lib/i18n/links.ts';

export const handle: Handle = async ({ event, resolve }) => {
	const lang = pageLocale(
		(event.params ?? {}) as Record<string, string | undefined>,
		event.url.pathname
	);
	const dir = localeDir(lang);
	return resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%kibo.lang%', lang).replace('%kibo.dir%', dir)
	});
};
