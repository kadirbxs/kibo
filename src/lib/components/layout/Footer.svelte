<script lang="ts">
	import type { Language } from '#lib/engine/types.ts';
	import { getT } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';

	let { lang }: { lang: Language } = $props();
	const t = $derived(getT(lang));
</script>

<footer class="chrome">
	<p class="tagline">{t.footer.madeWith}</p>
	<ul>
		<li>
			<a href="https://github.com/kadirbxs/tusla" rel="noopener" aria-label={t.footer.githubLabel}>
				{t.footer.github}
			</a>
		</li>
		<li><a href={href('/privacy/', lang)}>{t.footer.privacy}</a></li>
	</ul>
</footer>

<style>
	footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem 1.5rem;
		padding: 1.5rem 0 1.75rem;
		font-size: 0.85rem;
		color: var(--text-dim);
	}

	.tagline {
		margin: 0;
	}

	ul {
		display: flex;
		gap: 1.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		color: var(--text-dim);
		text-decoration: none;
	}

	a:hover {
		color: var(--text);
		text-decoration: underline;
	}
</style>
