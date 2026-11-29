<!--
	Arayüz dili menüsü (Header). Listeden üretilir (#lib/i18n/locales.ts); yerel adlar gösterilir.
	Açılır liste deseni: düğme aria-expanded, içeride bağlantılar. ↑/↓/Home/End gezinir, Esc kapatır
	ve odağı düğmeye döndürür, dışarı tıklama kapatır. Seçim `kibo:ui-locale` olarak saklanır.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import { fmt, getT, UI_LOCALES, getUiLocale, type UiLocale } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import { rememberUiLocale } from '#lib/i18n/preference.ts';

	let { lang, path }: { lang: UiLocale; path: string } = $props();

	const t = $derived(getT(lang));
	const label = $derived(fmt(t.nav.languageMenu, { lang: getUiLocale(lang).nativeName }));

	let open = $state(false);
	let root = $state<HTMLElement>();
	let button = $state<HTMLButtonElement>();
	const id = 'locale-menu';

	function items(): HTMLAnchorElement[] {
		return Array.from(root?.querySelectorAll<HTMLAnchorElement>('ul a') ?? []);
	}

	async function show(focus: 'current' | 'first' | 'last' = 'current') {
		open = true;
		await tick();
		const list = items();
		const target =
			focus === 'first'
				? list[0]
				: focus === 'last'
					? list[list.length - 1]
					: (list.find((a) => a.getAttribute('aria-current') === 'true') ?? list[0]);
		target?.focus();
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
		const i = list.indexOf(document.activeElement as HTMLAnchorElement);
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

	function choose(code: UiLocale) {
		rememberUiLocale(code);
		hide();
	}
</script>

<svelte:window onpointerdown={onWindowPointer} />

<div class="locale" bind:this={root}>
	<button
		bind:this={button}
		type="button"
		class="keycap quiet sm toggle"
		aria-haspopup="true"
		aria-expanded={open}
		aria-controls={id}
		aria-label={label}
		title={label}
		onclick={() => (open ? hide() : void show())}
		onkeydown={onButtonKey}
	>
		<svg viewBox="0 0 24 24" aria-hidden="true">
			<path
				d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3.5 9h17M3.5 15h17M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9M12 3c-2.5 2.5-3.5 5.5-3.5 9s1 6.5 3.5 9"
			/>
		</svg>
		<span aria-hidden="true">{lang}</span>
	</button>
	{#if open}
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<ul {id} aria-label={t.nav.language} onkeydown={onListKey}>
			{#each UI_LOCALES as l (l.code)}
				<li>
					<a
						href={href(path, l.code)}
						hreflang={l.code}
						lang={l.code}
						aria-current={l.code === lang ? 'true' : undefined}
						data-sveltekit-reset="false"
						onclick={() => choose(l.code)}
					>
						<span class="name">{l.nativeName}</span>
						<span class="code" aria-hidden="true">{l.code}</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.locale {
		position: relative;
	}

	.toggle {
		gap: 0.35em;
	}

	.toggle svg {
		width: 1.1em;
		height: 1.1em;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.6;
		stroke-linecap: round;
	}

	ul {
		position: absolute;
		inset-block-start: calc(100% + 6px);
		inset-inline-end: 0;
		z-index: var(--z-overlay);
		min-width: 11rem;
		max-height: min(70vh, 26rem);
		overflow-y: auto;
		margin: 0;
		padding: 4px;
		list-style: none;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		box-shadow: 0 8px 24px rgb(0 0 0 / 0.25);
	}

	a {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-3, 0.75rem);
		min-height: 40px;
		padding: 0 0.75rem;
		border-radius: var(--radius-sm);
		color: var(--text);
		text-decoration: none;
	}

	a:hover,
	a:focus-visible {
		background: var(--surface-hover);
		outline: none;
	}

	a:focus-visible {
		box-shadow: var(--focus-ring);
	}

	a[aria-current='true'] {
		color: var(--accent);
		font-weight: 600;
	}

	.code {
		color: var(--text-dim);
		font-size: var(--fs-xs);
		font-family: var(--font-mono);
	}
</style>
