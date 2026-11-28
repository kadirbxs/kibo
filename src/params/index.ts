// SvelteKit 3 parametre eşleştiricileri (files.params varsayılanı: src/params).
import { defineParams } from '@sveltejs/kit/params';
import { lang } from './lang.ts';

export const params = defineParams({ lang });
