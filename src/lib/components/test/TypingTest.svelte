<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { page } from '$app/state';
	import {
		TypingSession,
		attachInput,
		randomSeed,
		type InputHandlers,
		type TestConfig,
		type TestResult
	} from '#lib/engine/index.ts';
	import { loadQuotes, loadWords } from '#lib/data/loader.ts';
	import { settings, testConfigFrom } from '#lib/stores/settings.svelte.ts';
	import { averageWpm, getPersonalBest, saveResult } from '#lib/stores/history.ts';
	import { on } from '#lib/stores/events.ts';
	import { ui } from '#lib/stores/ui.svelte.ts';
	import { playError, playKey, type KeyVariant } from '#lib/audio/sounds.ts';
	import { getT, langFromParam } from '#lib/i18n/index.ts';
	import ModeBar from './ModeBar.svelte';
	import WordsView from './WordsView.svelte';
	import LiveStats from './LiveStats.svelte';
	import ResultScreen from './ResultScreen.svelte';
	import {
		charsPerMs,
		comparePb,
		configKey,
		isValidResult,
		pacePosition,
		prepareTest,
		shortcutFor,
		snapshotWord,
		syncViews,
		tracksPb,
		type PbOutcome,
		type WordView
	} from './helpers.ts';

	const TICK_MS = 100;
	const LIVE_EVERY = 5; // canlı wpm/doğruluk her 5 tikte (500 ms) güncellenir

	const lang = $derived(langFromParam(page.params.lang));
	const t = $derived(getT(lang));

	type Phase = 'loading' | 'error' | 'empty' | 'test' | 'result';

	let phase = $state<Phase>('loading');
	/** Oturum reaktif değildir; değişiklikler `rev` sayacıyla bildirilir. */
	let session = $state.raw<TypingSession | null>(null);
	let views = $state.raw<WordView[]>([]);
	let rev = $state(0);
	let index = $state(0);
	let started = $state(false);
	let clock = $state(0);
	let live = $state({ wpm: 0, accuracy: 100 });
	let focused = $state(false);
	let typing = $state(false);
	let capsLock = $state(false);
	let testId = $state(0);
	let busy = $state(false);
	let result = $state.raw<TestResult | null>(null);
	let pb = $state.raw<PbOutcome | null>(null);
	let invalid = $state(false);
	let saved = $state(false);
	let paceWpm = $state<number | null>(null);
	let cfg = $state.raw<TestConfig | null>(null);
	/** Sonuç ekranı tuş kilidi (performance.now() ms). */
	let resultLockUntil = 0;
	const RESULT_LOCK_MS = 800;

	let input = $state<HTMLInputElement>();
	let modeBar = $state<ReturnType<typeof ModeBar>>();

	let token = 0;
	let lastVersion = -1;
	let lengths: number[] = [];
	let timer: ReturnType<typeof setInterval> | undefined;
	let ticks = 0;

	// ------------------------------------------------------------ yaşam döngüsü

	async function start(seed: number = randomSeed()) {
		const my = ++token;
		stopLoop();
		setTyping(false);
		busy = true;
		const c = testConfigFrom(settings, seed);
		let prepared;
		try {
			prepared = await prepareTest(c, { loadWords, loadQuotes });
		} catch (err) {
			if (my !== token) return;
			console.warn('[test]', err);
			cfg = c;
			session = null;
			phase = 'error';
			busy = false;
			return;
		}
		if (my !== token) return;
		cfg = c;
		result = null;
		pb = null;
		invalid = false;
		saved = false;
		started = false;
		live = { wpm: 0, accuracy: 100 };
		clock = 0;
		busy = false;
		if (prepared.empty) {
			session = null;
			views = [];
			phase = 'empty';
			return;
		}
		const s = new TypingSession(c, prepared.words, prepared.opts);
		session = s;
		lastVersion = s.version;
		index = s.index;
		views = s.words.map(snapshotWord);
		lengths = s.words.map((w) => Array.from(w.target).length);
		rev++;
		testId++;
		phase = 'test';
		void loadPace(c, my);
		await tick();
		focusInput();
	}

	async function loadPace(c: TestConfig, my: number) {
		paceWpm = null;
		const mode = settings.paceCaret;
		if (mode === 'off' || c.mode === 'zen') return;
		let wpm: number | null = null;
		try {
			if (mode === 'custom') wpm = settings.paceWpm;
			else if (mode === 'pb') wpm = (await getPersonalBest(c))?.wpm ?? null;
			else wpm = await averageWpm(c);
		} catch {
			wpm = null;
		}
		if (my === token && wpm && wpm > 0) paceWpm = wpm;
	}

	function restart() {
		void start();
	}

	function repeat() {
		void start(cfg?.seed ?? randomSeed());
	}

	function startLoop() {
		stopLoop();
		ticks = 0;
		timer = setInterval(loop, TICK_MS);
	}

	function stopLoop() {
		if (timer !== undefined) clearInterval(timer);
		timer = undefined;
	}

	function loop() {
		const s = session;
		if (!s || s.finished) return stopLoop();
		const now = performance.now();
		if (s.tick(now)) {
			sync(s, s.index);
			onFinished(s);
			return;
		}
		clock = now;
		if (++ticks % LIVE_EVERY === 0) updateLive(s, now);
	}

	function updateLive(s: TypingSession, now: number) {
		const l = s.live(now);
		live = { wpm: l.wpm, accuracy: l.accuracy };
	}

	function setTyping(on: boolean) {
		typing = on;
		if (typeof document !== 'undefined') document.body.classList.toggle('typing', on);
	}

	function focusInput() {
		if (ui.paletteOpen || !input) return;
		input.focus({ preventScroll: true });
	}

	// ------------------------------------------------------------------ girdi

	/** Oturum değiştiyse görünümü (yalnızca etkilenen kelimeleri) eşitler. */
	function sync(s: TypingSession, prevIndex: number): boolean {
		if (s.version === lastVersion) return false;
		lastVersion = s.version;
		views = syncViews(views, s.words, prevIndex, s.index);
		for (let i = lengths.length; i < s.words.length; i++) {
			lengths.push(Array.from(s.words[i].target).length);
		}
		index = s.index;
		rev++;
		return true;
	}

	function op(fn: (s: TypingSession) => unknown, kind: KeyVariant) {
		const s = session;
		if (!s || busy || phase !== 'test' || s.finished) return;
		const prevIndex = s.index;
		const prevLog = s.keylog.length;
		const wasStarted = s.started;
		fn(s);
		if (!sync(s, prevIndex)) return;
		if (!wasStarted && s.started) {
			started = true;
			clock = performance.now();
			startLoop();
		}
		if (!typing && !s.finished) setTyping(true);
		if (s.keylog.length > prevLog) {
			const last = s.keylog[s.keylog.length - 1];
			if (last.ok === false && settings.errorSound) playError();
			else if (settings.sound !== 'off') playKey(settings.sound, kind);
		}
		if (s.finished) onFinished(s);
	}

	const handlers: InputHandlers = {
		char: (c, t) => op((s) => s.type(c, t), 'char'),
		space: (t) => op((s) => s.space(t), 'space'),
		backspace: (t) => op((s) => s.backspace(t), 'backspace'),
		deleteWord: (t) => op((s) => s.deleteWord(t), 'backspace')
	};

	$effect(() => {
		const el = input;
		if (!el) return;
		return attachInput(el, handlers);
	});

	// ------------------------------------------------------------------- bitiş

	function onFinished(s: TypingSession) {
		stopLoop();
		setTyping(false);
		const r = s.result();
		r.timestamp = Date.now();
		const valid = isValidResult(r);
		result = r;
		invalid = !valid;
		pb = null;
		saved = false;
		resultLockUntil = performance.now() + RESULT_LOCK_MS;
		phase = 'result';
		const my = token;
		void (async () => {
			const track = valid && tracksPb(r.config);
			let prev: number | null = null;
			if (track) {
				try {
					prev = (await getPersonalBest(r.config))?.wpm ?? null;
				} catch {
					prev = null;
				}
			}
			if (valid) {
				await saveResult(r);
				if (my === token) saved = typeof indexedDB !== 'undefined';
			}
			if (my === token && track) pb = comparePb(r, prev);
		})();
	}

	// -------------------------------------------------------------- kısayollar

	function onWindowKey(e: KeyboardEvent) {
		const ae = document.activeElement as HTMLElement | null;
		const inputFocused = !!input && ae === input;
		const other = !inputFocused && !!ae && ae !== document.body;
		if (phase === 'result' && e.key === 'Tab' && performance.now() < resultLockUntil) {
			e.preventDefault();
			return;
		}
		const sc = shortcutFor(e, {
			quickRestart: settings.quickRestart,
			phase: phase === 'result' ? 'result' : phase === 'loading' ? 'other' : 'test',
			inputFocused,
			started,
			zen: cfg?.mode === 'zen',
			onNextButton: !!ae?.hasAttribute('data-next-test'),
			inEditable:
				other &&
				(!!ae.closest('dialog') ||
					ae.matches('input, textarea, select, [contenteditable]:not([contenteditable="false"])')),
			onControl: other && !!ae.closest('a[href], button, summary, select, [role="button"]'),
			paletteOpen: ui.paletteOpen,
			resultLocked: phase === 'result' && performance.now() < resultLockUntil
		});
		if (sc === 'swallow') {
			e.preventDefault();
			return;
		}
		if (sc === 'next') {
			e.preventDefault();
			restart();
			return;
		}
		if (sc === 'restart') {
			e.preventDefault();
			restart();
		} else if (sc === 'finish') {
			e.preventDefault();
			const s = session;
			if (!s) return;
			const prevIndex = s.index;
			s.finish(e.timeStamp);
			sync(s, prevIndex);
			if (s.finished) onFinished(s);
		} else if (sc === 'focus') {
			focusInput();
		}
	}

	function onInputKey(e: KeyboardEvent) {
		capsLock = e.getModifierState?.('CapsLock') ?? false;
	}

	function onMouseMove() {
		if (typing) setTyping(false);
	}

	// --------------------------------------------------------------- türetilen

	const configId = $derived(configKey(testConfigFrom(settings, 0)));

	// Test ayarları (ve ilk yükleme) değişince yeni test.
	$effect(() => {
		void configId;
		untrack(() => restart());
	});

	// Tempo ayarı değişince tempo hızını yenile.
	$effect(() => {
		void settings.paceCaret;
		void settings.paceWpm;
		untrack(() => {
			if (cfg) void loadPace(cfg, token);
		});
	});

	const elapsedMs = $derived(session && started ? session.elapsed(clock) : 0);

	const pace = $derived.by(() => {
		if (!session || !started || paceWpm == null || phase !== 'test') return null;
		void views;
		return pacePosition(lengths, charsPerMs(paceWpm) * elapsedMs);
	});

	const overlay = $derived(phase === 'test' && !focused && !busy);

	const hints = $derived.by(() => {
		const list = [settings.quickRestart === 'tab' ? t.hints.restartTab : t.hints.restartEsc];
		if (cfg?.mode === 'zen') list.push(t.hints.zenFinish);
		list.push(t.hints.palette);
		return list.map((h) => {
			const [keys, label] = h.split(' — ');
			return { keys: keys.split(' + '), label };
		});
	});

	onMount(() => {
		const offs = [on('restart', restart), on('repeat', repeat), on('focus-input', focusInput)];
		return () => {
			for (const off of offs) off();
			token++;
			stopLoop();
			document.body.classList.remove('typing');
		};
	});
</script>

<svelte:window onkeydown={onWindowKey} onmousemove={onMouseMove} />

<div class="typing-test" class:typing>
	<ModeBar bind:this={modeBar} {t} hidden={typing} />

	{#if phase === 'result' && result}
		<ResultScreen {t} {result} {pb} {invalid} {saved} onnext={restart} onrepeat={repeat} />
	{:else}
		<div class="stage">
			<div class="meta">
				{#if cfg && phase === 'test'}
					<LiveStats
						{t}
						mode={cfg.mode}
						{started}
						{elapsedMs}
						limitS={cfg.time}
						done={index}
						total={cfg.mode === 'words' ? cfg.words : views.length}
						wpm={live.wpm}
						accuracy={live.accuracy}
						showProgress={settings.showProgress}
						showWpm={settings.liveWpm}
						showAcc={settings.liveAcc}
					/>
				{/if}
				{#if capsLock && focused}
					<span class="caps" role="status">{t.test.capsLock}</span>
				{/if}
			</div>

			<!-- Metne tıklamak/dokunmak gizli alana odaklanır (mobilde klavyeyi açar). -->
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
					enterkeyhint="next"
					aria-label={t.test.inputLabel}
					disabled={phase !== 'test'}
					onfocus={() => (focused = true)}
					onblur={() => {
						focused = false;
						setTyping(false);
					}}
					onkeydown={onInputKey}
					onkeyup={onInputKey}
				/>

				{#if phase === 'loading'}
					<p class="state loading" role="status">{t.test.loading}</p>
				{:else if phase === 'error'}
					<div class="state" role="alert">
						<p>{t.test.loadError}</p>
						<button type="button" class="btn" onclick={repeat}>{t.test.retryLoad}</button>
					</div>
				{:else if phase === 'empty'}
					<div class="state">
						<p>{t.test.customEmpty}</p>
						<button type="button" class="btn" onclick={() => modeBar?.openCustomText()}>
							{t.modeBar.editCustomText}
						</button>
					</div>
				{:else}
					{#key testId}
						<div class="enter">
							<WordsView
								{views}
								{index}
								{rev}
								blind={cfg?.blind ?? false}
								caretStyle={settings.caretStyle}
								smoothCaret={settings.smoothCaret}
								{pace}
								paceMs={TICK_MS}
								dimmed={overlay}
							/>
						</div>
					{/key}
					{#if cfg?.mode === 'zen' && !started}
						<p class="zen-hint" aria-hidden="true">{t.test.zenHint}</p>
					{/if}
				{/if}

				{#if overlay}
					<div class="overlay" aria-hidden="true">
						<svg viewBox="0 0 24 24"><path d="M8 4l10 8-4.5 1.2L16 19l-2.2 1-2.6-5.6L8 17z" /></svg>
						{t.test.focusOverlay}
					</div>
				{/if}
			</div>

			<div class="below">
				<button
					type="button"
					class="restart"
					onclick={restart}
					aria-label={t.test.restart}
					title={t.test.restart}
				>
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" />
					</svg>
				</button>
			</div>
		</div>
	{/if}

	<ul class="hints" aria-label={t.hints.key}>
		{#each hints as h (h.label)}
			<li>
				{#each h.keys as k, i (i)}{#if i > 0}<span class="plus">+</span>{/if}<kbd>{k}</kbd>{/each}
				<span class="dash">—</span>
				{h.label}
			</li>
		{/each}
	</ul>
</div>

<style>
	.typing-test {
		display: flex;
		flex-direction: column;
		gap: clamp(1.5rem, 5vh, 3rem);
		width: 100%;
		max-width: 64rem;
		margin: 0 auto;
	}

	.stage {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}

	.meta {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
		min-height: 2rem;
	}

	.caps {
		padding: 0.15rem 0.6rem;
		border-radius: 999px;
		background: color-mix(in srgb, var(--error) 15%, transparent);
		color: var(--error);
		font-size: 0.78rem;
		animation: fade 200ms var(--ease);
	}

	.words-wrap {
		position: relative;
		min-height: calc(var(--test-font-size) * 5.6);
		cursor: text;
	}

	.hidden-input {
		position: absolute;
		left: 0;
		top: 0;
		width: 1px;
		height: 1px;
		padding: 0;
		border: 0;
		opacity: 0;
		/* iOS: 16px altı yakınlaştırmaya yol açar */
		font-size: 16px;
		color: transparent;
		caret-color: transparent;
		background: transparent;
		pointer-events: none;
		z-index: -1;
	}

	.enter {
		animation: enter 220ms var(--ease);
	}

	@keyframes enter {
		from {
			opacity: 0;
			transform: translateY(5px);
		}
	}

	@keyframes fade {
		from {
			opacity: 0;
		}
	}

	.state {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.75rem;
		min-height: calc(var(--test-font-size) * 5.6);
		margin: 0;
		color: var(--text-dim);
		text-align: center;
	}

	.state p {
		margin: 0;
	}

	.loading {
		/* Kısa yüklemelerde yanıp sönmesin */
		animation: fade 300ms var(--ease) 250ms backwards;
	}

	.zen-hint {
		position: absolute;
		left: 0;
		top: calc(var(--test-font-size) * 2);
		margin: 0;
		color: var(--text-dim);
		font-size: 0.85rem;
		pointer-events: none;
	}

	.overlay {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		color: var(--text);
		font-size: 0.95rem;
		pointer-events: none;
		animation: fade 220ms var(--ease) 260ms backwards;
	}

	.overlay svg {
		width: 1.1rem;
		height: 1.1rem;
		fill: currentColor;
	}

	.below {
		display: flex;
		justify-content: center;
		padding-top: 0.75rem;
	}

	.restart {
		display: grid;
		place-items: center;
		width: 2.5rem;
		height: 2.5rem;
		border: 0;
		border-radius: 50%;
		background: transparent;
		color: var(--text-dim);
		transition:
			color var(--dur) var(--ease),
			background-color var(--dur) var(--ease),
			transform 300ms var(--ease);
	}

	.restart:hover,
	.restart:focus-visible {
		color: var(--text);
		background: color-mix(in srgb, var(--text-dim) 14%, transparent);
	}

	.restart:hover svg {
		transform: rotate(-40deg);
	}

	.restart svg,
	.overlay svg {
		transition: transform 300ms var(--ease);
	}

	.restart svg {
		width: 1.2rem;
		height: 1.2rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.typing .below {
		opacity: 0;
		transition: opacity 300ms var(--ease);
	}

	.hints {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.4rem 1.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 0.78rem;
		color: var(--text-dim);
		transition: opacity 300ms var(--ease);
	}

	.typing .hints {
		opacity: 0;
	}

	.plus,
	.dash {
		margin: 0 0.3em;
		opacity: 0.7;
	}

	@media (hover: none) {
		.hints {
			display: none;
		}
	}
</style>
