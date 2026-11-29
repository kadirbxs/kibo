<!--
	Hesap altyapısı ([[lang]] layout'unda bir kez): oturumu başlatır, giriş / onboarding /
	profil düzenleme diyaloglarını bağlar. Backend yoksa hiçbir şey yapmaz.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { getT, type UiLocale } from '#lib/i18n/index.ts';
	import { account, initAccount } from '#lib/stores/user.svelte.ts';
	import SignInDialog from './SignInDialog.svelte';
	import OnboardingDialog from './OnboardingDialog.svelte';
	import EditProfileDialog from './EditProfileDialog.svelte';

	let { lang }: { lang: UiLocale } = $props();
	const t = $derived(getT(lang));

	onMount(() => {
		initAccount();
	});
</script>

{#if account.enabled}
	<SignInDialog {t} {lang} />
	<OnboardingDialog {t} {lang} />
	<EditProfileDialog {t} {lang} />
{/if}
