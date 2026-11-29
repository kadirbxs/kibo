<!--
	Kullanıcı adı alanı: anlık biçim denetimi (username.ts aynası) + gecikmeli "boşta mı" sorgusu.
	`valid` (bindable) yalnız biçim doğru ve ad boştaysa (ya da kendi adınsa) true olur.
	`serverError`: set_username'in döndürdüğü hata (taken/cooldown/…), kullanıcı yazınca temizlenir.
-->
<script lang="ts">
	import type { Dict } from '#lib/i18n/index.ts';
	import { usernameAvailable } from '#lib/supabase/api.ts';
	import { usernameFieldState } from './helpers.ts';

	let {
		t,
		value = $bindable(''),
		valid = $bindable(false),
		current = null,
		selfId = null,
		serverError = $bindable(null),
		autofocus = false
	}: {
		t: Dict;
		value?: string;
		valid?: boolean;
		current?: string | null;
		selfId?: string | null;
		serverError?: string | null;
		autofocus?: boolean;
	} = $props();

	const uid = $props.id();
	const u = $derived(t.account.username);
	const local = $derived(usernameFieldState(value));
	/** 'idle' | 'checking' | 'free' | 'taken' | 'error' — son sorgulanan ad için. */
	let avail = $state<{ name: string; status: 'checking' | 'free' | 'taken' | 'error' } | null>(
		null
	);

	$effect(() => {
		const { name, state } = local;
		if (state !== 'ok' || (current && name === current)) {
			avail = null;
			return;
		}
		avail = { name, status: 'checking' };
		const id = setTimeout(async () => {
			try {
				const free = await usernameAvailable(name, selfId);
				if (avail?.name === name) avail = { name, status: free ? 'free' : 'taken' };
			} catch {
				if (avail?.name === name) avail = { name, status: 'error' };
			}
		}, 350);
		return () => clearTimeout(id);
	});

	$effect(() => {
		const isCurrent = !!current && local.name === current;
		// Ağ hatasında da göndermeye izin ver: asıl denetim set_username'de.
		valid =
			local.state === 'ok' &&
			!isCurrent &&
			!serverError &&
			(avail?.status === 'free' || avail?.status === 'error');
	});

	const message = $derived.by((): { text: string; tone: 'dim' | 'ok' | 'bad' } => {
		if (serverError) {
			const key = (
				{
					taken: 'taken',
					cooldown: 'cooldown',
					rate_limited: 'rateLimited',
					not_authenticated: 'notAuthenticated',
					reserved: 'reserved',
					profane: 'profane',
					format: 'chars'
				} as const
			)[serverError as 'taken'];
			return { text: key ? u[key] : u.error, tone: 'bad' };
		}
		const s = local.state;
		if (s === 'empty') return { text: u.hint, tone: 'dim' };
		if (s !== 'ok') return { text: u[s], tone: 'bad' };
		if (current && local.name === current) return { text: u.current, tone: 'dim' };
		if (!avail || avail.status === 'checking') return { text: u.checking, tone: 'dim' };
		if (avail.status === 'taken') return { text: u.taken, tone: 'bad' };
		if (avail.status === 'free') return { text: u.available, tone: 'ok' };
		return { text: u.hint, tone: 'dim' };
	});
</script>

<div class="field-wrap">
	<label for="{uid}-in">{u.label}</label>
	<div class="input" class:bad={message.tone === 'bad'} class:ok={message.tone === 'ok'}>
		<span class="at" aria-hidden="true">@</span>
		<input
			id="{uid}-in"
			data-autofocus={autofocus ? '' : undefined}
			type="text"
			bind:value
			oninput={() => (serverError = null)}
			maxlength="24"
			autocomplete="username"
			autocapitalize="off"
			autocorrect="off"
			spellcheck="false"
			inputmode="text"
			aria-invalid={message.tone === 'bad'}
			aria-describedby="{uid}-msg"
		/>
	</div>
	<p id="{uid}-msg" class="msg {message.tone}" aria-live="polite">
		{#if message.tone === 'ok'}<span aria-hidden="true">✓ </span>{/if}{message.text}
	</p>
</div>

<style>
	label {
		display: block;
		margin-bottom: var(--sp-1);
		font-weight: 600;
		font-size: var(--fs-sm);
	}

	.input {
		display: flex;
		align-items: center;
		border-radius: var(--radius-sm);
		background: var(--plate);
		box-shadow: inset 0 1px 2px color-mix(in srgb, #000 30%, transparent);
		padding-inline-start: var(--sp-3);
	}

	.input:focus-within {
		box-shadow:
			inset 0 1px 2px color-mix(in srgb, #000 30%, transparent),
			inset 0 -2px 0 var(--accent);
	}

	.input.bad:focus-within,
	.input.bad {
		box-shadow:
			inset 0 1px 2px color-mix(in srgb, #000 30%, transparent),
			inset 0 -2px 0 var(--error);
	}

	.at {
		color: var(--legend-dim);
		font-family: var(--font-mono);
	}

	input {
		flex: 1;
		min-width: 0;
		min-height: 44px;
		padding-inline: var(--sp-1) var(--sp-3);
		padding-block: 0;
		border: 0;
		background: none;
		color: var(--text);
		font-family: var(--font-mono);
		font-size: var(--fs-md);
		outline: none;
	}

	.msg {
		margin: var(--sp-1) 0 0;
		min-height: 1.4em;
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}

	.msg.bad {
		color: var(--error);
	}

	.msg.ok {
		color: var(--accent);
	}
</style>
