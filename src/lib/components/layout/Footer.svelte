<script lang="ts">
	import type { Language } from '#lib/engine/types.ts';
	import { getT } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';

	let { lang }: { lang: Language } = $props();
	const t = $derived(getT(lang));
</script>

<footer class="chrome">
	<p class="note">{t.ui.footerNote}</p>
	<ul>
		<li><a href={href('/about/', lang)}>{t.ui.nav.about}</a></li>
		<li><a href={href('/privacy/', lang)}>{t.ui.nav.privacy}</a></li>
		<li>
			<a href="https://github.com/kadirbxs/tusla" rel="noopener" aria-label={t.footer.githubLabel}>
				{t.footer.github}
			</a>
		</li>
	</ul>
</footer>

<style>
	footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-2) var(--sp-6);
		padding: var(--sp-6) 0 var(--sp-8);
		border-top: 1px solid var(--line);
		font-size: var(--fs-sm);
		color: var(--text-dim);
	}

	.note {
		margin: 0;
	}

	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--sp-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		color: var(--text-dim);
		text-decoration: none;
	}

	a:hover {
		color: var(--text);
		text-decoration: underline;
	}
</style>
