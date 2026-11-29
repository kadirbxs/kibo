<!--
	Ayarlar → Hesap bölümü: giriş bilgisi, profil/kullanıcı adı düzenleme, verilerimi dışa aktar
	(export-data → JSON indirme), hesabı sil (kullanıcı adını yazarak onay → delete-account → çıkış).
	Satır düzeni ayarlar sayfasının `.row` / `.text` / `.control` sınıflarını taklit eder.
-->
<script lang="ts">
	import { fmt, type Dict, type UiLocale } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import { deleteAccount, exportData } from '#lib/supabase/api.ts';
	import { countryFlag, countryName } from '#lib/supabase/countries.ts';
	import { account, accountUi, openSignIn, signOut } from '#lib/stores/user.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import Modal from '#lib/components/ui/Modal.svelte';
	import Avatar from './Avatar.svelte';
	import UsernameDialog from './UsernameDialog.svelte';
	import { deleteConfirmMatches, exportFileName } from './helpers.ts';

	let { t, lang }: { t: Dict; lang: UiLocale } = $props();

	const S = $derived(t.account.settings);
	const uid = $props.id();
	const profile = $derived(account.profile);
	const provider = $derived.by(() => {
		const p = account.session?.user.app_metadata?.provider as string | undefined;
		return p
			? (({ google: 'Google', discord: 'Discord', github: 'GitHub' } as Record<string, string>)[
					p
				] ?? p)
			: null;
	});

	let usernameOpen = $state(false);
	let exporting = $state(false);
	let deleteOpen = $state(false);
	let deleteInput = $state('');
	let deleting = $state(false);

	const expected = $derived(profile?.username || 'DELETE');
	const canDelete = $derived(deleteConfirmMatches(deleteInput, profile?.username));

	async function doExport() {
		if (exporting) return;
		exporting = true;
		try {
			const data = await exportData();
			const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
			const url = URL.createObjectURL(blob);
			const a = Object.assign(document.createElement('a'), {
				href: url,
				download: exportFileName(profile?.username)
			});
			document.body.append(a);
			a.click();
			a.remove();
			setTimeout(() => URL.revokeObjectURL(url), 10_000);
			toast(S.exported);
		} catch (err) {
			console.warn('[account] export', err);
			toast(S.exportFailed);
		} finally {
			exporting = false;
		}
	}

	async function doDelete(e: SubmitEvent) {
		e.preventDefault();
		if (!canDelete || deleting) return;
		deleting = true;
		try {
			await deleteAccount(deleteInput.trim());
			deleteOpen = false;
			await signOut();
			toast(S.deleted);
		} catch (err) {
			console.warn('[account] delete', err);
			toast(S.deleteFailed);
		} finally {
			deleting = false;
		}
	}
</script>

{#if !account.enabled}
	<p class="desc">{S.disabled}</p>
{:else if !account.session}
	<div class="row">
		<div class="text">
			<p class="desc">{S.signedOutLead}</p>
		</div>
		<div class="control">
			<button type="button" class="keycap mod sm" disabled={!account.ready} onclick={openSignIn}>
				{t.account.signIn}
			</button>
		</div>
	</div>
{:else}
	<div class="row">
		<div class="text who">
			<Avatar path={profile?.avatar_path} name={profile?.username ?? '?'} size={48} />
			<div>
				<h3>{S.signedInAs}</h3>
				<p class="name">
					{#if profile?.username}@{profile.username}{:else}{S.noUsername}{/if}
					{#if profile?.country}
						<span title={countryName(profile.country, lang)}>{countryFlag(profile.country)}</span>
					{/if}
				</p>
				{#if provider || account.session.user.email}
					<p class="desc">
						{account.session.user.email ?? ''}{provider ? ` · ${provider}` : ''}
					</p>
				{/if}
			</div>
		</div>
		<div class="control">
			{#if profile?.username}
				<a class="keycap sm" href={href(`/u/?name=${profile.username}`, lang)}>{S.viewProfile}</a>
			{/if}
			<button type="button" class="keycap sm" onclick={() => (accountUi.editOpen = true)}>
				{t.account.edit.open}
			</button>
			<button
				type="button"
				class="keycap sm"
				onclick={() => signOut().then(() => toast(t.account.signedOut))}
			>
				{t.account.signOut}
			</button>
		</div>
	</div>

	<div class="row">
		<div class="text">
			<h3>{t.account.username.label}</h3>
			<p>{S.usernameDesc}</p>
		</div>
		<div class="control">
			{#if profile?.username}
				<button type="button" class="keycap sm" onclick={() => (usernameOpen = true)}>
					{S.change}
				</button>
			{:else}
				<button
					type="button"
					class="keycap mod sm"
					onclick={() => (accountUi.onboardingOpen = true)}
				>
					{t.account.completeProfile}
				</button>
			{/if}
		</div>
	</div>

	<div class="row">
		<div class="text">
			<h3>{S.exportTitle}</h3>
			<p>{S.exportDesc}</p>
		</div>
		<div class="control">
			<button
				type="button"
				class="keycap sm"
				disabled={exporting}
				aria-busy={exporting}
				onclick={doExport}
			>
				{exporting ? S.exporting : S.export}
			</button>
		</div>
	</div>

	<div class="row">
		<div class="text">
			<h3>{S.deleteTitle}</h3>
			<p>{S.deleteDesc}</p>
		</div>
		<div class="control">
			<button
				type="button"
				class="keycap sm danger"
				onclick={() => {
					deleteInput = '';
					deleteOpen = true;
				}}
			>
				{S.delete}
			</button>
		</div>
	</div>

	<UsernameDialog {t} bind:open={usernameOpen} />

	<Modal
		bind:open={deleteOpen}
		title={S.deleteDialogTitle}
		closeLabel={t.common.close}
		dismissible={!deleting}
		width="26rem"
	>
		<form id="kibo-delete" onsubmit={doDelete}>
			<label for="{uid}-confirm">{fmt(S.deleteDialogText, { name: expected })}</label>
			<input
				id="{uid}-confirm"
				class="confirm-input"
				type="text"
				bind:value={deleteInput}
				autocomplete="off"
				autocapitalize="off"
				spellcheck="false"
				placeholder={expected}
			/>
		</form>
		{#snippet footer()}
			<button type="button" class="keycap" disabled={deleting} onclick={() => (deleteOpen = false)}>
				{t.account.cancel}
			</button>
			<button
				type="submit"
				form="kibo-delete"
				class="keycap danger"
				disabled={!canDelete || deleting}
				aria-busy={deleting}
			>
				{deleting ? S.deleting : S.deleteConfirm}
			</button>
		{/snippet}
	</Modal>
{/if}

<style>
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
		gap: var(--sp-3) var(--sp-8);
		align-items: center;
		padding: var(--sp-4) 0;
		border-bottom: 1px solid var(--line);
	}

	h3 {
		margin: 0;
		font-size: var(--fs-md);
	}

	.text p,
	.desc {
		margin: var(--sp-1) 0 0;
		font-size: var(--fs-sm);
		color: var(--text-dim);
		max-width: 60ch;
	}

	.who {
		display: flex;
		align-items: center;
		gap: var(--sp-3);
		min-width: 0;
	}

	.who > div {
		min-width: 0;
	}

	.text .name {
		margin: 0;
		color: var(--text);
		font-family: var(--font-mono);
		font-size: var(--fs-md);
		overflow-wrap: anywhere;
	}

	.control {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sp-2);
		min-width: 0;
	}

	label {
		display: block;
		margin-bottom: var(--sp-2);
		font-size: var(--fs-sm);
	}

	.confirm-input {
		width: 100%;
		min-height: 44px;
		padding-inline: var(--sp-3);
		border: 0;
		border-radius: var(--radius-sm);
		background: var(--plate);
		box-shadow: inset 0 1px 2px color-mix(in srgb, #000 30%, transparent);
		color: var(--text);
		font-family: var(--font-mono);
		outline: none;
	}

	.confirm-input:focus {
		box-shadow:
			inset 0 1px 2px color-mix(in srgb, #000 30%, transparent),
			inset 0 -2px 0 var(--error);
	}

	@media (max-width: 640px) {
		.row {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
