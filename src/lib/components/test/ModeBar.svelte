<script lang="ts">
	import { tick } from 'svelte';
	import type { Mode, PracticeKind, QuoteLength, Wordlist } from '#lib/engine/types.ts';
	import { TYPING_LANGUAGES, getTypingLanguage } from '#lib/data/languages.ts';
	import type { Dict } from '#lib/i18n/index.ts';
	import {
		settings,
		SETTING_RANGES,
		TIME_PRESETS,
		WORD_PRESETS
	} from '#lib/stores/settings.svelte.ts';

	let { t, hidden = false }: { t: Dict; hidden?: boolean } = $props();

	const MODES: Mode[] = ['time', 'words', 'quote', 'zen', 'custom', 'practice'];
	const QUOTE_LENGTHS: QuoteLength[] = ['short', 'medium', 'long', 'all'];
	const PRACTICE_KINDS: PracticeKind[] = ['weak', 'missed'];
	// Faz C'de aranabilir bir dil seçici gelecek; şimdilik kayıttaki tüm diller düğme.
	const LANGS = TYPING_LANGUAGES;
	const LISTS = $derived<readonly Wordlist[]>(
		getTypingLanguage(settings.language)?.sizes ?? ['200']
	);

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

<!-- Tuş sıraları: her grup bir plaka, seçenekler tuş kapağı. Seçili tuş çökük kalır. -->
<div
	class="bar"
	class:hidden
	aria-hidden={hidden}
	inert={hidden}
	role="toolbar"
	aria-label={t.modeBar.label}
>
	{#if generated}
		<div class="plate">
			<button
				type="button"
				class="keycap quiet sm"
				aria-pressed={settings.punctuation}
				onclick={() => (settings.punctuation = !settings.punctuation)}
			>
				<span class="led" aria-hidden="true"></span>{t.modeBar.punctuation}
			</button>
			<button
				type="button"
				class="keycap quiet sm"
				aria-pressed={settings.numbers}
				onclick={() => (settings.numbers = !settings.numbers)}
			>
				<span class="led" aria-hidden="true"></span>{t.modeBar.numbers}
			</button>
		</div>
	{/if}

	<div class="plate" role="group" aria-label={t.modes.label}>
		{#each MODES as m (m)}
			<button
				type="button"
				class="keycap quiet homing sm"
				aria-pressed={settings.mode === m}
				onclick={() => setMode(m)}
			>
				{t.modes[m]}
			</button>
		{/each}
	</div>

	{#if settings.mode !== 'zen'}
		{#if generated}
			<div
				class="plate"
				role="group"
				aria-label={settings.mode === 'time' ? t.modeBar.timeLabel : t.modeBar.wordsLabel}
			>
				{#each presets as p (p)}
					<button
						type="button"
						class="keycap quiet homing sm num"
						aria-pressed={current === p}
						onclick={() => (settings[settings.mode === 'time' ? 'time' : 'words'] = p)}
					>
						{p}
					</button>
				{/each}
				<button
					type="button"
					class="keycap quiet homing sm num"
					aria-pressed={isCustomValue}
					onclick={openNumber}
					aria-haspopup="dialog"
				>
					{isCustomValue ? current : t.modeBar.customValue}
				</button>
			</div>
		{:else if settings.mode === 'quote'}
			<div class="plate" role="group" aria-label={t.modeBar.quoteLabel}>
				{#each QUOTE_LENGTHS as q (q)}
					<button
						type="button"
						class="keycap quiet homing sm"
						aria-pressed={settings.quoteLength === q}
						onclick={() => (settings.quoteLength = q)}
					>
						{t.quoteLength[q]}
					</button>
				{/each}
			</div>
		{:else if settings.mode === 'practice'}
			<div class="plate" role="group" aria-label={t.practiceKind.label}>
				{#each PRACTICE_KINDS as k (k)}
					<button
						type="button"
						class="keycap quiet homing sm"
						aria-pressed={settings.practiceKind === k}
						onclick={() => (settings.practiceKind = k)}
					>
						{t.practiceKind[k]}
					</button>
				{/each}
			</div>
		{:else if settings.mode === 'custom'}
			<div class="plate">
				<button
					type="button"
					class="keycap quiet sm"
					onclick={openCustomText}
					aria-haspopup="dialog"
				>
					{t.modeBar.editCustomText}
				</button>
			</div>
		{/if}
	{/if}

	{#if hasLanguage}
		<div class="plate">
			<div class="sub" role="group" aria-label={t.modeBar.language}>
				{#each LANGS as l (l.code)}
					<button
						type="button"
						class="keycap quiet homing sm"
						aria-pressed={settings.language === l.code}
						title={l.nativeName}
						lang={l.code}
						onclick={() => (settings.language = l.code)}
					>
						<span aria-hidden="true">{l.code}</span><span class="visually-hidden">
							{l.nativeName}
						</span>
					</button>
				{/each}
			</div>
			{#if generated}
				<span class="gap" aria-hidden="true"></span>
				<div class="sub" role="group" aria-label={t.modeBar.wordlist}>
					{#each LISTS as l (l)}
						<button
							type="button"
							class="keycap quiet homing sm num"
							aria-pressed={settings.wordlist === l}
							title={t.wordlist[l]}
							onclick={() => (settings.wordlist = l)}
						>
							<span aria-hidden="true">{l}</span><span class="visually-hidden">
								{t.wordlist[l]}
							</span>
						</button>
					{/each}
				</div>
			{/if}
		</div>
	{/if}
</div>

<dialog bind:this={numDialog} class="dlg small" aria-labelledby="kibo-num-title">
	<form onsubmit={saveNumber}>
		<label id="kibo-num-title" for="kibo-num">
			{numField === 'time' ? t.modeBar.customTimePrompt : t.modeBar.customWordsPrompt}
		</label>
		<input
			id="kibo-num"
			type="number"
			inputmode="numeric"
			min={SETTING_RANGES[numField].min}
			max={SETTING_RANGES[numField].max}
			step="1"
			bind:value={numValue}
		/>
		<div class="actions">
			<button type="button" class="keycap" onclick={() => numDialog?.close()}>
				{t.test.cancel}
			</button>
			<button type="submit" class="keycap mod">{t.test.customTextSave}</button>
		</div>
	</form>
</dialog>

<dialog bind:this={textDialog} class="dlg" aria-labelledby="kibo-text-title">
	<form onsubmit={saveText}>
		<label id="kibo-text-title" for="kibo-text">{t.test.customTextLabel}</label>
		<textarea
			id="kibo-text"
			bind:this={textArea}
			bind:value={textValue}
			rows="8"
			maxlength="20000"
			spellcheck="false"
			placeholder={t.test.customTextPlaceholder}></textarea>
		<div class="actions">
			<button type="button" class="keycap" onclick={() => textDialog?.close()}>
				{t.test.cancel}
			</button>
			<button type="submit" class="keycap mod">{t.test.customTextSave}</button>
		</div>
	</form>
</dialog>

<style>
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: center;
		gap: var(--sp-2) var(--sp-3);
		margin: 0 auto;
		transition:
			opacity 260ms var(--ease),
			transform 260ms var(--ease);
	}

	.bar.hidden {
		opacity: 0;
		transform: translateY(-6px);
		pointer-events: none;
	}

	.plate {
		justify-content: center;
		max-width: 100%;
	}

	.sub {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	/* Plaka içinde iki alt grup arasında ince ayraç. */
	.gap {
		align-self: stretch;
		width: 1px;
		margin: 4px 2px 7px;
		background: var(--line);
	}

	.num {
		font-variant-numeric: tabular-nums;
	}

	@media (max-width: 480px) {
		.bar {
			gap: var(--sp-2);
		}
	}

	/* — diyaloglar — */
	.dlg {
		width: min(36rem, calc(100vw - 2rem));
		padding: var(--sp-6);
		border: 0;
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
		box-shadow:
			0 var(--key-depth) 0 var(--keycap-edge),
			0 24px 60px -20px color-mix(in srgb, #000 60%, transparent);
	}

	.dlg.small {
		width: min(20rem, calc(100vw - 2rem));
	}

	.dlg::backdrop {
		background: color-mix(in srgb, var(--bg) 75%, transparent);
		backdrop-filter: blur(3px);
	}

	.dlg[open] {
		animation: pop 180ms var(--ease);
	}

	@keyframes pop {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}

	form {
		display: flex;
		flex-direction: column;
		gap: var(--sp-3);
	}

	label {
		font-weight: 600;
	}

	input,
	textarea {
		width: 100%;
		padding: 0.6rem 0.75rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		background: var(--bg);
		font-family: var(--font-mono);
		font-size: 1rem;
		resize: vertical;
	}

	input:focus-visible,
	textarea:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--sp-2);
		margin-top: var(--sp-2);
	}
</style>
