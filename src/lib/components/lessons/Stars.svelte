<!-- 0–3 yıldız; erişilebilir ad `label` ile verilir ("2/3 yıldız"). -->
<script lang="ts">
	let { n, label, large = false }: { n: number; label: string; large?: boolean } = $props();
</script>

<span class="stars" class:large role="img" aria-label={label}>
	{#each [0, 1, 2] as i (i)}
		<svg viewBox="0 0 24 24" class:on={i < n} aria-hidden="true">
			<path d="M12 3.2l2.6 5.5 6 .8-4.4 4.1 1.1 5.9L12 16.6l-5.3 2.9 1.1-5.9-4.4-4.1 6-.8z" />
		</svg>
	{/each}
</span>

<style>
	.stars {
		display: inline-flex;
		gap: 2px;
	}

	svg {
		width: 0.95rem;
		height: 0.95rem;
		fill: none;
		stroke: var(--text-dim);
		stroke-width: 1.6;
		stroke-linejoin: round;
	}

	.large svg {
		width: 1.75rem;
		height: 1.75rem;
	}

	svg.on {
		fill: var(--accent-2);
		stroke: var(--accent-2);
	}
</style>
