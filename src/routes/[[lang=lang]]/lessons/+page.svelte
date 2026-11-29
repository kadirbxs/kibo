<script lang="ts">
	import { onMount } from 'svelte';
	import { KEYBOARD_LAYOUTS, resolveLayout } from '#lib/engine/layout.ts';
	import type { KeyboardLayout } from '#lib/engine/types.ts';
	import { fmt, getT, langFromParam } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import { LESSONS, lessonTitle } from '#lib/lessons/index.ts';
	import { loadLessonProgress, type LessonProgressMap } from '#lib/stores/lessons.ts';
	import { layoutDetect } from '#lib/stores/layout-detect.svelte.ts';
	import { settings } from '#lib/stores/settings.svelte.ts';
	import {
		continueLesson,
		groupLessons,
		lessonNumber,
		shortTitle,
		visibleKeys
	} from '#lib/components/lessons/course.ts';
	import Stars from '#lib/components/lessons/Stars.svelte';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
	const lang = $derived(langFromParam(params.lang));
	const t = $derived(getT(lang));
	const L = $derived(t.lessons);

	const LAYOUT_KEY = 'kibo:lesson-layout';

	let chosen = $state<KeyboardLayout | null>(null);
	let progress = $state<LessonProgressMap>({});

	const layout = $derived(chosen ?? (lang === 'tr' ? 'tr-q' : 'us'));
	const lessons = $derived(LESSONS[layout]);
	const groups = $derived(groupLessons(lessons));
	const next = $derived(continueLesson(lessons, progress));
	const done = $derived(lessons.filter((l) => (progress[l.id]?.stars ?? 0) > 0).length);
	const started = $derived(lessons.some((l) => progress[l.id]));

	function choose(l: KeyboardLayout) {
		chosen = l;
		try {
			localStorage.setItem(LAYOUT_KEY, l);
		} catch {
			/* yok say */
		}
	}

	onMount(() => {
		progress = loadLessonProgress();
		let saved: string | null = null;
		try {
			saved = localStorage.getItem(LAYOUT_KEY);
		} catch {
			saved = null;
		}
		chosen = (KEYBOARD_LAYOUTS as readonly string[]).includes(saved ?? '')
			? (saved as KeyboardLayout)
			: resolveLayout(settings.layout, layoutDetect.detected, lang);
	});
</script>

<svelte:head>
	<title>{L.metaTitle}</title>
	<meta name="description" content={L.metaDescription} />
	<meta property="og:title" content={L.metaTitle} />
	<meta property="og:description" content={L.metaDescription} />
</svelte:head>

<div class="course">
	<header class="intro">
		<h1>{L.title}</h1>
		<p class="lead">{L.lead}</p>
	</header>

	<div class="toolbar">
		<div class="layouts plate" role="group" aria-label={L.layoutLabel}>
			{#each KEYBOARD_LAYOUTS as l (l)}
				<button
					type="button"
					class="keycap quiet homing sm"
					aria-pressed={l === layout}
					onclick={() => choose(l)}
				>
					{t.keyboard.layouts[l]}
				</button>
			{/each}
		</div>
		<div class="meter">
			<span>{fmt(L.progress, { done, total: lessons.length })}</span>
			<span class="track" aria-hidden="true">
				<span class="fill" style:width="{(done / Math.max(1, lessons.length)) * 100}%"></span>
			</span>
		</div>
	</div>

	<div class="continue panel">
		{#if next}
			<p>
				{fmt(L.continueTo, { title: shortTitle(lessonTitle(next, lang)) })}
			</p>
			<a class="keycap mod" href={href(`/lessons/${next.id}/`, lang)}>
				{started ? L.continue : L.start}
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
			</a>
		{:else}
			<p>{L.allDone}</p>
		{/if}
	</div>

	{#each groups as g (g.id + g.lessons[0].id)}
		<section class="group" aria-labelledby="g-{g.lessons[0].id}">
			<h2 id="g-{g.lessons[0].id}">{L.groups[g.id]}</h2>
			<ol class="path">
				{#each g.lessons as lesson (lesson.id)}
					{@const p = progress[lesson.id]}
					{@const keys = visibleKeys(lesson.keys)}
					{@const isNext = next?.id === lesson.id}
					<li class:done={(p?.stars ?? 0) > 0} class:next={isNext}>
						<a
							class="lesson"
							href={href(`/lessons/${lesson.id}/`, lang)}
							aria-current={isNext ? 'step' : undefined}
						>
							<span class="num" aria-hidden="true">
								{String(lessonNumber(lesson)).padStart(2, '0')}
							</span>
							<span class="body">
								<span class="name">
									<span class="visually-hidden">
										{fmt(L.lessonN, { n: lessonNumber(lesson) })}:
									</span>
									{shortTitle(lessonTitle(lesson, lang))}
								</span>
								{#if keys.shown.length > 0 && lesson.kind !== 'shift'}
									<span class="keys" aria-hidden="true">
										{#each keys.shown as k (k)}<span class="mini">{k}</span>{/each}
										{#if keys.more > 0}<span class="more">
												{fmt(L.moreKeys, { n: keys.more })}
											</span>{/if}
									</span>
								{/if}
							</span>
							<span class="score">
								<Stars n={p?.stars ?? 0} label={fmt(L.stars, { n: p?.stars ?? 0 })} />
								<span class="best">
									{p ? fmt(L.best, { wpm: Math.round(p.bestWpm) }) : L.notTried}
								</span>
								{#if isNext}<span class="visually-hidden">({L.current})</span>{/if}
							</span>
						</a>
					</li>
				{/each}
			</ol>
		</section>
	{/each}
</div>

<style>
	.course {
		display: flex;
		flex-direction: column;
		gap: var(--sp-6);
		width: 100%;
		max-width: 46rem;
		margin: 0 auto;
		padding: var(--sp-8) 0 var(--sp-12);
	}

	.intro h1 {
		margin: 0 0 var(--sp-2);
		font-size: clamp(var(--fs-xl), 5vw, var(--fs-2xl));
		letter-spacing: -0.015em;
	}

	.lead {
		margin: 0;
		max-width: 60ch;
		color: color-mix(in srgb, var(--text) 86%, var(--text-dim));
	}

	.toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-4);
	}

	.layouts {
		max-width: 100%;
	}

	.meter {
		display: flex;
		align-items: center;
		gap: var(--sp-3);
		font-size: var(--fs-sm);
		color: var(--text-dim);
	}

	.track {
		width: 6rem;
		height: 6px;
		border-radius: 999px;
		background: var(--surface);
		overflow: hidden;
	}

	.fill {
		display: block;
		height: 100%;
		background: var(--accent-2);
		transition: width var(--dur) var(--ease);
	}

	.continue {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--sp-3) var(--sp-4);
		padding: var(--sp-4);
	}

	.continue p {
		margin: 0;
		font-weight: 500;
	}

	.group h2 {
		margin: 0 0 var(--sp-3);
		font-size: var(--fs-md);
		color: var(--text-dim);
		font-weight: 600;
	}

	/* Yol: numara tuşlarını bağlayan dikey çizgi. */
	.path {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--sp-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.path::before {
		content: '';
		position: absolute;
		inset-inline-start: calc(var(--sp-3) + 1.25rem - 1px);
		top: 1.5rem;
		bottom: 1.5rem;
		width: 2px;
		background: var(--line);
	}

	.lesson {
		position: relative;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--sp-4);
		min-height: 3.5rem;
		padding: var(--sp-2) var(--sp-3);
		border-radius: var(--radius);
		color: var(--text);
		text-decoration: none;
		transition: background-color var(--dur) var(--ease);
	}

	.lesson:hover {
		background: color-mix(in srgb, var(--surface) 55%, var(--bg));
	}

	.next .lesson {
		background: color-mix(in srgb, var(--surface) 70%, var(--bg));
		box-shadow: inset 3px 0 0 var(--accent);
	}

	/* Ders numarası bir tuş kapağı; tamamlanınca çökük, hardal LED'li. */
	.num {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2.5rem;
		height: 2.5rem;
		margin-bottom: 3px;
		border-radius: var(--radius-key);
		background: var(--surface);
		box-shadow:
			inset 0 1px 0 color-mix(in srgb, #fff 7%, transparent),
			0 3px 0 var(--keycap-edge);
		font-family: var(--font-mono);
		font-size: var(--fs-sm);
		font-weight: 600;
		color: var(--legend-dim);
		transition:
			transform var(--dur-key) var(--ease-key),
			box-shadow var(--dur-key) var(--ease-key);
	}

	.lesson:active .num {
		transform: translateY(2px);
		box-shadow: 0 1px 0 var(--keycap-edge);
	}

	.done .num {
		background: var(--surface-sunk);
		color: var(--text);
		transform: translateY(2px);
		box-shadow: 0 1px 0 var(--keycap-edge);
	}

	.done .num::after {
		content: '';
		position: absolute;
		top: 5px;
		inset-inline-end: 5px;
		width: 5px;
		height: 5px;
		border-radius: 50%;
		background: var(--accent-2);
		box-shadow: 0 0 5px color-mix(in srgb, var(--accent-2) 60%, transparent);
	}

	.next .num {
		background: var(--accent);
		color: var(--on-accent);
		box-shadow: 0 3px 0 color-mix(in srgb, var(--accent) 45%, var(--keycap-edge));
	}

	.body {
		display: flex;
		flex-direction: column;
		gap: var(--sp-1);
		min-width: 0;
	}

	.name {
		font-weight: 500;
		line-height: 1.3;
	}

	.keys {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px;
	}

	.mini {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 1.35rem;
		height: 1.35rem;
		padding: 0 0.3em;
		margin-bottom: 2px;
		border-radius: 4px;
		background: var(--surface);
		box-shadow: 0 2px 0 var(--keycap-edge);
		font-family: var(--font-mono);
		font-size: var(--fs-xs);
		color: var(--text);
	}

	.more {
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}

	.score {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 2px;
		text-align: end;
	}

	.best {
		font-size: var(--fs-xs);
		color: var(--text-dim);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	@media (max-width: 480px) {
		.lesson {
			gap: var(--sp-3);
		}

		.toolbar {
			flex-direction: column;
			align-items: flex-start;
		}
	}
</style>
