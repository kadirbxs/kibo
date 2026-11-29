// Sonuç + sözlük → şablon verisi (CardData). Saf (Replay motoru saf TS).
import { Replay } from '#lib/engine/replay.ts';
import type { TestResult } from '#lib/engine/types.ts';
import { fmt, type Dict } from '#lib/i18n/index.ts';
import { getTypingLanguage } from '#lib/data/languages.ts';
import { displayUrl, modeLabel, percent } from '../format.ts';
import type { CardData, ReplayFeed } from '../templates/types.ts';

/** Engine Replay'i şablon akışına sarar (ileri sarma artımlı, geri sarmada baştan kurar). */
export function replayFeed(result: TestResult): ReplayFeed | null {
	if (!result.keylog?.length || !result.targets?.length) return null;
	const r = new Replay(result);
	return {
		durationMs: r.duration,
		at(ms: number) {
			const s = r.seek(Math.max(0, ms));
			return { words: s.words, index: s.index };
		}
	};
}

export interface CardDataOptions {
	t: Dict;
	uiDir: 'ltr' | 'rtl';
	url: string;
	caption?: string;
	isPb?: boolean;
	pbDiff?: number | null;
	/** Varsayılan: sonuçtan Replay akışı. Testlerde null verilebilir. */
	replay?: ReplayFeed | null;
}

export function buildCardData(result: TestResult, o: CardDataOptions): CardData {
	const { t } = o;
	const lang = getTypingLanguage(result.config.language);
	return {
		wpm: result.wpm,
		raw: result.raw,
		accuracy: result.accuracy,
		consistency: result.consistency,
		duration: result.duration,
		failed: result.failed,
		history: result.history,
		modeLabel: modeLabel(result.config, t),
		accText: percent(result.accuracy, t),
		consText: percent(result.consistency, t),
		timeText: fmt(t.result.seconds, { n: Math.round(result.duration) }),
		siteName: t.meta.siteName,
		url: displayUrl(o.url),
		labels: {
			wpm: t.result.wpm,
			accuracy: t.result.accuracy,
			raw: t.result.raw,
			consistency: t.result.consistency,
			time: t.result.time,
			newPb: t.studio.newPbShort,
			failed: t.share.failedBadge,
			tagline: t.share.cardTagline,
			yourTurn: t.studio.yourTurn,
			replay: t.studio.replayLabel
		},
		isPb: !!o.isPb && !result.failed,
		pbDiff: o.pbDiff ?? null,
		caption: (o.caption ?? '').trim().slice(0, CAPTION_MAX),
		uiDir: o.uiDir,
		textDir: lang?.dir ?? 'ltr',
		textLang: lang?.caseLocale ?? result.config.language,
		replay: o.replay === undefined ? replayFeed(result) : o.replay
	};
}

export const CAPTION_MAX = 60;
