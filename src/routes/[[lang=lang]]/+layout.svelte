<script lang="ts">
	import { page } from '$app/state';
	import { getT, langFromParam } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import Header from '#lib/components/layout/Header.svelte';
	import Footer from '#lib/components/layout/Footer.svelte';
	import CommandPalette from '#lib/components/layout/CommandPalette.svelte';
	import type { LayoutProps } from './$types';

	let { children, params }: LayoutProps = $props();

	const lang = $derived(langFromParam(params.lang));
	const t = $derived(getT(lang));

	/** Dil öneki olmayan mevcut yol: '/[[lang=lang]]/settings' → '/settings/'. */
	const basePath = $derived(
		(page.route.id ?? '/[[lang=lang]]')
			.replace(/^\/\[\[lang=lang\]\]/, '')
			// Dinamik parametreler (ör. /lessons/[id]) gerçek değerleriyle doldurulur.
			.replace(/\[(\w+)\]/g, (_, k: string) => (page.params as Record<string, string>)[k] ?? '') +
			'/'
	);

	// İstemci tarafı gezinmede de <html lang> doğru kalsın (prerender'ı hooks.server.ts yazar).
	$effect(() => {
		document.documentElement.lang = lang;
	});
</script>

<svelte:head>
	<link rel="alternate" hreflang="tr" href={href(basePath, 'tr')} />
	<link rel="alternate" hreflang="en" href={href(basePath, 'en')} />
	<link rel="alternate" hreflang="x-default" href={href(basePath, 'tr')} />
	<meta property="og:site_name" content={t.meta.siteName} />
	<meta property="og:locale" content={lang === 'tr' ? 'tr_TR' : 'en_US'} />
</svelte:head>

<a class="skip" href="#main">{t.meta.skipToContent}</a>

<div class="shell">
	<Header {lang} path={basePath} />
	<main id="main" tabindex="-1">
		{@render children()}
	</main>
	<Footer {lang} />
</div>

<CommandPalette {lang} path={basePath} />

<style>
	.shell {
		min-height: 100dvh;
		display: grid;
		grid-template-rows: auto 1fr auto;
		width: 100%;
		max-width: calc(var(--content-max) + 2 * var(--gutter));
		margin: 0 auto;
		padding: 0 var(--gutter);
	}

	main {
		display: flex;
		flex-direction: column;
		min-width: 0;
		outline: none;
	}

	.skip {
		position: absolute;
		left: var(--gutter);
		top: -100px;
		z-index: var(--z-skip);
		padding: 0.5rem 1rem;
		border-radius: var(--radius-sm);
		background: var(--accent);
		color: var(--on-accent);
		font-weight: 600;
		text-decoration: none;
	}

	.skip:focus {
		top: 0.75rem;
	}
</style>
