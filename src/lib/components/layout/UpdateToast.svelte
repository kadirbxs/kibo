<script lang="ts">
	import { onMount } from 'svelte';
	import type { Dict } from '#lib/i18n/index.ts';
	import { applyUpdate, dismissUpdate, initPwa, pwa } from '#lib/pwa/update.svelte.ts';

	let { t }: { t: Dict } = $props();

	onMount(initPwa);
</script>

{#if pwa.updateReady}
	<div class="toast" role="status" aria-live="polite">
		<span class="msg">{t.pwa.updateReady}</span>
		<button type="button" class="btn reload" onclick={applyUpdate}>{t.pwa.reload}</button>
		<button
			type="button"
			class="dismiss"
			onclick={dismissUpdate}
			aria-label={t.pwa.dismissLabel}
			title={t.pwa.dismiss}
		>
			×
		</button>
	</div>
{/if}

<style>
	.toast {
		position: fixed;
		z-index: 50;
		right: max(1rem, env(safe-area-inset-right));
		bottom: max(1rem, env(safe-area-inset-bottom));
		display: flex;
		align-items: center;
		gap: 0.75rem;
		max-width: calc(100vw - 2rem);
		padding: 0.625rem 0.75rem 0.625rem 1rem;
		border-radius: var(--radius-sm, 8px);
		background: var(--surface);
		color: var(--text);
		border: 1px solid color-mix(in srgb, var(--text-dim) 30%, transparent);
		box-shadow: 0 4px 0 var(--keycap-edge, #17191d);
		transition: opacity 0.2s ease;
	}

	/* Yazarken dikkat dağıtmasın. */
	:global(body.typing) .toast {
		opacity: 0;
		pointer-events: none;
	}

	.msg {
		font-size: 0.9375rem;
	}

	.reload {
		color: var(--accent);
	}

	.dismiss {
		border: 0;
		background: none;
		color: var(--text-dim);
		font-size: 1.25rem;
		line-height: 1;
		padding: 0.25rem 0.375rem;
		cursor: pointer;
	}

	.dismiss:hover {
		color: var(--text);
	}

	@media (prefers-reduced-motion: reduce) {
		.toast {
			transition: none;
		}
	}
</style>
