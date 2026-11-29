<!--
	Genel modal (yerel <dialog> + showModal: arka plan inert, odak içeride, Esc kapatır).
	<Modal bind:open title="Başlık" closeLabel="kapat">…içerik…{#snippet footer()}…{/snippet}</Modal>
	İlk odak: içerikteki [data-autofocus] öğesi.
	dismissible=false iken Esc / arka plan tıklaması kapatmaz (zorunlu adımlar için değil; kaydederken).
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		open = $bindable(false),
		title,
		lead,
		closeLabel,
		dismissible = true,
		width = '28rem',
		onclose,
		children,
		footer
	}: {
		open?: boolean;
		title: string;
		lead?: string;
		closeLabel: string;
		dismissible?: boolean;
		width?: string;
		onclose?: () => void;
		children: Snippet;
		footer?: Snippet;
	} = $props();

	let dlg = $state<HTMLDialogElement>();
	const uid = $props.id();

	$effect(() => {
		const d = dlg;
		if (!d) return;
		if (open && !d.open) {
			d.showModal();
			// Varsayılan odak: içerikte [data-autofocus] varsa o (yoksa tarayıcı ilk odaklanabiliri seçer).
			d.querySelector<HTMLElement>('[data-autofocus]')?.focus();
		} else if (!open && d.open) d.close();
	});

	function onClose() {
		if (!open) return;
		open = false;
		onclose?.();
	}

	function onCancel(e: Event) {
		if (!dismissible) e.preventDefault();
	}

	function onBackdrop(e: MouseEvent) {
		if (dismissible && e.target === dlg) dlg?.close();
	}
</script>

<dialog
	bind:this={dlg}
	class="modal"
	style:--modal-w={width}
	aria-labelledby="{uid}-title"
	aria-describedby={lead ? `${uid}-lead` : undefined}
	onclose={onClose}
	oncancel={onCancel}
	onclick={onBackdrop}
	onkeydown={(e) => e.stopPropagation()}
>
	<div class="inner">
		<header>
			<h2 id="{uid}-title">{title}</h2>
			{#if dismissible}
				<button
					type="button"
					class="close"
					aria-label={closeLabel}
					title={closeLabel}
					onclick={() => dlg?.close()}
				>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
				</button>
			{/if}
		</header>
		{#if lead}<p class="lead" id="{uid}-lead">{lead}</p>{/if}
		<div class="body">
			{#if open}{@render children()}{/if}
		</div>
		{#if footer && open}
			<footer>{@render footer()}</footer>
		{/if}
	</div>
</dialog>

<style>
	.modal {
		width: min(var(--modal-w), calc(100vw - 2 * var(--gutter)));
		max-height: calc(100dvh - 2 * var(--gutter));
		margin: auto;
		padding: 0;
		border: 0;
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
		box-shadow:
			0 var(--key-depth) 0 var(--keycap-edge),
			0 24px 60px -20px color-mix(in srgb, #000 70%, transparent);
		overflow: auto;
		overscroll-behavior: contain;
	}

	.modal[open] {
		animation: modal-in 160ms var(--ease);
	}

	@keyframes modal-in {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
	}

	.modal::backdrop {
		background: color-mix(in srgb, var(--bg) 72%, transparent);
		backdrop-filter: blur(2px);
	}

	.inner {
		padding: var(--sp-6);
	}

	header {
		display: flex;
		align-items: flex-start;
		gap: var(--sp-3);
	}

	h2 {
		margin: 0;
		font-size: var(--fs-lg);
		flex: 1;
	}

	.close {
		display: inline-grid;
		place-items: center;
		flex: none;
		width: 2.25rem;
		height: 2.25rem;
		margin-block-start: -0.35rem;
		margin-inline-end: -0.5rem;
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--legend-dim);
	}

	.close:hover,
	.close:focus-visible {
		background: var(--surface-sunk);
		color: var(--text);
	}

	.close svg {
		width: 1.1rem;
		height: 1.1rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
	}

	.lead {
		margin: var(--sp-2) 0 0;
		color: color-mix(in srgb, var(--text) 80%, var(--text-dim));
		font-size: var(--fs-sm);
	}

	.body {
		margin-top: var(--sp-6);
	}

	footer {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--sp-2);
		margin-top: var(--sp-6);
	}

	@media (pointer: coarse) {
		.close {
			width: 44px;
			height: 44px;
		}
	}
</style>
