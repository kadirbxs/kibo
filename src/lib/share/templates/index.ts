// Şablon kaydı.
import { classic } from './classic.ts';
import { hype } from './hype.ts';
import { replay } from './replay.ts';
import type { Template, TemplateId } from './types.ts';

export const TEMPLATES: readonly Template[] = [hype, classic, replay];

export function getTemplate(id: TemplateId): Template {
	return TEMPLATES.find((t) => t.id === id) ?? hype;
}

export type { Template, TemplateId } from './types.ts';
