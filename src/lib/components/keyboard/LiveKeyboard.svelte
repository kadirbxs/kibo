<!--
	Canlı ekran klavyesi: pencere keydown/keyup olaylarından basılı tuşları (event.code) izler,
	pencere odağı kaybolunca temizler. Yalnızca görseldir (aria-hidden); bilgi metin olarak
	başka yerde verilmelidir.
-->
<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import type { KeyboardLayout } from '#lib/engine/types.ts';
	import type { UiLocale } from '#lib/i18n/locales.ts';
	import KeyboardView from './KeyboardView.svelte';

	let {
		layout,
		next = null,
		fingers = false,
		marked,
		compact = false,
		lang
	}: {
		layout: KeyboardLayout;
		next?: string | null;
		fingers?: boolean;
		marked?: readonly string[];
		compact?: boolean;
		lang: UiLocale;
	} = $props();

	const pressed = new SvelteSet<string>();

	function down(e: KeyboardEvent) {
		if (e.code && !pressed.has(e.code)) pressed.add(e.code);
	}

	function up(e: KeyboardEvent) {
		if (e.code) pressed.delete(e.code);
		// Bazı sistemler Meta basılıyken diğer tuşların keyup'ını göndermez.
		if (e.key === 'Meta') pressed.clear();
	}

	function clear() {
		if (pressed.size > 0) pressed.clear();
	}
</script>

<svelte:window onkeydown={down} onkeyup={up} onblur={clear} />
<svelte:document onvisibilitychange={clear} />

<KeyboardView {layout} {pressed} {next} {fingers} {marked} {compact} {lang} decorative />
