<script lang="ts">
	import { page } from '$app/state';
	import type { UiLocale } from '#lib/i18n/locales.ts';
	import { getT } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import { openPalette } from '#lib/stores/ui.svelte.ts';
	import Logo from './Logo.svelte';
	import GoalRing from './GoalRing.svelte';
	import LocaleMenu from './LocaleMenu.svelte';
	import AccountButton from '#lib/components/account/AccountButton.svelte';

	let { lang, path }: { lang: UiLocale; path: string } = $props();

	const t = $derived(getT(lang));

	type Icon = 'test' | 'stats' | 'lessons' | 'leaderboard' | 'settings';

	const ICONS: Record<Icon, string> = {
		test: 'M4 7h16a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zM7 10.5h.01M10.5 10.5h.01M14 10.5h.01M17.5 10.5h.01M8 14h8',
		stats: 'M5 20v-7M12 20V5M19 20v-11M3 20h18',
		lessons:
			'M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13',
		leaderboard:
			'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3',
		settings: 'M4 6h9M17 6h3M15 4v4M4 12h3M11 12h9M9 10v4M4 18h11M19 18h1M17 16v4'
	};

	const links = $derived<{ path: string; label: string; route: string; icon: Icon }[]>([
		{ path: '/', label: t.ui.nav.test, route: '/[[lang=lang]]', icon: 'test' },
		{ path: '/stats/', label: t.ui.nav.stats, route: '/[[lang=lang]]/stats', icon: 'stats' },
		{
			path: '/lessons/',
			label: t.ui.nav.lessons,
			route: '/[[lang=lang]]/lessons',
			icon: 'lessons'
		},
		{
			path: '/leaderboard/',
			label: t.ui.nav.leaderboard,
			route: '/[[lang=lang]]/leaderboard',
			icon: 'leaderboard'
		},
		{
			path: '/settings/',
			label: t.ui.nav.settings,
			route: '/[[lang=lang]]/settings',
			icon: 'settings'
		}
	]);

	function isCurrent(route: string): boolean {
		const id = page.route.id ?? '';
		if (route === '/[[lang=lang]]') return id === route;
		return id === route || id.startsWith(route + '/');
	}
</script>

<header class="chrome">
	<a class="brand" href={href('/', lang)} aria-label={t.nav.home}>
		<Logo size={34} />
		<span class="word" aria-hidden="true">kibo</span>
	</a>

	<nav aria-label={t.nav.label}>
		<ul>
			{#each links as link (link.path)}
				<li>
					<a
						class="keycap quiet homing sm nav-key"
						href={href(link.path, lang)}
						aria-current={isCurrent(link.route) ? 'page' : undefined}
					>
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[link.icon]} /></svg>
						<span class="label">{link.label}</span>
					</a>
				</li>
			{/each}
		</ul>
	</nav>

	<div class="tools">
		<GoalRing {lang} />
		<button
			type="button"
			class="keycap quiet sm palette"
			onclick={openPalette}
			aria-label={t.palette.open}
			title={t.palette.open}
		>
			<span aria-hidden="true">ctrl k</span>
		</button>
		<LocaleMenu {lang} {path} />
		<AccountButton {lang} />
	</div>
</header>

<style>
	header {
		display: flex;
		align-items: center;
		gap: var(--sp-4) var(--sp-6);
		padding: var(--sp-4) 0;
		flex-wrap: wrap;
	}

	.brand {
		display: inline-flex;
		align-items: center;
		gap: var(--sp-2);
		min-height: 44px;
		color: var(--text);
		text-decoration: none;
		border-radius: var(--radius-key);
	}

	.word {
		font-size: var(--fs-lg);
		font-weight: 600;
		letter-spacing: -0.02em;
	}

	/* Logo tuşu da dokununca çöker. */
	.brand :global(.logo-cap) {
		transition: transform var(--dur-key) var(--ease-key);
	}

	.brand:active :global(.logo-cap) {
		transform: translateY(1.5px);
	}

	nav ul {
		display: flex;
		gap: 6px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.nav-key svg {
		width: 1.15em;
		height: 1.15em;
	}

	.tools {
		margin-inline-start: auto;
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.palette span {
		font-variant-numeric: tabular-nums;
	}

	@media (max-width: 720px) {
		/* Dar ekranda yalnızca ikon; ad ekran okuyucuya kalır. */
		.nav-key .label {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip: rect(0 0 0 0);
			white-space: nowrap;
		}

		.nav-key {
			padding: 0;
			width: var(--kc-h);
		}

		.nav-key svg {
			width: 1.3em;
			height: 1.3em;
		}
	}

	@media (max-width: 560px) {
		header {
			gap: var(--sp-3);
		}

		.palette {
			display: none;
		}

		nav {
			order: 3;
			width: 100%;
		}

		nav ul {
			justify-content: space-between;
		}

		nav li {
			flex: 1;
		}

		.nav-key {
			width: 100%;
		}
	}

	@media (hover: none) {
		.palette {
			display: none;
		}
	}
</style>
