<script lang="ts">
	import { untrack } from 'svelte';
	import type { CaretStyle } from '#lib/stores/settings.svelte.ts';
	import { graphemes } from '#lib/engine/text.ts';

	let {
		container,
		word,
		char,
		rev = 0,
		layout = 0,
		caretStyle = 'line',
		smooth = true,
		pace = false,
		paceMs = 100
	}: {
		/** Kelime öğelerinin doğrudan ebeveyni (konumlandırılmış; ilk çocuklar kelimeler). */
		container: HTMLElement | undefined;
		word: number;
		char: number;
		/** Yeniden ölçüm tetikleyicileri */
		rev?: number;
		layout?: number;
		caretStyle?: CaretStyle;
		smooth?: boolean;
		/** Tempo imleci: yarı saydam, doğrusal ilerler. */
		pace?: boolean;
		paceMs?: number;
	} = $props();

	let x = $state(0);
	let y = $state(0);
	let w = $state(0);
	let h = $state(0);
	let ready = $state(false);
	/** Kelime sağdan sola mı (blok imleç kutusu kenarın soluna çizilir). */
	let rtl = $state(false);
	let idle = $state(true);
	let idleTimer: ReturnType<typeof setTimeout> | undefined;

	/** offsetLeft/Top'u container'a göre toplar (ara konumlandırılmış öğeler olsa da). */
	function offsetIn(el: HTMLElement, root: HTMLElement): { left: number; top: number } {
		let left = 0;
		let top = 0;
		let cur: HTMLElement | null = el;
		while (cur && cur !== root) {
			left += cur.offsetLeft;
			top += cur.offsetTop;
			cur = cur.offsetParent as HTMLElement | null;
		}
		return { left, top };
	}

	/**
	 * Kod noktası indeksi → görsel küme (grapheme) sınırı. İmleç yalnız küme sınırlarında durur:
	 * yarım yazılmış bir küme (ör. Hintçe "स्ते" içinde) bitene dek imleç kümenin başında kalır.
	 * Dönen [start, end) kod noktası aralığı; ci metnin sonundaysa son küme ve after = true.
	 */
	function clusterAt(cps: string[], ci: number): { start: number; end: number; after: boolean } {
		const lens = graphemes(cps.join('')).map((g) => Array.from(g).length);
		let start = 0;
		for (const len of lens) {
			const end = start + len;
			if (ci < end) return { start, end, after: false };
			start = end;
		}
		const last = lens.at(-1) ?? 0;
		return { start: cps.length - last, end: cps.length, after: true };
	}

	/** Harf span'leri [a, b) aralığının ekran kutusu (Range: küme/ligatür bütün olarak ölçülür). */
	function rangeRect(letters: HTMLCollection, a: number, b: number): DOMRect | null {
		const first = letters[a] as HTMLElement | undefined;
		const last = letters[b - 1] as HTMLElement | undefined;
		if (!first || !last) return null;
		const range = document.createRange();
		const lastText = last.firstChild;
		range.setStart(first.firstChild ?? first, 0);
		range.setEnd(lastText ?? last, lastText ? (lastText.textContent?.length ?? 0) : 0);
		const r = range.getBoundingClientRect();
		return r.width > 0 || r.height > 0 ? r : null;
	}

	function measure(root: HTMLElement, wi: number, ci: number) {
		const wEl = root.children[wi] as HTMLElement | undefined;
		if (!wEl || !wEl.classList.contains('word')) return;
		const wPos = offsetIn(wEl, root);
		const letters = wEl.children;
		const n = letters.length;
		const c = Math.max(0, Math.min(ci, n));
		const fs = parseFloat(getComputedStyle(root).fontSize) || 16;
		const isRtl = getComputedStyle(wEl).direction === 'rtl';
		let left: number;
		let width: number;
		if (n === 0) {
			left = isRtl ? wPos.left + wEl.offsetWidth : wPos.left;
			width = fs * 0.6;
		} else {
			// Harf kutuları span offset'leriyle değil Range ile ölçülür: RTL'de ve birleşik
			// işaretli betiklerde (Devanagari, Arapça harekeler) span'ler tek başına yanıltıcıdır.
			const cps = Array.from(letters, (l) => l.textContent ?? '');
			const k = clusterAt(cps, c);
			const r = rangeRect(letters, k.start, k.end);
			const base = root.getBoundingClientRect().left;
			if (r) {
				const startEdge = isRtl ? r.right : r.left;
				const endEdge = isRtl ? r.left : r.right;
				left = (k.after ? endEdge : startEdge) - base;
				width = r.width;
			} else {
				const l = letters[Math.min(c, n - 1)] as HTMLElement;
				left = offsetIn(l, root).left + (c >= n ? l.offsetWidth : 0);
				width = l.offsetWidth;
			}
		}
		rtl = isRtl;
		const moved = left !== x || wPos.top !== y;
		x = left;
		y = wPos.top;
		w = width || fs * 0.6;
		h = wEl.offsetHeight || fs * 1.6;
		ready = true;
		if (moved && !pace) {
			idle = false;
			clearTimeout(idleTimer);
			idleTimer = setTimeout(() => (idle = true), 550);
		}
	}

	$effect(() => {
		const root = container;
		const wi = word;
		const ci = char;
		void rev;
		void layout;
		if (root) untrack(() => measure(root, wi, ci));
	});

	$effect(() => () => clearTimeout(idleTimer));

	const box = $derived.by(() => {
		// RTL'de x kutunun SAĞ kenarıdır (mantıksal başlangıç): genişlikli imleçler sola çizilir.
		const flip = rtl ? -w : 0;
		switch (caretStyle) {
			case 'block':
				return { dx: flip, dy: h * 0.1, bw: w, bh: h * 0.78 };
			case 'underline':
				return { dx: flip, dy: h * 0.86, bw: w, bh: Math.max(2, h * 0.07) };
			case 'outline':
				return { dx: flip, dy: h * 0.1, bw: w, bh: h * 0.78 };
			default:
				return { dx: -1, dy: h * 0.14, bw: Math.max(2, h * 0.06), bh: h * 0.7 };
		}
	});
</script>

<div
	class="caret {caretStyle}"
	class:pace
	class:smooth={smooth && !pace}
	class:blink={idle && !pace}
	class:hidden={!ready}
	style:width="{box.bw}px"
	style:height="{box.bh}px"
	style:transform="translate3d({x + box.dx}px, {y + box.dy}px, 0)"
	style:--pace-ms="{paceMs}ms"
	aria-hidden="true"
></div>

<style>
	.caret {
		/* Konum translate3d ile fiziksel x'ten verilir (RTL'de de); bu yüzden kasıtlı olarak left. */
		position: absolute;
		left: 0;
		top: 0;
		pointer-events: none;
		border-radius: 1px;
		background: var(--caret);
		will-change: transform;
	}

	.caret.hidden {
		opacity: 0;
	}

	.caret.smooth {
		transition:
			transform 90ms cubic-bezier(0.25, 0.8, 0.3, 1),
			width 90ms ease;
	}

	.caret.block {
		opacity: 0.35;
		border-radius: 3px;
	}

	.caret.outline {
		background: transparent;
		border: 1.5px solid var(--caret);
		border-radius: 3px;
	}

	/* Tempo / hayalet imleci ikinci vurgu tonunda: kendi imlecinden ayırt edilir. */
	.caret.pace {
		background: var(--accent);
		opacity: 0.45;
		transition: transform var(--pace-ms) linear;
	}

	.caret.pace.outline {
		background: transparent;
		border-color: var(--accent);
		opacity: 0.6;
	}

	.caret.blink {
		animation: blink 1.05s ease-in-out infinite;
	}

	.caret.block.blink {
		animation-name: blink-soft;
	}

	@keyframes blink {
		0%,
		45% {
			opacity: 1;
		}
		60%,
		90% {
			opacity: 0;
		}
		100% {
			opacity: 1;
		}
	}

	@keyframes blink-soft {
		0%,
		45% {
			opacity: 0.35;
		}
		60%,
		90% {
			opacity: 0;
		}
		100% {
			opacity: 0.35;
		}
	}
</style>
