<script lang="ts">
	import { page } from '$app/state';
	import { getT } from '#lib/i18n/index.ts';
	import { pageLocale } from '#lib/i18n/links.ts';
	import { href } from '#lib/i18n/links.ts';
	import Logo from '#lib/components/layout/Logo.svelte';

	const lang = $derived(pageLocale(page.params, page.url.pathname));
	const t = $derived(getT(lang));
	const notFound = $derived(page.status === 404);
	/** Durum kodunu tuş kapaklarıyla yaz: 4 0 4 */
	const digits = $derived(String(page.status).split(''));
</script>

<svelte:head>
	<title>{page.status} — {t.meta.siteName}</title>
</svelte:head>

<main class="err">
	<a class="brand" href={href('/', lang)} aria-label={t.nav.home}><Logo size={40} /></a>
	<p class="code" aria-label={String(page.status)}>
		{#each digits as d, i (i)}
			<span class="keycap" aria-hidden="true">{d}</span>
		{/each}
	</p>
	<h1>{notFound ? t.common.notFound : t.common.error}</h1>
	<p class="hint">{notFound ? t.ui.notFoundHint : t.ui.errorHint}</p>
	<a class="keycap mod" href={href('/', lang)}>{t.common.backHome}</a>
</main>

<style>
	.err {
		min-height: 100dvh;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: var(--sp-4);
		padding: var(--gutter);
		text-align: center;
	}

	.brand {
		border-radius: var(--radius-key);
		margin-bottom: var(--sp-4);
	}

	.code {
		display: flex;
		gap: 8px;
		margin: 0;
	}

	.code .keycap {
		--kc-h: 4.5rem;
		width: 4rem;
		font-size: var(--fs-2xl);
		font-weight: 600;
		cursor: default;
	}

	.code .keycap:nth-child(2) {
		--kc-face: var(--surface-sunk);
		transform: translateY(2px);
		box-shadow: 0 1px 0 var(--kc-edge);
	}

	h1 {
		margin: var(--sp-2) 0 0;
		font-size: var(--fs-xl);
	}

	.hint {
		margin: 0 0 var(--sp-2);
		max-width: 40ch;
		color: var(--text-dim);
	}
</style>
