<script lang="ts">
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Tuşla — yazma hızı testi</title>
	<meta
		name="description"
		content="Tuşla: Türkçe ve İngilizce yazma hızı testi. Reklamsız, hızlı, F ve Q klavye desteğiyle."
	/>
</svelte:head>

{@render children()}
