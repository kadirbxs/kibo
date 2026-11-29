<script lang="ts">
	import { fmt, getT, langFromParam } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
	const lang = $derived(langFromParam(params.lang));
	const t = $derived(getT(lang));
	const p = $derived(t.privacy);
	const UPDATED = '2026-11-29';
</script>

<svelte:head>
	<title>{p.title} — {t.meta.siteName}</title>
	<meta name="description" content={p.lead} />
</svelte:head>

<article class="prose page">
	<h1>{p.title}</h1>
	<p class="lead">{p.lead}</p>

	<h2>{p.localTitle}</h2>
	<p>{p.local}</p>

	<h2>{p.keylogTitle}</h2>
	<p>{p.keylog}</p>

	<h2 id="accounts">{p.accountsTitle}</h2>
	<p>{p.accounts}</p>

	<h2>{p.accountsControlTitle}</h2>
	<p>
		{p.accountsControl}
		<a href={href('/settings/', lang) + '#group-account'}>{t.settings.groups.account}</a>
	</p>

	<h2>{p.analyticsTitle}</h2>
	<p>{p.analytics}</p>

	<h2>{p.controlTitle}</h2>
	<p>
		{p.control}
		<a href={href('/settings/', lang) + '#group-data'}>{t.ui.nav.settings}</a>
	</p>

	<h2>{p.lawTitle}</h2>
	<p>{p.law}</p>

	<p class="updated">
		<time datetime={UPDATED}>{fmt(p.updated, { date: UPDATED })}</time>
	</p>
</article>

<style>
	.page {
		padding: clamp(1.5rem, 6vh, 3.5rem) 0 3rem;
	}
	.updated {
		margin-top: 2.5rem;
		font-size: 0.85rem;
		color: var(--text-dim);
	}
</style>
