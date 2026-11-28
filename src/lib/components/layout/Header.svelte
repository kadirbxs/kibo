<script lang="ts">
	import { page } from '$app/state';
	import type { Language } from '#lib/engine/types.ts';
	import { getT } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import { openPalette } from '#lib/stores/ui.svelte.ts';

	let { lang, path }: { lang: Language; path: string } = $props();

	const t = $derived(getT(lang));
	const other: Language = $derived(lang === 'tr' ? 'en' : 'tr');

	const links = $derived([
		{ path: '/', label: t.nav.test, route: '/[[lang=lang]]' },
		{ path: '/settings/', label: t.nav.settings, route: '/[[lang=lang]]/settings' },
		{ path: '/about/', label: t.nav.about, route: '/[[lang=lang]]/about' }
	]);
</script>

<header class="chrome">
	<a class="logo" href={href('/', lang)} aria-label={t.nav.home}>
		<span class="cap" aria-hidden="true"><span>ş</span></span>
		<span class="word">tuşla</span>
	</a>

	<nav aria-label={t.nav.label}>
		<ul>
			{#each links as link (link.path)}
				<li>
					<a
						href={href(link.path, lang)}
						aria-current={page.route.id === link.route ? 'page' : undefined}
					>
						{link.label}
					</a>
				</li>
			{/each}
		</ul>
	</nav>

	<div class="tools">
		<button type="button" class="palette" onclick={openPalette} aria-label={t.palette.open}>
			<kbd>ctrl</kbd><kbd>k</kbd>
		</button>
		<a
			class="lang"
			href={href(path, other)}
			hreflang={other}
			lang={other}
			aria-label={t.nav.switchToLabel}
			data-sveltekit-reset="false"
		>
			<span aria-hidden="true">{other.toUpperCase()}</span>
		</a>
	</div>
</header>

<style>
	header {
		display: flex;
		align-items: center;
		gap: 1.5rem;
		padding: 1.25rem 0;
		flex-wrap: wrap;
	}

	.logo {
		display: inline-flex;
		align-items: center;
		gap: 0.55rem;
		color: var(--text);
		text-decoration: none;
		font-family: var(--font-mono);
		font-weight: 700;
		font-size: 1.35rem;
		letter-spacing: -0.03em;
	}

	/* Küçük bir tuş kapağı: üst yüz + kalın alt kenar. */
	.cap {
		display: inline-grid;
		place-items: center;
		width: 1.7rem;
		height: 1.7rem;
		border-radius: 7px;
		border: 2px solid var(--accent);
		border-bottom-width: 4px;
		color: var(--accent);
		font-size: 0.95rem;
		line-height: 1;
		transition: transform var(--dur) var(--ease);
	}

	.cap span {
		transform: translateY(-1px);
	}

	.logo:hover .cap {
		transform: translateY(1px);
		border-bottom-width: 3px;
	}

	nav ul {
		display: flex;
		gap: 0.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	nav a {
		display: inline-block;
		padding: 0.35rem 0.7rem;
		border-radius: 999px;
		color: var(--text-dim);
		text-decoration: none;
		font-size: 0.95rem;
		transition:
			color var(--dur) var(--ease),
			background-color var(--dur) var(--ease);
	}

	nav a:hover {
		color: var(--text);
	}

	nav a[aria-current='page'] {
		color: var(--text);
		background: var(--surface);
	}

	.tools {
		margin-left: auto;
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.palette {
		display: inline-flex;
		gap: 0.2rem;
		padding: 0.3rem 0.4rem;
		background: none;
		border: 0;
		border-radius: var(--radius-sm);
		color: var(--text-dim);
	}

	.palette:hover kbd {
		border-color: var(--accent);
	}

	.lang {
		display: inline-grid;
		place-items: center;
		min-width: 2.5rem;
		padding: 0.3rem 0.6rem;
		border-radius: var(--radius-sm);
		border: 1px solid color-mix(in srgb, var(--text-dim) 45%, transparent);
		color: var(--text-dim);
		font-family: var(--font-mono);
		font-size: 0.8rem;
		font-weight: 600;
		letter-spacing: 0.05em;
		text-decoration: none;
	}

	.lang:hover {
		color: var(--text);
		border-color: var(--accent);
	}

	@media (max-width: 560px) {
		header {
			gap: 0.75rem 1rem;
		}
		nav {
			order: 3;
			width: 100%;
		}
		nav ul {
			justify-content: space-between;
		}
		.palette {
			display: none;
		}
	}
</style>
