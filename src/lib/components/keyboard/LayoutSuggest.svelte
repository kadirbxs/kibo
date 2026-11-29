<!--
	Düzen algılama önerisi: yazarken algılanan düzen, ayardaki (otomatikte test diline göre
	varsayılan) düzenden farklıysa oturum başına bir kez toast gösterir. Görsel çıktısı yoktur.
-->
<script lang="ts" module>
	/** Oturum (sayfa yüklemesi) başına bir kez. */
	let shown = false;
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import type { UiLocale } from '#lib/i18n/locales.ts';
	import { fmt, getT } from '#lib/i18n/index.ts';
	import { layoutDetect } from '#lib/stores/layout-detect.svelte.ts';
	import { settings } from '#lib/stores/settings.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import { assumedLayout } from './geometry.ts';
	import { hasKeyboardLayouts } from '#lib/data/languages.ts';

	/** ready: yalnızca yazma bitince (sonuç ekranında) göster — yazarken araya girmesin. */
	let { lang, ready = true }: { lang: UiLocale; ready?: boolean } = $props();

	$effect(() => {
		const detected = layoutDetect.detected;
		if (!detected || shown || !ready || !hasKeyboardLayouts(settings.language)) return;
		const assumed = assumedLayout(settings.layout, settings.language);
		if (detected === assumed) return;
		shown = true;
		untrack(() => {
			const t = getT(lang);
			toast(fmt(t.keyboard.layoutDetected, { layout: t.keyboard.layouts[detected] }), {
				action: {
					label: t.keyboard.layoutSwitch,
					run: () => {
						settings.layout = detected;
					}
				}
			});
		});
	});
</script>
