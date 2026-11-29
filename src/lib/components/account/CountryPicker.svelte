<!--
	Aramalı ülke seçici (ISO 3166-1 alfa-2). Kapalıyken seçili bayrak + ad düğmesi; açınca arama
	kutusu (combobox) + liste (listbox). Adlar arayüz dilinde (Intl.DisplayNames), bayraklar emoji.
	Klavye: ↑↓ gez, Enter seç, Esc kapat.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import type { Dict } from '#lib/i18n/index.ts';
	import {
		countryFlag,
		countryName,
		countryOptions,
		searchCountries
	} from '#lib/supabase/countries.ts';

	let {
		t,
		lang,
		value = $bindable(null),
		label = undefined,
		allowNone = true,
		noneLabel = undefined,
		onchange
	}: {
		t: Dict;
		lang: string;
		value?: string | null;
		/** Görünür etiket; verilmezse t.account.country.label. */
		label?: string;
		allowNone?: boolean;
		noneLabel?: string;
		onchange?: (code: string | null) => void;
	} = $props();

	const uid = $props.id();
	const c = $derived(t.account.country);
	let open = $state(false);
	let query = $state('');
	let active = $state(0);
	let searchEl = $state<HTMLInputElement>();
	let toggleEl = $state<HTMLButtonElement>();
	let listEl = $state<HTMLUListElement>();

	const all = $derived(countryOptions(lang));
	const NONE = { code: '', name: '', flag: '' };
	const items = $derived.by(() => {
		const found = searchCountries(all, query, lang);
		return allowNone && !query.trim() ? [NONE, ...found] : found;
	});

	async function show() {
		open = true;
		query = '';
		await tick();
		const i = items.findIndex((o) => o.code === (value ?? ''));
		active = Math.max(0, i);
		searchEl?.focus();
		scrollActive();
	}

	function hide(focusToggle = true) {
		open = false;
		if (focusToggle) toggleEl?.focus();
	}

	function pick(code: string) {
		value = code || null;
		onchange?.(value);
		hide();
	}

	function scrollActive() {
		listEl?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
	}

	function onKey(e: KeyboardEvent) {
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			const n = items.length;
			if (!n) return;
			active = (active + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
			scrollActive();
		} else if (e.key === 'Enter') {
			e.preventDefault();
			const o = items[active];
			if (o) pick(o.code);
		} else if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			hide();
		}
	}

	function onFocusOut(e: FocusEvent) {
		const root = e.currentTarget as HTMLElement;
		if (open && !root.contains(e.relatedTarget as Node | null)) open = false;
	}
</script>

<div class="country" onfocusout={onFocusOut}>
	<span class="label" id="{uid}-label">{label ?? c.label}</span>
	<button
		bind:this={toggleEl}
		type="button"
		class="keycap toggle"
		aria-labelledby="{uid}-label {uid}-value"
		aria-expanded={open}
		aria-controls="{uid}-panel"
		onclick={() => (open ? hide() : show())}
	>
		<span id="{uid}-value" class="value">
			{#if value}
				<span class="flag" aria-hidden="true">{countryFlag(value)}</span>
				{countryName(value, lang)}
			{:else}
				<span class="none">{noneLabel ?? c.none}</span>
			{/if}
		</span>
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
	</button>

	{#if open}
		<div class="panel" id="{uid}-panel">
			<div class="search">
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="11" cy="11" r="6" /><path d="M20 20l-4.5-4.5" />
				</svg>
				<input
					bind:this={searchEl}
					bind:value={query}
					type="search"
					role="combobox"
					aria-expanded="true"
					aria-controls="{uid}-list"
					aria-autocomplete="list"
					aria-activedescendant={items[active] ? `${uid}-o-${active}` : undefined}
					aria-label={c.search}
					placeholder={c.search}
					autocomplete="off"
					autocapitalize="off"
					spellcheck="false"
					onkeydown={onKey}
					oninput={() => (active = 0)}
				/>
			</div>
			<ul bind:this={listEl} id="{uid}-list" role="listbox" aria-label={label ?? c.label}>
				{#each items as o, i (o.code)}
					<!-- svelte-ignore a11y_click_events_have_key_events (klavye: combobox ↑↓ Enter) -->
					<li
						id="{uid}-o-{i}"
						data-i={i}
						role="option"
						aria-selected={(value ?? '') === o.code}
						class:active={i === active}
						onmousedown={(e) => e.preventDefault()}
						onclick={() => pick(o.code)}
						onmousemove={() => (active = i)}
					>
						{#if o.code}
							<span class="flag" aria-hidden="true">{o.flag}</span>
							<span class="name">{o.name}</span>
							<span class="code" aria-hidden="true">{o.code}</span>
						{:else}
							<span class="flag" aria-hidden="true">·</span>
							<span class="name none">{noneLabel ?? c.clear}</span>
						{/if}
					</li>
				{:else}
					<li class="empty" role="presentation">{c.noMatch}</li>
				{/each}
			</ul>
		</div>
	{/if}
</div>

<style>
	.country {
		position: relative;
	}

	.label {
		display: block;
		margin-bottom: var(--sp-1);
		font-weight: 600;
		font-size: var(--fs-sm);
	}

	.toggle {
		width: 100%;
		justify-content: space-between;
		font-size: var(--fs-md);
		font-weight: 400;
	}

	.value {
		display: inline-flex;
		align-items: center;
		gap: var(--sp-2);
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.none {
		color: var(--legend-dim);
	}

	.flag {
		font-size: 1.15em;
		line-height: 1;
		width: 1.4em;
		text-align: center;
		flex: none;
	}

	.toggle svg {
		color: var(--legend-dim);
	}

	.panel {
		margin-top: var(--sp-1);
		border-radius: var(--radius-sm);
		background: var(--surface-sunk);
		box-shadow: inset 0 1px 2px color-mix(in srgb, #000 30%, transparent);
		overflow: hidden;
	}

	.search {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		padding-inline: var(--sp-3);
		color: var(--legend-dim);
		border-bottom: 1px solid var(--line);
	}

	.search:focus-within {
		box-shadow: inset 0 -2px 0 var(--accent);
	}

	.search svg {
		width: 1rem;
		height: 1rem;
		flex: none;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
	}

	input {
		flex: 1;
		min-width: 0;
		min-height: 44px;
		border: 0;
		background: none;
		color: var(--text);
		outline: none;
	}

	input::placeholder {
		color: var(--legend-dim);
	}

	ul {
		max-height: 14rem;
		margin: 0;
		padding: var(--sp-1);
		list-style: none;
		overflow-y: auto;
		overscroll-behavior: contain;
	}

	li {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		min-height: 40px;
		padding-inline: var(--sp-2);
		border-radius: var(--radius-sm);
		cursor: pointer;
	}

	li.active {
		background: var(--surface-hover);
	}

	li[aria-selected='true'] {
		box-shadow: inset 3px 0 0 var(--accent);
	}

	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.code {
		color: var(--legend-dim);
		font-family: var(--font-mono);
		font-size: var(--fs-xs);
	}

	.empty {
		cursor: default;
		color: var(--text-dim);
		font-size: var(--fs-sm);
	}
</style>
