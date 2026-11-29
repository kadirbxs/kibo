// Ayarların tanımı: ayarlar sayfası ve komut paleti aynı listeden üretilir.
import type { Dict } from '#lib/i18n/index.ts';
import { hasQuotes, hasWordlist, typingLanguageName } from '#lib/data/languages.ts';
import {
	SETTING_OPTIONS,
	SETTING_RANGES,
	TIME_PRESETS,
	WORD_PRESETS,
	type Settings
} from './settings.svelte';

export type SettingGroup = 'test' | 'behavior' | 'appearance' | 'sound';
type EnumKey = keyof typeof SETTING_OPTIONS;
type RangeKey = keyof typeof SETTING_RANGES;
type BoolKey = {
	[K in keyof Settings]: Settings[K] extends boolean ? K : never;
}[keyof Settings];

export type SettingDef =
	| { key: EnumKey; group: SettingGroup; kind: 'enum'; options: readonly string[] }
	| { key: BoolKey; group: SettingGroup; kind: 'bool' }
	| {
			key: RangeKey;
			group: SettingGroup;
			kind: 'number';
			min: number;
			max: number;
			step: number;
			presets?: readonly number[];
	  }
	| { key: 'customText'; group: SettingGroup; kind: 'text' }
	| { key: 'theme'; group: SettingGroup; kind: 'theme' };

const e = (key: EnumKey, group: SettingGroup): SettingDef => ({
	key,
	group,
	kind: 'enum',
	options: SETTING_OPTIONS[key]
});
const b = (key: BoolKey, group: SettingGroup): SettingDef => ({ key, group, kind: 'bool' });
const n = (key: RangeKey, group: SettingGroup, presets?: readonly number[]): SettingDef => ({
	key,
	group,
	kind: 'number',
	...SETTING_RANGES[key],
	presets
});

export const SETTING_DEFS: SettingDef[] = [
	// test
	e('mode', 'test'),
	e('practiceKind', 'test'),
	e('language', 'test'),
	e('wordlist', 'test'),
	n('time', 'test', TIME_PRESETS),
	n('words', 'test', WORD_PRESETS),
	e('quoteLength', 'test'),
	b('punctuation', 'test'),
	b('numbers', 'test'),
	{ key: 'customText', group: 'test', kind: 'text' },
	e('difficulty', 'test'),
	e('stopOnError', 'test'),
	e('confidence', 'test'),
	b('blind', 'test'),
	b('asciiTolerant', 'test'),
	// davranış
	e('quickRestart', 'behavior'),
	b('focusMode', 'behavior'),
	b('liveWpm', 'behavior'),
	b('liveAcc', 'behavior'),
	b('showProgress', 'behavior'),
	e('paceCaret', 'behavior'),
	n('paceWpm', 'behavior', [40, 60, 80, 100, 120]),
	b('showKeyboard', 'behavior'),
	e('layout', 'behavior'),
	// görünüm
	{ key: 'theme', group: 'appearance', kind: 'theme' },
	e('font', 'appearance'),
	n('fontSize', 'appearance', [1, 1.25, 1.5, 2, 2.5, 3]),
	e('caretStyle', 'appearance'),
	b('smoothCaret', 'appearance'),
	// ses
	e('sound', 'sound'),
	b('errorSound', 'sound')
];

export const SETTING_GROUPS: SettingGroup[] = ['test', 'behavior', 'appearance', 'sound'];

export function settingLabel(t: Dict, key: keyof Settings): { label: string; desc: string } {
	const entry = (t.settings as unknown as Record<string, { label: string; desc: string }>)[key];
	return entry ?? { label: key, desc: '' };
}

/** Seçenek değerinin yerelleştirilmiş adı. */
export function optionLabel(
	t: Dict,
	key: keyof Settings,
	value: string | number | boolean
): string {
	if (typeof value === 'boolean') return value ? t.settings.on : t.settings.off;
	const v = String(value);
	const pick = (o: Record<string, unknown>) => (typeof o[v] === 'string' ? (o[v] as string) : v);
	switch (key) {
		case 'mode':
			return pick(t.modes);
		case 'language':
			return typingLanguageName(v);
		case 'wordlist':
			return v;
		case 'quoteLength':
			return pick(t.quoteLength);
		case 'difficulty':
			return pick(t.difficulty);
		case 'practiceKind':
			return pick(t.practiceKind);
		case 'time':
			return `${v} s`;
		case 'fontSize':
			return `${v} rem`;
		case 'paceWpm':
			return `${v} wpm`;
		default: {
			const entry = (t.settings as unknown as Record<string, Record<string, unknown>>)[key];
			return entry ? pick(entry) : v;
		}
	}
}

/**
 * Seçili test diline göre gösterilecek seçenekler (ayarlar sayfası, komut paleti): liste boyutu
 * yalnız dilde olanlar; alıntı seti olmayan dilde alıntı modu yok.
 */
export function availableOptions(
	key: keyof Settings,
	options: readonly string[],
	s: Pick<Settings, 'language'>
): readonly string[] {
	if (key === 'wordlist') return options.filter((o) => hasWordlist(s.language, o));
	if (key === 'mode' && !hasQuotes(s.language)) return options.filter((o) => o !== 'quote');
	return options;
}
