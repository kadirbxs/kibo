<!--
	Giriş modalı: Google / Discord / GitHub (OAuth PKCE). Düğmeye basınca sağlayıcıya yönlenilir;
	sağlayıcı hatası (ör. henüz yapılandırılmamış) toast olarak görünür. E-posta girişi gizli.
-->
<script lang="ts">
	import { fmt, DEFAULT_LOCALE, type Dict, type UiLocale } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import { OAUTH_PROVIDERS, signInWithProvider, type OAuthProvider } from '#lib/supabase/auth.ts';
	import { accountUi } from '#lib/stores/user.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import Modal from '#lib/components/ui/Modal.svelte';

	let { t, lang }: { t: Dict; lang: UiLocale } = $props();

	const NAMES: Record<OAuthProvider, string> = {
		google: 'Google',
		discord: 'Discord',
		github: 'GitHub'
	};
	let busy = $state<OAuthProvider | null>(null);

	async function go(p: OAuthProvider) {
		if (busy) return;
		busy = p;
		try {
			await signInWithProvider(p, {
				base: href('/', DEFAULT_LOCALE).replace(/\/$/, ''),
				localePrefix: lang === DEFAULT_LOCALE ? null : lang
			});
			// Başarılıysa tarayıcı sağlayıcıya gider; düğme "yönlendiriliyor" kalır.
		} catch (err) {
			busy = null;
			toast(
				fmt(t.account.signInFailed, { error: err instanceof Error ? err.message : String(err) })
			);
		}
	}
</script>

<Modal
	bind:open={accountUi.signInOpen}
	title={t.account.signInTitle}
	lead={t.account.signInLead}
	closeLabel={t.common.close}
	width="25rem"
	onclose={() => (busy = null)}
>
	<ul class="providers">
		{#each OAUTH_PROVIDERS as p, i (p)}
			<li>
				<button
					type="button"
					data-autofocus={i === 0 ? '' : undefined}
					class="keycap provider"
					data-provider={p}
					disabled={busy !== null && busy !== p}
					aria-busy={busy === p}
					onclick={() => go(p)}
				>
					<span class="dot" aria-hidden="true"></span>
					{busy === p ? t.account.redirecting : fmt(t.account.continueWith, { provider: NAMES[p] })}
				</button>
			</li>
		{/each}
	</ul>
	<p class="note">
		{t.account.privacyNote}
		<a href={href('/privacy/', lang) + '#accounts'} onclick={() => (accountUi.signInOpen = false)}>
			{t.account.privacyLink}
		</a>
	</p>
</Modal>

<style>
	.providers {
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.provider {
		width: 100%;
		--kc-h: 2.75rem;
		justify-content: flex-start;
		gap: var(--sp-3);
		padding-inline: var(--sp-4);
		font-size: var(--fs-md);
	}

	/* Marka logosu yerine marka renginde kilit LED'i (tuş atölyesi dili). */
	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--brand);
		box-shadow: 0 0 6px color-mix(in srgb, var(--brand) 60%, transparent);
	}

	[data-provider='google'] {
		--brand: #4285f4;
	}

	[data-provider='discord'] {
		--brand: #5865f2;
	}

	[data-provider='github'] {
		--brand: var(--text);
	}

	.note {
		margin: var(--sp-4) 0 0;
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}
</style>
