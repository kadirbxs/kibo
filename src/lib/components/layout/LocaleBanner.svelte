<!--
	İlk ziyaret dil önerisi: tarayıcı (ya da eski kayıtlı test dili) başka bir desteklenen arayüz
	dilini tercih ediyorsa küçük, kapatılabilir bir bant. Yönlendirme yapmaz. Metin önerilen dilde
	gösterilir (sözlüğü tembel yüklenir). Kapatma ve açık seçim localStorage'da saklanır.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { fmt, getT, getUiLocale, loadLocale, type UiLocale } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import {
		chosenUiLocale,
		dismissBanner,
		isBannerDismissed,
		rememberUiLocale,
		suggestLocale
	} from '#lib/i18n/preference.ts';
	import { settings } from '#lib/stores/settings.svelte.ts';

	let { lang, path }: { lang: UiLocale; path: string } = $props();

	let target = $state<UiLocale | null>(null);

	onMount(() => {
		const s = suggestLocale({
			current: lang,
			preferred: navigator.languages ?? [navigator.language],
			chosen: chosenUiLocale(),
			dismissed: isBannerDismissed(),
			typingLanguage: settings.language
		});
		if (!s) return;
		void loadLocale(s).then(
			() => (target = s),
			() => {}
		);
	});

	// Kullanıcı başka yoldan dil değiştirirse (menü) ve hedefe ulaştıysa bant kalkar.
	$effect(() => {
		if (target && target === lang) target = null;
	});

	const tt = $derived(target ? getT(target) : null);
	const name = $derived(target ? getUiLocale(target).nativeName : '');

	function accept() {
		if (target) rememberUiLocale(target);
		target = null;
	}

	function dismiss() {
		dismissBanner();
		target = null;
	}
</script>

{#if target && tt}
	<div class="banner" role="region" aria-label={tt.localeBanner.label} lang={target}>
		<p>{fmt(tt.localeBanner.text, { lang: name })}</p>
		<div class="actions">
			<a
				class="keycap sm mod"
				href={href(path, target)}
				hreflang={target}
				data-sveltekit-reset="false"
				onclick={accept}
			>
				{fmt(tt.localeBanner.switch, { lang: name })}
			</a>
			<button type="button" class="keycap quiet sm" onclick={dismiss}>
				{tt.localeBanner.dismiss}
			</button>
		</div>
	</div>
{/if}

<style>
	.banner {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-3, 0.75rem);
		margin-block: var(--sp-2, 0.5rem);
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--plate);
		font-size: var(--fs-sm);
	}

	p {
		margin: 0;
		color: var(--text);
	}

	.actions {
		display: flex;
		gap: 6px;
	}
</style>
