<!--
	Onboarding: giriş yapılmış ama kullanıcı adı yoksa açılır (user.svelte.ts refreshProfile).
	Kullanıcı adı (zorunlu, set_username RPC) + ülke + isteğe bağlı avatar. "Sonra" bu oturumda erteler.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { fmt, type Dict } from '#lib/i18n/index.ts';
	import { setUsername } from '#lib/supabase/api.ts';
	import {
		account,
		accountUi,
		deferOnboarding,
		patchProfile,
		userId
	} from '#lib/stores/user.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import Modal from '#lib/components/ui/Modal.svelte';
	import UsernameField from './UsernameField.svelte';
	import CountryPicker from './CountryPicker.svelte';
	import AvatarPicker from './AvatarPicker.svelte';
	import { saveProfileExtras } from './save.ts';

	let { t, lang }: { t: Dict; lang: string } = $props();

	let username = $state('');
	let valid = $state(false);
	let serverError = $state<string | null>(null);
	let country = $state<string | null>(null);
	let file = $state<File | null>(null);
	let focus = $state({ x: 0.5, y: 0.5 });
	let removed = $state(false);
	let avatarError = $state<string | null>(null);
	let saving = $state(false);

	// Açılınca alanları profilden doldur.
	$effect(() => {
		if (!accountUi.onboardingOpen) return;
		const p = untrack(() => account.profile);
		country = p?.country ?? null;
		serverError = null;
		avatarError = null;
		file = null;
		removed = false;
	});

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		const uid = userId();
		if (!uid || !valid || saving) return;
		saving = true;
		try {
			const res = await setUsername(username);
			if (!res.ok) {
				serverError = res.error;
				return;
			}
			patchProfile({ username: res.username, username_changed_at: new Date().toISOString() });
			try {
				const r = await saveProfileExtras(uid, account.profile, {
					country,
					avatar: { file, focus, removed }
				});
				if (r.avatarError) toast(t.account.avatar.errUpload);
			} catch {
				toast(t.account.edit.error);
			}
			accountUi.onboardingOpen = false;
			toast(fmt(t.account.welcome, { name: res.username }));
		} catch {
			serverError = 'error';
		} finally {
			saving = false;
		}
	}
</script>

<Modal
	bind:open={accountUi.onboardingOpen}
	title={t.account.onboarding.title}
	lead={t.account.onboarding.lead}
	closeLabel={t.account.later}
	dismissible={!saving}
	width="30rem"
	onclose={() => {
		if (account.profile && !account.profile.username) deferOnboarding();
	}}
>
	<form class="onboarding" onsubmit={submit} id="kibo-onboarding">
		<UsernameField
			{t}
			bind:value={username}
			bind:valid
			bind:serverError
			selfId={userId()}
			autofocus
		/>
		<CountryPicker {t} {lang} bind:value={country} />
		<p class="hint">{t.account.country.hint}</p>
		<AvatarPicker
			{t}
			name={username || null}
			currentPath={account.profile?.avatar_path ?? null}
			bind:file
			bind:focus
			bind:removed
			bind:error={avatarError}
		/>
	</form>
	{#snippet footer()}
		<button type="button" class="keycap" disabled={saving} onclick={deferOnboarding}>
			{t.account.later}
		</button>
		<button
			type="submit"
			form="kibo-onboarding"
			class="keycap mod"
			disabled={!valid || saving}
			aria-busy={saving}
		>
			{saving ? t.account.saving : t.account.onboarding.submit}
		</button>
	{/snippet}
</Modal>

<style>
	.onboarding {
		display: flex;
		flex-direction: column;
		gap: var(--sp-4);
	}

	.hint {
		margin: calc(-1 * var(--sp-3)) 0 0;
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}
</style>
