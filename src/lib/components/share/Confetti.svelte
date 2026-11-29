<!--
	Kısa konfeti patlaması (PB kutlaması). Ebeveyni kaplar, tıklamaları engellemez.
	prefers-reduced-motion açıkken hiç çizmez.
-->
<script lang="ts">
	import { onMount } from 'svelte';

	let { colors = ['#ff4d6d', '#ffd23f', '#3ddc97', '#4dabff', '#b06bff'], duration = 1600 }: {
		colors?: string[];
		duration?: number;
	} = $props();

	let canvas = $state<HTMLCanvasElement>();
	let done = $state(false);

	onMount(() => {
		if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
			done = true;
			return;
		}
		const c = canvas;
		const ctx = c?.getContext('2d');
		if (!c || !ctx) return;
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		const rect = c.getBoundingClientRect();
		c.width = Math.round(rect.width * dpr);
		c.height = Math.round(rect.height * dpr);
		ctx.scale(dpr, dpr);
		const W = rect.width;
		const H = rect.height;
		const parts = Array.from({ length: 110 }, (_, i) => {
			const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1;
			const v = 6 + Math.random() * 9;
			return {
				x: W * (0.2 + Math.random() * 0.25),
				y: H * 0.55,
				vx: Math.cos(a) * v,
				vy: Math.sin(a) * v,
				r: Math.random() * Math.PI,
				vr: (Math.random() - 0.5) * 0.4,
				w: 6 + Math.random() * 6,
				c: colors[i % colors.length]
			};
		});
		const start = performance.now();
		let raf = 0;
		const step = (now: number) => {
			const k = (now - start) / duration;
			ctx.clearRect(0, 0, W, H);
			if (k >= 1) {
				done = true;
				return;
			}
			ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
			for (const p of parts) {
				p.vy += 0.32;
				p.vx *= 0.985;
				p.x += p.vx;
				p.y += p.vy;
				p.r += p.vr;
				ctx.save();
				ctx.translate(p.x, p.y);
				ctx.rotate(p.r);
				ctx.scale(1, Math.cos(p.r * 2));
				ctx.fillStyle = p.c;
				ctx.fillRect(-p.w / 2, -p.w / 4, p.w, p.w / 2);
				ctx.restore();
			}
			raf = requestAnimationFrame(step);
		};
		raf = requestAnimationFrame(step);
		return () => cancelAnimationFrame(raf);
	});
</script>

{#if !done}
	<canvas bind:this={canvas} class="confetti" aria-hidden="true"></canvas>
{/if}

<style>
	.confetti {
		position: absolute;
		inset: -10% -5% -5%;
		width: 110%;
		height: 115%;
		pointer-events: none;
		z-index: 5;
	}
</style>
