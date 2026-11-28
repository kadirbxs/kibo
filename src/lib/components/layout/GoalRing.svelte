<!--
	Üst menüdeki günlük hedef göstergesi: küçük ilerleme halkası + "12/20". Hedef kapalıyken
	hiç çizilmez. Açılışta ve her kaydedilen sonuçtan sonra ('result-saved') yenilenir;
	hedef gün içinde ilk kez tamamlanınca kısa bir tebrik bildirimi gösterir.
-->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { Language } from '#lib/engine/types.ts';
	import { fmt, getT } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import { listResults } from '#lib/stores/history.ts';
	import { activityByDay, dayKey, goalProgress, type GoalProgress } from '#lib/stores/goals.ts';
	import { settings } from '#lib/stores/settings.svelte.ts';
	import { on } from '#lib/stores/events.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';

	let { lang }: { lang: Language } = $props();
	const t = $derived(getT(lang));

	const REACHED_KEY = 'tusla:goal-reached';
	const R = 7;
	const C = 2 * Math.PI * R;

	let progress = $state.raw<GoalProgress | null>(null);
	let token = 0;

	function readReached(): string | null {
		try {
			return localStorage.getItem(REACHED_KEY);
		} catch {
			return null;
		}
	}

	function writeReached(v: string) {
		try {
			localStorage.setItem(REACHED_KEY, v);
		} catch {
			/* yok say */
		}
	}

	/** fromSave: yeni bir sonuçtan sonra çağrıldı (yalnızca o zaman tebrik edilir). */
	async function refresh(fromSave = false) {
		const goal = { ...settings.dailyGoal };
		const my = ++token;
		if (goal.value <= 0) {
			progress = null;
			return;
		}
		const results = await listResults();
		if (my !== token) return;
		const p = goalProgress(goal, activityByDay(results));
		progress = p;
		if (p?.reached) {
			const today = dayKey(new Date());
			if (readReached() !== today) {
				writeReached(today);
				if (fromSave) toast(t.goal.reached);
			}
		}
	}

	$effect(() => {
		void settings.dailyGoal.kind;
		void settings.dailyGoal.value;
		untrack(() => void refresh());
	});

	onMount(() => {
		const off = on('result-saved', () => void refresh(true));
		const onVisible = () => {
			if (document.visibilityState === 'visible') void refresh();
		};
		document.addEventListener('visibilitychange', onVisible);
		return () => {
			off();
			document.removeEventListener('visibilitychange', onVisible);
		};
	});

	const unit = $derived(
		settings.dailyGoal.kind === 'tests' ? t.goal.unitTests : t.goal.unitMinutes
	);
	const done = $derived(progress ? Math.floor(progress.done) : 0);
	const label = $derived(
		progress
			? fmt(t.goal.progress, { done, target: progress.target, unit }) +
					(progress.reached ? ` (${t.goal.todayDone})` : '')
			: ''
	);
</script>

{#if progress}
	<a
		class="keycap quiet sm goal"
		class:reached={progress.reached}
		href={href('/stats/', lang)}
		aria-label={label}
		title={label}
	>
		<svg class="ring" viewBox="0 0 20 20" aria-hidden="true">
			<circle class="track" cx="10" cy="10" r={R} />
			<circle
				class="fill"
				cx="10"
				cy="10"
				r={R}
				stroke-dasharray={C}
				stroke-dashoffset={C * (1 - progress.ratio)}
			/>
		</svg>
		<span class="count" aria-hidden="true">{done}/{progress.target}</span>
	</a>
{/if}

<style>
	.goal {
		gap: 0.4em;
		font-variant-numeric: tabular-nums;
	}

	.goal .ring {
		width: 1.25em;
		height: 1.25em;
		transform: rotate(-90deg);
	}

	.ring circle {
		fill: none;
		stroke-width: 2.5;
	}

	.track {
		stroke: color-mix(in srgb, var(--text-dim) 35%, transparent);
	}

	.fill {
		stroke: var(--accent);
		stroke-linecap: round;
		transition: stroke-dashoffset 400ms var(--ease);
	}

	.reached .fill {
		stroke: var(--accent-2);
	}

	@media (max-width: 560px) {
		.count {
			display: none;
		}

		.goal {
			padding: 0;
			width: var(--kc-h);
		}
	}
</style>
