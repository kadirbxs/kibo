<!--
	OAuth dönüşü (PKCE): prerender edilmiş kabuk; `?code=` yalnız tarayıcıda okunur, oturuma
	çevrilir ve girişten önceki sayfaya (sessionStorage, base altı göreli yol) dönülür.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { DEFAULT_LOCALE, getT, langFromParam } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import { completeSignIn } from '#lib/supabase/auth.ts';
	import { isBackendEnabled } from '#lib/supabase/client.ts';
	import { openSignIn } from '#lib/stores/user.svelte.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
	const lang = $derived(langFromParam(params.lang));
	const t = $derived(getT(lang));

	let error = $state<string | null>(null);

	onMount(() => {
		const base = href('/', DEFAULT_LOCALE).replace(/\/$/, '');
		if (!isBackendEnabled()) {
			error = 'backend_disabled';
			return;
		}
		const url = new URL(location.href);
		// Başarıda geçmişteki callback girdisi (kodlu adres) dönüş sayfasıyla değiştirilir.
		completeSignIn(url, base)
			.then(({ returnTo }) => goto(returnTo, { replaceState: true }))
			.catch((err: unknown) => {
				console.warn('[auth] callback', err);
				error = err instanceof Error ? err.message : String(err);
			});
	});
</script>

<svelte:head>
	<title>{t.account.callbackTitle} — {t.meta.siteName}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<section class="callback" aria-live="polite">
	{#if error}
		<h1>{t.account.callbackFailed}</h1>
		<p class="err">{error}</p>
		<div class="actions">
			<a class="keycap" href={href('/', lang)}>{t.common.backHome}</a>
			<button type="button" class="keycap mod" onclick={openSignIn}>
				{t.account.callbackRetry}
			</button>
		</div>
	{:else}
		<div class="keys" aria-hidden="true">
			<span class="keycap">k</span><span class="keycap">i</span><span class="keycap">b</span><span
				class="keycap"
			>
				o
			</span>
		</div>
		<h1>{t.account.callbackTitle}</h1>
	{/if}
</section>

<style>
	.callback {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--sp-4);
		min-height: 50vh;
		text-align: center;
	}

	h1 {
		margin: 0;
		font-size: var(--fs-lg);
	}

	.err {
		margin: 0;
		max-width: 50ch;
		color: var(--text-dim);
		font-size: var(--fs-sm);
		overflow-wrap: anywhere;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--sp-2);
	}

	.keys {
		display: flex;
		gap: 6px;
	}

	.keys .keycap {
		pointer-events: none;
		animation: press 1.2s var(--ease-key) infinite;
	}

	.keys .keycap:nth-child(2) {
		animation-delay: 0.15s;
	}

	.keys .keycap:nth-child(3) {
		animation-delay: 0.3s;
	}

	.keys .keycap:nth-child(4) {
		animation-delay: 0.45s;
	}

	@keyframes press {
		0%,
		60%,
		100% {
			transform: none;
		}
		30% {
			transform: translateY(calc(var(--key-depth) - 1px));
			box-shadow: 0 1px 0 var(--kc-edge);
		}
	}
</style>
