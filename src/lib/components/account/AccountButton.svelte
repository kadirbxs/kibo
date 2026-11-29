<!--
	Başlıktaki hesap düğmesi. Backend yoksa hiç çizilmez. Girişsiz: "giriş yap" tuşu (modalı açar).
	Girişli: avatar + kullanıcı adı → menü (profilim, hesap ayarları, çıkış). LocaleMenu deseni:
	↑/↓/Home/End gezinir, Esc kapatır ve odağı düğmeye döndürür, dışarı tıklama kapatır.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import { fmt, getT, type UiLocale } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import { account, accountUi, openSignIn, signOut } from '#lib/stores/user.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import Avatar from './Avatar.svelte';

	let { lang }: { lang: UiLocale } = $props();
	const t = $derived(getT(lang));

	let open = $state(false);
	let root = $state<HTMLElement>();
	let button = $state<HTMLButtonElement>();
	const id = 'account-menu';

	const profile = $derived(account.profile);
	const name = $derived(profile?.username ?? profile?.display_name ?? '');

	function items(): HTMLElement[] {
		return Array.from(root?.querySelectorAll<HTMLElement>('ul a, ul button') ?? []);
	}

	async function show(focus: 'first' | 'last' = 'first') {
		open = true;
		await tick();
		const list = items();
		(focus === 'first' ? list[0] : list[list.length - 1])?.focus();
	}

	function hide(returnFocus = false) {
		open = false;
		if (returnFocus) button?.focus();
	}

	function onButtonKey(e: KeyboardEvent) {
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			void show('first');
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			void show('last');
		}
	}

	function onListKey(e: KeyboardEvent) {
		const list = items();
		const i = list.indexOf(document.activeElement as HTMLElement);
		let next = -1;
		if (e.key === 'ArrowDown') next = (i + 1) % list.length;
		else if (e.key === 'ArrowUp') next = (i - 1 + list.length) % list.length;
		else if (e.key === 'Home') next = 0;
		else if (e.key === 'End') next = list.length - 1;
		else if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			hide(true);
			return;
		} else if (e.key === 'Tab') {
			hide();
			return;
		}
		if (next >= 0) {
			e.preventDefault();
			list[next]?.focus();
		}
	}

	function onWindowPointer(e: PointerEvent) {
		if (open && root && !root.contains(e.target as Node)) hide();
	}

	async function doSignOut() {
		hide(true);
		await signOut();
		toast(t.account.signedOut);
	}
</script>

<svelte:window onpointerdown={onWindowPointer} />

{#if account.enabled}
	<div class="account" bind:this={root}>
		{#if account.session}
			<button
				bind:this={button}
				type="button"
				class="keycap quiet sm toggle"
				aria-haspopup="true"
				aria-expanded={open}
				aria-controls={id}
				aria-label={fmt(t.account.menuFor, { name: name || t.account.settings.noUsername })}
				onclick={() => (open ? hide() : void show())}
				onkeydown={onButtonKey}
			>
				<Avatar path={profile?.avatar_path} name={name || '?'} size={22} />
				<span class="name" aria-hidden="true">{name || '…'}</span>
			</button>
			{#if open}
				<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
				<ul {id} aria-label={t.account.menu} onkeydown={onListKey}>
					{#if profile?.username}
						<li>
							<a href={href(`/u/?name=${profile.username}`, lang)} onclick={() => hide()}>
								{t.account.profile}
							</a>
						</li>
					{:else if profile}
						<li>
							<button
								type="button"
								onclick={() => {
									hide();
									accountUi.onboardingOpen = true;
								}}
							>
								{t.account.completeProfile}
							</button>
						</li>
					{/if}
					<li>
						<a href={href('/settings/', lang) + '#group-account'} onclick={() => hide()}>
							{t.account.accountSettings}
						</a>
					</li>
					<li class="sep">
						<button type="button" onclick={doSignOut}>{t.account.signOut}</button>
					</li>
				</ul>
			{/if}
		{:else}
			<button type="button" class="keycap sm signin" disabled={!account.ready} onclick={openSignIn}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />
				</svg>
				<span class="label">{t.account.signIn}</span>
			</button>
		{/if}
	</div>
{/if}

<style>
	.account {
		position: relative;
	}

	.toggle {
		gap: 0.45em;
		padding-inline: 0.4em 0.75em;
		max-width: 12rem;
	}

	.name {
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.signin:disabled {
		opacity: 0.6;
	}

	ul {
		position: absolute;
		inset-block-start: calc(100% + 6px);
		inset-inline-end: 0;
		z-index: var(--z-overlay);
		min-width: 12rem;
		margin: 0;
		padding: 4px;
		list-style: none;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		box-shadow: 0 8px 24px rgb(0 0 0 / 0.25);
	}

	li.sep {
		margin-top: 4px;
		padding-top: 4px;
		border-top: 1px solid var(--line);
	}

	a,
	li button {
		display: flex;
		align-items: center;
		width: 100%;
		min-height: 40px;
		padding: 0 0.75rem;
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--text);
		text-decoration: none;
		text-align: start;
		font-size: var(--fs-sm);
	}

	a:hover,
	a:focus-visible,
	li button:hover,
	li button:focus-visible {
		background: var(--surface-hover);
		outline: none;
	}

	a:focus-visible,
	li button:focus-visible {
		box-shadow: var(--focus-ring);
	}

	@media (max-width: 720px) {
		.name,
		.signin .label {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip: rect(0 0 0 0);
			white-space: nowrap;
		}

		.toggle {
			padding: 0;
			width: var(--kc-h);
		}

		.signin {
			padding: 0;
			width: var(--kc-h);
		}
	}
</style>
