<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { page } from '$app/state';
	import {
		TypingSession,
		attachInput,
		createGhost,
		randomSeed,
		type InputHandlers,
		type TestConfig,
		type TestResult
	} from '#lib/engine/index.ts';
	import { loadQuotes, loadWords } from '#lib/data/loader.ts';
	import { resolvedLayout, settings, testConfigFrom } from '#lib/stores/settings.svelte.ts';
	import { averageWpm, getPersonalBest, saveResult } from '#lib/stores/history.ts';
	import { getKeyAggregate, recordResultStats } from '#lib/stores/keystats.ts';
	import { dueWords, recordMissed, reviewOutcome, reviewOutcomes } from '#lib/stores/missed.ts';
	import { addKeySample } from '#lib/stores/layout-detect.svelte.ts';
	import { emit, on } from '#lib/stores/events.ts';
	import { ui } from '#lib/stores/ui.svelte.ts';
	import { playError, playKey, type KeyVariant } from '#lib/audio/sounds.ts';
	import { getT, langFromParam } from '#lib/i18n/index.ts';
	import ModeBar from './ModeBar.svelte';
	import WordsView from './WordsView.svelte';
	import LiveStats from './LiveStats.svelte';
	import ResultScreen from './ResultScreen.svelte';
	import ReplayPlayer from './ReplayPlayer.svelte';
	import KeysPanel from './KeysPanel.svelte';
	import LiveKeyboard from '#lib/components/keyboard/LiveKeyboard.svelte';
	import { hasKeyboardLayouts, wordsDir } from '#lib/data/languages.ts';
	import LayoutSuggest from '#lib/components/keyboard/LayoutSuggest.svelte';
	import VerifyPanel from './VerifyPanel.svelte';
	import { account, accountReady, openSignIn, patchProfile } from '#lib/stores/user.svelte.ts';
	import { testConfigFromServer } from '#lib/supabase/api.ts';
	import type { StartTestResponse, SubmitResultResponse } from '#lib/supabase/contracts.ts';
	import { rankedBoardFor, withTimeout, type VerifyState } from '#lib/supabase/ranked.ts';
	import {
		acquireTicket,
		currentPlatform,
		fetchOwnRanks,
		lastTicketError,
		prefetchTicket,
		submitRanked
	} from '#lib/supabase/ranked-flow.ts';
	import { layoutDetect } from '#lib/stores/layout-detect.svelte.ts';
	import {
		EDITABLE_SELECTOR,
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
	/** paceCaret 'ghost': PB keylog'undan ms → ilerleme (karakter) */
	let ghost = $state.raw<((ms: number) => number) | null>(null);
	/** practice modunda veri yetmedi, normal kelimelerle devam edildi */
	let notice = $state<'noData' | null>(null);
	/** Paylaşım stüdyosu (tembel yüklenir; ana paketi büyütmez). */
	let Studio = $state.raw<typeof import('#lib/components/share/ShareStudio.svelte').default | null>(
		null
	);
	let studioOpen = $state(false);
	// Sonuç ekranından çıkınca (yeni test) stüdyo kapanır.
	$effect(() => {
		if (phase !== 'result') studioOpen = false;
	});
	let cfg = $state.raw<TestConfig | null>(null);
	/** Sonuç ekranı tuş kilidi (performance.now() ms). */
	let resultLockUntil = 0;
	const RESULT_LOCK_MS = 800;

	// Dereceli (sunucu doğrulamalı) test: jeton yalnız girişliyken ve dereceli ayarda alınır.
	/** Bu testin jetonu (metin bu jetonun seed'iyle üretildi); bitişte gönderilir. */
	let ticket: StartTestResponse | null = null;
	let verify = $state.raw<VerifyState | null>(null);
	let submitRes = $state.raw<SubmitResultResponse | null>(null);
	let ranks = $state.raw<{ global: number | null; country: number | null } | null>(null);
	let prevLevel = $state<number | null>(null);
	/** Dereceli olmalıydı ama jeton alınamadı (sunucuya ulaşılamadı). */
	let rankedMiss = $state<string | false>(false);

	let input = $state<HTMLInputElement>();
	let modeBar = $state<ReturnType<typeof ModeBar>>();

	let token = 0;
	let lastVersion = -1;
	let lengths: number[] = [];
	let timer: ReturnType<typeof setInterval> | undefined;
	let ticks = 0;

	// ------------------------------------------------------------ yaşam döngüsü

	/** practiceWords: tekrar için önceki pratik metni (practice modunda aynen kullanılır). */
	async function start(
		seed: number = randomSeed(),
		practiceWords?: string[],
		opts: { ranked?: boolean } = {}
	) {
		const my = ++token;
		stopLoop();
		setTyping(false);
		busy = true;
		let c = testConfigFrom(settings, seed);
		if (c.mode === 'practice' && practiceWords?.length) c.practiceWords = practiceWords.slice();
		// Girişliyken dereceli ayarda metin sunucunun seed'iyle üretilir (submit-result aynısını üretir).
		let tk: StartTestResponse | null = null;
		let miss: string | false = false;
		const platform = currentPlatform();
		if (opts.ranked !== false && account.enabled && rankedBoardFor(c, platform)) {
			if (!account.ready) await withTimeout(accountReady, 1500).catch(() => {});
			if (my !== token) return;
			if (account.session) {
				tk = await acquireTicket(c, platform);
				if (my !== token) return;
				if (tk) c = testConfigFromServer(c, tk);
				else miss = lastTicketError() ?? 'network';
			}
		}
		let prepared;
		try {
			prepared = await prepareTest(c, {
				loadWords,
				loadQuotes,
				keyAggregate: getKeyAggregate,
				dueWords: (l, n) => dueWords(l, n)
			});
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
		ticket = tk;
		rankedMiss = miss;
		verify = null;
		submitRes = null;
		ranks = null;
		result = null;
		pb = null;
		invalid = false;
		saved = false;
		started = false;
		live = { wpm: 0, accuracy: 100 };
		clock = 0;
		busy = false;
		notice = prepared.notice ?? null;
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
		// Sonraki test (yeniden başlatma) beklemesin: gösterilmemiş bir jeton önceden alınır.
		if (tk) prefetchTicket(c, platform);
		void loadPace(c, my);
		await tick();
		focusInput();
	}

	async function loadPace(c: TestConfig, my: number) {
		paceWpm = null;
		ghost = null;
		const mode = settings.paceCaret;
		if (mode === 'off' || c.mode === 'zen') return;
		if (mode === 'ghost') {
			try {
				const best = await getPersonalBest(c);
				if (my === token && best && best.keylog.length > 0) {
					ghost = createGhost(best.keylog, { stopOnError: best.config.stopOnError });
				}
			} catch {
				ghost = null;
			}
			return;
		}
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

	/** Aynı metni tekrar: jetonun seed'i bir kez kullanılır → tekrar yerel kalır (dereceli değil). */
	function repeat() {
		void start(
			cfg?.seed ?? randomSeed(),
			cfg?.mode === 'practice' ? cfg.practiceWords : undefined,
			{ ranked: false }
		);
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
		deleteWord: (t) => op((s) => s.deleteWord(t), 'backspace'),
		onKeySample: (code, key) => addKeySample(code, key)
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
		const tk = ticket;
		ticket = null;
		if (tk && valid) void submitOnline(tk, r, my);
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
				const ok = await saveResult(r);
				if (my === token) saved = ok;
				emit('result-saved');
				await recordAnalysis(r);
			}
			if (my === token && track) pb = comparePb(r, prev);
		})();
	}

	/** Sunucu doğrulaması: gönder → durum, PB, XP, seviye; tahtaya girdiyse sıra. */
	async function submitOnline(tk: StartTestResponse, r: TestResult, my: number) {
		const platform = currentPlatform();
		verify = { kind: 'pending' };
		prevLevel = account.profile?.level ?? null;
		const out = await submitRanked(tk, r, platform);
		if (my !== token) return;
		if (!out.ok) {
			verify = { kind: 'error', code: out.code };
			return;
		}
		const res = out.res;
		submitRes = res;
		verify = { kind: 'done', status: res.status };
		patchProfile({ xp: res.xp, level: res.level, verified_tests: res.verifiedTests });
		const board = res.boards.find((b) => !b.startsWith('daily-'));
		if (res.status === 'verified' && res.leaderboardEligible && board) {
			const rk = await fetchOwnRanks(board, account.profile?.country ?? null);
			if (my === token) ranks = rk;
		}
	}

	/** Tuş istatistiği ve kaçırılan kelimeler (hatalar sonucu etkilemez). */
	async function recordAnalysis(r: TestResult) {
		try {
			await recordResultStats(r);
			if (r.config.mode === 'practice' && r.config.practiceKind === 'missed') {
				// Tekrar testinde her ulaşılan kelime bir tekrar sayılır: doğru → üst kutu,
				// yanlış → kutu 1 (kayıtlı olmayan doğru kelimeler için işlem yapılmaz).
				for (const o of reviewOutcomes(r, r.targets ?? [])) {
					await reviewOutcome(r.config.language, o.word, o.correct, r.timestamp);
				}
			} else {
				await recordMissed(r, { now: r.timestamp });
			}
		} catch (err) {
			console.warn('[test] analiz kaydedilemedi', err);
		}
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
			inEditable: other && (!!ae.closest('dialog') || ae.matches(EDITABLE_SELECTOR)),
			onControl: other && !!ae.closest('a[href], button, summary, select, [role="button"]'),
			paletteOpen: ui.paletteOpen || studioOpen,
			resultLocked: phase === 'result' && performance.now() < resultLockUntil
		});
		if (sc === 'swallow') {
			e.preventDefault();
			return;
		}
		if (sc === 'share') {
			e.preventDefault();
			void openStudio();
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

	async function openStudio() {
		if (studioOpen || phase !== 'result') return;
		studioOpen = true;
		if (!Studio) {
			try {
				Studio = (await import('#lib/components/share/ShareStudio.svelte')).default;
			} catch (err) {
				console.warn('[test] stüdyo yüklenemedi', err);
				studioOpen = false;
			}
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
		if (!session || !started || phase !== 'test') return null;
		void views;
		if (ghost) return pacePosition(lengths, ghost(elapsedMs));
		if (paceWpm == null) return null;
		return pacePosition(lengths, charsPerMs(paceWpm) * elapsedMs);
	});

	// Ekran klavyesi: sıradaki karakter (aktif kelimenin sıradaki harfi ya da boşluk).
	const nextChar = $derived.by(() => {
		if (phase !== 'test' || cfg?.mode === 'zen') return null;
		const w = views[index];
		if (!w) return null;
		const len = lengths[index] ?? 0;
		return w.typedLen < len ? (w.letters[w.typedLen]?.ch ?? null) : ' ';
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

	// Giriş / çıkış olunca henüz başlamamış test dereceli (ya da yerel) olarak yeniden kurulur.
	let lastAuth: string | null | undefined;
	$effect(() => {
		const k = account.session?.user.id ?? null;
		untrack(() => {
			if (lastAuth === undefined || k === lastAuth) {
				lastAuth = k;
				return;
			}
			lastAuth = k;
			if (phase === 'test' && !started) restart();
			else if (!k) ticket = null;
		});
	});

	const signInCta = $derived(
		account.enabled &&
			account.ready &&
			!account.session &&
			!!result &&
			!invalid &&
			rankedBoardFor(result.config, currentPlatform()) !== null
	);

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
<LayoutSuggest {lang} ready={phase === 'result'} />

<div class="typing-test" class:typing>
	<ModeBar bind:this={modeBar} {t} hidden={typing} />

	{#if phase === 'result' && result}
		<!-- Kod parçacıklarında daraltma kaybolmasın diye sonuç sabitlenir. -->
		{@const res = result}
		<ResultScreen
			{t}
			result={res}
			{pb}
			{invalid}
			{saved}
			onnext={restart}
			onrepeat={repeat}
			onshare={openStudio}
		>
			{#snippet keys()}<KeysPanel {t} result={res} {lang} />{/snippet}
			{#snippet replay()}<ReplayPlayer {t} result={res} />{/snippet}
			{#snippet online()}
				<VerifyPanel
					{t}
					{lang}
					state={verify}
					res={submitRes}
					{ranks}
					{prevLevel}
					country={account.profile?.country ?? null}
					notRanked={!!account.session && !invalid ? rankedMiss : false}
					onsignin={signInCta ? openSignIn : undefined}
				/>
			{/snippet}
		</ResultScreen>
		{#if studioOpen && Studio}
			<Studio
				{t}
				{lang}
				result={res}
				isPb={pb?.isPb ?? false}
				pbDiff={pb?.diff ?? null}
				onclose={() => (studioOpen = false)}
			/>
		{/if}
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
				{#if notice === 'noData' && cfg?.mode === 'practice' && !started}
					<span class="notice" role="status">{t.test.practiceNoData}</span>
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
								lang={cfg && cfg.mode !== 'custom' && cfg.mode !== 'zen' ? cfg.language : undefined}
								dir={cfg ? wordsDir(cfg) : 'ltr'}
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
					class="keycap quiet icon restart"
					onclick={restart}
					aria-label={t.test.restart}
					title={t.test.restart}
				>
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" />
					</svg>
				</button>
			</div>

			{#if settings.showKeyboard && hasKeyboardLayouts(settings.language) && (phase === 'test' || phase === 'loading')}
				<div class="live-kb">
					<LiveKeyboard
						layout={resolvedLayout(settings, layoutDetect.detected)}
						next={nextChar}
						{lang}
						compact
					/>
				</div>
			{/if}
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

	/* Caps Lock: klavyedeki kilit LED'i gibi küçük bir gösterge. */
	.caps {
		display: inline-flex;
		align-items: center;
		gap: 0.45em;
		padding: 0.2rem 0.6rem;
		border-radius: var(--radius-sm);
		background: color-mix(in srgb, var(--error) 14%, transparent);
		color: var(--error);
		font-size: var(--fs-xs);
		font-weight: 500;
		animation: fade 200ms var(--ease);
	}

	.caps::before {
		content: '';
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: currentColor;
		box-shadow: 0 0 6px currentColor;
	}

	.notice {
		color: var(--text-dim);
		font-size: var(--fs-xs);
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
		inset-inline-start: 0;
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
		font-size: var(--fs-md);
		font-weight: 500;
		pointer-events: none;
		animation: fade 220ms var(--ease) 260ms backwards;
	}

	.overlay svg {
		width: 1.1rem;
		height: 1.1rem;
		fill: var(--accent-2);
	}

	.below {
		display: flex;
		justify-content: center;
		padding-top: 0.75rem;
	}

	/* Yeniden başlat: tek, sakin bir tuş kapağı (global .keycap). */
	.restart {
		--kc-h: 2.75rem;
	}

	.restart svg {
		width: 1.2rem;
		height: 1.2rem;
	}

	.below {
		transition: opacity 300ms var(--ease);
	}

	.typing .below {
		opacity: 0;
	}

	/* Ekran klavyesi yalnızca ince işaretçili ve geniş ekranlarda. */
	.live-kb {
		padding-top: var(--sp-2);
	}

	@media (pointer: coarse), (max-width: 640px) {
		.live-kb {
			display: none;
		}
	}

	.hints {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--sp-2) var(--sp-6);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--fs-xs);
		color: var(--text-dim);
		transition: opacity 300ms var(--ease);
	}

	.hints li {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
	}

	.typing .hints {
		opacity: 0;
	}

	.plus {
		opacity: 0.7;
	}

	/* Tuş ile açıklama arasında boşluk yeter; tire görsel olarak gizli. */
	.dash {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}

	@media (hover: none) {
		.hints {
			display: none;
		}
	}
</style>
