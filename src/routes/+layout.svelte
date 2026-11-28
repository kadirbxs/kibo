<script lang="ts">
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import { settings } from '#lib/stores/settings.svelte.ts';
	import { applyTheme } from '#lib/themes/index.ts';
	import { applyFont } from '#lib/themes/fonts.ts';
	import { unlockAudio } from '#lib/audio/sounds.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Tema / yazı tipi ayar değişince :root'a uygulanır (ilk boyamayı app.html betiği yapar).
	$effect(() => {
		applyTheme(settings.theme);
	});
	$effect(() => {
		applyFont(settings.font, settings.fontSize);
	});
	$effect(() => {
		document.documentElement.toggleAttribute('data-focus-mode', settings.focusMode);
	});

	// Ses açıksa AudioContext'i ilk etkileşimde hazırla.
	function onFirstGesture() {
		if (settings.sound !== 'off' || settings.errorSound) unlockAudio();
	}
</script>

<svelte:window onpointerdown={onFirstGesture} onkeydown={onFirstGesture} />

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{@render children()}
