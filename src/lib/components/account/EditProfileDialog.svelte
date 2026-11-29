<!--
	Profil düzenleme: görünen ad, ülke, avatar (kullanıcı adı ayarlardaki ayrı diyalogda).
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import type { Dict } from '#lib/i18n/index.ts';
	import { account, accountUi, userId } from '#lib/stores/user.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import Modal from '#lib/components/ui/Modal.svelte';
	import CountryPicker from './CountryPicker.svelte';
	import AvatarPicker from './AvatarPicker.svelte';
	import { cleanDisplayName, displayNameProblem } from './helpers.ts';
	import { saveProfileExtras } from './save.ts';

	let { t, lang }: { t: Dict; lang: string } = $props();

	const uid = $props.id();
	let displayName = $state('');
	let country = $state<string | null>(null);
	let file = $state<File | null>(null);
	let focus = $state({ x: 0.5, y: 0.5 });
	let removed = $state(false);
	let avatarError = $state<string | null>(null);
	let saving = $state(false);
	let error = $state<string | null>(null);

	$effect(() => {
		if (!accountUi.editOpen) return;
		const p = untrack(() => account.profile);
		displayName = p?.display_name ?? '';
		country = p?.country ?? null;
		file = null;
		removed = false;
		avatarError = null;
		error = null;
	});

	const dnProblem = $derived(displayNameProblem(displayName));

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		const id = userId();
		if (!id || saving || dnProblem) return;
		saving = true;
		error = null;
		try {
			const r = await saveProfileExtras(id, account.profile, {
				displayName: cleanDisplayName(displayName),
				country,
				avatar: { file, focus, removed }
			});
			if (r.avatarError) {
				avatarError = t.account.avatar.errUpload;
				return;
			}
			accountUi.editOpen = false;
			toast(t.account.edit.saved);
		} catch (err) {
			const msg = err instanceof Error ? err.message : '';
			error = /profane/.test(msg) ? t.account.displayName.profane : t.account.edit.error;
		} finally {
			saving = false;
		}
	}
</script>

<Modal
	bind:open={accountUi.editOpen}
	title={t.account.edit.title}
	closeLabel={t.common.close}
	dismissible={!saving}
	width="30rem"
>
	<form class="edit" id="kibo-edit-profile" onsubmit={submit}>
		<div>
			<label for="{uid}-dn">{t.account.displayName.label}</label>
			<input
				id="{uid}-dn"
				class="text"
				type="text"
				bind:value={displayName}
				maxlength="40"
				autocomplete="nickname"
				aria-invalid={!!dnProblem}
				aria-describedby="{uid}-dn-hint"
			/>
			<p id="{uid}-dn-hint" class="hint" class:bad={!!dnProblem}>
				{dnProblem ? t.account.displayName[dnProblem] : t.account.displayName.hint}
			</p>
		</div>
		<CountryPicker {t} {lang} bind:value={country} />
		<AvatarPicker
			{t}
			name={account.profile?.username ?? null}
			currentPath={account.profile?.avatar_path ?? null}
			bind:file
			bind:focus
			bind:removed
			bind:error={avatarError}
		/>
		{#if error}<p class="hint bad" role="alert">{error}</p>{/if}
	</form>
	{#snippet footer()}
		<button
			type="button"
			class="keycap"
			disabled={saving}
			onclick={() => (accountUi.editOpen = false)}
		>
			{t.account.cancel}
		</button>
		<button
			type="submit"
			form="kibo-edit-profile"
			class="keycap mod"
			disabled={saving || !!dnProblem}
			aria-busy={saving}
		>
			{saving ? t.account.saving : t.account.save}
		</button>
	{/snippet}
</Modal>

<style>
	.edit {
		display: flex;
		flex-direction: column;
		gap: var(--sp-4);
	}

	label {
		display: block;
		margin-bottom: var(--sp-1);
		font-weight: 600;
		font-size: var(--fs-sm);
	}

	.text {
		width: 100%;
		min-height: 44px;
		padding-inline: var(--sp-3);
		border: 0;
		border-radius: var(--radius-sm);
		background: var(--plate);
		box-shadow: inset 0 1px 2px color-mix(in srgb, #000 30%, transparent);
		color: var(--text);
		outline: none;
	}

	.text:focus {
		box-shadow:
			inset 0 1px 2px color-mix(in srgb, #000 30%, transparent),
			inset 0 -2px 0 var(--accent);
	}

	.hint {
		margin: var(--sp-1) 0 0;
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}

	.hint.bad {
		color: var(--error);
	}
</style>
