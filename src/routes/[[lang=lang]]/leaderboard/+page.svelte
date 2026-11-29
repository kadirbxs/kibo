<!--
	Liderlik tablosu: sekmeler (tüm zamanlar / günlük / haftalık) + filtreler (mod, dil, liste,
	cihaz, ülke) → `leaderboard` RPC. Filtreler adres sorgusunda tutulur (paylaşılabilir link);
	sorgu yalnız tarayıcıda okunur (prerender kabuğu). Kendi sıran altta yapışkan satırda.
-->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { replaceState } from '$app/navigation';
	import { fmt, getT, langFromParam } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import { settings } from '#lib/stores/settings.svelte.ts';
	import { account, openSignIn } from '#lib/stores/user.svelte.ts';
	import { TYPING_LANGUAGES, getTypingLanguage } from '#lib/data/languages.ts';
	import { leaderboard, type LeaderboardRow } from '#lib/supabase/api.ts';
	import {
		LEADERBOARD_MIN_ACCURACY,
		LEADERBOARD_MIN_VERIFIED,
		PLATFORMS
	} from '#lib/supabase/boards.ts';
	import {
		LEADERBOARD_MODES,
		LEADERBOARD_PERIODS,
		defaultLeaderboardFilters,
		filtersFromQuery,
		filtersToQuery,
		formatAccuracy,
		formatDate,
		formatRank,
		formatWpm,
		leaderboardBoard,
		leaderboardPeriod,
		type LeaderboardFilters
	} from '#lib/supabase/ranked.ts';
	import { currentPlatform } from '#lib/supabase/ranked-flow.ts';
	import { countryFlag, countryName } from '#lib/supabase/countries.ts';
	import Avatar from '#lib/components/account/Avatar.svelte';
	import CountryPicker from '#lib/components/account/CountryPicker.svelte';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
	const lang = $derived(langFromParam(params.lang));
	const t = $derived(getT(lang));
	const L = $derived(t.leaderboard);

	const PAGE = 50;

	let filters = $state<LeaderboardFilters>(defaultLeaderboardFilters(settings, 'desktop'));
	let page = $state(0);
	let status = $state<'idle' | 'loading' | 'ready' | 'error'>('idle');
	let rows = $state.raw<LeaderboardRow[]>([]);
	let self = $state.raw<LeaderboardRow | null>(null);
	let mounted = $state(false);
	let req = 0;

	onMount(() => {
		const fallback = defaultLeaderboardFilters(settings, currentPlatform());
		filters = filtersFromQuery(new URLSearchParams(location.search), fallback);
		const p = Number(new URLSearchParams(location.search).get('page'));
		page = Number.isInteger(p) && p > 1 ? p - 1 : 0;
		mounted = true;
	});

	const langInfo = $derived(getTypingLanguage(filters.language));
	const has1k = $derived(langInfo?.sizes.includes('1k') ?? false);

	async function load() {
		const my = ++req;
		const board = leaderboardBoard(filters);
		if (!board || !account.enabled) {
			status = 'ready';
			rows = [];
			self = null;
			return;
		}
		status = 'loading';
		try {
			const res = await leaderboard({
				board,
				period: leaderboardPeriod(filters.period),
				country: filters.country,
				limit: PAGE,
				offset: page * PAGE
			});
			if (my !== req) return;
			rows = res.rows;
			self = res.self;
			status = 'ready';
		} catch (err) {
			if (my !== req) return;
			console.warn('[leaderboard]', err);
			status = 'error';
		}
	}

	// Filtre / sayfa / oturum değişince yeniden yükle ve adresi güncelle.
	$effect(() => {
		if (!mounted) return;
		const q = filtersToQuery(filters) + (page > 0 ? `&page=${page + 1}` : '');
		void account.session?.user.id;
		untrack(() => {
			try {
				replaceState(`?${q}`, {});
			} catch {
				/* yönlendirici hazır değil */
			}
			void load();
		});
	});

	function setFilter<K extends keyof LeaderboardFilters>(key: K, value: LeaderboardFilters[K]) {
		filters = { ...filters, [key]: value };
		page = 0;
	}

	function setLanguage(code: string) {
		const info = getTypingLanguage(code);
		filters = {
			...filters,
			language: code,
			wordlist: filters.wordlist === '1k' && !info?.sizes.includes('1k') ? '200' : filters.wordlist
		};
		page = 0;
	}

	const selfVisible = $derived(!!self && rows.some((r) => r.is_self));
	const resetNote = $derived(
		filters.period === 'day' ? L.resetsDaily : filters.period === 'week' ? L.resetsWeekly : ''
	);
	const langOptions = $derived(
		TYPING_LANGUAGES.filter((l) => l.sizes.includes('200') || l.sizes.includes('1k'))
	);

	function profileHref(name: string) {
		return href(`/u/?name=${encodeURIComponent(name)}`, lang);
	}
</script>

<svelte:head>
	<title>{L.title} — {t.meta.siteName}</title>
	<meta name="description" content={L.description} />
</svelte:head>

<div class="page">
	<header class="intro">
		<h1>{L.title}</h1>
		<p class="lead">
			{fmt(L.lead, { n: LEADERBOARD_MIN_VERIFIED, acc: LEADERBOARD_MIN_ACCURACY })}
		</p>
	</header>

	{#if !account.enabled}
		<p class="state">{L.disabled}</p>
	{:else}
		<div class="controls">
			<div class="plate periods" role="group" aria-label={L.periodsLabel}>
				{#each LEADERBOARD_PERIODS as p (p)}
					<button
						type="button"
						class="keycap quiet homing sm"
						aria-pressed={filters.period === p}
						onclick={() => setFilter('period', p)}
					>
						{L.periods[p]}
					</button>
				{/each}
			</div>

			<fieldset class="filters">
				<legend class="visually-hidden">{L.filters}</legend>
				<div class="plate seg" role="group" aria-label={L.mode}>
					{#each LEADERBOARD_MODES as m (m)}
						<button
							type="button"
							class="keycap quiet homing sm"
							aria-pressed={filters.mode === m}
							onclick={() => setFilter('mode', m)}
						>
							{L.modes[m as keyof typeof L.modes]}
						</button>
					{/each}
				</div>

				<label class="select">
					<span>{L.language}</span>
					<select value={filters.language} onchange={(e) => setLanguage(e.currentTarget.value)}>
						{#each langOptions as l (l.code)}
							<option value={l.code}>{l.nativeName}</option>
						{/each}
					</select>
				</label>

				<div class="plate seg" role="group" aria-label={L.wordlist}>
					{#each ['200', '1k'] as const as w (w)}
						<button
							type="button"
							class="keycap quiet homing sm"
							aria-pressed={filters.wordlist === w}
							disabled={w === '1k' && !has1k}
							onclick={() => setFilter('wordlist', w)}
						>
							{w}
						</button>
					{/each}
				</div>

				<div class="plate seg" role="group" aria-label={L.device}>
					{#each PLATFORMS as d (d)}
						<button
							type="button"
							class="keycap quiet homing sm"
							aria-pressed={filters.platform === d}
							onclick={() => setFilter('platform', d)}
						>
							{L.devices[d]}
						</button>
					{/each}
				</div>

				<div class="country">
					<CountryPicker
						{t}
						{lang}
						label={L.country}
						noneLabel={L.allCountries}
						value={filters.country}
						onchange={(c) => setFilter('country', c)}
					/>
				</div>
			</fieldset>
			{#if resetNote}<p class="reset-note">{resetNote}</p>{/if}
		</div>

		<div class="board" aria-busy={status === 'loading'}>
			{#if status === 'error'}
				<div class="state" role="alert">
					<p>{L.error}</p>
					<button type="button" class="keycap sm" onclick={load}>{L.retry}</button>
				</div>
			{:else if status === 'ready' && rows.length === 0}
				<div class="state">
					<p>{L.empty}</p>
					{#if !account.session}
						<button type="button" class="keycap mod sm" onclick={openSignIn}>{L.signInCta}</button>
					{/if}
				</div>
			{:else}
				<table>
					<thead>
						<tr>
							<th scope="col" class="rank">{L.rank}</th>
							<th scope="col" class="user">{L.user}</th>
							<th scope="col" class="num">{L.wpm}</th>
							<th scope="col" class="num acc">{L.accuracy}</th>
							<th scope="col" class="date">{L.date}</th>
						</tr>
					</thead>
					<tbody>
						{#if status !== 'ready'}
							{#each { length: 8 } as _, i (i)}
								<tr class="skeleton" aria-hidden="true">
									<td colspan="5"><span></span></td>
								</tr>
							{/each}
						{:else}
							{#each rows as r (r.user_id)}
								{@render row(r)}
							{/each}
						{/if}
					</tbody>
					{#if status === 'ready' && self && !selfVisible}
						<tfoot>
							{@render row(self)}
						</tfoot>
					{/if}
				</table>
				{#if status === 'ready' && account.session && !self}
					<p class="not-ranked">{L.notRankedYet}</p>
				{/if}
			{/if}
		</div>

		{#if status === 'ready' && (page > 0 || rows.length >= PAGE)}
			<nav class="pager" aria-label={L.pagination}>
				<button type="button" class="keycap sm" disabled={page === 0} onclick={() => (page -= 1)}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
					{L.prev}
				</button>
				<span aria-current="page">{fmt(L.page, { n: page + 1 })}</span>
				<button
					type="button"
					class="keycap sm"
					disabled={rows.length < PAGE}
					onclick={() => (page += 1)}
				>
					{L.next}
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
				</button>
			</nav>
		{/if}
	{/if}
</div>

{#snippet row(r: LeaderboardRow)}
	<tr class:me={r.is_self} class:top={r.rank <= 3}>
		<td class="rank" data-rank={r.rank <= 3 ? r.rank : undefined}>{formatRank(r.rank, lang)}</td>
		<td class="user">
			<div class="who">
				<a href={profileHref(r.username)}>
					<Avatar path={r.avatar_path} name={r.username} size={28} />
					<span class="uname">{r.username}</span>
				</a>
				{#if r.country}
					<span
						class="flag"
						title={countryName(r.country, lang)}
						role="img"
						aria-label={countryName(r.country, lang)}
					>
						{countryFlag(r.country)}
					</span>
				{/if}
				{#if r.is_self}<span class="you">{L.you}</span>{/if}
			</div>
		</td>
		<td class="num wpm">{formatWpm(r.wpm, lang)}</td>
		<td class="num acc">{formatAccuracy(r.accuracy, lang)}</td>
		<td class="date"><time datetime={r.created_at}>{formatDate(r.created_at, lang)}</time></td>
	</tr>
{/snippet}

<style>
	.page {
		padding: clamp(1.5rem, 5vh, 3rem) 0 var(--sp-12);
	}

	.intro {
		max-width: 62ch;
		margin-bottom: var(--sp-6);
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

	.controls {
		display: flex;
		flex-direction: column;
		gap: var(--sp-3);
		margin-bottom: var(--sp-6);
	}

	.periods {
		align-self: flex-start;
	}

	.filters {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--sp-3);
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}

	.select {
		display: flex;
		flex-direction: column;
		gap: 2px;
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}

	select {
		height: var(--key-h-sm);
		padding-inline: 0.6em;
		margin-bottom: var(--key-depth);
		border: 0;
		border-radius: var(--radius-key);
		background: var(--surface);
		box-shadow: 0 var(--key-depth) 0 var(--keycap-edge);
		color: var(--text);
		font-size: var(--fs-sm);
	}

	.country {
		width: min(16rem, 100%);
	}

	.country :global(.label) {
		font-weight: 400;
		font-size: var(--fs-xs);
		color: var(--text-dim);
		margin-bottom: 2px;
	}

	.country :global(.toggle) {
		--kc-h: var(--key-h-sm);
		font-size: var(--fs-sm);
	}

	.country :global(.panel) {
		position: absolute;
		inset-inline: 0;
		z-index: var(--z-overlay);
		box-shadow: 0 8px 24px rgb(0 0 0 / 0.3);
		background: var(--surface);
	}

	.reset-note {
		margin: 0;
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}

	.board {
		border-radius: var(--radius);
		background: color-mix(in srgb, var(--surface) 55%, var(--bg));
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}

	th {
		padding: var(--sp-3) var(--sp-4);
		font-size: var(--fs-xs);
		font-weight: 500;
		color: var(--legend-dim);
		text-align: start;
		text-transform: lowercase;
		border-bottom: 1px solid var(--line);
	}

	td {
		padding: var(--sp-2) var(--sp-4);
		border-bottom: 1px solid var(--line);
		vertical-align: middle;
	}

	tbody tr:last-child td {
		border-bottom: 0;
	}

	.num {
		text-align: end;
	}

	th.num {
		text-align: end;
	}

	.rank {
		width: 4.5rem;
		color: var(--text-dim);
		font-family: var(--font-mono);
		font-size: var(--fs-sm);
	}

	th.rank {
		font-family: var(--font-ui);
		font-size: var(--fs-xs);
	}

	td.rank[data-rank] {
		color: var(--accent-2);
		font-weight: 600;
	}

	.user {
		min-width: 0;
	}

	.who {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
	}

	.user a {
		display: inline-flex;
		align-items: center;
		gap: var(--sp-2);
		min-width: 0;
		min-height: 36px;
		color: var(--text);
		text-decoration: none;
		font-weight: 500;
	}

	.user a:hover .uname {
		text-decoration: underline;
	}

	.uname {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.flag {
		font-size: 1.05em;
		line-height: 1;
	}

	.you {
		padding: 1px 6px;
		border-radius: var(--radius-sm);
		background: var(--accent);
		color: var(--on-accent);
		font-size: var(--fs-xs);
		font-weight: 600;
	}

	.wpm {
		font-weight: 600;
		font-size: var(--fs-md);
	}

	.acc,
	.date {
		color: var(--text-dim);
		font-size: var(--fs-sm);
	}

	.date {
		width: 8rem;
		text-align: end;
	}

	th.date {
		text-align: end;
	}

	tr.me td {
		background: color-mix(in srgb, var(--accent) 10%, transparent);
	}

	tfoot tr.me td {
		position: sticky;
		inset-block-end: 0;
		z-index: 1;
		background: color-mix(in srgb, var(--accent) 14%, var(--surface));
		border-top: 2px solid var(--accent);
		border-bottom: 0;
	}

	.skeleton span {
		display: block;
		height: 1.25rem;
		margin-block: 0.4rem;
		border-radius: var(--radius-sm);
		background: linear-gradient(
			90deg,
			var(--surface-sunk) 0%,
			var(--surface) 50%,
			var(--surface-sunk) 100%
		);
		background-size: 200% 100%;
		animation: shimmer 1.4s linear infinite;
	}

	@keyframes shimmer {
		to {
			background-position: -200% 0;
		}
	}

	.state {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--sp-3);
		padding: var(--sp-12) var(--sp-4);
		text-align: center;
		color: var(--text-dim);
	}

	.state p {
		margin: 0;
	}

	.not-ranked {
		margin: 0;
		padding: var(--sp-3) var(--sp-4);
		border-top: 1px solid var(--line);
		font-size: var(--fs-sm);
		color: var(--text-dim);
	}

	.pager {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--sp-4);
		margin-top: var(--sp-4);
		font-size: var(--fs-sm);
		color: var(--text-dim);
	}

	@media (max-width: 640px) {
		.date {
			display: none;
		}

		th,
		td {
			padding-inline: var(--sp-2);
		}

		.rank {
			width: 3.5rem;
		}
	}

	@media (max-width: 420px) {
		.acc {
			display: none;
		}
	}
</style>
