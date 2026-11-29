<!--
	Ders alıştırması: lessonDrill kelimeleriyle bir TypingSession (özel metin kipi) çalıştırır,
	parmak renkli canlı klavye ve sıradaki tuş ipucu gösterir, sonunda yıldızlı sonuç kartı.
	Sonuçlar test geçmişine / rekorlara girmez; yalnızca ders ilerlemesine (stores/lessons) yazılır.
-->
<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import {
		TypingSession,
		attachInput,
		createRng,
		fingerFor,
		randomSeed,
		type InputHandlers,
		type TestConfig,
		type WordData
	} from '#lib/engine/index.ts';
	import { loadWords } from '#lib/data/loader.ts';
	import type { UiLocale } from '#lib/i18n/locales.ts';
	import { lessonDrill, lessonStars, nextLesson, type Lesson } from '#lib/lessons/index.ts';
	import { recordLessonResult, type LessonProgress } from '#lib/stores/lessons.ts';
	import { settings } from '#lib/stores/settings.svelte.ts';
	import { addKeySample } from '#lib/stores/layout-detect.svelte.ts';
	import { ui } from '#lib/stores/ui.svelte.ts';
	import { playError, playKey, type KeyVariant } from '#lib/audio/sounds.ts';
	import { fmt, getT } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import WordsView from '#lib/components/test/WordsView.svelte';
	import { snapshotWord, syncViews, type WordView } from '#lib/components/test/helpers.ts';
	import LiveKeyboard from '#lib/components/keyboard/LiveKeyboard.svelte';
	import { keysForChar } from '#lib/components/keyboard/geometry.ts';
	import Stars from './Stars.svelte';

	let { lesson, lang }: { lesson: Lesson; lang: UiLocale } = $props();

	const t = $derived(getT(lang));
	const L = $derived(t.lessons);

	const DRILL_WORDS = 30;
	const RESULT_LOCK_MS = 800;

	type Phase = 'loading' | 'test' | 'result';

	let phase = $state<Phase>('loading');
	let session = $state.raw<TypingSession | null>(null);
	let views = $state.raw<WordView[]>([]);
	let rev = $state(0);
	let index = $state(0);
	let testId = $state(0);
	let focused = $state(false);
	let outcome = $state.raw<{
		wpm: number;
		accuracy: number;
		stars: number;
		best: LessonProgress;
	} | null>(null);

	let input = $state<HTMLInputElement>();
	let resultEl = $state<HTMLElement>();

	let token = 0;
	let lastVersion = -1;
	let lengths: number[] = [];
	let lockUntil = 0;

	const following = $derived(nextLesson(lesson));

	async function start() {
		const my = ++token;
		phase = 'loading';
		outcome = null;
		let data: WordData | null = null;
		try {
			data = await loadWords(lesson.language, '1k');
		} catch {
			data = null; // hece kalıplarıyla devam
		}
		if (my !== token) return;
		const seed = randomSeed();
		const words = lessonDrill(lesson, data, createRng(seed), DRILL_WORDS);
		const cfg: TestConfig = {
			mode: 'custom',
			language: lesson.language,
			wordlist: '1k',
			time: 0,
			words: words.length,
			quoteLength: 'medium',
			punctuation: false,
			numbers: false,
			difficulty: 'normal',
			stopOnError: 'off',
			confidence: 'off',
			blind: false,
			asciiTolerant: false,
			customText: words.join(' '),
			seed
		};
		const s = new TypingSession(cfg, words);
		session = s;
		lastVersion = s.version;
		index = s.index;
		views = s.words.map(snapshotWord);
		lengths = s.words.map((w) => Array.from(w.target).length);
		rev++;
		testId++;
		phase = 'test';
		await tick();
		focusInput();
	}

	function focusInput() {
		if (ui.paletteOpen || !input) return;
		input.focus({ preventScroll: true });
	}

	function sync(s: TypingSession, prevIndex: number): boolean {
		if (s.version === lastVersion) return false;
		lastVersion = s.version;
		views = syncViews(views, s.words, prevIndex, s.index);
		index = s.index;
		rev++;
		return true;
	}

	function op(fn: (s: TypingSession) => unknown, kind: KeyVariant) {
		const s = session;
		if (!s || phase !== 'test' || s.finished) return;
		const prevIndex = s.index;
		const prevLog = s.keylog.length;
		fn(s);
		if (!sync(s, prevIndex)) return;
		if (s.keylog.length > prevLog) {
			const last = s.keylog[s.keylog.length - 1];
			if (last.ok === false && settings.errorSound) playError();
			else if (settings.sound !== 'off') playKey(settings.sound, kind);
		}
		if (s.finished) void finish(s);
	}

	const handlers: InputHandlers = {
		char: (c, tm) => op((s) => s.type(c, tm), 'char'),
		space: (tm) => op((s) => s.space(tm), 'space'),
		backspace: (tm) => op((s) => s.backspace(tm), 'backspace'),
		deleteWord: (tm) => op((s) => s.deleteWord(tm), 'backspace'),
		onKeySample: (code, key) => addKeySample(code, key)
	};

	$effect(() => {
		const el = input;
		if (!el) return;
		return attachInput(el, handlers);
	});

	async function finish(s: TypingSession) {
		const r = s.result();
		const stars = lessonStars(lesson, r.wpm, r.accuracy);
		const best = recordLessonResult(lesson, r.wpm, r.accuracy);
		outcome = { wpm: r.wpm, accuracy: r.accuracy, stars, best };
		lockUntil = performance.now() + RESULT_LOCK_MS;
		phase = 'result';
		await tick();
		// Odak düğmeye değil karta: yazmaya devam eden boşluk / enter bir düğmeyi tetiklemesin.
		resultEl?.focus({ preventScroll: true });
	}

	function primary() {
		if (outcome && outcome.stars > 0 && following)
			void goto(href(`/lessons/${following.id}/`, lang));
		else void start();
	}

	function onWindowKey(e: KeyboardEvent) {
		if (ui.paletteOpen) return;
		const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
		if (phase === 'result' && performance.now() < lockUntil) {
			if (plain && e.key !== 'Tab') e.preventDefault();
			return;
		}
		if (e.key === 'Escape' && plain) {
			e.preventDefault();
			void start();
			return;
		}
		const ae = document.activeElement as HTMLElement | null;
		if (phase === 'result') {
			if (e.key === 'Enter' && plain && ae === resultEl) {
				e.preventDefault();
				primary();
			}
			return;
		}
		if (phase !== 'test' || ae === input || !plain || e.key.length !== 1) return;
		if (ae && ae !== document.body) {
			if (ae.closest('a[href], button, input, select, textarea, summary, dialog, [role="button"]'))
				return;
		}
		focusInput();
	}

	// Ders değişince (sonraki ders bağlantısı aynı bileşeni yeniden kullanır) yeniden başla.
	$effect(() => {
		void lesson.id;
		untrack(() => void start());
	});

	onMount(() => () => {
		token++;
	});

	/** Sıradaki karakter: aktif kelimenin sıradaki harfi ya da boşluk. */
	const nextChar = $derived.by(() => {
		if (phase !== 'test') return null;
		const w = views[index];
		if (!w) return null;
		const len = lengths[index] ?? 0;
		if (w.typedLen < len) return w.letters[w.typedLen]?.ch ?? null;
		return index < views.length - 1 ? ' ' : null;
	});

	const nextHint = $derived.by(() => {
		if (nextChar === null) return null;
		const f = fingerFor(lesson.layout, nextChar);
		const name = f ? t.keyboard.fingerFull[f] : null;
		const shifted = keysForChar(lesson.layout, nextChar)?.shift;
		return {
			key: nextChar === ' ' ? L.space : nextChar,
			finger: name && shifted ? fmt(t.keyboard.withShift, { finger: name }) : name
		};
	});

	const overlay = $derived(phase === 'test' && !focused);
</script>

<svelte:window onkeydown={onWindowKey} />

<div class="runner">
	{#if phase === 'result' && outcome}
		<section
			class="result panel"
			tabindex="-1"
			bind:this={resultEl}
			aria-labelledby="lesson-result-title"
		>
			<h2 id="lesson-result-title" class="visually-hidden">{L.result.title}</h2>
			<div class="figures">
				<div class="fig">
					<span class="value">{Math.round(outcome.wpm)}</span>
					<span class="unit">{L.result.wpm}</span>
				</div>
				<div class="fig">
					<span class="value">{Math.floor(outcome.accuracy)}<small>%</small></span>
					<span class="unit">{L.result.accuracy}</span>
				</div>
				<Stars n={outcome.stars} label={fmt(L.stars, { n: outcome.stars })} large />
			</div>
			<p class="msg" role="status">
				{outcome.stars === 0
					? fmt(L.result.zero, { wpm: lesson.targetWpm, acc: lesson.targetAcc })
					: fmt(L.result.earned, { n: outcome.stars })}
				{#if !following && outcome.stars > 0}{L.result.last}{/if}
			</p>
			<p class="best">
				{fmt(L.result.best, {
					wpm: Math.round(outcome.best.bestWpm),
					stars: outcome.best.stars
				})}
			</p>
			<div class="actions">
				<button type="button" class="keycap" onclick={() => void start()}>
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" />
					</svg>
					{L.result.again}
				</button>
				{#if following}
					<a
						class="keycap"
						class:mod={outcome.stars > 0}
						href={href(`/lessons/${following.id}/`, lang)}
					>
						{L.result.next}
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
					</a>
				{:else}
					<a class="keycap" href={href('/lessons/', lang)}>{L.result.map}</a>
				{/if}
			</div>
			<p class="note">{L.result.notSaved}</p>
		</section>
	{:else}
		<div class="meta">
			{#if phase === 'test'}
				<span class="count">
					{fmt(L.progressWords, { done: index, total: views.length })}
				</span>
			{/if}
			{#if nextHint}
				<span class="hint">
					{L.nextKey}
					<kbd>{nextHint.key}</kbd>
					{#if nextHint.finger}<span class="finger">{nextHint.finger}</span>{/if}
				</span>
			{/if}
		</div>

		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<div
			class="words-wrap"
			role="presentation"
			onmousedown={(e) => {
				if (phase === 'test') e.preventDefault();
			}}
			onclick={focusInput}
		>
			<input
				bind:this={input}
				class="hidden-input"
				type="text"
				autocomplete="off"
				autocapitalize="off"
				autocorrect="off"
				spellcheck="false"
				inputmode="text"
				aria-label={L.inputLabel}
				disabled={phase !== 'test'}
				onfocus={() => (focused = true)}
				onblur={() => (focused = false)}
			/>
			{#if phase === 'loading'}
				<p class="state" role="status">{L.loading}</p>
			{:else}
				{#key testId}
					<WordsView
						{views}
						{index}
						{rev}
						caretStyle={settings.caretStyle}
						smoothCaret={settings.smoothCaret}
						dimmed={overlay}
					/>
				{/key}
			{/if}
			{#if overlay}
				<div class="overlay" aria-hidden="true">{L.focus}</div>
			{/if}
		</div>

		<div class="below">
			<button
				type="button"
				class="keycap quiet icon"
				onclick={() => void start()}
				aria-label={L.restart}
				title={L.restart}
			>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" />
				</svg>
			</button>
			<span class="esc"><kbd>Esc</kbd> {L.escHint}</span>
		</div>
	{/if}

	<div class="kb">
		<LiveKeyboard layout={lesson.layout} next={nextChar} fingers marked={lesson.keys} {lang} />
	</div>
</div>

<style>
	.runner {
		display: flex;
		flex-direction: column;
		gap: var(--sp-4);
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-2) var(--sp-4);
		min-height: 2rem;
		font-size: var(--fs-sm);
		color: var(--text-dim);
	}

	.count {
		color: var(--accent);
		font-variant-numeric: tabular-nums;
		font-weight: 500;
	}

	.hint {
		display: inline-flex;
		align-items: center;
		gap: var(--sp-2);
	}

	.hint kbd {
		min-width: 1.6em;
		text-align: center;
		font-family: var(--font-mono);
		background: var(--accent);
		color: var(--on-accent);
		box-shadow: 0 2px 0 color-mix(in srgb, var(--accent) 45%, var(--keycap-edge));
	}

	.finger {
		color: var(--text);
	}

	.words-wrap {
		position: relative;
		min-height: calc(var(--test-font-size) * 5.6);
		cursor: text;
	}

	.hidden-input {
		position: absolute;
		inset-inline-start: 0;
		top: 0;
		width: 1px;
		height: 1px;
		padding: 0;
		border: 0;
		opacity: 0;
		font-size: 16px;
		color: transparent;
		caret-color: transparent;
		background: transparent;
		pointer-events: none;
		z-index: -1;
	}

	.state {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: calc(var(--test-font-size) * 5.6);
		margin: 0;
		color: var(--text-dim);
	}

	.overlay {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--text);
		font-weight: 500;
		text-align: center;
		pointer-events: none;
	}

	.below {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--sp-3);
	}

	.esc {
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}

	@media (hover: none) {
		.esc {
			display: none;
		}
	}

	.kb {
		padding-top: var(--sp-2);
	}

	.result {
		display: flex;
		flex-direction: column;
		gap: var(--sp-3);
		padding: var(--sp-6);
		animation: rise 280ms var(--ease);
	}

	.result:focus {
		outline: none;
	}

	.result:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}

	.figures {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--sp-4) var(--sp-8);
	}

	.fig {
		display: flex;
		flex-direction: column;
		line-height: 1;
	}

	.value {
		font-size: clamp(2.5rem, 9vw, 4rem);
		font-weight: 600;
		letter-spacing: -0.03em;
		font-variant-numeric: tabular-nums;
	}

	.value small {
		font-size: 0.5em;
		color: var(--text-dim);
	}

	.unit {
		margin-top: var(--sp-2);
		font-size: var(--fs-sm);
		color: var(--text-dim);
	}

	.msg {
		margin: var(--sp-2) 0 0;
		font-weight: 500;
	}

	.best,
	.note {
		margin: 0;
		font-size: var(--fs-sm);
		color: var(--text-dim);
	}

	.note {
		font-size: var(--fs-xs);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-3);
		margin-top: var(--sp-2);
	}
</style>
