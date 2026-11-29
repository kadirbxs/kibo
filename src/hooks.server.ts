// Prerender sırasında <html lang> özniteliğini sayfanın diline göre yazar.
// app.html'deki `%kibo.lang%` / `%kibo.dir%` yer tutucuları burada doldurulur (adapter-static ile çalışır).
import type { Handle } from '@sveltejs/kit/hooks';
import { localeFromPath } from '#lib/i18n/index.ts';

export const handle: Handle = async ({ event, resolve }) => {
	const lang =
		event.params && 'lang' in event.params
			? event.params.lang === 'en'
				? 'en'
				: 'tr'
			: localeFromPath(event.url.pathname);
	return resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%kibo.lang%', lang).replace('%kibo.dir%', 'ltr')
	});
};
