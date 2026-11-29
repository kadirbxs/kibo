<script lang="ts">
	import type { CharState } from '#lib/engine/types.ts';
	import type { WordView } from './helpers.ts';

	let { w, blind = false }: { w: WordView; blind?: boolean } = $props();

	/** Kör modda hatalar gösterilmez: yanlış harf doğru gibi, fazla harf hiç görünmez. */
	function cls(s: CharState): string {
		if (!blind) return s;
		if (s === 'incorrect') return 'correct';
		if (s === 'missed') return 'pending';
		return s;
	}
</script>

<!--
	Harfler satır içi <span>'ler (flex öğesi DEĞİL): Chromium/Firefox şekillendirmeyi tüm satır içi
	metin üzerinde yapar, renk farkı şekillendirmeyi bölmez → Arapça harf bitişmesi ve Devanagari
	kümeleri (virama, matra) korunur. Harf span'lerine dolgu/kenar boşluğu VERİLMEZ (bölerdi).
-->
<div class="word" class:wrong={w.committed && !w.correct && !blind}>
	{#each w.letters as l, i (i)}
		{#if !(blind && l.s === 'extra')}
			<span class="l {cls(l.s)}">{l.ch}</span>
		{/if}
	{/each}
</div>

<style>
	.word {
		display: block;
		height: 1.6em;
		line-height: 1.6em;
		white-space: pre;
		border-bottom: 2px solid transparent;
		transition: border-color var(--dur) var(--ease);
	}

	.word.wrong {
		border-bottom-color: color-mix(in srgb, var(--error) 55%, transparent);
	}

	.l {
		color: var(--text-dim);
		transition: color 70ms linear;
	}

	.l.correct {
		color: var(--text);
	}

	.l.incorrect {
		color: var(--error);
		text-decoration: underline;
		text-decoration-thickness: 0.08em;
		text-underline-offset: 0.18em;
	}

	.l.extra {
		color: var(--error-extra);
		opacity: 0.85;
	}

	.l.missed {
		color: color-mix(in srgb, var(--error) 45%, var(--text-dim));
	}
</style>
