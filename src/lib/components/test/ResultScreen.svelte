<script lang="ts">
	import { onMount } from 'svelte';
	import type { TestResult } from '#lib/engine/types.ts';
	import { fmt, type Dict } from '#lib/i18n/index.ts';
	import ResultChart from './ResultChart.svelte';
	import { easeOutCubic, testTypeLabel, type PbOutcome } from './helpers.ts';

	let {
		t,
		result,
		pb = null,
		invalid = false,
		saved = false,
		onnext,
		onrepeat
	}: {
		t: Dict;
		result: TestResult;
		pb?: PbOutcome | null;
		invalid?: boolean;
		saved?: boolean;
		onnext: () => void;
		onrepeat: () => void;
	} = $props();

	let root = $state<HTMLElement>();
	let ready = $state(false);
	let shownWpm = $state(0);
	let shownAcc = $state(0);

	const c = $derived(result.charCounts);
	const typeLabel = $derived(testTypeLabel(result.config, t));
	const failText = $derived(
		result.config.difficulty === 'master' ? t.test.failedMaster : t.test.failedExpert
	);
	const diffText = $derived.by(() => {
		if (!pb || pb.diff == null || pb.previous == null) return '';
		const sign = pb.diff > 0 ? '+' : pb.diff < 0 ? '−' : '±';
		return `${sign}${Math.abs(Math.round(pb.diff))}`;
	});

	onMount(() => {
		// Odak sonuç kapsayıcısına (düğmeye değil): yazmaya devam eden boşluk düğmeyi tetiklemesin.
		root?.focus({ preventScroll: true });
		const readyTimer = setTimeout(() => (ready = true), 800);
		const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
		if (reduce) {
			shownWpm = result.wpm;
			shownAcc = result.accuracy;
			return () => clearTimeout(readyTimer);
		}
		const start = performance.now();
		const dur = 650;
		let raf = 0;
		const step = (now: number) => {
			const k = easeOutCubic((now - start) / dur);
			shownWpm = result.wpm * k;
			shownAcc = result.accuracy * k;
			if (k < 1) raf = requestAnimationFrame(step);
		};
		raf = requestAnimationFrame(step);
		return () => {
			cancelAnimationFrame(raf);
			clearTimeout(readyTimer);
		};
	});
</script>

<section class="result" aria-labelledby="tusla-result-title" tabindex="-1" bind:this={root}>
	<h2 id="tusla-result-title" class="visually-hidden">{t.result.title}</h2>

	<div class="top">
		<div class="hero">
			<div class="big" class:failed={result.failed}>
				<span class="label" title={t.result.wpmLong}>{t.result.wpm}</span>
				<span class="value" aria-hidden="true">{Math.round(shownWpm)}</span>
				<span class="visually-hidden">{Math.round(result.wpm)}</span>
			</div>
			<div class="big acc">
				<span class="label">{t.result.accuracy}</span>
				<span class="value" aria-hidden="true">{Math.floor(shownAcc)}<small>%</small></span>
				<span class="visually-hidden">{Math.floor(result.accuracy)}%</span>
			</div>
			<div class="badges" aria-live="polite">
				{#if pb?.isPb}
					<span class="badge pb">{t.result.newPb}</span>
				{/if}
				{#if pb && pb.previous != null}
					<span class="pbdiff" class:up={(pb.diff ?? 0) > 0}>
						{fmt(t.result.pbPrevious, { wpm: Math.round(pb.previous) })}
						{#if diffText}<b>{diffText}</b>{/if}
					</span>
				{/if}
			</div>
		</div>
		<ResultChart history={result.history} {t} />
	</div>

	{#if result.failed}
		<p class="notice fail" role="alert">
			<strong>{t.result.failed}</strong> — {failText}
		</p>
	{:else if invalid}
		<p class="notice">{t.result.invalid}</p>
	{/if}

	<dl class="details">
		<div>
			<dt title={t.result.rawLong}>{t.result.raw}</dt>
			<dd>{Math.round(result.raw)}</dd>
		</div>
		<div>
			<dt>{t.result.consistency}</dt>
			<dd>{Math.round(result.consistency)}%</dd>
		</div>
		<div>
			<dt title={t.result.charactersHint}>{t.result.characters}</dt>
			<dd class="chars" title={t.result.charactersHint}>
				<span class="ok" title={t.result.correct}>{c.correct}</span>/<span
					class="bad"
					title={t.result.incorrect}
				>
					{c.incorrect}
				</span>/<span class="ext" title={t.result.extra}>{c.extra}</span>/<span
					class="mis"
					title={t.result.missed}
				>
					{c.missed}
				</span>
				<span class="visually-hidden">
					{t.result.correct}
					{c.correct}, {t.result.incorrect}
					{c.incorrect}, {t.result.extra}
					{c.extra}, {t.result.missed}
					{c.missed}
				</span>
			</dd>
		</div>
		<div>
			<dt>{t.result.time}</dt>
			<dd>{fmt(t.result.seconds, { n: Math.round(result.duration * 10) / 10 })}</dd>
		</div>
		<div>
			<dt>{t.result.correctWords}</dt>
			<dd>{result.correctWords}/{result.wordsTyped}</dd>
		</div>
		<div class="wide">
			<dt>{t.result.testType}</dt>
			<dd class="type">{typeLabel}</dd>
		</div>
	</dl>

	{#if result.quote}
		<p class="quote">{fmt(t.test.quoteBy, { source: result.quote.source })}</p>
	{/if}

	<div class="actions">
		<button type="button" class="act" onclick={onrepeat} title={t.result.tryAgainHint}>
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" />
			</svg>
			{t.result.tryAgain}
		</button>
		<button
			type="button"
			class="act primary"
			onclick={onnext}
			title={t.result.nextTestHint}
			data-next-test
		>
			{t.result.nextTest}
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
		</button>
	</div>

	<p class="anykey" class:ready aria-hidden={!ready}>{t.result.pressAnyKey}</p>

	{#if saved}
		<p class="saved">{t.result.saved}</p>
	{/if}
</section>

<style>
	.result:focus {
		outline: none;
	}

	.anykey {
		margin: 0;
		text-align: center;
		font-size: 0.85rem;
		color: var(--text-dim);
		opacity: 0;
		transition: opacity 300ms var(--ease);
	}

	.anykey.ready {
		opacity: 1;
	}

	.result {
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
		animation: rise 320ms var(--ease);
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}

	.top {
		display: grid;
		grid-template-columns: minmax(9rem, auto) 1fr;
		gap: 1.5rem;
		align-items: center;
	}

	.hero {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.big {
		display: flex;
		flex-direction: column;
		line-height: 1;
	}

	.label {
		font-size: 0.85rem;
		color: var(--text-dim);
		letter-spacing: 0.06em;
		margin-bottom: 0.2rem;
	}

	.value {
		font-family: var(--font-mono);
		font-size: clamp(3rem, 9vw, 4.5rem);
		font-weight: 600;
		color: var(--accent);
		font-variant-numeric: tabular-nums;
		letter-spacing: -0.03em;
	}

	.acc .value {
		font-size: clamp(2.2rem, 6vw, 3rem);
		color: var(--text);
	}

	.big.failed .value {
		color: var(--error);
		text-decoration: line-through;
		text-decoration-thickness: 0.06em;
	}

	small {
		font-size: 0.5em;
		color: var(--text-dim);
		margin-left: 0.1em;
	}

	.badges {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.35rem;
		min-height: 1.5rem;
	}

	.badge.pb {
		padding: 0.2rem 0.6rem;
		border-radius: 999px;
		background: var(--accent);
		color: var(--bg);
		font-size: 0.78rem;
		font-weight: 700;
		letter-spacing: 0.02em;
		animation: pop 420ms cubic-bezier(0.3, 1.6, 0.5, 1);
	}

	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.6);
		}
	}

	.pbdiff {
		font-size: 0.8rem;
		color: var(--text-dim);
	}

	.pbdiff b {
		margin-left: 0.35em;
		font-family: var(--font-mono);
		color: var(--error);
	}

	.pbdiff.up b {
		color: var(--accent);
	}

	.notice {
		margin: 0;
		padding: 0.6rem 0.9rem;
		border-radius: var(--radius-sm);
		background: color-mix(in srgb, var(--text-dim) 12%, transparent);
		color: var(--text-dim);
		font-size: 0.9rem;
	}

	.notice.fail {
		background: color-mix(in srgb, var(--error) 12%, transparent);
		color: var(--error);
	}

	.details {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem 2.25rem;
		margin: 0;
	}

	.details div {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}

	dt {
		font-size: 0.78rem;
		color: var(--text-dim);
		letter-spacing: 0.04em;
	}

	dd {
		margin: 0;
		font-family: var(--font-mono);
		font-size: 1.35rem;
		color: var(--text);
		font-variant-numeric: tabular-nums;
	}

	dd.type {
		font-family: var(--font-ui);
		font-size: 0.95rem;
		color: color-mix(in srgb, var(--text) 80%, var(--text-dim));
		padding-top: 0.3rem;
	}

	.chars {
		color: var(--text-dim);
	}

	.chars .ok {
		color: var(--text);
	}

	.chars .bad {
		color: var(--error);
	}

	.chars .ext {
		color: var(--error-extra);
	}

	.chars .mis {
		color: color-mix(in srgb, var(--error) 50%, var(--text-dim));
	}

	.quote {
		margin: 0;
		color: var(--text-dim);
		font-style: italic;
		font-size: 0.9rem;
	}

	.actions {
		display: flex;
		justify-content: center;
		gap: 0.75rem;
		flex-wrap: wrap;
	}

	.act {
		display: inline-flex;
		align-items: center;
		gap: 0.5em;
		padding: 0.6em 1.15em;
		border-radius: 999px;
		border: 1px solid color-mix(in srgb, var(--text-dim) 35%, transparent);
		background: transparent;
		color: var(--text);
		transition:
			border-color var(--dur) var(--ease),
			background-color var(--dur) var(--ease),
			transform var(--dur) var(--ease);
	}

	.act:hover {
		border-color: var(--accent);
	}

	.act:active {
		transform: translateY(1px);
	}

	.act.primary {
		background: color-mix(in srgb, var(--accent) 14%, transparent);
		border-color: color-mix(in srgb, var(--accent) 55%, transparent);
		color: var(--accent);
		font-weight: 600;
	}

	.act svg {
		width: 1.05em;
		height: 1.05em;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.saved {
		margin: 0;
		text-align: center;
		font-size: 0.75rem;
		color: var(--text-dim);
	}

	@media (max-width: 640px) {
		.top {
			grid-template-columns: 1fr;
		}

		.hero {
			flex-direction: row;
			flex-wrap: wrap;
			align-items: flex-end;
			gap: 1.5rem;
		}
	}
</style>
