<script lang="ts">
	import { tick } from 'svelte';
	import type { Language, Mode, QuoteLength, Wordlist } from '#lib/engine/types.ts';
	import type { Dict } from '#lib/i18n/index.ts';
	import {
		settings,
		SETTING_RANGES,
		TIME_PRESETS,
		WORD_PRESETS
	} from '#lib/stores/settings.svelte.ts';

	let { t, hidden = false }: { t: Dict; hidden?: boolean } = $props();

	const MODES: Mode[] = ['time', 'words', 'quote', 'zen', 'custom'];
	const QUOTE_LENGTHS: QuoteLength[] = ['short', 'medium', 'long', 'all'];
	const LANGS: Language[] = ['tr', 'en'];
	const LISTS: Wordlist[] = ['200', '1k'];

	const generated = $derived(settings.mode === 'time' || settings.mode === 'words');
	const hasLanguage = $derived(settings.mode !== 'zen' && settings.mode !== 'custom');
	const presets = $derived<readonly number[]>(
		settings.mode === 'time' ? TIME_PRESETS : settings.mode === 'words' ? WORD_PRESETS : []
	);
	const current = $derived(settings.mode === 'time' ? settings.time : settings.words);
	const isCustomValue = $derived(generated && !presets.includes(current));

	// — sayı diyaloğu (özel süre / kelime) —
	let numDialog = $state<HTMLDialogElement>();
	let numValue = $state(0);
	let numField: 'time' | 'words' = $state('time');

	// — özel metin diyaloğu —
	let textDialog = $state<HTMLDialogElement>();
	let textValue = $state('');
	let textArea = $state<HTMLTextAreaElement>();

	function setMode(m: Mode) {
		if (m === 'custom' && settings.customText.trim() === '') {
			openCustomText();
			return;
		}
		settings.mode = m;
	}

	function openNumber() {
		numField = settings.mode === 'time' ? 'time' : 'words';
		numValue = current;
		numDialog?.showModal();
	}

	function saveNumber(e: SubmitEvent) {
		e.preventDefault();
		const r = SETTING_RANGES[numField];
		const v = Math.round(Number(numValue));
		if (Number.isFinite(v)) settings[numField] = Math.min(r.max, Math.max(r.min, v));
		numDialog?.close();
	}

	/** Özel metin diyaloğunu açar (TypingTest boş metin uyarısından da çağrılır). */
	export function openCustomText() {
		textValue = settings.customText;
		textDialog?.showModal();
		void tick().then(() => textArea?.focus());
	}

	function saveText(e: SubmitEvent) {
		e.preventDefault();
		const text = textValue.trim();
		settings.customText = text;
		if (text) settings.mode = 'custom';
		textDialog?.close();
	}
</script>

<div
	class="bar"
	class:hidden
	aria-hidden={hidden}
	inert={hidden}
	role="toolbar"
	aria-label={t.modeBar.label}
>
	{#if generated}
		<div class="group">
			<button
				type="button"
				class="opt toggle"
				aria-pressed={settings.punctuation}
				onclick={() => (settings.punctuation = !settings.punctuation)}
			>
				<span class="glyph" aria-hidden="true">,.</span>{t.modeBar.punctuation}
			</button>
			<button
				type="button"
				class="opt toggle"
				aria-pressed={settings.numbers}
				onclick={() => (settings.numbers = !settings.numbers)}
			>
				<span class="glyph" aria-hidden="true">19</span>{t.modeBar.numbers}
			</button>
		</div>
		<span class="sep" aria-hidden="true"></span>
	{/if}

	<div class="group" role="group" aria-label={t.modes.label}>
		{#each MODES as m (m)}
			<button
				type="button"
				class="opt"
				aria-pressed={settings.mode === m}
				onclick={() => setMode(m)}
			>
				{t.modes[m]}
			</button>
		{/each}
	</div>

	{#if settings.mode !== 'zen'}
		<span class="sep" aria-hidden="true"></span>
		{#if generated}
			<div
				class="group"
				role="group"
				aria-label={settings.mode === 'time' ? t.modeBar.timeLabel : t.modeBar.wordsLabel}
			>
				{#each presets as p (p)}
					<button
						type="button"
						class="opt num"
						aria-pressed={current === p}
						onclick={() => (settings[settings.mode === 'time' ? 'time' : 'words'] = p)}
					>
						{p}
					</button>
				{/each}
				<button
					type="button"
					class="opt num"
					aria-pressed={isCustomValue}
					onclick={openNumber}
					aria-haspopup="dialog"
				>
					{isCustomValue ? current : t.modeBar.customValue}
				</button>
			</div>
		{:else if settings.mode === 'quote'}
			<div class="group" role="group" aria-label={t.modeBar.quoteLabel}>
				{#each QUOTE_LENGTHS as q (q)}
					<button
						type="button"
						class="opt"
						aria-pressed={settings.quoteLength === q}
						onclick={() => (settings.quoteLength = q)}
					>
						{t.quoteLength[q]}
					</button>
				{/each}
			</div>
		{:else if settings.mode === 'custom'}
			<div class="group">
				<button type="button" class="opt" onclick={openCustomText} aria-haspopup="dialog">
					{t.modeBar.editCustomText}
				</button>
			</div>
		{/if}
	{/if}

	{#if hasLanguage}
		<span class="sep" aria-hidden="true"></span>
		<div class="group" role="group" aria-label={t.modeBar.language}>
			{#each LANGS as l (l)}
				<button
					type="button"
					class="opt"
					aria-pressed={settings.language === l}
					title={t.testLanguage[l]}
					onclick={() => (settings.language = l)}
				>
					<span aria-hidden="true">{l}</span><span class="visually-hidden">
						{t.testLanguage[l]}
					</span>
				</button>
			{/each}
		</div>
		{#if generated}
			<div class="group" role="group" aria-label={t.modeBar.wordlist}>
				{#each LISTS as l (l)}
					<button
						type="button"
						class="opt num"
						aria-pressed={settings.wordlist === l}
						title={t.wordlist[l]}
						onclick={() => (settings.wordlist = l)}
					>
						<span aria-hidden="true">{l}</span><span class="visually-hidden">{t.wordlist[l]}</span>
					</button>
				{/each}
			</div>
		{/if}
	{/if}
</div>

<dialog bind:this={numDialog} class="dlg small" aria-labelledby="tusla-num-title">
	<form onsubmit={saveNumber}>
		<label id="tusla-num-title" for="tusla-num">
			{numField === 'time' ? t.modeBar.customTimePrompt : t.modeBar.customWordsPrompt}
		</label>
		<input
			id="tusla-num"
			type="number"
			inputmode="numeric"
			min={SETTING_RANGES[numField].min}
			max={SETTING_RANGES[numField].max}
			step="1"
			bind:value={numValue}
		/>
		<div class="actions">
			<button type="button" class="btn" onclick={() => numDialog?.close()}>{t.test.cancel}</button>
			<button type="submit" class="btn primary">{t.test.customTextSave}</button>
		</div>
	</form>
</dialog>

<dialog bind:this={textDialog} class="dlg" aria-labelledby="tusla-text-title">
	<form onsubmit={saveText}>
		<label id="tusla-text-title" for="tusla-text">{t.test.customTextLabel}</label>
		<textarea
			id="tusla-text"
			bind:this={textArea}
			bind:value={textValue}
			rows="8"
			maxlength="20000"
			spellcheck="false"
			placeholder={t.test.customTextPlaceholder}></textarea>
		<div class="actions">
			<button type="button" class="btn" onclick={() => textDialog?.close()}>{t.test.cancel}</button>
			<button type="submit" class="btn primary">{t.test.customTextSave}</button>
		</div>
	</form>
</dialog>

<style>
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0.25rem 0.5rem;
		margin: 0 auto;
		padding: 0.3rem 0.6rem;
		border-radius: 999px;
		background: color-mix(in srgb, var(--surface) 70%, transparent);
		font-size: 0.82rem;
		letter-spacing: 0.01em;
		transition:
			opacity 260ms var(--ease),
			transform 260ms var(--ease);
	}

	.bar.hidden {
		opacity: 0;
		transform: translateY(-6px);
		pointer-events: none;
	}

	.group {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.1rem;
	}

	.sep {
		width: 1px;
		height: 1.1rem;
		background: color-mix(in srgb, var(--text-dim) 30%, transparent);
	}

	.opt {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.35em;
		height: 2.1em;
		padding: 0 0.75em;
		border: 0;
		border-radius: 999px;
		background: transparent;
		color: var(--text-dim);
		/* Satır yüksekliği 1 + sabit yükseklik: yedek fontların asimetrik metrikleri metni kaydırmasın. */
		line-height: 1;
		text-box: trim-both cap alphabetic;
		transition:
			color var(--dur) var(--ease),
			background-color var(--dur) var(--ease);
	}

	.opt.num {
		font-family: var(--font-mono);
		font-variant-numeric: tabular-nums;
	}

	.opt:hover {
		color: var(--text);
	}

	.opt[aria-pressed='true'] {
		color: var(--accent);
		background: color-mix(in srgb, var(--accent) 12%, transparent);
	}

	.glyph {
		font-family: var(--font-mono);
		font-size: 0.85em;
		opacity: 0.8;
	}

	.dlg {
		width: min(36rem, calc(100vw - 2rem));
		padding: 1.25rem;
		border: 1px solid color-mix(in srgb, var(--text-dim) 30%, transparent);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
		box-shadow: 0 24px 60px -20px rgb(0 0 0 / 0.5);
	}

	.dlg.small {
		width: min(20rem, calc(100vw - 2rem));
	}

	.dlg::backdrop {
		background: color-mix(in srgb, var(--bg) 70%, transparent);
		backdrop-filter: blur(3px);
	}

	.dlg[open] {
		animation: pop 180ms var(--ease);
	}

	@keyframes pop {
		from {
			opacity: 0;
			transform: translateY(6px) scale(0.98);
		}
	}

	form {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	label {
		font-weight: 600;
	}

	input,
	textarea {
		width: 100%;
		padding: 0.6rem 0.75rem;
		border: 1px solid color-mix(in srgb, var(--text-dim) 35%, transparent);
		border-radius: var(--radius-sm);
		background: var(--bg);
		font-family: var(--font-mono);
		font-size: 1rem;
		resize: vertical;
	}

	input:focus,
	textarea:focus {
		outline: none;
		border-color: var(--accent);
	}

	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
	}

	.btn.primary {
		background: var(--accent);
		color: var(--bg);
		border-color: var(--accent);
		font-weight: 600;
	}
</style>
