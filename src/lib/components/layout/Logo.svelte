<!-- Kibo logosu: içinde geometrik "k" olan bir tuş kapağı; "k"nin bacağı vurgu renginde (hız/hareket). Renkler temadan gelir. -->
<script lang="ts">
	let { size = 32 }: { size?: number } = $props();
</script>

<svg
	class="logo-cap"
	width={size}
	height={size}
	viewBox="0 0 32 32"
	aria-hidden="true"
	focusable="false"
>
	<rect class="edge" x="1" y="3" width="30" height="28" rx="6.5" />
	<rect class="face" x="1" y="1" width="30" height="27" rx="6.5" />
	<rect class="dish" x="4.5" y="3" width="23" height="21" rx="4.5" />
	<path class="legend" d="M12 7.5v14M20 8l-7.2 7.2" />
	<path class="legend leg" d="M15.4 13.1l5.1 8.4" />
</svg>

<style>
	.logo-cap {
		display: block;
		flex: none;
	}

	.edge {
		fill: var(--keycap-edge);
	}

	.face {
		fill: var(--surface);
	}

	.dish {
		fill: color-mix(in srgb, var(--surface) 88%, var(--text));
	}

	.legend {
		fill: none;
		stroke: var(--text);
		stroke-width: 2.6;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.leg {
		stroke: var(--accent-2);
	}
</style>
