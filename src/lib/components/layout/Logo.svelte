<!-- Tuşla logosu: içinde "ş" olan bir tuş kapağı. Renkler temadan gelir. -->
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
	<path
		class="legend"
		d="M19.6 9.9c-.8-1-2.1-1.6-3.6-1.6-2.1 0-3.6 1.1-3.6 2.7 0 3.6 7.4 2.1 7.4 5.7 0 1.7-1.6 2.8-3.9 2.8-1.7 0-3.1-.7-3.9-1.8"
	/>
	<path class="legend cedilla" d="M16.1 21.3l-.4 1.5c1.4-.2 2.3.3 2.2 1-.1.8-1.3 1.2-3 .9" />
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
		stroke: var(--accent-2);
		stroke-width: 2.1;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.cedilla {
		stroke-width: 1.5;
	}
</style>
