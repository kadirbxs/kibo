<!--
	İstatistik sayfası: test sırasına göre wpm noktaları + 10 testlik hareketli ortalama (uPlot).
	Renkler tema değişkenlerinden okunur; tema değişince yeniden çizilir. Üzerine gelince
	ipucu (test no, tarih, wpm, ortalama).
-->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import 'uplot/dist/uPlot.min.css';
	import type uPlot from 'uplot';
	import type { Language } from '#lib/engine/types.ts';
	import { fmt, type Dict } from '#lib/i18n/index.ts';
	import { withAlpha } from '#lib/components/test/helpers.ts';

	let {
		t,
		lang,
		x,
		wpm,
		avg,
		timestamps
	}: {
		t: Dict;
		lang: Language;
		x: number[];
		wpm: number[];
		avg: number[];
		timestamps: number[];
	} = $props();

	let host = $state<HTMLDivElement>();
	let tip = $state<{ i: number; left: number; top: number } | null>(null);

	const HEIGHT = 240;
	const dateFmt = $derived(
		new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric' })
	);

	function cssVar(name: string, fallback: string): string {
		const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
		return v || fallback;
	}

	onMount(() => {
		let plot: uPlot | null = null;
		let Ctor: typeof uPlot | null = null;
		let ro: ResizeObserver | undefined;
		let mo: MutationObserver | undefined;
		let disposed = false;

		function build() {
			if (!Ctor || !host || disposed) return;
			plot?.destroy();
			plot = null;
			tip = null;
			if (x.length === 0) return;
			const accent = cssVar('--accent', '#5aa9b5');
			const accent2 = cssVar('--accent-2', '#e2b44b');
			const dim = cssVar('--text-dim', '#8a8f99');
			const surface = cssVar('--bg', '#202227');
			const font = `12px ${cssVar('--font-ui', 'sans-serif')}`;
			const axisBase = {
				stroke: dim,
				font,
				grid: { stroke: withAlpha(dim, 0.14), width: 1 },
				ticks: { stroke: withAlpha(dim, 0.25), width: 1, size: 4 }
			};
			const many = x.length > 150;
			const opts: uPlot.Options = {
				width: Math.max(220, host.clientWidth),
				height: HEIGHT,
				padding: [12, 12, 0, 0],
				legend: { show: false },
				cursor: {
					drag: { x: false, y: false },
					points: { size: 9 },
					focus: { prox: 24 }
				},
				scales: {
					x: { time: false, range: (_u, min, max) => [Math.max(0, min - 0.5), max + 0.5] },
					y: {
						range: (_u, _min, max) => [0, Math.max(20, Math.ceil((max * 1.1) / 10) * 10)]
					}
				},
				axes: [
					{
						...axisBase,
						label: t.stats.chartTest,
						labelFont: font,
						labelSize: 22,
						incrs: [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]
					},
					{ ...axisBase, size: 42 }
				],
				series: [
					{ label: t.stats.chartTest },
					{
						label: t.stats.chartWpm,
						stroke: accent,
						width: 0,
						paths: () => null,
						points: {
							show: true,
							size: many ? 5 : 7,
							fill: withAlpha(accent, 0.75),
							stroke: surface,
							width: 1
						}
					},
					{
						label: t.stats.chartAvg,
						stroke: accent2,
						width: 2,
						points: { show: false }
					}
				],
				hooks: {
					setCursor: [
						(u) => {
							const i = u.cursor.idx;
							if (i == null || u.cursor.left == null || u.cursor.left < 0) {
								tip = null;
								return;
							}
							tip = {
								i,
								left: u.over.offsetLeft + u.valToPos(x[i], 'x'),
								top: u.over.offsetTop + u.valToPos(wpm[i], 'y')
							};
						}
					]
				}
			};
			plot = new Ctor(opts, [x, wpm, avg] as uPlot.AlignedData, host);
		}

		(async () => {
			try {
				Ctor = (await import('uplot')).default;
				// Yükleme sürerken bileşen kaldırıldıysa gözlemciler kurulmasın (sızıntı).
				if (disposed) return;
				build();
				if (typeof ResizeObserver !== 'undefined' && host) {
					ro = new ResizeObserver(() => {
						if (plot && host)
							plot.setSize({ width: Math.max(220, host.clientWidth), height: HEIGHT });
					});
					ro.observe(host);
				}
				mo = new MutationObserver(() => build());
				mo.observe(document.documentElement, {
					attributes: true,
					attributeFilter: ['style', 'data-theme']
				});
			} catch (err) {
				console.warn('[stats] grafik yüklenemedi', err);
			}
		})();

		// Veri ya da dil değişince yeniden çiz (build x, wpm, avg ve t'yi okur).
		const stop = $effect.root(() => {
			$effect(() => {
				void [x, wpm, avg, t];
				untrack(build);
			});
		});

		return () => {
			disposed = true;
			stop();
			ro?.disconnect();
			mo?.disconnect();
			plot?.destroy();
		};
	});

	const summary = $derived(
		x.length > 0
			? `${t.stats.chartLabel}. ${t.stats.chartAvg}: ${Math.round(avg[avg.length - 1])} ${t.stats.chartWpm}`
			: t.stats.chartLabel
	);
</script>

<div class="wrap">
	<ul class="legend" aria-hidden="true">
		<li><span class="dot"></span>{t.stats.chartWpm}</li>
		<li><span class="line"></span>{t.stats.chartAvg}</li>
	</ul>
	<div class="chart" role="img" aria-label={summary}>
		<div class="host" bind:this={host}></div>
		{#if tip}
			<div
				class="tip"
				class:flip={host && tip.left > host.clientWidth - 160}
				style:left="{tip.left}px"
				style:top="{tip.top}px"
				aria-hidden="true"
			>
				<span class="when">
					{fmt(t.stats.chartTooltip, { n: x[tip.i], date: dateFmt.format(timestamps[tip.i]) })}
				</span>
				<span><b>{Math.round(wpm[tip.i])}</b> {t.stats.chartWpm}</span>
				<span class="avg">{t.stats.chartAvg}: {Math.round(avg[tip.i])}</span>
			</div>
		{/if}
	</div>
</div>

<style>
	.wrap {
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
		min-width: 0;
	}

	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-1) var(--sp-4);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}

	.legend li {
		display: inline-flex;
		align-items: center;
		gap: 0.45em;
	}

	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--accent);
	}

	.line {
		width: 16px;
		height: 2px;
		border-radius: 2px;
		background: var(--accent-2);
	}

	.chart {
		position: relative;
		min-width: 0;
	}

	.host {
		width: 100%;
		min-height: 240px;
	}

	.tip {
		position: absolute;
		z-index: 2;
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: var(--sp-2) var(--sp-3);
		border-radius: var(--radius-sm);
		background: var(--surface);
		box-shadow: 0 var(--key-depth) 0 var(--keycap-edge);
		color: var(--text);
		font-size: var(--fs-xs);
		line-height: 1.35;
		white-space: nowrap;
		pointer-events: none;
		transform: translate(12px, -50%);
	}

	.tip.flip {
		transform: translate(calc(-100% - 12px), -50%);
	}

	.tip b {
		font-size: var(--fs-sm);
		font-variant-numeric: tabular-nums;
	}

	.when,
	.avg {
		color: var(--text-dim);
	}
</style>
