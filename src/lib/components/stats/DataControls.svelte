<!--
	Yerel veri işlemleri: geçmişi dışa / içe aktar, geçmişi temizle, tuş verisini (keystats +
	kaçırılan kelimeler) temizle. İstatistik ve ayarlar sayfaları ortak kullanır.
	onchange: geçmiş ya da tuş verisi değişti (sayfa veriyi yeniden yükler).
-->
<script lang="ts">
	import { fmt, type Dict } from '#lib/i18n/index.ts';
	import { clearHistory, exportHistory, importHistory } from '#lib/stores/history.ts';
	import { clearKeyStats } from '#lib/stores/keystats.ts';
	import { clearMissed } from '#lib/stores/missed.ts';
	import { toast } from '#lib/stores/toast.svelte.ts';
	import ConfirmDialog from '#lib/components/ui/ConfirmDialog.svelte';

	let {
		t,
		onchange,
		headingLevel = 3
	}: { t: Dict; onchange?: () => void; headingLevel?: 2 | 3 } = $props();

	let fileInput = $state<HTMLInputElement>();
	let confirmHistory = $state(false);
	let confirmKeys = $state(false);
	let busy = $state(false);

	async function doExport() {
		const json = await exportHistory();
		const blob = new Blob([json], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `tusla-history-${new Date().toISOString().slice(0, 10)}.json`;
		document.body.append(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		toast(t.settings.data.exported);
	}

	async function onFile(e: Event & { currentTarget: HTMLInputElement }) {
		const input = e.currentTarget;
		const file = input.files?.[0];
		if (!file) return;
		busy = true;
		try {
			const summary = await importHistory(await file.text());
			toast(fmt(t.data.imported, { ...summary }));
			onchange?.();
		} catch {
			toast(t.data.importFailed);
		} finally {
			busy = false;
			input.value = '';
		}
	}

	async function doClearHistory() {
		await clearHistory();
		toast(t.settings.data.cleared);
		onchange?.();
	}

	async function doClearKeys() {
		await clearKeyStats();
		await clearMissed();
		toast(t.data.keysCleared);
		onchange?.();
	}

	const rows = $derived([
		{
			id: 'export',
			title: t.settings.data.export,
			desc: t.settings.data.exportDesc,
			danger: false,
			run: doExport
		},
		{
			id: 'import',
			title: t.data.import,
			desc: t.data.importDesc,
			danger: false,
			run: () => fileInput?.click()
		},
		{
			id: 'clearKeys',
			title: t.data.clearKeys,
			desc: t.data.clearKeysDesc,
			danger: true,
			run: () => (confirmKeys = true)
		},
		{
			id: 'clearHistory',
			title: t.settings.data.clear,
			desc: t.settings.data.clearDesc,
			danger: true,
			run: () => (confirmHistory = true)
		}
	]);
</script>

<ul class="data">
	{#each rows as row (row.id)}
		<li>
			<div class="text">
				<svelte:element this={`h${headingLevel}`} class="title">{row.title}</svelte:element>
				<p>{row.desc}</p>
			</div>
			<button
				type="button"
				class="keycap sm"
				class:danger={row.danger}
				disabled={busy && row.id === 'import'}
				onclick={row.run}
			>
				{row.title}
			</button>
		</li>
	{/each}
</ul>

<input
	bind:this={fileInput}
	class="visually-hidden"
	type="file"
	accept="application/json,.json"
	tabindex="-1"
	aria-hidden="true"
	onchange={onFile}
/>

<ConfirmDialog
	bind:open={confirmHistory}
	title={t.data.confirmTitle}
	message={t.settings.data.clearConfirm}
	confirmLabel={t.data.confirm}
	cancelLabel={t.data.cancel}
	onconfirm={doClearHistory}
/>
<ConfirmDialog
	bind:open={confirmKeys}
	title={t.data.confirmTitle}
	message={t.data.clearKeysConfirm}
	confirmLabel={t.data.confirm}
	cancelLabel={t.data.cancel}
	onconfirm={doClearKeys}
/>

<style>
	.data {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: var(--sp-3) var(--sp-8);
		align-items: center;
		padding: var(--sp-4) 0;
		border-bottom: 1px solid var(--line);
	}

	.title {
		margin: 0;
		font-size: var(--fs-md);
		font-weight: 600;
	}

	.title::first-letter {
		text-transform: uppercase;
	}

	p {
		margin: var(--sp-1) 0 0;
		font-size: var(--fs-sm);
		color: var(--text-dim);
		max-width: 60ch;
	}

	@media (max-width: 560px) {
		li {
			grid-template-columns: minmax(0, 1fr);
		}

		li button {
			justify-self: start;
		}
	}
</style>
