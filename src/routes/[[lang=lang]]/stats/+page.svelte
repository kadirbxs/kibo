<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import type { KeyAggregate } from '#lib/engine/analysis.ts';
	import { slowestBigrams, weakestKeys } from '#lib/engine/analysis.ts';
	import { resolveLayout } from '#lib/engine/layout.ts';
	import type { TestResult, TypingLang } from '#lib/engine/types.ts';
	import { TYPING_LANGUAGES, hasKeyboardLayouts, typingLanguageName } from '#lib/data/languages.ts';
	import { fmt, getT, langFromParam } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import { listResults } from '#lib/stores/history.ts';
	import { getKeyAggregate } from '#lib/stores/keystats.ts';
	import { activityByDay, currentStreak, longestStreak } from '#lib/stores/goals.ts';
	import { settings } from '#lib/stores/settings.svelte.ts';
	import { layoutDetect } from '#lib/stores/layout-detect.svelte.ts';
	import { testTypeLabel } from '#lib/components/test/helpers.ts';
	import ReplayPlayer from '#lib/components/test/ReplayPlayer.svelte';
	import KeyboardView from '#lib/components/keyboard/KeyboardView.svelte';
	import { errorRates, normalizeHeat } from '#lib/components/keyboard/geometry.ts';
	import WpmChart from '#lib/components/stats/WpmChart.svelte';
	import ActivityCalendar from '#lib/components/stats/ActivityCalendar.svelte';
	import DataControls from '#lib/components/stats/DataControls.svelte';
	import {
		MODE_CATEGORIES,
		filterResults,
		pbTable,
		splitDuration,
		summarize,
		wpmSeries,
		type ModeCategory
	} from '#lib/components/stats/helpers.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
	const lang = $derived(langFromParam(params.lang));
	const t = $derived(getT(lang));

	let results = $state.raw<TestResult[] | null>(null);
	let agg = $state.raw<KeyAggregate | null>(null);
	let keysLang = $state<TypingLang>(settings.language);
	let modeFilter = $state<ModeCategory | 'all'>('all');
	let langFilter = $state<TypingLang | 'all'>('all');
	let replaying = $state.raw<TestResult | null>(null);
	let dialog = $state<HTMLDialogElement>();

	async function load() {
		results = await listResults();
		await loadKeys();
	}

	async function loadKeys() {
		const l = keysLang;
		const a = await getKeyAggregate(l);
		if (l === keysLang) agg = a;
	}

	onMount(() => {
		void load();
	});

	// ----------------------------------------------------------- türetilen

	const activity = $derived(activityByDay(results ?? []));
	const summary = $derived(summarize(results ?? []));
	const streak = $derived(currentStreak(activity));
	const longest = $derived(longestStreak(activity));
	const series = $derived(
		wpmSeries(filterResults(results ?? [], { mode: modeFilter, language: langFilter }), 10)
	);
	const pbs = $derived(pbTable(results ?? []));
	const recent = $derived((results ?? []).slice(0, 20));

	const weak = $derived(agg ? weakestKeys(agg, 8) : []);
	const bigrams = $derived(agg ? slowestBigrams(agg, 8) : []);
	const weakMax = $derived(Math.max(0.0001, ...weak.map((k) => k.score)));
	const bigramMax = $derived(Math.max(1, ...bigrams.map((b) => b.avgMs)));
	const heat = $derived.by(() => {
		if (!agg) return undefined;
		const rates = errorRates(agg.keys, 5).filter((r) => r.key !== ' ');
		if (rates.length === 0) return undefined;
		return normalizeHeat(Object.fromEntries(rates.map((r) => [r.key, r.rate])));
	});
	const keyboardLayout = $derived(resolveLayout(settings.layout, layoutDetect.detected, keysLang));

	const dateFmt = $derived(
		new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric' })
	);
	const dateTimeFmt = $derived(
		new Intl.DateTimeFormat(lang, {
			day: 'numeric',
			month: 'short',
			hour: '2-digit',
			minute: '2-digit'
		})
	);

	function durationText(seconds: number): string {
		const { h, m, s } = splitDuration(seconds);
		if (h > 0) return fmt(t.stats.hm, { h, m });
		if (m > 0) return fmt(t.stats.m, { m });
		return fmt(t.stats.s, { s });
	}

	const round = (n: number) => Math.round(n);
	const pct = (n: number) => Math.round(n * 100);

	const canReplay = (r: TestResult) => (r.targets?.length ?? 0) > 0 && r.keylog.length > 0;

	function openReplay(r: TestResult) {
		replaying = r;
		queueMicrotask(() => dialog?.showModal());
	}

	function closeReplay() {
		dialog?.close();
	}

	function practiceWeak() {
		settings.mode = 'practice';
		settings.practiceKind = 'weak';
		settings.language = keysLang;
		void goto(href('/', lang));
	}

	function setKeysLang(l: TypingLang) {
		if (l === keysLang) return;
		keysLang = l;
		agg = null;
		void loadKeys();
	}

	const MODE_FILTERS: readonly (ModeCategory | 'all')[] = ['all', ...MODE_CATEGORIES];
	// 38+ dil var: yalnız geçmişte kullanılan diller (ve seçili test dili) süzgeç olarak gösterilir.
	const LANGS = $derived.by<readonly TypingLang[]>(() => {
		const used = new Set((results ?? []).map((r) => r.config.language));
		used.add(settings.language);
		return TYPING_LANGUAGES.map((l) => l.code).filter((c) => used.has(c));
	});
	const LANG_FILTERS = $derived<readonly (TypingLang | 'all')[]>(['all', ...LANGS]);

	const modeLabels = $derived<Record<ModeCategory | 'all', string>>({
		all: t.stats.all,
		time: t.modes.time,
		words: t.modes.words,
		quote: t.modes.quote,
		other: t.stats.other
	});
</script>

<svelte:head>
	<title>{t.stats.title} — {t.meta.siteName}</title>
	<meta name="description" content={t.stats.metaDescription} />
</svelte:head>

<div class="page">
	<header class="intro">
		<h1>{t.stats.title}</h1>
		<p class="lead">{t.stats.intro}</p>
	</header>

	{#if results === null}
		<p class="state" role="status">{t.stats.loading}</p>
	{:else if results.length === 0}
		<section class="empty" aria-labelledby="stats-empty">
			<h2 id="stats-empty">{t.stats.emptyTitle}</h2>
			<p>{t.stats.emptyBody}</p>
			<a class="keycap mod" href={href('/', lang)}>{t.stats.emptyCta}</a>
		</section>
		<section class="block" aria-labelledby="h-data">
			<h2 id="h-data">{t.data.title}</h2>
			<p class="desc">{t.data.desc}</p>
			<DataControls {t} onchange={load} />
		</section>
	{:else}
		<section class="summary" aria-label={t.stats.summaryLabel}>
			<dl>
				<div class="big">
					<dt>{t.stats.bestWpm}</dt>
					<dd>{summary.best != null ? round(summary.best) : '–'}</dd>
				</div>
				<div class="big">
					<dt>{t.stats.avg10}</dt>
					<dd>{summary.avg10 != null ? round(summary.avg10) : '–'}</dd>
				</div>
				<div>
					<dt>{t.stats.tests}</dt>
					<dd>{summary.tests}</dd>
				</div>
				<div>
					<dt>{t.stats.totalTime}</dt>
					<dd>{durationText(summary.seconds)}</dd>
				</div>
				<div>
					<dt>{t.stats.streak}</dt>
					<dd>{fmt(t.stats.days, { n: streak })}</dd>
				</div>
				<div>
					<dt>{t.stats.longestStreak}</dt>
					<dd>{fmt(t.stats.days, { n: longest })}</dd>
				</div>
			</dl>
		</section>

		<section class="block" aria-labelledby="h-chart">
			<div class="head">
				<div>
					<h2 id="h-chart">{t.stats.chartTitle}</h2>
					<p class="desc">{t.stats.chartDesc}</p>
				</div>
				<div class="filters">
					<div class="plate" role="group" aria-label={t.stats.filterMode}>
						{#each MODE_FILTERS as m (m)}
							<button
								type="button"
								class="keycap quiet homing sm"
								aria-pressed={modeFilter === m}
								onclick={() => (modeFilter = m)}
							>
								{modeLabels[m]}
							</button>
						{/each}
					</div>
					<div class="plate" role="group" aria-label={t.stats.filterLanguage}>
						{#each LANG_FILTERS as l (l)}
							<button
								type="button"
								class="keycap quiet homing sm"
								aria-pressed={langFilter === l}
								onclick={() => (langFilter = l)}
							>
								{l === 'all' ? t.stats.all : typingLanguageName(l)}
							</button>
						{/each}
					</div>
				</div>
			</div>
			{#if series.x.length > 0}
				<WpmChart
					{t}
					{lang}
					x={series.x}
					wpm={series.wpm}
					avg={series.avg}
					timestamps={series.timestamps}
				/>
			{:else}
				<p class="state">{t.stats.chartEmpty}</p>
			{/if}
		</section>

		<section class="block" id="activity" aria-labelledby="h-activity">
			<h2 id="h-activity">{t.stats.calendarTitle}</h2>
			<p class="desc">{t.stats.calendarDesc}</p>
			<ActivityCalendar {t} {lang} {activity} />
		</section>

		<section class="block" aria-labelledby="h-pb">
			<h2 id="h-pb">{t.stats.pbTitle}</h2>
			<p class="desc">{t.stats.pbDesc}</p>
			{#if pbs.length === 0}
				<p class="state">{t.stats.pbEmpty}</p>
			{:else}
				<div class="table-wrap">
					<table>
						<thead>
							<tr>
								<th scope="col">{t.stats.pbCategory}</th>
								<th scope="col" class="n">{t.stats.pbWpm}</th>
								<th scope="col" class="n">{t.stats.pbAcc}</th>
								<th scope="col" class="n">{t.stats.pbTests}</th>
								<th scope="col" class="n">{t.stats.pbDate}</th>
							</tr>
						</thead>
						<tbody>
							{#each pbs as row (row.key)}
								<tr>
									<th scope="row">{testTypeLabel(row.best.config, t)}</th>
									<td class="n strong">{round(row.best.wpm)}</td>
									<td class="n">{fmt(t.share.percent, { n: Math.floor(row.best.accuracy) })}</td>
									<td class="n">{row.count}</td>
									<td class="n dim">{dateFmt.format(row.best.timestamp)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</section>

		<section class="block" aria-labelledby="h-keys">
			<div class="head">
				<div>
					<h2 id="h-keys">{t.stats.keysTitle}</h2>
					<p class="desc">{t.stats.keysDesc}</p>
				</div>
				<div class="plate" role="group" aria-label={t.stats.keysLanguage}>
					{#each LANGS as l (l)}
						<button
							type="button"
							class="keycap quiet homing sm"
							aria-pressed={keysLang === l}
							onclick={() => setKeysLang(l)}
						>
							{typingLanguageName(l)}
						</button>
					{/each}
				</div>
			</div>

			{#if weak.length === 0 && bigrams.length === 0}
				<p class="state">{t.stats.keysEmpty}</p>
			{:else}
				<div class="ranks">
					<div>
						<h3>{t.stats.weakTitle}</h3>
						<p class="hint">{t.stats.weakHint}</p>
						<ol class="rank">
							{#each weak as k (k.key)}
								<li>
									<kbd class="cap">{k.key}</kbd>
									<span class="bar" aria-hidden="true">
										<span style:width="{(k.score / weakMax) * 100}%"></span>
									</span>
									<span class="val">
										{fmt(t.stats.errorRate, { n: pct(k.errorRate) })}{#if k.avgMs != null}<span
												class="dim"
											>
												{fmt(t.stats.ms, { n: round(k.avgMs) })}
											</span>{/if}
									</span>
								</li>
							{/each}
						</ol>
					</div>
					<div>
						<h3>{t.stats.bigramTitle}</h3>
						<p class="hint">{t.stats.bigramHint}</p>
						<ol class="rank">
							{#each bigrams as b (b.bigram)}
								<li>
									<kbd class="cap">{b.bigram.replace(' ', '␣')}</kbd>
									<span class="bar alt" aria-hidden="true">
										<span style:width="{(b.avgMs / bigramMax) * 100}%"></span>
									</span>
									<span class="val">{fmt(t.stats.ms, { n: round(b.avgMs) })}</span>
								</li>
							{/each}
						</ol>
					</div>
				</div>
				{#if heat && hasKeyboardLayouts(keysLang)}
					<div class="heat">
						<KeyboardView
							layout={keyboardLayout}
							{heat}
							{lang}
							heatTitle={(ch, v) => `${ch}: ${fmt(t.stats.errorRate, { n: pct(v) })}`}
						/>
					</div>
				{/if}
				<button type="button" class="keycap mod sm practice" onclick={practiceWeak}>
					{t.stats.practiceCta}
				</button>
			{/if}
		</section>

		<section class="block" aria-labelledby="h-recent">
			<h2 id="h-recent">{t.stats.recentTitle}</h2>
			<p class="desc">{t.stats.recentDesc}</p>
			<ol class="recent">
				{#each recent as r, i (i)}
					<li>
						<span class="wpm" class:failed={r.failed}>
							<b>{round(r.wpm)}</b>
							<small>{t.result.wpm}</small>
						</span>
						<span class="what">
							<span class="type">{testTypeLabel(r.config, t)}</span>
							<span class="when">
								<time datetime={new Date(r.timestamp).toISOString()}>
									{dateTimeFmt.format(r.timestamp)}
								</time>
								<span>
									{t.result.accuracy}
									{fmt(t.share.percent, { n: Math.floor(r.accuracy) })}
								</span>
								{#if r.failed}<span class="fail">{t.stats.failed}</span>{/if}
							</span>
						</span>
						{#if canReplay(r)}
							<button
								type="button"
								class="keycap sm"
								aria-label={fmt(t.stats.replayLabel, { date: dateTimeFmt.format(r.timestamp) })}
								onclick={() => openReplay(r)}
							>
								<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" /></svg>
								{t.stats.replay}
							</button>
						{/if}
					</li>
				{/each}
			</ol>
		</section>

		<section class="block" aria-labelledby="h-data">
			<h2 id="h-data">{t.data.title}</h2>
			<p class="desc">{t.data.desc}</p>
			<DataControls {t} onchange={load} />
		</section>
	{/if}
</div>

<dialog
	bind:this={dialog}
	class="replay"
	aria-labelledby="replay-title"
	onclose={() => (replaying = null)}
>
	<div class="dlg-head">
		<h2 id="replay-title">{t.stats.dialogTitle}</h2>
		<button
			type="button"
			class="keycap sm icon"
			aria-label={t.stats.close}
			title={t.stats.close}
			onclick={closeReplay}
		>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
		</button>
	</div>
	{#if replaying}
		<p class="dlg-sub">
			{testTypeLabel(replaying.config, t)}, {dateTimeFmt.format(replaying.timestamp)}
		</p>
		<ReplayPlayer {t} result={replaying} />
	{/if}
</dialog>

<style>
	.page {
		display: flex;
		flex-direction: column;
		gap: var(--sp-12);
		padding: clamp(1.5rem, 5vh, 3rem) 0 var(--sp-12);
		min-width: 0;
	}

	.intro {
		max-width: 60ch;
	}

	h1 {
		margin: 0 0 var(--sp-2);
		font-size: clamp(var(--fs-xl), 5vw, var(--fs-2xl));
		letter-spacing: -0.015em;
	}

	.lead,
	.desc,
	.hint {
		margin: 0;
		color: var(--text-dim);
	}

	.desc,
	.hint {
		font-size: var(--fs-sm);
		max-width: 60ch;
	}

	h2 {
		margin: 0 0 var(--sp-1);
		font-size: var(--fs-lg);
	}

	h3 {
		margin: 0;
		font-size: var(--fs-md);
	}

	.state {
		margin: 0;
		padding: var(--sp-6) 0;
		color: var(--text-dim);
	}

	/* — boş durum — */
	.empty {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--sp-3);
		max-width: 46ch;
	}

	.empty p {
		margin: 0;
		color: color-mix(in srgb, var(--text) 86%, var(--text-dim));
	}

	/* — özet: iki büyük sayı, ardından ince bir satır küçük sayılar — */
	.summary dl {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr)) repeat(4, minmax(0, auto));
		align-items: end;
		gap: var(--sp-4) var(--sp-8);
		margin: 0;
	}

	.summary dl > div {
		display: flex;
		flex-direction: column-reverse;
		gap: var(--sp-1);
		min-width: 0;
	}

	.summary dt {
		font-size: var(--fs-sm);
		color: var(--text-dim);
	}

	.summary dd {
		margin: 0;
		font-size: var(--fs-lg);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.summary .big dd {
		font-family: var(--font-mono);
		font-size: clamp(2.5rem, 8vw, 3.75rem);
		line-height: 1;
		color: var(--accent-2);
		letter-spacing: -0.03em;
	}

	.summary .big + .big dd {
		color: var(--text);
	}

	/* — bölümler — */
	.block {
		display: flex;
		flex-direction: column;
		gap: var(--sp-4);
		min-width: 0;
	}

	.block > h2 + .desc {
		margin-top: calc(-1 * var(--sp-3));
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--sp-3) var(--sp-6);
	}

	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-2);
	}

	/* — rekor tablosu — */
	.table-wrap {
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--fs-sm);
	}

	th,
	td {
		padding: var(--sp-2) var(--sp-3);
		text-align: start;
		border-bottom: 1px solid var(--line);
		vertical-align: baseline;
	}

	thead th {
		font-weight: 500;
		color: var(--text-dim);
	}

	tbody th {
		font-weight: 500;
		min-width: 12rem;
	}

	.n {
		text-align: end;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.strong {
		font-size: var(--fs-md);
		font-weight: 600;
	}

	.dim {
		color: var(--text-dim);
	}

	/* — tuşlar — */
	.ranks {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
		gap: var(--sp-6) var(--sp-12);
	}

	.rank {
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
		margin: var(--sp-3) 0 0;
		padding: 0;
		list-style: none;
	}

	.rank li {
		display: grid;
		grid-template-columns: 3rem minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--sp-3);
	}

	.cap {
		justify-self: start;
		min-width: 2rem;
		text-align: center;
		font-family: var(--font-mono);
		font-size: var(--fs-sm);
		white-space: pre;
	}

	.bar {
		height: 8px;
		border-radius: 4px;
		background: color-mix(in srgb, var(--text-dim) 14%, transparent);
		overflow: hidden;
	}

	.bar span {
		display: block;
		height: 100%;
		border-radius: 4px;
		background: var(--error);
	}

	.bar.alt span {
		background: var(--accent);
	}

	.val {
		display: inline-flex;
		gap: var(--sp-2);
		font-size: var(--fs-xs);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.heat {
		max-width: 44rem;
	}

	.practice {
		align-self: flex-start;
	}

	/* — son testler — */
	.recent {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.recent li {
		display: grid;
		grid-template-columns: 4.5rem minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--sp-4);
		padding: var(--sp-3) 0;
		border-bottom: 1px solid var(--line);
	}

	.wpm {
		display: flex;
		align-items: baseline;
		gap: 0.3em;
	}

	.wpm b {
		font-family: var(--font-mono);
		font-size: var(--fs-lg);
		font-variant-numeric: tabular-nums;
	}

	.wpm small {
		color: var(--text-dim);
		font-size: var(--fs-xs);
	}

	.wpm.failed b {
		color: var(--text-dim);
		text-decoration: line-through;
		text-decoration-thickness: 1px;
	}

	.what {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.type {
		font-size: var(--fs-sm);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.when {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--sp-3);
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}

	.fail {
		color: var(--error);
	}

	/* — tekrar diyaloğu — */
	.replay {
		width: min(52rem, calc(100vw - 2 * var(--gutter)));
		max-height: calc(100dvh - 2 * var(--gutter));
		padding: var(--sp-4) var(--sp-6) var(--sp-6);
		border: 0;
		border-radius: var(--radius);
		background: var(--bg);
		color: var(--text);
		box-shadow:
			0 0 0 1px var(--line),
			0 24px 60px -20px color-mix(in srgb, #000 70%, transparent);
	}

	.replay::backdrop {
		background: color-mix(in srgb, var(--bg) 70%, transparent);
	}

	.dlg-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-4);
	}

	.dlg-sub {
		margin: 0 0 var(--sp-4);
		font-size: var(--fs-sm);
		color: var(--text-dim);
	}

	@media (max-width: 720px) {
		.summary dl {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (max-width: 480px) {
		.recent li {
			grid-template-columns: 3.75rem minmax(0, 1fr);
		}

		.recent li button {
			grid-column: 2;
			justify-self: start;
		}

		.replay {
			padding: var(--sp-3) var(--sp-4) var(--sp-4);
		}
	}
</style>
