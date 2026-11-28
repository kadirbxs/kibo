// Base yoluna duyarlı yerelleştirilmiş linkler (yalnızca Svelte bileşenlerinde / SvelteKit içinde).
import { resolve } from '$app/paths';
import type { Language } from '#lib/engine/types.ts';
import { localizedHref } from './index';

const resolvePath = resolve as unknown as (pathname: string) => string;

/** '/settings/' + 'en' → '<base>/en/settings/'. */
export function href(path: string, lang: Language): string {
	return resolvePath(localizedHref(path, lang).slice(1));
}
