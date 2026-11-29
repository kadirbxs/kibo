<!--
	Sonuç ekranının "tuşlar" sekmesi: bu testin hata ısı haritası, en zorlanılan 3 tuş ve
	en yavaş 5 ikili. Eski sonuçlarda (keylog / targets yok) boş durum gösterilir.
-->
<script lang="ts">
	import {
		bigramStats,
		keyStats,
		slowestBigrams,
		weakestKeys,
		type KeyAggregate
	} from '#lib/engine/analysis.ts';
	import type { TestResult } from '#lib/engine/types.ts';
	import type { UiLocale } from '#lib/i18n/locales.ts';
	import { fmt, type Dict } from '#lib/i18n/index.ts';
	import { layoutDetect } from '#lib/stores/layout-detect.svelte.ts';
	import { resolvedLayout, settings } from '#lib/stores/settings.svelte.ts';
	import KeyboardView from '#lib/components/keyboard/KeyboardView.svelte';
	import { errorRates, heatPercent, normalizeHeat } from '#lib/components/keyboard/geometry.ts';
	import { hasKeyboardLayouts } from '#lib/data/languages.ts';

	let { t, result, lang }: { t: Dict; result: TestResult; lang: UiLocale } = $props();

	const testLang = $derived(result.config.language);
	const layout = $derived(
		resolvedLayout({ layout: settings.layout, language: testLang }, layoutDetect.detected)
	);

	const analysis = $derived.by(() => {
		const targets = result.targets;
		if (!targets?.length || !result.keylog?.length) return null;
		const opts = { lang: testLang, stopOnError: result.config.stopOnError };
		const keys = keyStats(result.keylog, targets, opts);
		const bigrams = bigramStats(result.keylog, targets, opts);
		if (Object.keys(keys).length === 0) return null;
		const agg: KeyAggregate = { keys, bigrams, tests: 1 };
		const rates = errorRates(keys);
		const byKey = new Map(rates.map((r) => [r.key, r]));
		const heat = normalizeHeat(Object.fromEntries(rates.map((r) => [r.key, r.rate])));
		return {
			byKey,
			heat,
			weakest: weakestKeys(agg, 3)
				.map((w) => byKey.get(w.key))
				.filter((r) => r !== undefined),
			slowest: slowestBigrams(agg, 5, 2)
		};
	});

	const keyLabel = (ch: string) => (ch === ' ' ? t.keyboard.keys.space : ch);
	const ms = (v: number) => Math.round(v);

	function heatTitle(ch: string): string {
		const r = analysis?.byKey.get(ch);
		if (!r) return keyLabel(ch);
		const vars = {
			key: keyLabel(ch),
			rate: heatPercent(r.rate),
			errors: r.errors,
			attempts: r.attempts
		};
		return r.avgMs !== null
			? fmt(t.keyboard.heatItemMs, { ...vars, ms: ms(r.avgMs) })
			: fmt(t.keyboard.heatItem, vars);
	}
</script>

{#if !analysis}
	<p class="empty">{t.keyboard.panel.empty}</p>
{:else}
	<div class="keys-panel">
		{#if hasKeyboardLayouts(testLang)}
			<KeyboardView {layout} heat={analysis.heat} {heatTitle} {lang} />
		{/if}

		<div class="lists">
			<section aria-labelledby="kp-weak">
				<h3 id="kp-weak">{t.keyboard.panel.weakest}</h3>
				{#if analysis.weakest.length === 0}
					<p class="none">{t.keyboard.panel.noKeys}</p>
				{:else}
					<ol>
						{#each analysis.weakest as k (k.key)}
							<li>
								<span class="cap" aria-hidden="true">{keyLabel(k.key)}</span>
								<span class="visually-hidden">{keyLabel(k.key)}:</span>
								<span class="main">
									{fmt(t.keyboard.panel.errors, { errors: k.errors, attempts: k.attempts })}
								</span>
								{#if k.avgMs !== null}
									<span class="sub">{fmt(t.keyboard.panel.avgMs, { ms: ms(k.avgMs) })}</span>
								{/if}
							</li>
						{/each}
					</ol>
				{/if}
			</section>

			<section aria-labelledby="kp-slow">
				<h3 id="kp-slow">{t.keyboard.panel.slowest}</h3>
				{#if analysis.slowest.length === 0}
					<p class="none">{t.keyboard.panel.noBigrams}</p>
				{:else}
					<ol>
						{#each analysis.slowest as b (b.bigram)}
							<li>
								<span class="cap wide" aria-hidden="true">{b.bigram}</span>
								<span class="visually-hidden">{b.bigram}:</span>
								<span class="main">{fmt(t.keyboard.panel.ms, { ms: ms(b.avgMs) })}</span>
								<span class="sub">{fmt(t.keyboard.panel.times, { n: Math.round(b.count) })}</span>
							</li>
						{/each}
					</ol>
				{/if}
			</section>
		</div>
	</div>
{/if}

<style>
	.keys-panel {
		display: flex;
		flex-direction: column;
		gap: var(--sp-6);
	}

	.empty {
		margin: 0;
		padding: var(--sp-6) var(--sp-4);
		border-radius: var(--radius);
		background: color-mix(in srgb, var(--surface) 55%, var(--bg));
		color: var(--text-dim);
		text-align: center;
	}

	.lists {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
		gap: var(--sp-4);
	}

	section {
		padding: var(--sp-4);
		border-radius: var(--radius);
		background: color-mix(in srgb, var(--surface) 55%, var(--bg));
	}

	h3 {
		margin: 0 0 var(--sp-3);
		font-size: var(--fs-sm);
		font-weight: 600;
		color: var(--text);
	}

	ol {
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		align-items: center;
		gap: var(--sp-3);
		font-size: var(--fs-sm);
	}

	.cap {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 2rem;
		height: 2rem;
		padding: 0 0.5em;
		margin-bottom: 3px;
		border-radius: var(--radius-key);
		background: var(--surface);
		box-shadow: 0 3px 0 var(--keycap-edge);
		font-family: var(--font-mono);
		font-size: var(--fs-sm);
		white-space: pre;
	}

	.cap.wide {
		min-width: 2.75rem;
	}

	.main {
		font-variant-numeric: tabular-nums;
		color: var(--text);
	}

	.sub {
		margin-inline-start: auto;
		font-size: var(--fs-xs);
		color: var(--text-dim);
		font-variant-numeric: tabular-nums;
	}

	.none {
		margin: 0;
		font-size: var(--fs-sm);
		color: var(--text-dim);
	}
</style>
