<!--
	Herkese açık profil: /u/?name=<kullanıcı adı>. Statik host → prerender edilmiş kabuk; sorgu
	yalnız tarayıcıda okunur. Avatar, ad, ülke, seviye/XP, rozetler, PB'ler, son sonuçlar, takip.
	Kendi profilinde "profili düzenle".
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { fmt, getT, langFromParam } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import { account, accountUi, openSignIn, userId } from '#lib/stores/user.svelte.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import { follow, profileByUsername, unfollow, type PublicProfile } from '#lib/supabase/api.ts';
	import { levelProgress } from '#lib/supabase/boards.ts';
	import { formatAccuracy, formatDate, formatWpm, parsePbCategory } from '#lib/supabase/ranked.ts';
	import { countryFlag, countryName } from '#lib/supabase/countries.ts';
	import Avatar from '#lib/components/account/Avatar.svelte';
	import { categoryLabel, isBadgeId } from '#lib/components/account/helpers.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
	const lang = $derived(langFromParam(params.lang));
	const t = $derived(getT(lang));
	const P = $derived(t.profile);

	let name = $state<string | null>(null);
	let status = $state<'idle' | 'loading' | 'ready' | 'missing' | 'error'>('idle');
	let profile = $state<PublicProfile | null>(null);
	let followBusy = $state(false);
	let req = 0;

	// Sorgu yalnız tarayıcıda (effect SSR/prerender'da çalışmaz).
	$effect(() => {
		name = page.url.searchParams.get('name')?.trim().toLowerCase() || null;
	});

	async function load(n: string | null) {
		const my = ++req;
		if (!account.enabled) return;
		if (!n) {
			status = 'missing';
			profile = null;
			return;
		}
		status = 'loading';
		try {
			const p = await profileByUsername(n);
			if (my !== req) return;
			profile = p;
			status = p ? 'ready' : 'missing';
		} catch (err) {
			if (my !== req) return;
			console.warn('[profile]', err);
			status = 'error';
		}
	}

	// Ad, oturum (is_following) ya da kendi profilin değişince yeniden yükle.
	$effect(() => {
		void account.session?.user.id;
		void account.profile?.avatar_path;
		void account.profile?.country;
		void account.profile?.display_name;
		const n = name;
		untrack(() => void load(n));
	});

	const isSelf = $derived(!!profile && profile.id === userId());
	const prog = $derived(profile ? levelProgress(profile.xp) : null);
	const pbs = $derived(
		(profile?.personal_bests ?? [])
			.map((pb) => ({ pb, cat: parsePbCategory(pb.category) }))
			.filter((x) => x.cat)
	);
	const badges = $derived((profile?.badges ?? []).filter((b) => isBadgeId(b.badge_id)));

	async function toggleFollow() {
		const me = userId();
		if (!profile || !me) {
			openSignIn();
			return;
		}
		if (followBusy) return;
		followBusy = true;
		const was = profile.is_following;
		try {
			if (was) await unfollow(me, profile.id);
			else await follow(me, profile.id);
			profile = {
				...profile,
				is_following: !was,
				followers: profile.followers + (was ? -1 : 1)
			};
		} catch {
			toast(P.followFailed);
		} finally {
			followBusy = false;
		}
	}

	const numberFmt = $derived(new Intl.NumberFormat(lang));
</script>

<svelte:head>
	<title>{profile ? `${profile.username} — ` : ''}{P.title} — {t.meta.siteName}</title>
	<meta name="description" content={P.description} />
</svelte:head>

<div class="page">
	{#if !account.enabled}
		<p class="state">{P.disabled}</p>
	{:else if status === 'missing'}
		<div class="state">
			<p>{name ? P.notFound : P.noName}</p>
			<a class="keycap sm" href={href('/leaderboard/', lang)}>{t.leaderboard.title}</a>
		</div>
	{:else if status === 'error'}
		<div class="state" role="alert">
			<p>{P.error}</p>
			<button type="button" class="keycap sm" onclick={() => load(name)}>
				{t.leaderboard.retry}
			</button>
		</div>
	{:else if status !== 'ready' || !profile}
		<div class="state" role="status"><p>{t.common.loading}</p></div>
	{:else}
		{@const p = profile}
		<header class="head">
			<Avatar path={p.avatar_path} name={p.username} size={96} />
			<div class="who">
				<h1>
					{p.display_name ?? p.username}
					{#if p.country}
						<span
							class="flag"
							role="img"
							aria-label={countryName(p.country, lang)}
							title={countryName(p.country, lang)}
						>
							{countryFlag(p.country)}
						</span>
					{/if}
				</h1>
				<p class="handle">
					@{p.username}
					{#if p.country}<span class="sep">·</span>{countryName(p.country, lang)}{/if}
				</p>
				<p class="meta">
					<span>{fmt(P.tests, { n: numberFmt.format(p.verified_tests) })}</span>
					<span>{fmt(P.followers, { n: numberFmt.format(p.followers) })}</span>
					<span>{fmt(P.following, { n: numberFmt.format(p.following) })}</span>
					<span>{fmt(P.joined, { date: formatDate(p.created_at, lang) })}</span>
				</p>
			</div>
			<div class="actions">
				{#if isSelf}
					<button type="button" class="keycap sm" onclick={() => (accountUi.editOpen = true)}>
						{P.edit}
					</button>
				{:else}
					<button
						type="button"
						class="keycap sm"
						class:mod={!p.is_following}
						aria-pressed={account.session ? p.is_following : undefined}
						disabled={followBusy}
						onclick={toggleFollow}
					>
						{p.is_following ? P.unfollow : P.follow}
					</button>
				{/if}
			</div>
		</header>

		{#if prog}
			<section class="level panel" aria-label={P.xpBar}>
				<span class="lvl keycap" aria-hidden="true">{prog.level}</span>
				<div class="bar-wrap">
					<div class="bar-label">
						<strong>{fmt(P.level, { n: prog.level })}</strong>
						<span>
							{fmt(P.xp, { xp: numberFmt.format(p.xp), next: numberFmt.format(prog.next) })}
						</span>
					</div>
					<div
						class="bar"
						role="progressbar"
						aria-label={P.xpBar}
						aria-valuemin={prog.current}
						aria-valuemax={prog.next}
						aria-valuenow={p.xp}
					>
						<span style:inline-size="{Math.round(prog.ratio * 100)}%"></span>
					</div>
				</div>
			</section>
		{/if}

		<section aria-labelledby="h-badges">
			<h2 id="h-badges">{P.badges}</h2>
			{#if badges.length}
				<ul class="badges">
					{#each badges as b (b.badge_id)}
						<li class="badge" title={formatDate(b.awarded_at, lang)}>
							<span class="led" aria-hidden="true"></span>
							{t.badges[b.badge_id as keyof typeof t.badges]}
						</li>
					{/each}
				</ul>
			{:else}
				<p class="empty">{P.noBadges}</p>
			{/if}
		</section>

		<div class="cols">
			<section aria-labelledby="h-pbs">
				<h2 id="h-pbs">{P.personalBests}</h2>
				{#if pbs.length}
					<ul class="list">
						{#each pbs as { pb, cat } (pb.category)}
							<li>
								<span class="what">{categoryLabel(cat!, t)}</span>
								<span class="wpm">{formatWpm(pb.wpm, lang)} <small>{t.result.wpm}</small></span>
								<span class="acc">{formatAccuracy(pb.accuracy, lang)}</span>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="empty">{P.noPbs}</p>
				{/if}
			</section>

			<section aria-labelledby="h-recent">
				<h2 id="h-recent">{P.recent}</h2>
				{#if p.recent.length}
					<ul class="list">
						{#each p.recent as r (r.id)}
							<li>
								<span class="what">
									{categoryLabel(
										{ mode: r.mode, mode2: r.mode2, language: r.language, list: r.wordlist },
										t
									)}
									<time datetime={r.created_at}>{formatDate(r.created_at, lang)}</time>
								</span>
								<span class="wpm">{formatWpm(r.wpm, lang)} <small>{t.result.wpm}</small></span>
								<span class="acc">{formatAccuracy(r.accuracy, lang)}</span>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="empty">{P.noRecent}</p>
				{/if}
			</section>
		</div>
	{/if}
</div>

<style>
	.page {
		padding: clamp(1.5rem, 5vh, 3rem) 0 var(--sp-12);
		display: flex;
		flex-direction: column;
		gap: var(--sp-8);
	}

	.state {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--sp-3);
		padding: var(--sp-12) 0;
		color: var(--text-dim);
		text-align: center;
	}

	.state p {
		margin: 0;
	}

	.head {
		display: flex;
		align-items: center;
		gap: var(--sp-6);
		flex-wrap: wrap;
	}

	.who {
		flex: 1;
		min-width: 12rem;
	}

	h1 {
		margin: 0;
		font-size: clamp(var(--fs-xl), 5vw, var(--fs-2xl));
		letter-spacing: -0.015em;
		overflow-wrap: anywhere;
	}

	.flag {
		font-size: 0.7em;
		vertical-align: 0.1em;
	}

	.handle {
		margin: var(--sp-1) 0 0;
		font-family: var(--font-mono);
		color: var(--text-dim);
	}

	.sep {
		margin-inline: 0.4em;
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-1) var(--sp-4);
		margin: var(--sp-2) 0 0;
		font-size: var(--fs-sm);
		color: var(--text-dim);
	}

	.level {
		display: flex;
		align-items: center;
		gap: var(--sp-4);
		padding: var(--sp-4);
	}

	.lvl {
		--kc-h: 3rem;
		--kc-face: var(--accent-2);
		--kc-legend: var(--bg);
		--kc-edge: color-mix(in srgb, var(--accent-2) 45%, var(--keycap-edge));
		font-size: var(--fs-lg);
		font-weight: 700;
		pointer-events: none;
	}

	.bar-wrap {
		flex: 1;
		min-width: 0;
	}

	.bar-label {
		display: flex;
		justify-content: space-between;
		gap: var(--sp-2);
		margin-bottom: var(--sp-2);
		font-size: var(--fs-sm);
		color: var(--text-dim);
	}

	.bar-label strong {
		color: var(--text);
	}

	.bar {
		height: 10px;
		border-radius: 999px;
		background: var(--plate);
		box-shadow: inset 0 1px 2px color-mix(in srgb, #000 30%, transparent);
		overflow: hidden;
	}

	.bar span {
		display: block;
		block-size: 100%;
		border-radius: inherit;
		background: var(--accent);
	}

	h2 {
		margin: 0 0 var(--sp-3);
		padding-bottom: var(--sp-2);
		font-size: var(--fs-lg);
		border-bottom: 1px solid var(--line);
	}

	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.badge {
		display: inline-flex;
		align-items: center;
		gap: 0.5em;
		height: var(--key-h-sm);
		padding-inline: 0.8em;
		margin-bottom: var(--key-depth);
		border-radius: var(--radius-key);
		background: var(--surface);
		box-shadow: 0 var(--key-depth) 0 var(--keycap-edge);
		font-size: var(--fs-xs);
		font-weight: 500;
	}

	.badge .led {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--accent-2);
		box-shadow: 0 0 6px color-mix(in srgb, var(--accent-2) 60%, transparent);
	}

	.cols {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--sp-8);
	}

	.list {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.list li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto 4rem;
		align-items: baseline;
		gap: var(--sp-3);
		padding: var(--sp-2) 0;
		border-bottom: 1px solid var(--line);
		font-variant-numeric: tabular-nums;
	}

	.what {
		display: flex;
		flex-direction: column;
		min-width: 0;
		font-size: var(--fs-sm);
	}

	.what time {
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}

	.wpm {
		font-weight: 600;
		text-align: end;
	}

	.wpm small {
		font-weight: 400;
		color: var(--text-dim);
	}

	.acc {
		text-align: end;
		font-size: var(--fs-sm);
		color: var(--text-dim);
	}

	.empty {
		margin: 0;
		color: var(--text-dim);
		font-size: var(--fs-sm);
	}

	@media (max-width: 720px) {
		.cols {
			grid-template-columns: minmax(0, 1fr);
		}

		.head {
			gap: var(--sp-4);
		}
	}
</style>
