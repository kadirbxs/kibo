<script lang="ts">
	import { onMount } from 'svelte';
	import 'uplot/dist/uPlot.min.css';
	import type uPlot from 'uplot';
	import type { SecondSample } from '#lib/engine/types.ts';
	import type { Dict } from '#lib/i18n/index.ts';
	import { chartData, withAlpha } from './helpers.ts';

	let { history, t }: { history: SecondSample[]; t: Dict } = $props();

	let host = $state<HTMLDivElement>();
	let failed = $state(false);

	const HEIGHT = 190;

	function cssVar(name: string, fallback: string): string {
		const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
		return v || fallback;
	}

	onMount(() => {
		let plot: uPlot | null = null;
		let disposed = false;
		let ro: ResizeObserver | undefined;
		let mo: MutationObserver | undefined;
		let Ctor: typeof uPlot | null = null;

		function build() {
			if (!Ctor || !host || disposed) return;
			plot?.destroy();
			const accent = cssVar('--accent', '#5aa9b5');
			const dim = cssVar('--text-dim', '#8a8f99');
			const error = cssVar('--error', '#ef6b67');
			const text = cssVar('--text', '#e8e2d4');
			const font = `12px ${cssVar('--font-ui', 'sans-serif')}`;
			const data = chartData(history);
			const errMax = Math.max(1, ...data[3].map((e) => e ?? 0));
			const axisBase = {
				stroke: dim,
				font,
				grid: { stroke: withAlpha(dim, 0.14), width: 1 },
				ticks: { stroke: withAlpha(dim, 0.25), width: 1, size: 4 }
			};
			const opts: uPlot.Options = {
				width: Math.max(200, host.clientWidth),
				height: HEIGHT,
				padding: [12, 8, 0, 0],
				legend: { show: false },
				cursor: { drag: { x: false, y: false }, points: { size: 7 } },
				scales: {
					x: { time: false },
					wpm: { range: (_u, _min, max) => [0, Math.max(10, Math.ceil((max * 1.15) / 10) * 10)] },
					err: { range: () => [0, Math.max(3, Math.ceil(errMax * 1.5))] }
				},
				axes: [
					{
						...axisBase,
						label: t.result.chartSecond,
						labelFont: font,
						labelSize: 22,
						incrs: [1, 2, 5, 10, 15, 30, 60, 120, 300]
					},
					{ ...axisBase, scale: 'wpm', size: 42 },
					{
						...axisBase,
						scale: 'err',
						side: 1,
						size: 32,
						grid: { show: false },
						incrs: [1, 2, 5, 10, 20, 50]
					}
				],
				series: [
					{ label: t.result.chartSecond },
					{
						label: t.result.chartWpm,
						scale: 'wpm',
						stroke: accent,
						width: 2.5,
						fill: withAlpha(accent, 0.08),
						points: { show: false }
					},
					{
						label: t.result.chartRaw,
						scale: 'wpm',
						stroke: withAlpha(text, 0.45),
						width: 1.5,
						dash: [5, 5],
						points: { show: false }
					},
					{
						label: t.result.chartErrors,
						scale: 'err',
						stroke: error,
						width: 0,
						paths: () => null,
						points: { show: true, size: 7, fill: error, stroke: error, width: 1 }
					}
				]
			};
			plot = new Ctor(opts, data as uPlot.AlignedData, host);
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
							plot.setSize({ width: Math.max(200, host.clientWidth), height: HEIGHT });
					});
					ro.observe(host);
				}
				// Tema değişince (applyTheme :root stilini yazar) yeniden çiz.
				mo = new MutationObserver(() => build());
				mo.observe(document.documentElement, {
					attributes: true,
					attributeFilter: ['style', 'data-theme']
				});
			} catch (err) {
				console.warn('[chart]', err);
				failed = true;
			}
		})();

		return () => {
			disposed = true;
			ro?.disconnect();
			mo?.disconnect();
			plot?.destroy();
		};
	});
</script>

<figure class="chart">
	<div class="legend" aria-hidden="true">
		<span class="k wpm">{t.result.chartWpm}</span>
		<span class="k raw">{t.result.chartRaw}</span>
		<span class="k err">{t.result.chartErrors}</span>
	</div>
	<div class="plot" bind:this={host} role="img" aria-label={t.result.chartLabel}></div>
	{#if failed}
		<p class="fail">{t.common.error}</p>
	{/if}
</figure>

<style>
	.chart {
		margin: 0;
		width: 100%;
		min-width: 0;
	}

	.plot {
		width: 100%;
		min-height: 190px;
	}

	.legend {
		display: flex;
		gap: 1rem;
		justify-content: flex-end;
		font-size: 0.75rem;
		color: var(--text-dim);
		margin-bottom: 0.25rem;
	}

	.k::before {
		content: '';
		display: inline-block;
		width: 0.9em;
		height: 2px;
		margin-inline-end: 0.4em;
		vertical-align: middle;
		background: var(--accent);
	}

	.k.raw::before {
		background: repeating-linear-gradient(
			to right,
			color-mix(in srgb, var(--text) 50%, transparent) 0 3px,
			transparent 3px 6px
		);
	}

	.k.err::before {
		width: 0.45em;
		height: 0.45em;
		border-radius: 50%;
		background: var(--error);
	}

	.fail {
		color: var(--text-dim);
		font-size: 0.85rem;
	}

	/* uPlot'un varsayılan imleç çizgileri temaya uysun */
	.plot :global(.u-cursor-x),
	.plot :global(.u-cursor-y) {
		border-color: color-mix(in srgb, var(--text-dim) 50%, transparent);
	}
</style>
