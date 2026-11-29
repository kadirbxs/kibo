import { error } from '@sveltejs/kit';
import { ALL_LESSON_IDS, lessonById } from '#lib/lessons/index.ts';
import { localeEntries } from '#lib/i18n/index.ts';
import type { EntryGenerator, PageLoad } from './$types';

export const prerender = true;

// Tüm ders kimlikleri her arayüz dilinde prerender edilir.
export const entries: EntryGenerator = () =>
	ALL_LESSON_IDS.flatMap((id) => localeEntries().map((e) => ({ ...e, id })));

export const load: PageLoad = ({ params }) => {
	const lesson = lessonById(params.id);
	if (!lesson) error(404, 'Not found');
	return { lesson };
};
