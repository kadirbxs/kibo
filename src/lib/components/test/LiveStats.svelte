<script lang="ts">
	import type { Mode } from '#lib/engine/types.ts';
	import { fmt, type Dict } from '#lib/i18n/index.ts';

	let {
		t,
		mode,
		started,
		elapsedMs,
		limitS,
		done,
		total,
		wpm,
		accuracy,
		showProgress = true,
		showWpm = true,
		showAcc = false
	}: {
		t: Dict;
		mode: Mode;
		started: boolean;
		elapsedMs: number;
		/** süre modunda toplam saniye */
		limitS: number;
		/** commit edilen kelime sayısı */
		done: number;
		total: number;
		wpm: number;
		accuracy: number;
		showProgress?: boolean;
		showWpm?: boolean;
		showAcc?: boolean;
	} = $props();

	const progress = $derived.by(() => {
		if (mode === 'time') return String(Math.max(0, Math.ceil(limitS - elapsedMs / 1000)));
		if (mode === 'zen') return String(Math.floor(elapsedMs / 1000));
		return fmt(t.test.wordsProgress, { done, total });
	});

	const progressLabel = $derived(
		mode === 'time' ? fmt(t.test.timeLeft, { n: progress }) : `${t.test.progress}: ${progress}`
	);

	/** Süre modunda kalan süre çubuğu (0–1). */
	const fraction = $derived(
		mode === 'time'
			? Math.min(1, elapsedMs / 1000 / Math.max(1, limitS))
			: total > 0
				? Math.min(1, done / total)
				: 0
	);
</script>

<div class="live" class:on={started} aria-hidden={!started}>
	{#if showProgress}
		<span class="progress" title={progressLabel}>
			<span class="visually-hidden">{progressLabel}</span>
			<span aria-hidden="true">{progress}</span>
		</span>
	{/if}
	{#if showWpm}
		<span class="stat" title={t.test.liveWpm}>
			{Math.round(wpm)}<small>{t.result.wpm}</small>
		</span>
	{/if}
	{#if showAcc}
		<span class="stat" title={t.test.liveAcc}>
			{Math.floor(accuracy)}<small>%</small>
		</span>
	{/if}
	{#if showProgress && mode !== 'zen'}
		<span class="bar" aria-hidden="true">
			<span style:transform="scaleX({fraction})"></span>
		</span>
	{/if}
</div>

<style>
	.live {
		display: flex;
		align-items: baseline;
		gap: 1.25rem;
		min-height: 2rem;
		font-family: var(--font-mono);
		font-size: calc(var(--test-font-size) * 0.85);
		color: var(--accent);
		opacity: 0;
		transform: translateY(4px);
		transition:
			opacity 220ms var(--ease),
			transform 220ms var(--ease);
		position: relative;
		font-variant-numeric: tabular-nums;
	}

	.live.on {
		opacity: 1;
		transform: none;
	}

	.progress {
		font-weight: 600;
		min-width: 2ch;
	}

	.stat {
		color: color-mix(in srgb, var(--accent) 60%, var(--text-dim));
	}

	small {
		font-size: 0.55em;
		margin-left: 0.25em;
		letter-spacing: 0.04em;
		color: var(--text-dim);
	}

	.bar {
		position: absolute;
		left: 0;
		right: 0;
		bottom: -0.35rem;
		height: 2px;
		border-radius: 2px;
		background: color-mix(in srgb, var(--text-dim) 18%, transparent);
		overflow: hidden;
	}

	.bar span {
		display: block;
		height: 100%;
		background: color-mix(in srgb, var(--accent) 70%, transparent);
		transform-origin: left;
		transition: transform 120ms linear;
	}
</style>
