<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import type { TestResult } from '#lib/engine/types.ts';
	import { fmt, type Dict } from '#lib/i18n/index.ts';
	import Tabs, { type TabItem } from '#lib/components/ui/Tabs.svelte';
	import ResultChart from './ResultChart.svelte';
	import Confetti from '#lib/components/share/Confetti.svelte';
	import { easeOutCubic, testTypeLabel, type PbOutcome } from './helpers.ts';

	let {
		t,
		result,
		pb = null,
		invalid = false,
		saved = false,
		onnext,
		onrepeat,
		keys,
		replay,
		online,
		onshare
	}: {
		t: Dict;
		result: TestResult;
		pb?: PbOutcome | null;
		invalid?: boolean;
		saved?: boolean;
		onnext: () => void;
		onrepeat: () => void;
		/** "tuşlar" sekmesinin içeriği (ısı haritası, bigramlar). Yoksa sekme gizlenir. */
		keys?: Snippet;
		/** "tekrar izle" sekmesinin içeriği (oynatıcı). Yoksa sekme gizlenir. */
		replay?: Snippet;
		/** Çevrim içi (sunucu doğrulamalı) sonuç şeridi; yoksa hiç çizilmez. */
		online?: Snippet;
		/** Paylaşım stüdyosunu açar (WPM'in altındaki birincil düğme, kısayol S). Yoksa gizlenir. */
		onshare?: () => void;
	} = $props();

	let root = $state<HTMLElement>();
	let ready = $state(false);
	let shownWpm = $state(0);
	let shownAcc = $state(0);
	let activeTab = $state('summary');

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

	const tabs = $derived.by(() => {
		const list: TabItem[] = [{ id: 'summary', label: t.resultTabs.summary }];
		if (keys) list.push({ id: 'keys', label: t.resultTabs.keys });
		if (replay) list.push({ id: 'replay', label: t.resultTabs.replay });
		return list;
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

<section class="result" aria-labelledby="kibo-result-title" tabindex="-1" bind:this={root}>
	<h2 id="kibo-result-title" class="visually-hidden">{t.result.title}</h2>

	<div class="top">
		{#if pb?.isPb}<Confetti />{/if}
		<div class="hero">
			<div class="wpm" class:failed={result.failed}>
				<span class="value" aria-hidden="true">{Math.round(shownWpm)}</span>
				<span class="unit" title={t.result.wpmLong}>{t.result.wpm}</span>
				<span class="visually-hidden">{Math.round(result.wpm)} {t.result.wpmLong}</span>
			</div>
			<div class="acc">
				<span class="value" aria-hidden="true">{Math.floor(shownAcc)}<small>%</small></span>
				<span class="unit">{t.result.accuracy}</span>
				<span class="visually-hidden">{t.result.accuracy} {Math.floor(result.accuracy)}%</span>
			</div>
			{#if onshare}
				<div class="share-cta">
					<button
						type="button"
						class="keycap mod share-btn"
						class:pb={pb?.isPb}
						onclick={onshare}
						title={t.studio.openHint}
						aria-keyshortcuts="s"
					>
						<svg viewBox="0 0 24 24" aria-hidden="true">
							<path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
						</svg>
						{pb?.isPb ? t.studio.pbHighlight : t.studio.open}
						<kbd aria-hidden="true">S</kbd>
					</button>
				</div>
			{/if}
			<div class="badges" aria-live="polite">
				{#if pb?.isPb}
					<span class="badge-pb">{t.result.newPb}</span>
				{/if}
				{#if pb && pb.previous != null}
					<span class="pbdiff" class:up={(pb.diff ?? 0) > 0}>
						{fmt(t.result.pbPrevious, { wpm: Math.round(pb.previous) })}
						{#if diffText}<b>{diffText}</b>{/if}
					</span>
				{/if}
			</div>
		</div>
		<div class="chart">
			<ResultChart history={result.history} {t} />
		</div>
	</div>

	{#if result.failed}
		<p class="notice fail" role="alert">
			<strong>{t.result.failed}:</strong>
			{failText}
		</p>
	{:else if invalid}
		<p class="notice">{t.result.invalid}</p>
	{/if}

	{@render online?.()}

	<div class="actions">
		<button type="button" class="keycap" onclick={onrepeat} title={t.result.tryAgainHint}>
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" />
			</svg>
			{t.result.tryAgain}
		</button>
		<button
			type="button"
			class="keycap mod"
			onclick={onnext}
			title={t.result.nextTestHint}
			data-next-test
		>
			{t.result.nextTest}
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
		</button>
	</div>

	<p class="anykey" class:ready aria-hidden={!ready}>{t.result.pressAnyKey}</p>

	<Tabs label={t.resultTabs.label} {tabs} bind:active={activeTab}>
		{#snippet panel(id)}
			{#if id === 'keys' && keys}
				{@render keys()}
			{:else if id === 'replay' && replay}
				{@render replay()}
			{:else}
				{@render summary()}
			{/if}
		{/snippet}
	</Tabs>

	{#if saved}
		<p class="saved">{t.result.saved}</p>
	{/if}
</section>

{#snippet summary()}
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
			<dt>{t.result.time}</dt>
			<dd>{fmt(t.result.seconds, { n: Math.round(result.duration * 10) / 10 })}</dd>
		</div>
		<div>
			<dt>{t.result.correctWords}</dt>
			<dd>{result.correctWords}/{result.wordsTyped}</dd>
		</div>
		<div class="chars-cell">
			<dt title={t.result.charactersHint}>{t.result.characters}</dt>
			<dd class="chars">
				<span class="ok" title={t.result.correct}>{c.correct}</span><span class="sl">/</span><span
					class="bad"
					title={t.result.incorrect}
				>
					{c.incorrect}
				</span><span class="sl">/</span><span class="ext" title={t.result.extra}>
					{c.extra}
				</span><span class="sl">/</span><span class="mis" title={t.result.missed}>{c.missed}</span>
				<span class="visually-hidden">
					{t.result.correct}
					{c.correct}, {t.result.incorrect}
					{c.incorrect}, {t.result.extra}
					{c.extra}, {t.result.missed}
					{c.missed}
				</span>
			</dd>
			<span class="legend" aria-hidden="true">{t.result.charactersHint}</span>
		</div>
		<div class="type-cell">
			<dt>{t.result.testType}</dt>
			<dd class="type">{typeLabel}</dd>
		</div>
	</dl>
	{#if result.quote}
		<p class="quote">{fmt(t.test.quoteBy, { source: result.quote.source })}</p>
	{/if}
{/snippet}

<style>
	.result {
		display: flex;
		flex-direction: column;
		gap: var(--sp-6);
		/* Tek açılış animasyonu: sonuç belirir. */
		animation: rise 320ms var(--ease);
	}

	.result:focus {
		outline: none;
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}

	.top {
		position: relative;
		display: grid;
		grid-template-columns: minmax(11rem, auto) minmax(0, 1fr);
		gap: var(--sp-8);
		align-items: end;
	}

	.hero {
		display: grid;
		grid-template-columns: auto auto;
		justify-content: start;
		align-items: end;
		gap: var(--sp-2) var(--sp-6);
	}

	.wpm,
	.acc {
		display: flex;
		flex-direction: column;
		line-height: 1;
	}

	.wpm {
		grid-column: 1 / -1;
	}

	.value {
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		letter-spacing: -0.04em;
		color: var(--text);
	}

	.wpm .value {
		font-size: clamp(4.5rem, 13vw, 7.5rem);
		line-height: 0.9;
	}

	.wpm.failed .value {
		color: var(--error);
		text-decoration: line-through;
		text-decoration-thickness: 0.05em;
	}

	.acc .value {
		font-size: var(--fs-2xl);
	}

	small {
		font-size: 0.55em;
		margin-left: 0.05em;
		color: var(--text-dim);
		letter-spacing: 0;
	}

	.unit {
		margin-top: var(--sp-2);
		font-size: var(--fs-sm);
		color: var(--text-dim);
	}

	.wpm .unit {
		font-size: var(--fs-md);
		color: var(--accent);
		font-weight: 500;
	}

	.share-cta {
		grid-column: 1 / -1;
		grid-row: 3;
		padding-top: var(--sp-3);
	}

	.share-btn {
		--kc-h: 3rem;
		padding: 0 1.3em;
		font-size: var(--fs-md);
		font-weight: 600;
		gap: 0.6em;
	}

	.share-btn svg {
		width: 1.15em;
		height: 1.15em;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.share-btn kbd {
		background: color-mix(in srgb, var(--keycap-edge) 30%, transparent);
		color: inherit;
		box-shadow: none;
		margin: 0;
		opacity: 0.8;
	}

	.share-btn.pb {
		--kc-face: var(--accent-2);
		--kc-edge: color-mix(in srgb, var(--accent-2) 45%, var(--keycap-edge));
		color: var(--bg);
		animation: pb-glow 1.6s var(--ease) 2;
	}

	@keyframes pb-glow {
		50% {
			box-shadow:
				0 0 0 6px color-mix(in srgb, var(--accent-2) 30%, transparent),
				0 var(--key-depth) 0 var(--kc-edge);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.share-btn.pb {
			animation: none;
		}
	}

	.badges {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--sp-1);
		align-self: end;
	}

	.badge-pb {
		display: inline-flex;
		align-items: center;
		height: 1.75rem;
		padding: 0 0.7em;
		border-radius: var(--radius-sm);
		background: var(--accent-2);
		color: var(--bg);
		font-size: var(--fs-xs);
		font-weight: 600;
		box-shadow: 0 2px 0 color-mix(in srgb, var(--accent-2) 45%, var(--keycap-edge));
		animation: badge-in 360ms var(--ease) 300ms backwards;
	}

	@keyframes badge-in {
		from {
			opacity: 0;
			transform: translateY(-4px);
		}
	}

	.pbdiff {
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}

	.pbdiff b {
		margin-left: 0.35em;
		font-variant-numeric: tabular-nums;
		color: var(--error);
	}

	.pbdiff.up b {
		color: var(--accent);
	}

	.chart {
		min-width: 0;
	}

	.notice {
		margin: 0;
		padding: var(--sp-3) var(--sp-4);
		border-radius: var(--radius-sm);
		background: color-mix(in srgb, var(--text-dim) 12%, transparent);
		color: var(--text);
		font-size: var(--fs-sm);
	}

	.notice.fail {
		background: color-mix(in srgb, var(--error) 14%, transparent);
		box-shadow: inset 3px 0 0 var(--error);
	}

	.notice.fail strong {
		color: var(--error);
	}

	/* Özet: tek panel, hücreler ince çizgilerle ayrılır. */
	.details {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		margin: 0;
		border-radius: var(--radius);
		background: color-mix(in srgb, var(--surface) 55%, var(--bg));
		overflow: hidden;
	}

	.details > div {
		display: flex;
		flex-direction: column;
		gap: var(--sp-1);
		padding: var(--sp-3) var(--sp-4);
		box-shadow:
			inset -1px 0 0 var(--line),
			inset 0 -1px 0 var(--line);
		min-width: 0;
	}

	.details > .chars-cell {
		grid-column: span 2;
	}

	.details > .type-cell {
		grid-column: 1 / -1;
	}

	dt {
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}

	dd {
		margin: 0;
		font-size: var(--fs-lg);
		font-weight: 500;
		color: var(--text);
		font-variant-numeric: tabular-nums;
	}

	dd.type {
		font-size: var(--fs-sm);
		font-weight: 400;
		line-height: 1.4;
		padding-top: 0.2rem;
		overflow-wrap: anywhere;
	}

	.chars .sl {
		color: var(--text-dim);
		margin: 0 0.1em;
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

	.legend {
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}

	.quote {
		margin: var(--sp-3) 0 0;
		color: var(--text-dim);
		font-style: italic;
		font-size: var(--fs-sm);
	}

	.actions {
		display: flex;
		justify-content: center;
		gap: var(--sp-3);
		flex-wrap: wrap;
	}

	.anykey {
		margin: 0;
		text-align: center;
		font-size: var(--fs-sm);
		color: var(--text-dim);
		opacity: 0;
		transition: opacity 300ms var(--ease);
	}

	.anykey.ready {
		opacity: 1;
	}

	.saved {
		margin: calc(-1 * var(--sp-4)) 0 0;
		text-align: center;
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}

	@media (max-width: 760px) {
		.top {
			grid-template-columns: minmax(0, 1fr);
			gap: var(--sp-4);
		}

		.details {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		.details > .chars-cell {
			grid-column: 1 / -1;
		}
	}
</style>
