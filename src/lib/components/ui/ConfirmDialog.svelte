<!--
	Onay diyaloğu (yerel <dialog>, modal). Esc ve "vazgeç" kapatır; varsayılan odak "vazgeç"te.
	<ConfirmDialog bind:open title="Emin misin?" message="…" confirmLabel="sil" cancelLabel="vazgeç"
		onconfirm={…} />
-->
<script lang="ts">
	let {
		open = $bindable(false),
		title,
		message,
		confirmLabel,
		cancelLabel,
		danger = true,
		onconfirm
	}: {
		open?: boolean;
		title: string;
		message: string;
		confirmLabel: string;
		cancelLabel: string;
		danger?: boolean;
		onconfirm: () => void;
	} = $props();

	let dlg = $state<HTMLDialogElement>();
	let cancelBtn = $state<HTMLButtonElement>();
	const uid = $props.id();

	$effect(() => {
		const d = dlg;
		if (!d) return;
		if (open && !d.open) {
			d.showModal();
			cancelBtn?.focus();
		} else if (!open && d.open) d.close();
	});
</script>

<dialog
	bind:this={dlg}
	class="confirm"
	aria-labelledby="{uid}-title"
	aria-describedby="{uid}-msg"
	onclose={() => (open = false)}
>
	<h2 id="{uid}-title">{title}</h2>
	<p id="{uid}-msg">{message}</p>
	<div class="actions">
		<button type="button" class="keycap sm" bind:this={cancelBtn} onclick={() => (open = false)}>
			{cancelLabel}
		</button>
		<button
			type="button"
			class="keycap sm"
			class:danger
			onclick={() => {
				open = false;
				onconfirm();
			}}
		>
			{confirmLabel}
		</button>
	</div>
</dialog>

<style>
	.confirm {
		width: min(26rem, calc(100vw - 2 * var(--gutter)));
		padding: var(--sp-6);
		border: 0;
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
		box-shadow:
			0 var(--key-depth) 0 var(--keycap-edge),
			0 24px 60px -20px color-mix(in srgb, #000 70%, transparent);
	}

	.confirm::backdrop {
		background: color-mix(in srgb, var(--bg) 70%, transparent);
	}

	h2 {
		margin: 0 0 var(--sp-2);
		font-size: var(--fs-lg);
	}

	p {
		margin: 0 0 var(--sp-6);
		color: color-mix(in srgb, var(--text) 86%, var(--text-dim));
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--sp-2);
	}
</style>
