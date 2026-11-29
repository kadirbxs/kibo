<script lang="ts">
	import { getT, langFromParam } from '#lib/i18n/index.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
	const t = $derived(getT(langFromParam(params.lang)));
	const a = $derived(t.about);
</script>

<svelte:head>
	<title>{a.title} — {t.meta.siteName}</title>
	<meta name="description" content={a.lead} />
</svelte:head>

<article class="prose page">
	<h1>{a.title}</h1>
	<p class="lead">{a.lead}</p>

	<h2>{a.purposeTitle}</h2>
	<p>{a.purpose}</p>

	<h2>{a.measureTitle}</h2>
	<p>{a.measure}</p>

	<h2>{a.openSourceTitle}</h2>
	<p>
		{a.openSource}
		<a href="https://github.com/kadirbxs/kibo/issues" rel="noopener">GitHub Issues</a>
	</p>

	<h2>{a.creditsTitle}</h2>
	<ul>
		{#each a.credits as credit (credit)}
			<li>{credit}</li>
		{/each}
	</ul>

	<h2>{a.contactTitle}</h2>
	<p>{a.contact}</p>
</article>

<style>
	.page {
		padding: clamp(1.5rem, 6vh, 3.5rem) 0 3rem;
	}
	ul {
		padding-inline-start: 1.2rem;
	}
	li + li {
		margin-top: 0.35rem;
	}
</style>
