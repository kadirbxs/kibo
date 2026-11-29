<!--
	"Yeni sürüm hazır" bildirimi. Görsel çıktısı yok: service worker izlemesini başlatır ve
	güncelleme hazır olunca ortak bildirim kutusuna (Toast.svelte) kalıcı bir toast ekler.
	Kök layout'ta bir kez yer alır.
-->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { getT } from '#lib/i18n/index.ts';
	import { pageLocale } from '#lib/i18n/links.ts';
	import { applyUpdate, initPwa, pwa } from '#lib/pwa/update.svelte.ts';
	import { dismissToast, toast } from '#lib/stores/toast.svelte.ts';

	const lang = $derived(pageLocale(page.params, page.url.pathname));
	const t = $derived(getT(lang));

	let id: number | null = null;

	onMount(initPwa);

	$effect(() => {
		const ready = pwa.updateReady;
		untrack(() => {
			if (ready && id === null) {
				id = toast(t.pwa.updateReady, {
					action: { label: t.pwa.reload, run: applyUpdate },
					timeout: 0
				});
			} else if (!ready && id !== null) {
				dismissToast(id);
				id = null;
			}
		});
	});
</script>
