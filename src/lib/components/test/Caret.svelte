<script lang="ts">
	import { untrack } from 'svelte';
	import type { CaretStyle } from '#lib/stores/settings.svelte.ts';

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

	function measure(root: HTMLElement, wi: number, ci: number) {
		const wEl = root.children[wi] as HTMLElement | undefined;
		if (!wEl || !wEl.classList.contains('word')) return;
		const wPos = offsetIn(wEl, root);
		const letters = wEl.children;
		const n = letters.length;
		const c = Math.max(0, Math.min(ci, n));
		const fs = parseFloat(getComputedStyle(root).fontSize) || 16;
		let left: number;
		let width: number;
		if (c < n) {
			const l = letters[c] as HTMLElement;
			left = offsetIn(l, root).left;
			width = l.offsetWidth;
		} else if (n > 0) {
			const l = letters[n - 1] as HTMLElement;
			left = offsetIn(l, root).left + l.offsetWidth;
			width = l.offsetWidth;
		} else {
			left = wPos.left;
			width = fs * 0.6;
		}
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
		switch (caretStyle) {
			case 'block':
				return { dx: 0, dy: h * 0.1, bw: w, bh: h * 0.78 };
			case 'underline':
				return { dx: 0, dy: h * 0.86, bw: w, bh: Math.max(2, h * 0.07) };
			case 'outline':
				return { dx: 0, dy: h * 0.1, bw: w, bh: h * 0.78 };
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
