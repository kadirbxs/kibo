<script lang="ts">
	import { page } from '$app/state';
	import { getT, localeFromPath } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';

	const lang = $derived(page.params.lang === 'en' ? 'en' : localeFromPath(page.url.pathname));
	const t = $derived(getT(lang));
</script>

<svelte:head>
	<title>{page.status} — {t.meta.siteName}</title>
</svelte:head>

<main class="err">
	<p class="code">{page.status}</p>
	<p>{page.status === 404 ? t.common.notFound : t.common.error}</p>
	<a class="btn" href={href('/', lang)}>{t.common.backHome}</a>
</main>

<style>
	.err {
		min-height: 100dvh;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 0.5rem;
		padding: var(--gutter);
		text-align: center;
	}
	.code {
		margin: 0;
		font-family: var(--font-mono);
		font-size: clamp(3rem, 14vw, 6rem);
		font-weight: 700;
		color: var(--accent);
		line-height: 1;
	}
</style>
