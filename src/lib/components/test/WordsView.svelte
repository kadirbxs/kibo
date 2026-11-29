<script lang="ts">
	import { untrack } from 'svelte';
	import type { CaretStyle } from '#lib/stores/settings.svelte.ts';
	import Word from './Word.svelte';
	import Caret from './Caret.svelte';
	import type { WordView } from './helpers.ts';

	let {
		views,
		index,
		rev = 0,
		blind = false,
		caretStyle = 'line',
		smoothCaret = true,
		pace = null,
		paceMs = 100,
		dimmed = false,
		lang,
		dir = 'ltr'
	}: {
		views: WordView[];
		/** aktif kelime */
		index: number;
		/** oturum değişiklik sayacı (imleç yeniden ölçümü) */
		rev?: number;
		blind?: boolean;
		caretStyle?: CaretStyle;
		smoothCaret?: boolean;
		/** tempo imlecinin konumu (kapalıysa null) */
		pace?: { word: number; char: number } | null;
		paceMs?: number;
		/** odak kaybında bulanıklaştır */
		dimmed?: boolean;
		/** metnin dili (yazı tipi seçimi, ekran okuyucu) */
		lang?: string;
		/** yazı yönü; RTL dillerde kelimeler sağdan sola dizilir, imleç mantıksal konumda */
		dir?: 'ltr' | 'rtl' | 'auto';
	} = $props();

	/** Satır adımı em cinsinden: kelime yüksekliği 1.6em + satır arası 0.4em. */
	const LINE_EM = 2;

	let inner = $state<HTMLElement>();
	let layout = $state(0);
	let scrollLine = $state(0);

	const caretChar = $derived(views[index]?.typedLen ?? 0);

	// Boyut / yazı tipi değişince imleçler ve kaydırma yeniden ölçülür.
	$effect(() => {
		const el = inner;
		if (!el || typeof ResizeObserver === 'undefined') return;
		const ro = new ResizeObserver(() => layout++);
		ro.observe(el);
		return () => ro.disconnect();
	});

	// Aktif kelime 3. satıra inince bir satır yukarı kaydır (aktif satır hep 2. satırda kalır).
	$effect(() => {
		const el = inner;
		const i = index;
		void rev;
		void layout;
		if (!el) return;
		untrack(() => {
			const wEl = el.children[i] as HTMLElement | undefined;
			if (!wEl) return;
			const fs = parseFloat(getComputedStyle(el).fontSize) || 16;
			const step = fs * LINE_EM;
			const line = Math.round(wEl.offsetTop / step);
			if (line - scrollLine >= 2) scrollLine = line - 1;
			else if (line < scrollLine) scrollLine = Math.max(0, line - 1);
		});
	});
</script>

<div class="viewport" class:dimmed>
	<div
		class="inner"
		bind:this={inner}
		{lang}
		{dir}
		style:transform="translateY({-scrollLine * LINE_EM}em)"
	>
		{#each views as w, i (i)}
			<Word {w} {blind} />
		{/each}
		{#if pace}
			<Caret
				container={inner}
				word={pace.word}
				char={pace.char}
				{rev}
				{layout}
				{caretStyle}
				pace
				{paceMs}
			/>
		{/if}
		<Caret
			container={inner}
			word={index}
			char={caretChar}
			{rev}
			{layout}
			{caretStyle}
			smooth={smoothCaret}
		/>
	</div>
</div>

<style>
	.viewport {
		position: relative;
		/* 3 satır: 3 × 1.6em kelime + 2 × 0.4em aralık */
		height: 5.6em;
		overflow: hidden;
		font-family: var(--font-mono);
		font-size: var(--test-font-size);
		transition:
			filter 240ms var(--ease),
			opacity 240ms var(--ease);
	}

	.viewport.dimmed {
		filter: blur(4px);
		opacity: 0.45;
	}

	.inner {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		align-content: flex-start;
		column-gap: 0.62em;
		row-gap: 0.4em;
		transition: transform 180ms var(--ease);
		user-select: none;
		-webkit-user-select: none;
	}

	/*
	 * Test yazı tiplerinin (JetBrains/Roboto/Plex Mono) Arapça/İbranice glifi yok; zincirin sonundaki
	 * eş aralıklı yedekler (Cascadia/Courier) bitişik yazıyı bozuk ve okunaksız gösterir. Bu dillerde
	 * doğal metin yazı tipleri kullanılır. Devanagari/Bengalce/Tamilce zaten sistem yazı tipine düşer.
	 */
	.inner:lang(ar),
	.inner:lang(fa),
	.inner:lang(ur) {
		font-family:
			'Segoe UI', 'Noto Sans Arabic', 'Noto Naskh Arabic', 'Geeza Pro', Tahoma, sans-serif;
	}

	.inner:lang(he) {
		font-family: 'Segoe UI', 'Noto Sans Hebrew', 'Arial Hebrew', Arial, sans-serif;
	}
</style>
