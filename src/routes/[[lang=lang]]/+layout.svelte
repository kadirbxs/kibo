<script lang="ts">
	import { page } from '$app/state';
	import { getT, getUiLocale, localeDir, DEFAULT_LOCALE, UI_LOCALES } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import { applyDefaultTypingLanguage } from '#lib/stores/settings.svelte.ts';
	import Header from '#lib/components/layout/Header.svelte';
	import Footer from '#lib/components/layout/Footer.svelte';
	import CommandPalette from '#lib/components/layout/CommandPalette.svelte';
	import LanguagePicker from '#lib/components/language/LanguagePicker.svelte';
	import LocaleBanner from '#lib/components/layout/LocaleBanner.svelte';
	import AccountHost from '#lib/components/account/AccountHost.svelte';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();

	// Sözlük +layout.ts `load` içinde yüklendi; getT eşzamanlı döner.
	const lang = $derived(data.lang);
	const t = $derived(getT(lang));

	/** Dil öneki olmayan mevcut yol: '/[[lang=lang]]/settings' → '/settings/'. */
	const basePath = $derived(
		(page.route.id ?? '/[[lang=lang]]')
			.replace(/^\/\[\[lang=lang\]\]/, '')
			// Dinamik parametreler (ör. /lessons/[id]) gerçek değerleriyle doldurulur.
			.replace(/\[(\w+)\]/g, (_, k: string) => (page.params as Record<string, string>)[k] ?? '') +
			'/'
	);

	// İstemci tarafı gezinmede de <html lang dir> doğru kalsın (prerender'ı hooks.server.ts yazar).
	$effect(() => {
		document.documentElement.lang = lang;
		document.documentElement.dir = localeDir(lang);
	});

	// Kayıtlı ayar yoksa test dili arayüz diline göre seçilir (yalnız ilk ziyaret).
	$effect(() => {
		applyDefaultTypingLanguage(lang);
	});
</script>

<svelte:head>
	{#each UI_LOCALES as l (l.code)}
		<link rel="alternate" hreflang={l.code} href={href(basePath, l.code)} />
	{/each}
	<link rel="alternate" hreflang="x-default" href={href(basePath, DEFAULT_LOCALE)} />
	<meta property="og:site_name" content={t.meta.siteName} />
	<meta property="og:locale" content={getUiLocale(lang).ogLocale} />
	{#each UI_LOCALES as l (l.code)}
		{#if l.code !== lang}
			<meta property="og:locale:alternate" content={l.ogLocale} />
		{/if}
	{/each}
</svelte:head>

<a class="skip" href="#main">{t.meta.skipToContent}</a>

<div class="shell">
	<div>
		<Header {lang} path={basePath} />
		<LocaleBanner {lang} path={basePath} />
	</div>
	<main id="main" tabindex="-1">
		{@render children()}
	</main>
	<Footer {lang} />
</div>

<CommandPalette {lang} path={basePath} />
<LanguagePicker {lang} />
<AccountHost {lang} />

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
		inset-inline-start: var(--gutter);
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
