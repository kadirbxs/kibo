<!-- Kullanıcı adı değiştirme (ayarlar → hesap). Sunucu 30 günlük bekleme ve hız sınırını uygular. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { fmt, type Dict } from '#lib/i18n/index.ts';
	import { setUsername } from '#lib/supabase/api.ts';
	import { account, patchProfile, userId } from '#lib/stores/user.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import Modal from '#lib/components/ui/Modal.svelte';
	import UsernameField from './UsernameField.svelte';

	let { t, open = $bindable(false) }: { t: Dict; open?: boolean } = $props();

	let username = $state('');
	let valid = $state(false);
	let serverError = $state<string | null>(null);
	let saving = $state(false);

	$effect(() => {
		if (open) {
			username = untrack(() => account.profile?.username ?? '');
			serverError = null;
		}
	});

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (!valid || saving || !userId()) return;
		saving = true;
		try {
			const res = await setUsername(username);
			if (!res.ok) {
				serverError = res.error;
				return;
			}
			patchProfile({ username: res.username, username_changed_at: new Date().toISOString() });
			open = false;
			toast(fmt(t.account.username.changed, { name: res.username }));
		} catch {
			serverError = 'error';
		} finally {
			saving = false;
		}
	}
</script>

<Modal
	bind:open
	title={t.account.username.changeTitle}
	lead={t.account.settings.usernameDesc}
	closeLabel={t.common.close}
	dismissible={!saving}
	width="26rem"
>
	<form id="kibo-username" onsubmit={submit}>
		<UsernameField
			{t}
			bind:value={username}
			bind:valid
			bind:serverError
			current={account.profile?.username ?? null}
			selfId={userId()}
			autofocus
		/>
	</form>
	{#snippet footer()}
		<button type="button" class="keycap" disabled={saving} onclick={() => (open = false)}>
			{t.account.cancel}
		</button>
		<button
			type="submit"
			form="kibo-username"
			class="keycap mod"
			disabled={!valid || saving}
			aria-busy={saving}
		>
			{saving ? t.account.saving : t.account.save}
		</button>
	{/snippet}
</Modal>
