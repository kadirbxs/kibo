<script lang="ts">
	import { onMount } from 'svelte';
	import { fmt, getT, langFromParam } from '#lib/i18n/index.ts';
	import { playError, playKey } from '#lib/audio/sounds.ts';
	import { listResults } from '#lib/stores/history.ts';
	import DataControls from '#lib/components/stats/DataControls.svelte';
	import GoalSetting from '#lib/components/stats/GoalSetting.svelte';
	import AccountSettings from '#lib/components/account/AccountSettings.svelte';
	import { resetSettings, settings, type Settings } from '#lib/stores/settings.svelte.ts';
	import {
		availableOptions,
		optionLabel,
		settingLabel,
		SETTING_DEFS,
		SETTING_GROUPS,
		type SettingDef
	} from '#lib/stores/settings-schema.ts';
	import { themes } from '#lib/themes/index.ts';
	import { getTypingLanguage, hasWordlist, typingLanguageLabel } from '#lib/data/languages.ts';
	import { openLanguagePicker } from '#lib/stores/ui.svelte.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
	const lang = $derived(langFromParam(params.lang));
	const t = $derived(getT(lang));

	let resultCount = $state<number | null>(null);
	let status = $state('');
	/** Görünür bölüm (yan menüde işaretlenir). */
	let activeGroup = $state<string>(SETTING_GROUPS[0]);

	const groups = $derived([...SETTING_GROUPS, 'data' as const, 'account' as const]);

	onMount(() => {
		void refreshCount();
		if (typeof IntersectionObserver === 'undefined') return;
		// Ekranın üst üçte birine giren bölüm etkin sayılır.
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries) {
					if (e.isIntersecting) activeGroup = e.target.id.replace(/^group-/, '');
				}
			},
			{ rootMargin: '-10% 0px -65% 0px' }
		);
		for (const el of document.querySelectorAll('section[id^="group-"]')) io.observe(el);
		return () => io.disconnect();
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
	<header class="intro">
		<h1>{t.settings.title}</h1>
		<p class="lead">{t.settings.intro}</p>
	</header>

	<div class="layout">
		<nav class="side" aria-label={t.ui.settingsSections}>
			<ul>
				{#each groups as g (g)}
					<li>
						<a
							class="side-link"
							href={`#group-${g}`}
							aria-current={activeGroup === g ? 'true' : undefined}
						>
							{t.settings.groups[g]}
						</a>
					</li>
				{/each}
			</ul>
		</nav>

		<div class="sections">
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
										class="keycap sm switch"
										class:is-down={on}
										aria-checked={on}
										aria-labelledby={`${id}-label`}
										aria-describedby={`${id}-desc`}
										onclick={() => set(def.key, !on)}
									>
										<span class="led" aria-hidden="true"></span>
										<span class="state">{on ? t.settings.on : t.settings.off}</span>
									</button>
								{:else if def.kind === 'enum' && def.key === 'language'}
									{@const info = getTypingLanguage(settings.language)}
									<!-- 38+ dil: çip yerine aranabilir seçici -->
									<button
										type="button"
										class="keycap sm lang-btn"
										aria-haspopup="dialog"
										aria-labelledby={`${id}-label ${id}-current`}
										aria-describedby={`${id}-desc`}
										onclick={openLanguagePicker}
									>
										<span id={`${id}-current`} class="mono">
											{typingLanguageLabel(settings.language, settings.wordlist)}
										</span>
										{#if info}
											<span class="native" lang={info.code} dir={info.dir}>{info.nativeName}</span>
										{/if}
										<span aria-hidden="true">▾</span>
									</button>
								{:else if def.kind === 'enum'}
									<div
										class="plate"
										role="radiogroup"
										aria-labelledby={`${id}-label`}
										aria-describedby={`${id}-desc`}
									>
										{#each availableOptions(def.key, def.options, settings) as opt (opt)}
											<label
												class="keycap quiet homing sm"
												class:is-down={settings[def.key] === opt}
											>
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
										<button type="button" class="keycap sm" onclick={previewSound}>
											<svg viewBox="0 0 24 24" aria-hidden="true">
												<path d="M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 0 1 0 6" />
											</svg>
											{t.settings.previewSound}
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
												<div class="plate" role="group" aria-labelledby={`${id}-label`}>
													{#each def.presets as v (v)}
														<button
															type="button"
															class="keycap quiet homing sm num"
															aria-pressed={settings[def.key] === v}
															onclick={() => set(def.key, v)}
														>
															{v}
														</button>
													{/each}
												</div>
											{/if}
											<input
												class="field num"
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
										class="field"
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
												class="swatch"
												class:checked={settings.theme === th.id}
												style:--p-bg={c.bg}
												style:--p-surface={c.surface}
												style:--p-edge={c.keycapEdge}
												style:--p-text={c.text}
												style:--p-accent={c.accent}
												style:--p-accent2={c.accent2}
											>
												<input
													type="radio"
													name="theme"
													value={th.id}
													checked={settings.theme === th.id}
													onchange={() => set('theme', th.id)}
												/>
												<!-- Renk takımı: legend tuşu, mod tuşu, vurgu tuşu -->
												<span class="caps" aria-hidden="true">
													<span class="cap">ş</span>
													<span class="cap mod"></span>
													<span class="cap alt"></span>
												</span>
												<span class="swatch-name">{th.name[lang]}</span>
											</label>
										{/each}
									</div>
								{/if}
							</div>
						</div>
					{/each}
					{#if group === 'behavior'}
						<div class="row" id="setting-dailyGoal">
							<div class="text">
								<h3 id="setting-dailyGoal-label">{t.goal.title}</h3>
								<p id="setting-dailyGoal-desc">{t.goal.desc}</p>
							</div>
							<div class="control">
								<GoalSetting {t} labelledby="setting-dailyGoal-label" />
							</div>
						</div>
					{/if}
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
				<p class="data-desc">{t.data.desc}</p>
				<DataControls {t} onchange={refreshCount} />
				<div class="row">
					<div class="text">
						<h3>{t.settings.reset}</h3>
					</div>
					<div class="control">
						<button type="button" class="keycap sm danger" onclick={doReset}>
							{t.settings.reset}
						</button>
					</div>
				</div>
			</section>

			<section id="group-account" aria-labelledby="h-account">
				<h2 id="h-account">{t.settings.groups.account}</h2>
				<AccountSettings {t} {lang} />
			</section>

			<p class="status" role="status" aria-live="polite">{status}</p>
		</div>
	</div>
</div>

<style>
	.page {
		padding: clamp(1.5rem, 5vh, 3rem) 0 var(--sp-12);
	}

	.intro {
		max-width: 60ch;
		margin-bottom: var(--sp-8);
	}

	h1 {
		margin: 0 0 var(--sp-2);
		font-size: clamp(var(--fs-xl), 5vw, var(--fs-2xl));
		letter-spacing: -0.015em;
	}

	.lead {
		margin: 0;
		color: var(--text-dim);
	}

	.layout {
		display: grid;
		grid-template-columns: 11rem minmax(0, 1fr);
		gap: var(--sp-12);
		align-items: start;
	}

	/* — yan menü — */
	.side {
		position: sticky;
		top: var(--sp-6);
	}

	.side ul {
		display: flex;
		flex-direction: column;
		gap: 2px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.side-link {
		display: flex;
		align-items: center;
		min-height: 40px;
		padding: 0 var(--sp-3);
		border-radius: var(--radius-sm);
		color: var(--text-dim);
		text-decoration: none;
		font-weight: 500;
		transition:
			color var(--dur) var(--ease),
			background-color var(--dur) var(--ease);
	}

	.side-link:hover {
		color: var(--text);
	}

	.side-link[aria-current='true'] {
		color: var(--text);
		background: color-mix(in srgb, var(--surface) 60%, transparent);
		box-shadow: inset 3px 0 0 var(--accent);
	}

	/* — bölümler — */
	section {
		scroll-margin-top: var(--sp-6);
	}

	section + section {
		margin-top: var(--sp-12);
	}

	h2 {
		margin: 0 0 var(--sp-2);
		padding-bottom: var(--sp-3);
		font-size: var(--fs-lg);
		border-bottom: 1px solid var(--line);
	}

	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
		gap: var(--sp-3) var(--sp-8);
		align-items: center;
		padding: var(--sp-4) 0;
		border-bottom: 1px solid var(--line);
		scroll-margin-top: var(--sp-6);
	}

	.row.wide {
		grid-template-columns: minmax(0, 1fr);
	}

	.row:target {
		box-shadow: inset 3px 0 0 var(--accent);
		padding-inline-start: var(--sp-3);
	}

	h3 {
		margin: 0;
		font-size: var(--fs-md);
	}

	h3::first-letter {
		text-transform: uppercase;
	}

	.text p {
		margin: var(--sp-1) 0 0;
		font-size: var(--fs-sm);
		color: var(--text-dim);
		max-width: 60ch;
	}

	.control {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sp-2);
		min-width: 0;
	}

	/* Radyo düğmesi görünmez; tuş kapağı onun etiketi. */
	.control input[type='radio'] {
		position: absolute;
		opacity: 0;
		width: 1px;
		height: 1px;
		pointer-events: none;
	}

	.control label:has(input:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.switch {
		min-width: 6rem;
		justify-content: flex-start;
	}

	.numbers {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-2);
		align-items: center;
	}

	.num {
		font-variant-numeric: tabular-nums;
	}

	.field {
		min-height: var(--key-h);
		padding: 0.45rem 0.65rem;
		border-radius: var(--radius-sm);
		border: 1px solid var(--line);
		background: var(--plate);
		color: var(--text);
	}

	input.field {
		width: 6.5rem;
	}

	textarea.field {
		width: 100%;
		resize: vertical;
		font-family: var(--font-mono);
		line-height: 1.5;
	}

	.range {
		display: flex;
		align-items: center;
		gap: var(--sp-3);
		width: 100%;
	}

	.range input {
		flex: 1;
		min-height: 44px;
		accent-color: var(--accent);
	}

	output {
		color: var(--text-dim);
		min-width: 4.5rem;
		text-align: end;
		font-variant-numeric: tabular-nums;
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

	/* — renk takımları — */
	.themes {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
		gap: var(--sp-3);
		width: 100%;
	}

	.swatch {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
		padding: var(--sp-3) var(--sp-3) var(--sp-2);
		border-radius: var(--radius);
		background: var(--p-bg);
		color: var(--p-text);
		cursor: pointer;
		box-shadow: 0 0 0 1px var(--line);
		transition: box-shadow var(--dur) var(--ease);
	}

	.swatch:hover {
		box-shadow: 0 0 0 1px var(--text-dim);
	}

	.swatch.checked {
		box-shadow:
			0 0 0 2px var(--bg),
			0 0 0 4px var(--accent);
	}

	.caps {
		display: flex;
		gap: 5px;
	}

	.cap {
		display: grid;
		place-items: center;
		width: 2rem;
		height: 1.8rem;
		border-radius: 5px;
		background: var(--p-surface);
		box-shadow: 0 3px 0 var(--p-edge);
		margin-bottom: 3px;
		font-size: var(--fs-sm);
		font-weight: 600;
		color: var(--p-text);
		transition: transform var(--dur-key) var(--ease-key);
	}

	.cap.mod {
		width: 2.6rem;
		background: var(--p-accent);
		box-shadow: 0 3px 0 color-mix(in srgb, var(--p-accent) 45%, var(--p-edge));
	}

	.cap.alt {
		background: var(--p-accent2);
		box-shadow: 0 3px 0 color-mix(in srgb, var(--p-accent2) 45%, var(--p-edge));
	}

	/* Seçili renk takımının tuşları çöker. */
	.swatch.checked .cap {
		transform: translateY(2px);
		box-shadow: 0 1px 0 var(--p-edge);
	}

	.swatch-name {
		display: block;
		font-size: var(--fs-sm);
		line-height: 1.3;
	}

	.swatch-name::first-letter {
		text-transform: uppercase;
	}

	.data-desc {
		margin: var(--sp-2) 0 0;
		max-width: 60ch;
		font-size: var(--fs-sm);
		color: var(--text-dim);
	}

	.count {
		margin: var(--sp-2) 0 0;
		color: var(--text-dim);
		font-size: var(--fs-sm);
	}

	.status {
		min-height: 1.5em;
		margin-top: var(--sp-6);
		color: var(--accent);
	}

	/* — tek sütun — */
	@media (max-width: 900px) {
		.layout {
			grid-template-columns: minmax(0, 1fr);
			gap: var(--sp-6);
		}

		.side {
			position: static;
		}

		.side ul {
			flex-direction: row;
			flex-wrap: wrap;
			gap: var(--sp-1) var(--sp-2);
		}

		.side-link {
			min-height: 44px;
			background: color-mix(in srgb, var(--surface) 45%, transparent);
		}

		.side-link[aria-current='true'] {
			box-shadow: inset 0 -2px 0 var(--accent);
		}
	}

	@media (max-width: 640px) {
		.row {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	.lang-btn {
		gap: var(--sp-2);
	}

	.lang-btn .mono {
		font-family: var(--font-mono);
	}

	.lang-btn .native {
		color: var(--legend-dim);
		font-size: var(--fs-sm);
		unicode-bidi: isolate;
	}
</style>
