// `[[lang=lang]]` eşleştiricisi: varsayılan dil (en, öneksiz) dışındaki arayüz dillerini eşler.
import { PREFIXED_LOCALES, type PrefixedLocale } from '#lib/i18n/locales.ts';

export function lang(param: string): PrefixedLocale | undefined {
	return PREFIXED_LOCALES.find((c) => c === param);
}
