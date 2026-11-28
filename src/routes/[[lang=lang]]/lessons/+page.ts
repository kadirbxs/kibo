import type { EntryGenerator } from './$types';

// Her iki dil de prerender edilir: TR öneksiz, EN `/en/`.
export const entries: EntryGenerator = () => [{}, { lang: 'en' }];
