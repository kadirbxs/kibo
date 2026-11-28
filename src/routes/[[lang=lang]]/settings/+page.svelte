<script lang="ts">
	import { onMount } from 'svelte';
	import { fmt, getT, langFromParam } from '#lib/i18n/index.ts';
	import { playError, playKey } from '#lib/audio/sounds.ts';
	import { clearHistory, exportHistory, listResults } from '#lib/stores/history.ts';
	import { resetSettings, settings, type Settings } from '#lib/stores/settings.svelte.ts';
	import {
		optionLabel,
		settingLabel,
		SETTING_DEFS,
		SETTING_GROUPS,
		type SettingDef
	} from '#lib/stores/settings-schema.ts';
	import { themes } from '#lib/themes/index.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
	const lang = $derived(langFromParam(params.lang));
	const t = $derived(getT(lang));

	let resultCount = $state<number | null>(null);
	let status = $state('');

	onMount(() => {
		void refreshCount();
	});

	async function refreshCount() {
		resultCount = (await listResults()).length;
	}

	function set<K extends keyof Settings>(key: K, value: Settings[K]) {
		settings[key] = value;
	}

	function setNumber(def: Extract<SettingDef, { kind: 'number' }>, raw: string) {
		const v = Number(raw);
		if (!Number.isFinite(v)) return;
		set(def.key, Math.min(def.max, Math.max(def.min, v)));
	}

	function previewSound() {
		if (settings.sound !== 'off') playKey(settings.sound);
		else if (settings.errorSound) playError();
	}

	async function doExport() {
		const json = await exportHistory();
		const blob = new Blob([json], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `tusla-gecmis-${new Date().toISOString().slice(0, 10)}.json`;
		document.body.append(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		status = t.settings.data.exported;
	}

	async function doClear() {
		if (!confirm(t.settings.data.clearConfirm)) return;
		await clearHistory();
		await refreshCount();
		status = t.settings.data.cleared;
	}

	function doReset() {
		if (!confirm(t.settings.resetConfirm)) return;
		resetSettings();
		status = t.settings.resetDone;
	}
</script>

<svelte:head>
	<title>{t.settings.title} — {t.meta.siteName}</title>
	<meta name="description" content={t.settings.intro} />
</svelte:head>

<div class="page">
	<header class="prose">
		<h1>{t.settings.title}</h1>
		<p class="lead">{t.settings.intro}</p>
	</header>

	<nav class="toc" aria-label={t.settings.title}>
		{#each [...SETTING_GROUPS, 'data' as const] as g (g)}
			<a href={`#group-${g}`}>{t.settings.groups[g]}</a>
		{/each}
	</nav>

	{#each SETTING_GROUPS as group (group)}
		<section id={`group-${group}`} aria-labelledby={`h-${group}`}>
			<h2 id={`h-${group}`}>{t.settings.groups[group]}</h2>

			{#each SETTING_DEFS.filter((d) => d.group === group) as def (def.key)}
				{@const { label, desc } = settingLabel(t, def.key)}
				{@const id = `setting-${def.key}`}
				<div class="row" class:wide={def.kind === 'theme' || def.kind === 'text'} {id}>
					<div class="text">
						<h3 id={`${id}-label`}>{label}</h3>
						<p id={`${id}-desc`}>{desc}</p>
					</div>

					<div class="control">
						{#if def.kind === 'bool'}
							{@const on = settings[def.key]}
							<button
								type="button"
								role="switch"
								class="switch"
								aria-checked={on}
								aria-labelledby={`${id}-label`}
								aria-describedby={`${id}-desc`}
								onclick={() => set(def.key, !on)}
							>
								<span class="track" aria-hidden="true"><span class="thumb"></span></span>
								<span class="state">{on ? t.settings.on : t.settings.off}</span>
							</button>
						{:else if def.kind === 'enum'}
							<div
								class="segmented"
								role="radiogroup"
								aria-labelledby={`${id}-label`}
								aria-describedby={`${id}-desc`}
							>
								{#each def.options as opt (opt)}
									<label class:checked={settings[def.key] === opt}>
										<input
											type="radio"
											name={def.key}
											value={opt}
											checked={settings[def.key] === opt}
											onchange={() => set(def.key, opt as never)}
										/>
										<span>{optionLabel(t, def.key, opt)}</span>
									</label>
								{/each}
							</div>
							{#if def.key === 'sound'}
								<button type="button" class="btn small" onclick={previewSound}>
									♪ {t.settings.previewSound}
								</button>
							{/if}
						{:else if def.kind === 'number'}
							{#if def.key === 'fontSize'}
								<div class="range">
									<input
										type="range"
										min={def.min}
										max={def.max}
										step={def.step}
										value={settings.fontSize}
										aria-labelledby={`${id}-label`}
										aria-describedby={`${id}-desc`}
										oninput={(e) => setNumber(def, e.currentTarget.value)}
									/>
									<output>{settings.fontSize.toFixed(2).replace(/\.?0+$/, '')} rem</output>
								</div>
								<p class="font-sample" aria-hidden="true">
									{lang === 'tr' ? 'ılık ışık, iğne, öğün, çiçek' : 'quick brown fox, jumps'}
								</p>
							{:else}
								<div class="numbers">
									{#if def.presets && def.key !== 'paceWpm'}
										<div class="segmented" role="group" aria-labelledby={`${id}-label`}>
											{#each def.presets as v (v)}
												<button
													type="button"
													class:checked={settings[def.key] === v}
													aria-pressed={settings[def.key] === v}
													onclick={() => set(def.key, v)}
												>
													{v}
												</button>
											{/each}
										</div>
									{/if}
									<input
										type="number"
										inputmode="numeric"
										min={def.min}
										max={def.max}
										step={def.step}
										value={settings[def.key]}
										aria-labelledby={`${id}-label`}
										aria-describedby={`${id}-desc`}
										onchange={(e) => setNumber(def, e.currentTarget.value)}
									/>
								</div>
							{/if}
						{:else if def.kind === 'text'}
							<textarea
								rows="4"
								value={settings.customText}
								placeholder={t.test.customTextPlaceholder}
								aria-labelledby={`${id}-label`}
								aria-describedby={`${id}-desc`}
								oninput={(e) => set('customText', e.currentTarget.value)}></textarea>
						{:else if def.kind === 'theme'}
							<div class="themes" role="radiogroup" aria-labelledby={`${id}-label`}>
								{#each themes as th (th.id)}
									{@const c = th.colors}
									<label
										class="theme"
										class:checked={settings.theme === th.id}
										style:--p-bg={c.bg}
										style:--p-surface={c.surface}
										style:--p-text={c.text}
										style:--p-dim={c.textDim}
										style:--p-accent={c.accent}
										style:--p-error={c.error}
										style:--p-caret={c.caret}
									>
										<input
											type="radio"
											name="theme"
											value={th.id}
											checked={settings.theme === th.id}
											onchange={() => set('theme', th.id)}
										/>
										<span class="preview" aria-hidden="true">
											<span class="p-ok">tuş</span><span class="p-err">l</span><span class="p-caret"
											></span><span class="p-dim">a yaz</span>
										</span>
										<span class="theme-name">
											<span class="dot" aria-hidden="true"></span>
											{th.name[lang]}
										</span>
									</label>
								{/each}
							</div>
						{/if}
					</div>
				</div>
			{/each}
		</section>
	{/each}

	<section id="group-data" aria-labelledby="h-data">
		<h2 id="h-data">{t.settings.groups.data}</h2>
		<p class="count">
			{#if resultCount === null}
				{t.common.loading}
			{:else if resultCount === 0}
				{t.settings.data.empty}
			{:else}
				{fmt(t.settings.data.count, { n: resultCount })}
			{/if}
		</p>
		<div class="row">
			<div class="text">
				<h3>{t.settings.data.export}</h3>
				<p>{t.settings.data.exportDesc}</p>
			</div>
			<div class="control">
				<button type="button" class="btn" onclick={doExport}>{t.settings.data.export}</button>
			</div>
		</div>
		<div class="row">
			<div class="text">
				<h3>{t.settings.data.clear}</h3>
				<p>{t.settings.data.clearDesc}</p>
			</div>
			<div class="control">
				<button type="button" class="btn danger" onclick={doClear}>{t.settings.data.clear}</button>
			</div>
		</div>
		<div class="row">
			<div class="text">
				<h3>{t.settings.reset}</h3>
			</div>
			<div class="control">
				<button type="button" class="btn danger" onclick={doReset}>{t.settings.reset}</button>
			</div>
		</div>
	</section>

	<p class="status" role="status" aria-live="polite">{status}</p>
</div>

<style>
	.page {
		padding: clamp(1.5rem, 6vh, 3.5rem) 0 3rem;
	}

	.toc {
		position: sticky;
		top: 0;
		z-index: 2;
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1rem;
		margin: 1.5rem 0 0.5rem;
		padding: 0.6rem 0;
		background: var(--bg);
		border-bottom: 1px solid color-mix(in srgb, var(--text-dim) 25%, transparent);
	}

	.toc a {
		color: var(--text-dim);
		text-decoration: none;
		font-size: 0.9rem;
	}

	.toc a:hover {
		color: var(--accent);
	}

	section {
		scroll-margin-top: 4rem;
		padding-top: 1.5rem;
	}

	h2 {
		margin: 1rem 0 0.25rem;
		font-size: 0.8rem;
		font-weight: 700;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: var(--accent);
	}

	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
		gap: 0.75rem 2rem;
		align-items: center;
		padding: 1.1rem 0;
		border-bottom: 1px solid color-mix(in srgb, var(--text-dim) 18%, transparent);
		scroll-margin-top: 4rem;
	}

	.row.wide {
		grid-template-columns: 1fr;
	}

	.row:target {
		box-shadow: inset 3px 0 0 var(--accent);
		padding-left: 0.75rem;
	}

	h3 {
		margin: 0;
		font-size: 1rem;
		font-weight: 600;
	}

	.text p {
		margin: 0.2rem 0 0;
		font-size: 0.9rem;
		color: var(--text-dim);
	}

	.control {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.6rem;
		min-width: 0;
	}

	/* Bölümlü seçici */
	.segmented {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		padding: 0.25rem;
		border-radius: var(--radius);
		background: var(--surface);
	}

	.segmented label,
	.segmented button {
		position: relative;
		display: inline-flex;
		align-items: center;
		padding: 0.35rem 0.75rem;
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--text-dim);
		font-size: 0.9rem;
		cursor: pointer;
		transition:
			background-color var(--dur) var(--ease),
			color var(--dur) var(--ease);
	}

	.segmented label:hover,
	.segmented button:hover {
		color: var(--text);
	}

	.segmented .checked {
		background: var(--bg);
		color: var(--accent);
		font-weight: 600;
	}

	.segmented input,
	.theme input {
		position: absolute;
		opacity: 0;
		width: 1px;
		height: 1px;
		pointer-events: none;
	}

	.segmented label:has(input:focus-visible),
	.theme:has(input:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	/* Anahtar */
	.switch {
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
		padding: 0.2rem;
		border: 0;
		background: none;
		color: var(--text-dim);
	}

	.track {
		position: relative;
		width: 2.6rem;
		height: 1.5rem;
		border-radius: 999px;
		background: var(--surface);
		border: 1px solid color-mix(in srgb, var(--text-dim) 50%, transparent);
		transition: background-color var(--dur) var(--ease);
	}

	.thumb {
		position: absolute;
		top: 2px;
		left: 2px;
		width: calc(1.5rem - 6px);
		height: calc(1.5rem - 6px);
		border-radius: 50%;
		background: var(--text-dim);
		transition:
			transform var(--dur) var(--ease),
			background-color var(--dur) var(--ease);
	}

	.switch[aria-checked='true'] .track {
		background: color-mix(in srgb, var(--accent) 30%, var(--surface));
		border-color: var(--accent);
	}

	.switch[aria-checked='true'] .thumb {
		transform: translateX(1.1rem);
		background: var(--accent);
	}

	.switch[aria-checked='true'] .state {
		color: var(--text);
	}

	.numbers {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		align-items: center;
	}

	input[type='number'],
	textarea {
		padding: 0.45rem 0.65rem;
		border-radius: var(--radius-sm);
		border: 1px solid color-mix(in srgb, var(--text-dim) 45%, transparent);
		background: var(--surface);
		color: var(--text);
	}

	input[type='number'] {
		width: 6.5rem;
		font-family: var(--font-mono);
	}

	textarea {
		width: 100%;
		resize: vertical;
		font-family: var(--font-mono);
		line-height: 1.5;
	}

	.range {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		width: 100%;
	}

	.range input {
		flex: 1;
		accent-color: var(--accent);
	}

	output {
		font-family: var(--font-mono);
		color: var(--text-dim);
		min-width: 4.5rem;
		text-align: right;
	}

	.font-sample {
		margin: 0;
		width: 100%;
		font-family: var(--font-mono);
		font-size: var(--test-font-size);
		line-height: 1.4;
		color: var(--text);
		overflow-wrap: anywhere;
	}

	.btn.small {
		padding: 0.35rem 0.75rem;
		font-size: 0.85rem;
	}

	/* Tema ızgarası */
	.themes {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
		gap: 0.75rem;
		width: 100%;
	}

	.theme {
		position: relative;
		display: flex;
		flex-direction: column;
		border-radius: var(--radius);
		overflow: hidden;
		cursor: pointer;
		border: 2px solid transparent;
		background: var(--p-bg);
		box-shadow: 0 0 0 1px color-mix(in srgb, var(--text-dim) 30%, transparent);
		transition:
			transform var(--dur) var(--ease),
			border-color var(--dur) var(--ease);
	}

	.theme:hover {
		transform: translateY(-2px);
	}

	.theme.checked {
		border-color: var(--accent);
	}

	.preview {
		display: block;
		padding: 0.9rem 0.8rem 0.6rem;
		font-family: var(--font-mono);
		font-size: 1rem;
		white-space: nowrap;
	}

	.p-ok {
		color: var(--p-text);
	}

	.p-err {
		color: var(--p-error);
		text-decoration: underline;
	}

	.p-dim {
		color: var(--p-dim);
	}

	.p-caret {
		display: inline-block;
		width: 2px;
		height: 1.1em;
		margin: 0 1px;
		vertical-align: text-bottom;
		background: var(--p-caret);
	}

	.theme-name {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		padding: 0.45rem 0.8rem;
		background: var(--p-surface);
		color: var(--p-text);
		font-size: 0.82rem;
	}

	.dot {
		flex: none;
		width: 0.6rem;
		height: 0.6rem;
		border-radius: 50%;
		background: var(--p-accent);
	}

	.count {
		margin: 0.25rem 0 0;
		color: var(--text-dim);
		font-size: 0.9rem;
	}

	.status {
		min-height: 1.5em;
		margin-top: 1.5rem;
		color: var(--accent);
	}

	@media (max-width: 720px) {
		.row {
			grid-template-columns: 1fr;
		}
	}
</style>
