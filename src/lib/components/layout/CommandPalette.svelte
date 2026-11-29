<script lang="ts">
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { UiLocale } from '#lib/i18n/locales.ts';
	import { fmt, getT, getUiLocale, UI_LOCALES } from '#lib/i18n/index.ts';
	import { rememberUiLocale } from '#lib/i18n/preference.ts';
	import { href } from '#lib/i18n/links.ts';
	import { emit } from '#lib/stores/events.ts';
	import { resetSettings, settings, type Settings } from '#lib/stores/settings.svelte.ts';
	import {
		availableOptions,
		optionLabel,
		settingLabel,
		SETTING_DEFS
	} from '#lib/stores/settings-schema.ts';
	import { closePalette, openLanguagePicker, openPalette, ui } from '#lib/stores/ui.svelte.ts';
	import { TYPING_LANGUAGES, hasWordlist, typingLanguageLabel } from '#lib/data/languages.ts';
	import { foldSearch } from '#lib/data/language-picker.ts';
	import { applyTheme, themes } from '#lib/themes/index.ts';
	import { filterCommands, flattenCommands, type Command } from './palette';

	let { lang, path }: { lang: UiLocale; path: string } = $props();
	const t = $derived(getT(lang));

	let query = $state('');
	let active = $state(0);
	/** Alt liste yığını (ör. tema seçimi). */
	let stack = $state<Command[]>([]);
	let inputEl = $state<HTMLInputElement | null>(null);
	let listEl = $state<HTMLUListElement | null>(null);
	let returnFocus: HTMLElement | null = null;

	const onTestPage = $derived(page.route.id === '/[[lang=lang]]');

	function set<K extends keyof Settings>(key: K, value: Settings[K]) {
		settings[key] = value;
	}

	/** Test dili: önce aranabilir seçiciyi açan komut, sonra tüm dil × boyut kimlikleri. */
	function languageCommand(): Command {
		return {
			id: 'set:language',
			label: t.langPicker.paletteCommand,
			detail: typingLanguageLabel(settings.language, settings.wordlist),
			keywords: 'language test typing dil yazma wordlist',
			children: () => [
				{
					id: 'picker',
					label: t.langPicker.paletteSearch,
					keywords: 'search ara picker',
					// Palet kapanıp odağı geri verdikten sonra aç.
					run: () => setTimeout(openLanguagePicker, 0)
				},
				...TYPING_LANGUAGES.flatMap((l) =>
					l.sizes.map((size) => ({
						id: `${l.code}_${size}`,
						label: typingLanguageLabel(l.code, size),
						detail: l.nativeName,
						keywords: `${l.code} ${l.nativeName} ${foldSearch(l.nativeName)}`,
						checked: settings.language === l.code && settings.wordlist === size,
						run: () => {
							settings.language = l.code;
							settings.wordlist = size;
						}
					}))
				)
			]
		};
	}

	function buildRoot(): Command[] {
		const cmds: Command[] = [
			{
				id: 'restart',
				label: t.palette.restart,
				keywords: 'restart reset yeniden başlat',
				run: () => {
					if (onTestPage) emit('restart');
					else void goto(href('/', lang));
				}
			},
			{
				id: 'repeat',
				label: t.palette.repeat,
				keywords: 'repeat tekrar',
				run: () => {
					if (onTestPage) emit('repeat');
				}
			}
		];

		for (const def of SETTING_DEFS) {
			const { label } = settingLabel(t, def.key);
			const key = def.key;
			switch (def.kind) {
				case 'bool': {
					const k = key as keyof Settings;
					cmds.push({
						id: `set:${key}`,
						label: fmt(t.palette.toggle, { label }),
						detail: optionLabel(t, k, settings[k] as boolean),
						keywords: key,
						run: () => set(k, !settings[k] as never)
					});
					break;
				}
				case 'enum':
					if (key === 'language') {
						cmds.push(languageCommand());
						break;
					}
					cmds.push({
						id: `set:${key}`,
						label: `${label}…`,
						detail: optionLabel(t, key, settings[key]),
						keywords: key,
						children: () =>
							// Liste boyutu yalnız seçili dilde olanlar; alıntısız dilde alıntı modu yok.
							availableOptions(key, def.options, settings).map((opt) => ({
								id: opt,
								label: optionLabel(t, key, opt),
								keywords: opt,
								checked: settings[key] === opt,
								run: () => set(key, opt as never)
							}))
					});
					break;
				case 'number':
					if (!def.presets) break;
					cmds.push({
						id: `set:${key}`,
						label: `${label}…`,
						detail: optionLabel(t, key, settings[key]),
						keywords: key,
						children: () =>
							(def.presets ?? []).map((v) => ({
								id: String(v),
								label: optionLabel(t, key, v),
								checked: settings[key] === v,
								run: () => set(key, v as never)
							}))
					});
					break;
				case 'theme':
					cmds.push({
						id: 'theme',
						label: t.palette.theme,
						detail: themes.find((th) => th.id === settings.theme)?.name[lang],
						keywords: 'theme tema renk color',
						children: () =>
							themes.map((th) => ({
								id: th.id,
								label: th.name[lang],
								keywords: `${th.name.tr} ${th.name.en} ${t.palette.themePrefix}`,
								checked: settings.theme === th.id,
								preview: () => applyTheme(th.id),
								run: () => set('theme', th.id)
							}))
					});
					break;
				case 'text':
					cmds.push({
						id: 'set:customText',
						label: label,
						keywords: 'custom text özel metin',
						run: () => void goto(href('/settings/', lang) + '#setting-customText')
					});
					break;
			}
		}

		cmds.push(
			{
				id: 'ui-language',
				label: `${t.palette.language}…`,
				detail: getUiLocale(lang).nativeName,
				keywords: 'language dil interface arayüz',
				children: () =>
					UI_LOCALES.map((l) => ({
						id: l.code,
						label: l.nativeName,
						checked: l.code === lang,
						run: () => {
							rememberUiLocale(l.code);
							void goto(href(path, l.code), { reset: false });
						}
					}))
			},
			...(
				[
					['/', t.nav.test],
					['/settings/', t.nav.settings],
					['/about/', t.nav.about],
					['/privacy/', t.nav.privacy]
				] as const
			).map(([p, l]) => ({
				id: `go:${p}`,
				label: `${t.palette.goTo}: ${l}`,
				keywords: 'go git page sayfa',
				run: () => void goto(href(p, lang))
			})),
			{
				id: 'reset',
				label: t.palette.reset,
				keywords: 'reset sıfırla default varsayılan',
				run: () => {
					if (confirm(t.settings.resetConfirm)) resetSettings();
				}
			}
		);
		return cmds;
	}

	const current = $derived.by(() => {
		const top = stack.at(-1);
		const base = top?.children ? top.children() : buildRoot();
		const pool = !top && query.trim() ? flattenCommands(base) : base;
		return filterCommands(pool, query);
	});

	// Sorgu veya liste değişince seçimi sıfırla.
	$effect(() => {
		void query;
		void stack.length;
		active = 0;
	});

	// Etkin öğeyi görünür tut ve varsa önizle.
	$effect(() => {
		const cmd = current[active];
		if (!ui.paletteOpen || !cmd) return;
		cmd.preview?.();
		listEl?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
	});

	// Açılınca odakla, kapanınca odağı geri ver; önizleme kaldıysa geri al.
	$effect(() => {
		if (ui.paletteOpen) {
			returnFocus = document.activeElement as HTMLElement | null;
			query = '';
			stack = [];
			void tick().then(() => inputEl?.focus());
		}
	});

	function close() {
		closePalette();
		applyTheme(settings.theme);
		const target = returnFocus;
		returnFocus = null;
		void tick().then(() => {
			if (target && target !== document.body && document.contains(target)) target.focus();
			else emit('focus-input');
		});
	}

	function choose(cmd: Command | undefined) {
		if (!cmd) return;
		if (cmd.children) {
			stack = [...stack, cmd];
			query = '';
			// Alt listede mevcut seçeneği etkin yap.
			void tick().then(() => {
				const i = current.findIndex((c) => c.checked);
				if (i >= 0) active = i;
			});
			return;
		}
		cmd.run?.();
		close();
	}

	function onKeydown(e: KeyboardEvent) {
		// Test arayüzünün pencere düzeyindeki kısayolları (tab/esc) palet açıkken tetiklenmesin.
		e.stopPropagation();
		const n = current.length;
		switch (e.key) {
			case 'ArrowDown':
				e.preventDefault();
				if (n) active = (active + 1) % n;
				break;
			case 'ArrowUp':
				e.preventDefault();
				if (n) active = (active - 1 + n) % n;
				break;
			case 'Home':
				if (!query) {
					e.preventDefault();
					active = 0;
				}
				break;
			case 'End':
				if (!query) {
					e.preventDefault();
					active = Math.max(0, n - 1);
				}
				break;
			case 'Enter':
				e.preventDefault();
				choose(current[active]);
				break;
			case 'Escape':
				e.preventDefault();
				e.stopPropagation();
				if (stack.length) {
					stack = stack.slice(0, -1);
					query = '';
					applyTheme(settings.theme);
				} else close();
				break;
			case 'Backspace':
				if (!query && stack.length) {
					e.preventDefault();
					stack = stack.slice(0, -1);
					applyTheme(settings.theme);
				}
				break;
			case 'Tab':
				// Odağı palet içinde tut.
				e.preventDefault();
				break;
		}
	}

	function onGlobalKeydown(e: KeyboardEvent) {
		const k = e.key.toLowerCase();
		if ((e.ctrlKey || e.metaKey) && !e.altKey && (k === 'k' || (e.shiftKey && k === 'p'))) {
			e.preventDefault();
			e.stopPropagation();
			if (ui.paletteOpen) close();
			else openPalette();
		}
	}
</script>

<svelte:window onkeydowncapture={onGlobalKeydown} />

{#if ui.paletteOpen}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div class="backdrop" onclick={close}></div>
	<div class="palette" role="dialog" aria-modal="true" aria-label={t.palette.title}>
		<div class="search">
			{#if stack.length}
				<button
					type="button"
					class="crumb"
					onclick={() => {
						stack = stack.slice(0, -1);
						applyTheme(settings.theme);
						inputEl?.focus();
					}}
					aria-label={t.palette.back}
				>
					‹ {stack.at(-1)?.label.replace(/…$/, '')}
				</button>
			{/if}
			<input
				bind:this={inputEl}
				bind:value={query}
				onkeydown={onKeydown}
				type="text"
				role="combobox"
				aria-expanded="true"
				aria-controls="palette-list"
				aria-autocomplete="list"
				aria-activedescendant={current[active] ? `palette-opt-${active}` : undefined}
				placeholder={t.palette.placeholder}
				autocomplete="off"
				autocapitalize="off"
				spellcheck="false"
			/>
		</div>

		<ul id="palette-list" role="listbox" bind:this={listEl} aria-label={t.palette.title}>
			{#each current as cmd, i (cmd.id)}
				<li
					id={`palette-opt-${i}`}
					role="option"
					aria-selected={i === active}
					data-index={i}
					class:active={i === active}
					onpointermove={() => (active = i)}
					onclick={() => choose(cmd)}
					onkeydown={() => {}}
				>
					<span class="check" aria-hidden="true">{cmd.checked ? '●' : ''}</span>
					<span class="label">{cmd.label}</span>
					{#if cmd.detail}<span class="detail">{cmd.detail}</span>{/if}
					{#if cmd.children}<span class="more" aria-hidden="true">›</span>{/if}
				</li>
			{:else}
				<li class="empty" role="presentation">{t.palette.empty}</li>
			{/each}
		</ul>
		<p class="hint">{t.ui.paletteHint}</p>
	</div>
{/if}

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		z-index: var(--z-overlay);
		background: color-mix(in srgb, var(--bg) 72%, transparent);
		backdrop-filter: blur(2px);
		animation: fade 120ms var(--ease);
	}

	.palette {
		position: fixed;
		z-index: calc(var(--z-overlay) + 1);
		top: min(14vh, 120px);
		left: 50%;
		transform: translateX(-50%);
		width: min(600px, calc(100vw - 2 * var(--gutter)));
		max-height: min(70vh, 560px);
		display: flex;
		flex-direction: column;
		border-radius: var(--radius);
		background: var(--surface);
		box-shadow:
			0 var(--key-depth) 0 var(--keycap-edge),
			0 24px 60px -20px color-mix(in srgb, #000 60%, transparent);
		overflow: hidden;
		animation: rise 160ms var(--ease);
	}

	.search {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		padding: var(--sp-2) var(--sp-3);
		border-bottom: 1px solid var(--line);
	}

	.crumb {
		flex: none;
		display: inline-flex;
		align-items: center;
		min-height: 2rem;
		padding: 0 0.6rem;
		border: 0;
		border-radius: var(--radius-sm);
		background: var(--surface-sunk);
		color: var(--text);
		font-size: var(--fs-sm);
		box-shadow: inset 0 -2px 0 var(--accent);
	}

	input {
		flex: 1;
		min-width: 0;
		min-height: 44px;
		padding: 0.5rem 0.25rem;
		border: 0;
		background: none;
		font-size: var(--fs-md);
		outline: none;
	}

	input::placeholder {
		color: var(--legend-dim);
	}

	.search:focus-within {
		box-shadow: inset 0 -2px 0 var(--accent);
	}

	ul {
		list-style: none;
		margin: 0;
		padding: var(--sp-1);
		overflow-y: auto;
		overscroll-behavior: contain;
	}

	li {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		min-height: 40px;
		padding: var(--sp-2) var(--sp-3);
		border-radius: var(--radius-sm);
		cursor: pointer;
		color: var(--text);
	}

	li.active {
		background: var(--surface-sunk);
		box-shadow: inset 3px 0 0 var(--accent);
	}

	.check {
		width: 0.8rem;
		flex: none;
		color: var(--accent-2);
		font-size: 0.6rem;
	}

	.label {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.detail {
		color: var(--legend-dim);
		font-size: var(--fs-sm);
		white-space: nowrap;
	}

	.more {
		color: var(--legend-dim);
	}

	.empty {
		color: var(--legend-dim);
		cursor: default;
		justify-content: center;
	}

	.hint {
		margin: 0;
		padding: var(--sp-2) var(--sp-4);
		font-size: var(--fs-xs);
		color: var(--legend-dim);
		border-top: 1px solid var(--line);
	}

	@media (pointer: coarse) {
		li {
			min-height: 44px;
		}
	}

	@keyframes fade {
		from {
			opacity: 0;
		}
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translate(-50%, 6px);
		}
	}
</style>
