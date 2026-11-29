<!--
	Bildirim kutusu. Kök layout'ta bir kez yer alır; bildirimler `toast()` ile eklenir
	(src/lib/stores/toast.svelte.ts). Canlı bölge her zaman DOM'dadır ki ekran okuyucular duyursun.
-->
<script lang="ts">
	import { page } from '$app/state';
	import { getT } from '#lib/i18n/index.ts';
	import { pageLocale } from '#lib/i18n/links.ts';
	import { dismissToast, pauseToast, resumeToast, toasts } from '#lib/stores/toast.svelte.ts';

	const lang = $derived(pageLocale(page.params, page.url.pathname));
	const t = $derived(getT(lang));
</script>

<section class="toasts" aria-label={t.ui.notifications}>
	<ol aria-live="polite" aria-relevant="additions text">
		{#each toasts.items as item (item.id)}
			<li
				class="toast"
				onpointerenter={() => pauseToast(item.id)}
				onpointerleave={() => resumeToast(item.id)}
				onfocusin={() => pauseToast(item.id)}
				onfocusout={() => resumeToast(item.id)}
			>
				<p>{item.message}</p>
				{#if item.action}
					{@const action = item.action}
					<button
						type="button"
						class="keycap mod sm"
						onclick={() => {
							action.run();
							dismissToast(item.id);
						}}
					>
						{action.label}
					</button>
				{/if}
				<button
					type="button"
					class="keycap sm icon close"
					aria-label={t.ui.dismiss}
					onclick={() => dismissToast(item.id)}
				>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
				</button>
			</li>
		{/each}
	</ol>
</section>

<style>
	.toasts {
		position: fixed;
		z-index: var(--z-toast);
		left: 50%;
		bottom: max(var(--gutter), env(safe-area-inset-bottom));
		transform: translateX(-50%);
		width: min(30rem, calc(100vw - 2 * var(--gutter)));
		pointer-events: none;
	}

	ol {
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.toast {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		padding: var(--sp-2) var(--sp-2) var(--sp-2) var(--sp-4);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
		box-shadow:
			0 var(--key-depth) 0 var(--keycap-edge),
			0 16px 40px -16px color-mix(in srgb, #000 60%, transparent);
		pointer-events: auto;
		animation: toast-in 200ms var(--ease);
	}

	p {
		flex: 1;
		min-width: 0;
		margin: 0;
		font-size: var(--fs-sm);
		line-height: 1.4;
	}

	.close {
		--kc-legend: var(--legend-dim);
	}

	@keyframes toast-in {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}
</style>
