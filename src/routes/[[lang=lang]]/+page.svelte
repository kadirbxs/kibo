<script lang="ts">
	import TypingTest from '#lib/components/test/TypingTest.svelte';
	import { getT, langFromParam } from '#lib/i18n/index.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
	const t = $derived(getT(langFromParam(params.lang)));
</script>

<svelte:head>
	<title>{t.meta.title}</title>
	<meta name="description" content={t.meta.description} />
	<meta property="og:title" content={t.meta.title} />
	<meta property="og:description" content={t.meta.description} />
</svelte:head>

<h1 class="visually-hidden">{t.meta.title}</h1>

<section class="test">
	<TypingTest />
</section>

<style>
	.test {
		flex: 1;
		display: flex;
		flex-direction: column;
		justify-content: center;
		min-height: 0;
		padding: clamp(1rem, 6vh, 4rem) 0;
	}
</style>
