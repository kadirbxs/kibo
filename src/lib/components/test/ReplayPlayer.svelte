<!--
	Tekrar oynatıcı: sonucun keylog'unu (engine/replay.ts) zamana bağlı olarak yeniden kurar ve
	WordsView ile çizer. Oynat/duraklat, 0.5× / 1× / 2× hız, erişilebilir zaman çubuğu.
	Hedef kelimeleri olmayan (eski) sonuçlarda boş durum gösterir.
-->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { Replay, type TypingSession } from '#lib/engine/index.ts';
	import type { TestResult } from '#lib/engine/types.ts';
	import { fmt, type Dict } from '#lib/i18n/index.ts';
	import { settings } from '#lib/stores/settings.svelte.ts';
	import { wordsDir } from '#lib/data/languages.ts';
	import { formatClock, replayStep, seekPosition } from '#lib/components/stats/helpers.ts';
	import WordsView from './WordsView.svelte';
	import { snapshotWord, syncViews, type WordView } from './helpers.ts';

	let { t, result }: { t: Dict; result: TestResult } = $props();

	const SPEEDS = [0.5, 1, 2] as const;
	const SEEK_STEP = 100;

	const playable = $derived(
		(result.targets?.length ?? 0) > 0 && result.keylog.length > 0 && result.duration > 0
	);

	let replay = $state.raw<Replay | null>(null);
	let views = $state.raw<WordView[]>([]);
	let index = $state(0);
	let rev = $state(0);
	let time = $state(0);
	let playing = $state(false);
	let speed = $state<(typeof SPEEDS)[number]>(1);
	let reduced = $state(false);

	const duration = $derived(replay?.duration ?? 0);

	let shown: TypingSession | null = null;
	let shownVersion = -1;
	let raf = 0;
	let last = 0;

	/** Oturumu `ms` anına getirir ve görünümü (yalnızca değişen kelimeleri) eşitler. */
	function render(ms: number) {
		const r = replay;
		if (!r) return;
		const prevIndex = shown?.index ?? 0;
		const s = r.seek(ms);
		time = ms;
		if (s !== shown) {
			shown = s;
			shownVersion = s.version;
			views = s.words.map(snapshotWord);
		} else if (s.version !== shownVersion) {
			shownVersion = s.version;
			views = syncViews(views, s.words, prevIndex, s.index);
		} else return;
		index = s.index;
		rev++;
	}

	function frame(now: number) {
		// Arka plandaki sekmede kare gelmez; dönünce geçen süre kadar sıçramasın.
		const next = replayStep(time, now - last, speed, duration);
		last = now;
		render(next);
		if (next >= duration) {
			playing = false;
			raf = 0;
			return;
		}
		raf = requestAnimationFrame(frame);
	}

	function play() {
		if (!replay || playing) return;
		if (time >= duration) render(0);
		playing = true;
		last = performance.now();
		raf = requestAnimationFrame(frame);
	}

	function pause() {
		playing = false;
		if (raf) cancelAnimationFrame(raf);
		raf = 0;
	}

	function toggle() {
		if (playing) pause();
		else play();
	}

	function onSeek(e: Event & { currentTarget: HTMLInputElement }) {
		const v = Number(e.currentTarget.value);
		if (!Number.isFinite(v)) return;
		render(seekPosition(v, duration, SEEK_STEP));
		last = performance.now();
	}

	// Sonuç değişince oynatıcı baştan kurulur.
	$effect(() => {
		const r = result;
		const ok = playable;
		untrack(() => {
			pause();
			shown = null;
			shownVersion = -1;
			replay = ok ? new Replay(r) : null;
			time = 0;
			if (ok) render(0);
		});
	});

	onMount(() => {
		const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
		reduced = !!mq?.matches;
		const onChange = () => (reduced = !!mq?.matches);
		mq?.addEventListener?.('change', onChange);
		return () => {
			mq?.removeEventListener?.('change', onChange);
			pause();
		};
	});

	const atEnd = $derived(duration > 0 && time >= duration);
	const playLabel = $derived(playing ? t.replay.pause : atEnd ? t.replay.again : t.replay.play);
	const clock = $derived(
		fmt(t.replay.position, { cur: formatClock(time), total: formatClock(duration) })
	);
</script>

{#if !playable}
	<p class="empty">{t.replay.empty}</p>
{:else}
	<section class="player" aria-label={t.replay.label}>
		<div class="stage">
			<WordsView
				{views}
				{index}
				{rev}
				caretStyle={settings.caretStyle}
				smoothCaret={!reduced && settings.smoothCaret}
				dir={wordsDir(result.config)}
			/>
		</div>

		<div class="controls">
			<button
				type="button"
				class="keycap mod icon play"
				onclick={toggle}
				aria-label={playLabel}
				title={playLabel}
			>
				{#if playing}
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" /></svg>
				{:else if atEnd}
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" />
					</svg>
				{:else}
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" /></svg>
				{/if}
			</button>

			<div class="track">
				<input
					type="range"
					min="0"
					max={duration}
					step={SEEK_STEP}
					value={time}
					aria-label={t.replay.seek}
					aria-valuetext={clock}
					oninput={onSeek}
				/>
				<span class="clock" aria-hidden="true">{clock}</span>
			</div>

			<div class="plate speeds" role="group" aria-label={t.replay.speed}>
				{#each SPEEDS as s (s)}
					<button
						type="button"
						class="keycap quiet homing sm"
						aria-pressed={speed === s}
						onclick={() => (speed = s)}
					>
						{s}×
					</button>
				{/each}
			</div>
		</div>
		<p class="hint">{t.replay.hint}</p>
	</section>
{/if}

<style>
	.player {
		display: flex;
		flex-direction: column;
		gap: var(--sp-4);
		min-width: 0;
	}

	.stage {
		padding: var(--sp-4) var(--sp-4) var(--sp-2);
		border-radius: var(--radius);
		background: color-mix(in srgb, var(--surface) 35%, var(--bg));
		font-size: min(var(--test-font-size), 1.35rem);
	}

	/* WordsView test boyutunu kullanır; oynatıcıda biraz küçültülür. */
	.stage :global(.viewport) {
		font-size: inherit;
	}

	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sp-3);
	}

	.play {
		--kc-h: 2.75rem;
	}

	.track {
		flex: 1 1 14rem;
		display: flex;
		align-items: center;
		gap: var(--sp-3);
		min-width: 0;
	}

	.track input {
		flex: 1;
		min-width: 0;
		min-height: 44px;
		margin: 0;
		accent-color: var(--accent);
		cursor: pointer;
	}

	.clock {
		font-family: var(--font-mono);
		font-size: var(--fs-sm);
		font-variant-numeric: tabular-nums;
		color: var(--text-dim);
		white-space: nowrap;
	}

	.speeds button {
		font-variant-numeric: tabular-nums;
	}

	.hint,
	.empty {
		margin: 0;
		font-size: var(--fs-sm);
		color: var(--text-dim);
	}

	.empty {
		padding: var(--sp-6) 0;
		max-width: 60ch;
	}

	@media (hover: none) {
		.hint {
			display: none;
		}
	}
</style>
