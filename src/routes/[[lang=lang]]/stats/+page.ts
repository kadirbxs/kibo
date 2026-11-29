import { localeEntries } from '#lib/i18n/index.ts';
import type { EntryGenerator } from './$types';

// Her arayüz dili prerender edilir: varsayılan (en) öneksiz, diğerleri `/tr/` …
export const entries: EntryGenerator = () => localeEntries();
