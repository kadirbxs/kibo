<!--
	Erişilebilir sekmeler (WAI-ARIA tablist, otomatik etkinleştirme, dolaşan tabindex).
	Ok tuşları / Home / End sekmeler arasında gezer. Yalnızca etkin panel çizilir.

	<Tabs label="Sonuç görünümü" tabs={[{ id: 'summary', label: 'Özet' }]} bind:active>
		{#snippet panel(id)} … {/snippet}
	</Tabs>
-->
<script lang="ts" module>
	export interface TabItem {
		id: string;
		label: string;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		tabs,
		label,
		active = $bindable(),
		panel,
		onchange
	}: {
		tabs: TabItem[];
		/** tablist'in erişilebilir adı */
		label: string;
		/** etkin sekme kimliği (bindable); boşsa ilk sekme */
		active?: string;
		panel: Snippet<[string]>;
		onchange?: (id: string) => void;
	} = $props();

	const uid = $props.id();
	const buttons: HTMLButtonElement[] = $state([]);

	const current = $derived(tabs.some((t) => t.id === active) ? active! : (tabs[0]?.id ?? ''));

	function select(id: string, focus = false) {
		if (id !== current) {
			active = id;
			onchange?.(id);
		}
		if (focus) buttons[tabs.findIndex((t) => t.id === id)]?.focus();
	}

	function onKeydown(e: KeyboardEvent) {
		const i = tabs.findIndex((t) => t.id === current);
		const n = tabs.length;
		let next = -1;
		if (e.key === 'ArrowRight') next = (i + 1) % n;
		else if (e.key === 'ArrowLeft') next = (i - 1 + n) % n;
		else if (e.key === 'Home') next = 0;
		else if (e.key === 'End') next = n - 1;
		if (next < 0) return;
		e.preventDefault();
		e.stopPropagation();
		select(tabs[next].id, true);
	}
</script>

<div class="tabs">
	<div class="list plate" role="tablist" aria-label={label} tabindex="-1" onkeydown={onKeydown}>
		{#each tabs as tab, i (tab.id)}
			<button
				bind:this={buttons[i]}
				type="button"
				role="tab"
				id="{uid}-tab-{tab.id}"
				class="keycap quiet homing sm"
				aria-selected={tab.id === current}
				aria-controls="{uid}-panel-{tab.id}"
				tabindex={tab.id === current ? 0 : -1}
				onclick={() => select(tab.id)}
			>
				{tab.label}
			</button>
		{/each}
	</div>

	{#key current}
		<div
			class="panel-body"
			role="tabpanel"
			id="{uid}-panel-{current}"
			aria-labelledby="{uid}-tab-{current}"
			tabindex="0"
		>
			{@render panel(current)}
		</div>
	{/key}
</div>

<style>
	.tabs {
		display: flex;
		flex-direction: column;
		gap: var(--sp-4);
		min-width: 0;
	}

	.list {
		align-self: flex-start;
		max-width: 100%;
	}

	.list:focus {
		outline: none;
	}

	.panel-body {
		min-width: 0;
		animation: tab-in 160ms var(--ease);
	}

	.panel-body:focus-visible {
		outline-offset: 6px;
	}

	@keyframes tab-in {
		from {
			opacity: 0;
			transform: translateY(3px);
		}
	}
</style>
