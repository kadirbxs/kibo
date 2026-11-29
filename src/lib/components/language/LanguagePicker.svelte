<script lang="ts">
	// Test dili seçici: aranabilir modal. Kök layout'ta bir kez bağlanır; `ui.langPickerOpen` ile
	// açılır (mod çubuğu, komut paleti, ayarlar). Native <dialog> + showModal(): arka plan inert,
	// odak diyalog içinde kalır, Esc kapatır. Klavye: ↑↓ dil, ←→ boyut, Enter seç, Esc kapat.
	import { tick } from 'svelte';
	import type { Wordlist } from '#lib/engine/types.ts';
	import {
		TYPING_LANGUAGES,
		getTypingLanguage,
		typingLanguageLabel,
		type TypingLanguageInfo
	} from '#lib/data/languages.ts';
	import {
		loadRecent,
		pickSize,
		pushRecent,
		saveRecent,
		searchLanguages,
		type LangChoice
	} from '#lib/data/language-picker.ts';
	import { fmt, getT } from '#lib/i18n/index.ts';
	import type { UiLocale } from '#lib/i18n/locales.ts';
	import { emit } from '#lib/stores/events.ts';
	import { settings } from '#lib/stores/settings.svelte.ts';
	import { closeLanguagePicker, ui } from '#lib/stores/ui.svelte.ts';

	let { lang }: { lang: UiLocale } = $props();
	const t = $derived(getT(lang));

	interface Item {
		key: string;
		section: 'recent' | 'all';
		lang: TypingLanguageInfo;
	}

	let dialog = $state<HTMLDialogElement>();
	let inputEl = $state<HTMLInputElement>();
	let listEl = $state<HTMLUListElement>();
	let query = $state('');
	let active = $state(0);
	let recent = $state<LangChoice[]>([]);
	/** Satır başına seçili boyut (←→ ile değişir). */
	let sizeFor = $state<Record<string, Wordlist>>({});
	/** Seçim yapıldı mı (kapanışta odağı teste mi açana mı vereceğimizi belirler). */
	let chose = false;

	const search = $derived(searchLanguages(query));

	const items = $derived.by<Item[]>(() => {
		const out: Item[] = [];
		if (!query.trim()) {
			for (const r of recent) {
				const l = getTypingLanguage(r.code);
				if (l) out.push({ key: `recent:${r.code}:${r.size}`, section: 'recent', lang: l });
			}
		}
		for (const l of search.langs) out.push({ key: `all:${l.code}`, section: 'all', lang: l });
		return out;
	});

	function defaultSize(item: Item): Wordlist {
		if (item.section === 'recent') return item.key.split(':')[2] as Wordlist;
		// Sorguda boyut varsa o; yoksa şu anki boyut (dilde varsa), değilse dilin en küçüğü.
		return pickSize(item.lang, search.size ?? settings.wordlist);
	}

	function sizeOf(item: Item): Wordlist {
		return sizeFor[item.key] ?? defaultSize(item);
	}

	function isCurrent(item: Item, size: Wordlist): boolean {
		return item.lang.code === settings.language && size === settings.wordlist;
	}

	// Aç/kapat: store → native dialog.
	$effect(() => {
		const d = dialog;
		if (!d) return;
		if (ui.langPickerOpen && !d.open) {
			recent = loadRecent();
			query = '';
			sizeFor = {};
			chose = false;
			d.showModal();
			void tick().then(() => {
				// Açılışta geçerli dil etkin olsun.
				const i = items.findIndex(
					(it) => it.section === 'all' && it.lang.code === settings.language
				);
				active = i >= 0 ? i : 0;
				inputEl?.focus();
				// Liste baştan görünsün (son kullanılanlar); etkin satır aşağıdaysa kaydır.
				if (listEl) listEl.scrollTop = 0;
				scrollActive('nearest');
			});
		} else if (!ui.langPickerOpen && d.open) {
			d.close();
		}
	});

	// Sorgu değişince ilk sonuca dön.
	$effect(() => {
		void query;
		active = 0;
		sizeFor = {};
	});

	function scrollActive(block: ScrollLogicalPosition = 'nearest') {
		listEl?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block });
	}

	function onClose() {
		closeLanguagePicker();
		// Seçimden sonra teste dön (test sayfasında yazma alanı odaklanır); iptalde native dialog
		// odağı açan denetime geri verir.
		if (chose) void tick().then(() => emit('focus-input'));
	}

	function choose(item: Item | undefined, size?: Wordlist) {
		if (!item) return;
		const s = size ?? sizeOf(item);
		if (!item.lang.sizes.includes(s)) return;
		settings.language = item.lang.code;
		settings.wordlist = s;
		recent = pushRecent(recent, { code: item.lang.code, size: s });
		saveRecent(recent);
		chose = true;
		dialog?.close();
	}

	function moveSize(item: Item | undefined, delta: number) {
		if (!item) return;
		const sizes = item.lang.sizes;
		const i = sizes.indexOf(sizeOf(item));
		const next = sizes[Math.min(sizes.length - 1, Math.max(0, i + delta))];
		sizeFor = { ...sizeFor, [item.key]: next };
	}

	function onKeydown(e: KeyboardEvent) {
		// Test sayfasının pencere kısayolları (tab/esc yeniden başlat) tetiklenmesin.
		e.stopPropagation();
		const n = items.length;
		const item = items[active];
		switch (e.key) {
			case 'ArrowDown':
				e.preventDefault();
				if (n) active = (active + 1) % n;
				void tick().then(() => scrollActive());
				break;
			case 'ArrowUp':
				e.preventDefault();
				if (n) active = (active - 1 + n) % n;
				void tick().then(() => scrollActive());
				break;
			case 'PageDown':
				e.preventDefault();
				if (n) active = Math.min(n - 1, active + 8);
				void tick().then(() => scrollActive());
				break;
			case 'PageUp':
				e.preventDefault();
				if (n) active = Math.max(0, active - 8);
				void tick().then(() => scrollActive());
				break;
			case 'ArrowRight':
			case 'ArrowLeft': {
				// Arama kutusu boşken ya da imleç sondayken ←→ boyutu değiştirir.
				const el = inputEl;
				const atEnd =
					!el || (el.selectionStart === el.value.length && el.selectionEnd === el.value.length);
				if (!query || atEnd) {
					e.preventDefault();
					// Arayüz RTL ise yön tersine döner.
					const rtl = getComputedStyle(dialog!).direction === 'rtl';
					const forward = (e.key === 'ArrowRight') !== rtl;
					moveSize(item, forward ? 1 : -1);
				}
				break;
			}
			case 'Enter':
				e.preventDefault();
				choose(item);
				break;
			case 'Escape':
				e.preventDefault();
				dialog?.close();
				break;
		}
	}

	function onBackdrop(e: MouseEvent) {
		// <dialog> kendisine tıklanınca (içerik dışı, ::backdrop) kapanır.
		if (e.target === dialog) dialog?.close();
	}

	const activeItem = $derived(items[active]);
	const activeLabel = $derived(
		activeItem ? typingLanguageLabel(activeItem.lang.code, sizeOf(activeItem)) : ''
	);
</script>

<dialog
	bind:this={dialog}
	class="picker"
	aria-labelledby="kibo-lp-title"
	onclose={onClose}
	onclick={onBackdrop}
	onkeydown={(e) => e.stopPropagation()}
>
	<div class="panel">
		<header>
			<h2 id="kibo-lp-title">{t.langPicker.title}</h2>
			<span class="count">{fmt(t.langPicker.count, { n: TYPING_LANGUAGES.length })}</span>
			<button
				type="button"
				class="close"
				aria-label={t.common.close}
				onclick={() => dialog?.close()}
			>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
			</button>
		</header>
		<div class="search">
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<circle cx="11" cy="11" r="6" /><path d="M20 20l-4.5-4.5" />
			</svg>
			<input
				bind:this={inputEl}
				bind:value={query}
				onkeydown={onKeydown}
				type="search"
				role="combobox"
				aria-expanded="true"
				aria-controls="kibo-lp-list"
				aria-autocomplete="list"
				aria-activedescendant={activeItem ? `kibo-lp-opt-${active}` : undefined}
				aria-label={t.langPicker.search}
				placeholder={t.langPicker.search}
				autocomplete="off"
				autocapitalize="off"
				spellcheck="false"
				enterkeyhint="go"
			/>
		</div>

		<ul id="kibo-lp-list" role="listbox" bind:this={listEl} aria-label={t.langPicker.title}>
			{#each items as item, i (item.key)}
				{#if i === 0 || items[i - 1].section !== item.section}
					<li class="section" role="presentation">
						{item.section === 'recent' ? t.langPicker.recent : t.langPicker.all}
					</li>
				{/if}
				{@const size = sizeOf(item)}
				<li
					id={`kibo-lp-opt-${i}`}
					role="option"
					aria-selected={i === active}
					aria-label={`${typingLanguageLabel(item.lang.code, size)} — ${item.lang.nativeName}`}
					data-index={i}
					class="row"
					class:active={i === active}
					class:current={item.lang.code === settings.language}
					onpointermove={() => (active = i)}
					onclick={() => choose(item)}
					onkeydown={() => {}}
				>
					<span class="names">
						<span class="name">{item.lang.name}</span>
						<span class="native" lang={item.lang.code} dir={item.lang.dir}>
							{item.lang.nativeName}
						</span>
					</span>
					<span class="code" aria-hidden="true">{item.lang.code}</span>
					<span class="sizes" aria-hidden="true">
						{#each item.lang.sizes as s (s)}
							<button
								type="button"
								tabindex="-1"
								class="chip"
								class:sel={s === size}
								class:cur={isCurrent(item, s)}
								onclick={(e) => {
									e.stopPropagation();
									choose(item, s);
								}}
							>
								{s}
							</button>
						{/each}
					</span>
				</li>
			{:else}
				<li class="empty" role="presentation">{t.langPicker.empty}</li>
			{/each}
		</ul>
		<p class="hint">
			<span class="visually-hidden" aria-live="polite">{activeLabel}</span>
			{t.langPicker.hint}
		</p>
	</div>
</dialog>

<style>
	.picker {
		width: min(640px, calc(100vw - 2 * var(--gutter)));
		max-height: min(80vh, 640px);
		margin: min(12vh, 100px) auto auto;
		padding: 0;
		border: 0;
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
		box-shadow:
			0 var(--key-depth) 0 var(--keycap-edge),
			0 24px 60px -20px color-mix(in srgb, #000 60%, transparent);
		overflow: hidden;
	}

	.picker[open] {
		animation: rise 160ms var(--ease);
	}

	.picker::backdrop {
		background: color-mix(in srgb, var(--bg) 72%, transparent);
		backdrop-filter: blur(2px);
	}

	.panel {
		display: flex;
		flex-direction: column;
		max-height: min(80vh, 640px);
	}

	header {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		padding: var(--sp-3) var(--sp-4) 0;
	}

	h2 {
		margin: 0;
		font-size: var(--fs-md);
	}

	.count {
		color: var(--legend-dim);
		font-size: var(--fs-sm);
	}

	.close {
		margin-inline-start: auto;
		display: inline-grid;
		place-items: center;
		width: 2.25rem;
		height: 2.25rem;
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--legend-dim);
		cursor: pointer;
	}

	.close:hover,
	.close:focus-visible {
		background: var(--surface-sunk);
		color: var(--text);
	}

	svg {
		width: 1.1rem;
		height: 1.1rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
	}

	.search {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		margin: var(--sp-2) var(--sp-3);
		padding: 0 var(--sp-3);
		border-radius: var(--radius-sm);
		background: var(--surface-sunk);
		color: var(--legend-dim);
	}

	.search:focus-within {
		box-shadow: inset 0 -2px 0 var(--accent);
	}

	input {
		flex: 1;
		min-width: 0;
		min-height: 44px;
		border: 0;
		background: none;
		font-size: var(--fs-md);
		color: var(--text);
		outline: none;
	}

	input::placeholder {
		color: var(--legend-dim);
	}

	ul {
		list-style: none;
		margin: 0;
		padding: 0 var(--sp-1) var(--sp-1);
		overflow-y: auto;
		overscroll-behavior: contain;
	}

	.section {
		padding: var(--sp-2) var(--sp-3) var(--sp-1);
		color: var(--legend-dim);
		font-size: var(--fs-xs);
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.row {
		display: flex;
		align-items: center;
		gap: var(--sp-3);
		min-height: 44px;
		padding: var(--sp-1) var(--sp-3);
		border-radius: var(--radius-sm);
		cursor: pointer;
	}

	.row.active {
		background: var(--surface-sunk);
		box-shadow: inset 3px 0 0 var(--accent);
	}

	.names {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: baseline;
		gap: var(--sp-2);
		overflow: hidden;
		white-space: nowrap;
	}

	.name {
		font-family: var(--font-mono);
	}

	.row.current .name {
		color: var(--accent-2);
	}

	.native {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		color: var(--legend-dim);
		font-size: var(--fs-sm);
		unicode-bidi: isolate;
	}

	.code {
		flex: none;
		color: var(--legend-dim);
		font-family: var(--font-mono);
		font-size: var(--fs-xs);
	}

	.sizes {
		flex: none;
		display: inline-flex;
		gap: 4px;
	}

	.chip {
		min-width: 2.6rem;
		min-height: 1.9rem;
		padding: 0 0.45rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		background: none;
		color: var(--legend-dim);
		font-family: var(--font-mono);
		font-size: var(--fs-xs);
		font-variant-numeric: tabular-nums;
		cursor: pointer;
	}

	.chip:hover {
		color: var(--text);
		border-color: var(--legend-dim);
	}

	.row.active .chip.sel {
		border-color: var(--accent);
		color: var(--text);
		box-shadow: inset 0 -2px 0 var(--accent);
	}

	.chip.cur {
		background: color-mix(in srgb, var(--accent) 18%, transparent);
		color: var(--text);
	}

	.empty {
		padding: var(--sp-4);
		color: var(--legend-dim);
		text-align: center;
	}

	.hint {
		margin: 0;
		padding: var(--sp-2) var(--sp-4);
		border-top: 1px solid var(--line);
		color: var(--legend-dim);
		font-size: var(--fs-xs);
	}

	/* Telefon: tam ekrana yakın, kod sütunu gizli, boyut çipleri alt satıra kayabilir. */
	@media (max-width: 560px) {
		.picker {
			width: 100vw;
			max-width: 100vw;
			max-height: 100dvh;
			height: 100dvh;
			margin: 0;
			border-radius: 0;
		}

		.panel {
			max-height: 100dvh;
			height: 100%;
		}

		ul {
			flex: 1;
		}

		.row {
			flex-wrap: wrap;
			row-gap: 4px;
			padding-block: var(--sp-2);
		}

		.code {
			display: none;
		}

		.chip {
			min-height: 2.25rem;
		}

		.hint {
			display: none;
		}
	}

	@media (pointer: coarse) {
		.chip {
			min-height: 2.5rem;
			min-width: 3rem;
		}
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}
</style>
