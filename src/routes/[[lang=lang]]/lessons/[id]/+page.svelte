<script lang="ts">
	import { fmt, getT, langFromParam } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import LessonRunner from '#lib/components/lessons/LessonRunner.svelte';
	import { lessonTitle } from '#lib/lessons/index.ts';
	import { lessonNumber, shortTitle } from '#lib/components/lessons/course.ts';
	import type { PageProps } from './$types';

	let { data, params }: PageProps = $props();
	const lang = $derived(langFromParam(params.lang));
	const t = $derived(getT(lang));
	const L = $derived(t.lessons);
	const lesson = $derived(data.lesson);
	const title = $derived(shortTitle(lessonTitle(lesson, lang)));
	const pageTitle = $derived(
		`${fmt(L.lessonN, { n: lessonNumber(lesson) })}: ${title} (${t.keyboard.layouts[lesson.layout]}) — ${t.meta.siteName}`
	);
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={L.metaDescription} />
</svelte:head>

<div class="lesson-page">
	<header class="head">
		<a class="back" href={href('/lessons/', lang)}>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H6M11 6l-6 6 6 6" /></svg>
			{L.backToMap}
		</a>
		<p class="eyebrow">
			{fmt(L.lessonN, { n: lessonNumber(lesson) })}, {t.keyboard.layouts[lesson.layout]}
		</p>
		<h1>{title}</h1>
		<div class="info">
			{#if lesson.keys.length > 0}
				<div class="new">
					<span class="label">{L.newKeys}</span>
					<ul class="caps" aria-label={L.newKeys}>
						{#each lesson.keys as k (k)}
							<li class="cap">{k}</li>
						{/each}
					</ul>
				</div>
			{:else}
				<p class="label">{L.reviewKeys}</p>
			{/if}
			<p class="target">
				{fmt(L.target, { wpm: lesson.targetWpm, acc: lesson.targetAcc })}
			</p>
		</div>
	</header>

	<LessonRunner {lesson} {lang} />
</div>

<style>
	.lesson-page {
		display: flex;
		flex-direction: column;
		gap: var(--sp-6);
		width: 100%;
		max-width: 56rem;
		margin: 0 auto;
		padding: var(--sp-6) 0 var(--sp-12);
	}

	.head {
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
	}

	.back {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		align-self: flex-start;
		min-height: 2rem;
		font-size: var(--fs-sm);
		color: var(--text-dim);
		text-decoration: none;
	}

	.back:hover {
		color: var(--text);
	}

	.back svg {
		width: 1em;
		height: 1em;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	@media (pointer: coarse) {
		.back {
			min-height: 44px;
		}
	}

	.eyebrow {
		margin: var(--sp-2) 0 0;
		font-size: var(--fs-sm);
		color: var(--accent);
		font-weight: 500;
	}

	h1 {
		margin: 0;
		font-size: clamp(var(--fs-xl), 4.5vw, var(--fs-2xl));
		letter-spacing: -0.015em;
	}

	.info {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-3) var(--sp-6);
		margin-top: var(--sp-2);
	}

	.new {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sp-3);
	}

	.label {
		margin: 0;
		font-size: var(--fs-sm);
		color: var(--text-dim);
	}

	.caps {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.cap {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 2rem;
		height: 2rem;
		padding: 0 0.4em;
		margin-bottom: 3px;
		border-radius: var(--radius-key);
		background: var(--surface);
		box-shadow:
			inset 0 0 0 2px var(--accent-2),
			0 3px 0 var(--keycap-edge);
		font-family: var(--font-mono);
		font-size: var(--fs-md);
	}

	.target {
		margin: 0;
		font-size: var(--fs-sm);
		color: var(--text-dim);
	}
</style>
