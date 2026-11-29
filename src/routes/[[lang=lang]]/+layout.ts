import { langFromParam, loadLocale } from '#lib/i18n/index.ts';
import type { LayoutLoad } from './$types';

// Arayüz sözlüğü burada beklenir: prerender HTML'i çevrilmiş metni içerir, istemcide yanıp sönme
// olmaz. Sonrasında bileşenler `getT(lang)` ile eşzamanlı okur.
export const load: LayoutLoad = async ({ params }) => {
	const lang = langFromParam(params.lang);
	await loadLocale(lang);
	return { lang };
};
