<!--
	GitHub tarzı etkinlik takvimi (son 52 hafta, Pazartesi başlar). Tek renk tonu, 5 basamak.
	Her gün için başlık + erişilebilir ad; dar ekranda kendi kabında yatay kayar (en yeni günler
	görünür kalır).
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { UiLocale } from '#lib/i18n/locales.ts';
	import { fmt, type Dict } from '#lib/i18n/index.ts';
	import type { DayActivity } from '#lib/stores/goals.ts';
	import { buildCalendar } from './helpers.ts';

	let {
		t,
		lang,
		activity
	}: { t: Dict; lang: UiLocale; activity: ReadonlyMap<string, DayActivity> } = $props();

	const CELL = 11;
	const GAP = 3;
	const STEP = CELL + GAP;
	const LEFT = 30;
	const TOP = 18;

	const grid = $derived(buildCalendar(activity, new Date(), 52));
	const width = $derived(LEFT + grid.weeks.length * STEP);
	const height = TOP + 7 * STEP;

	const monthFmt = $derived(new Intl.DateTimeFormat(lang, { month: 'short' }));
	const dayFmt = $derived(
		new Intl.DateTimeFormat(lang, {
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			year: 'numeric'
		})
	);
	const weekdayFmt = $derived(new Intl.DateTimeFormat(lang, { weekday: 'short' }));
	// 2024-01-01 Pazartesi: satır etiketleri için Pzt / Çar / Cum
	const weekdays = $derived(
		[0, 2, 4].map((i) => ({ row: i, label: weekdayFmt.format(new Date(2024, 0, 1 + i)) }))
	);

	function dayLabel(d: { date: Date; tests: number; seconds: number }): string {
		const date = dayFmt.format(d.date);
		return d.tests > 0
			? fmt(t.stats.calendarDay, { date, n: d.tests, m: Math.max(1, Math.round(d.seconds / 60)) })
			: fmt(t.stats.calendarNone, { date });
	}

	let scroller = $state<HTMLDivElement>();
	onMount(() => {
		// En yeni haftalar sağda: dar ekranda kaydırmayı sona al.
		if (scroller) scroller.scrollLeft = scroller.scrollWidth;
	});
</script>

<div class="calendar">
	<div class="scroller" bind:this={scroller} tabindex="-1">
		<svg
			viewBox="0 0 {width} {height}"
			{width}
			{height}
			role="group"
			aria-label={t.stats.calendarLabel}
		>
			{#each grid.months as m (m.col)}
				<text class="month" x={LEFT + m.col * STEP} y="11" aria-hidden="true">
					{monthFmt.format(new Date(m.year, m.month, 1))}
				</text>
			{/each}
			{#each weekdays as w (w.row)}
				<text
					class="weekday"
					x={LEFT - 6}
					y={TOP + w.row * STEP + CELL - 2}
					text-anchor="end"
					aria-hidden="true"
				>
					{w.label}
				</text>
			{/each}
			{#each grid.weeks as week, wi (wi)}
				{#each week as day, di (di)}
					{#if day}
						<rect
							class="day l{day.level}"
							x={LEFT + wi * STEP}
							y={TOP + di * STEP}
							width={CELL}
							height={CELL}
							rx="2.5"
							role="img"
							aria-label={dayLabel(day)}
						>
							<title>{dayLabel(day)}</title>
						</rect>
					{/if}
				{/each}
			{/each}
		</svg>
	</div>

	<div class="foot">
		<span class="active">{fmt(t.stats.calendarActive, { n: grid.activeDays })}</span>
		<span class="legend" aria-hidden="true">
			{t.stats.less}
			{#each [0, 1, 2, 3, 4] as l (l)}
				<span class="swatch l{l}"></span>
			{/each}
			{t.stats.more}
		</span>
	</div>
</div>

<style>
	.calendar {
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
		min-width: 0;
	}

	.scroller {
		overflow-x: auto;
		overscroll-behavior-x: contain;
		padding-bottom: var(--sp-1);
		outline: none;
	}

	svg {
		display: block;
	}

	text {
		fill: var(--text-dim);
		font-family: var(--font-ui);
		font-size: 10px;
	}

	.day,
	.swatch {
		--c0: color-mix(in srgb, var(--text-dim) 16%, var(--bg));
		--c1: color-mix(in srgb, var(--accent) 32%, var(--bg));
		--c2: color-mix(in srgb, var(--accent) 55%, var(--bg));
		--c3: color-mix(in srgb, var(--accent) 78%, var(--bg));
		--c4: var(--accent);
	}

	.day.l0 {
		fill: var(--c0);
	}
	.day.l1 {
		fill: var(--c1);
	}
	.day.l2 {
		fill: var(--c2);
	}
	.day.l3 {
		fill: var(--c3);
	}
	.day.l4 {
		fill: var(--c4);
	}

	.day:hover {
		stroke: var(--text);
		stroke-width: 1.5;
	}

	.foot {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--sp-2) var(--sp-4);
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}

	.legend {
		display: inline-flex;
		align-items: center;
		gap: 3px;
	}

	.swatch {
		width: 11px;
		height: 11px;
		border-radius: 2.5px;
	}

	.swatch.l0 {
		background: var(--c0);
		margin-inline-start: 4px;
	}
	.swatch.l1 {
		background: var(--c1);
	}
	.swatch.l2 {
		background: var(--c2);
	}
	.swatch.l3 {
		background: var(--c3);
	}
	.swatch.l4 {
		background: var(--c4);
		margin-inline-end: 4px;
	}

	@media (forced-colors: active) {
		.day:not(.l0) {
			fill: Highlight;
		}
	}
</style>
