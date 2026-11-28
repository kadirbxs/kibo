<script lang="ts">
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import { settings } from '#lib/stores/settings.svelte.ts';
	import { applyTheme } from '#lib/themes/index.ts';
	import { applyFont } from '#lib/themes/fonts.ts';
	import { unlockAudio } from '#lib/audio/sounds.ts';
	import Toast from '#lib/components/ui/Toast.svelte';
	import UpdateToast from '#lib/components/layout/UpdateToast.svelte';
	// Varsayılan yazı tiplerinin (latin) dosyaları: ilk boyamada metin kaymasın diye önceden yüklenir.
	import uiFont from '@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2?url';
	import monoFont from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2?url';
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
	<link rel="preload" href={uiFont} as="font" type="font/woff2" crossorigin="anonymous" />
	<link rel="preload" href={monoFont} as="font" type="font/woff2" crossorigin="anonymous" />
</svelte:head>

{@render children()}

<Toast />
<UpdateToast />
