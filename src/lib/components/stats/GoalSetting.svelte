<!--
	Günlük hedef denetimi: tür (dakika / test), hazır değerler (kapalı dahil) ve özel değer.
	settings.dailyGoal'a doğrudan yazar.
-->
<script lang="ts">
	import type { Dict } from '#lib/i18n/index.ts';
	import { GOAL_LIMITS, sanitizeGoal, type GoalKind } from '#lib/stores/goals.ts';
	import { settings } from '#lib/stores/settings.svelte.ts';

	let { t, labelledby }: { t: Dict; labelledby?: string } = $props();

	const PRESETS: Record<GoalKind, readonly number[]> = {
		minutes: [0, 5, 10, 15, 30],
		tests: [0, 3, 5, 10, 20]
	};
	const KINDS: readonly GoalKind[] = ['minutes', 'tests'];
	const uid = $props.id();

	const goal = $derived(settings.dailyGoal);
	const unit = $derived(goal.kind === 'tests' ? t.goal.unitTests : t.goal.unitMinutes);

	function setGoal(kind: GoalKind, value: number) {
		settings.dailyGoal = sanitizeGoal({ kind, value });
	}

	function setKind(kind: GoalKind) {
		if (kind === goal.kind) return;
		// Tür değişince değer yeni türün hazır değerlerinden birine eşlenir (açıksa ortadaki).
		setGoal(kind, goal.value > 0 ? PRESETS[kind][2] : 0);
	}
</script>

<div class="goal" role="group" aria-labelledby={labelledby}>
	<div class="plate" role="radiogroup" aria-label={t.goal.kind}>
		{#each KINDS as k (k)}
			<label class="keycap quiet homing sm" class:is-down={goal.kind === k}>
				<input
					type="radio"
					name="{uid}-kind"
					value={k}
					checked={goal.kind === k}
					onchange={() => setKind(k)}
				/>
				<span>{t.goal[k]}</span>
			</label>
		{/each}
	</div>

	<div class="plate" role="group" aria-label={t.goal.value}>
		{#each PRESETS[goal.kind] as v (v)}
			<button
				type="button"
				class="keycap quiet homing sm num"
				aria-pressed={goal.value === v}
				onclick={() => setGoal(goal.kind, v)}
			>
				{v === 0 ? t.goal.off : `${v} ${unit}`}
			</button>
		{/each}
	</div>

	<label class="custom">
		<span class="visually-hidden">{t.goal.custom}</span>
		<input
			class="field"
			type="number"
			inputmode="numeric"
			min={GOAL_LIMITS[goal.kind].min}
			max={GOAL_LIMITS[goal.kind].max}
			step="1"
			value={goal.value}
			onchange={(e) => {
				const v = Number(e.currentTarget.value);
				if (Number.isFinite(v)) setGoal(goal.kind, v);
				e.currentTarget.value = String(settings.dailyGoal.value);
			}}
		/>
		<span class="unit" aria-hidden="true">{unit}</span>
	</label>
</div>

<style>
	.goal {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sp-2);
	}

	.goal input[type='radio'] {
		position: absolute;
		opacity: 0;
		width: 1px;
		height: 1px;
		pointer-events: none;
	}

	.goal label:has(input[type='radio']:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.num {
		font-variant-numeric: tabular-nums;
	}

	.custom {
		display: inline-flex;
		align-items: center;
		gap: var(--sp-2);
		color: var(--text-dim);
		font-size: var(--fs-sm);
	}

	.field {
		width: 5.5rem;
		min-height: var(--key-h);
		padding: 0.45rem 0.65rem;
		border-radius: var(--radius-sm);
		border: 1px solid var(--line);
		background: var(--plate);
		color: var(--text);
	}
</style>
