<!--
	Avatar seçici: dosya seç → kare önizleme (uzun kenar boyunca kırpma konumu kaydırıcısı).
	Asıl işlem (256 px WebP ≤ 60 KB) kaydederken api.uploadAvatar(file, focus) ile yapılır.
	Bindable: file (seçilen dosya ya da null), focus ({x,y} 0–1), removed (mevcut avatar kaldırılacak).
-->
<script lang="ts">
	import type { Dict } from '#lib/i18n/index.ts';
	import Avatar from './Avatar.svelte';
	import { avatarFileProblem } from './helpers.ts';

	let {
		t,
		name = null,
		currentPath = null,
		file = $bindable(null),
		focus = $bindable({ x: 0.5, y: 0.5 }),
		removed = $bindable(false),
		error = $bindable(null)
	}: {
		t: Dict;
		name?: string | null;
		currentPath?: string | null;
		file?: File | null;
		focus?: { x: number; y: number };
		removed?: boolean;
		error?: string | null;
	} = $props();

	const uid = $props.id();
	const a = $derived(t.account.avatar);
	let preview = $state<string | null>(null);
	let axis = $state<'x' | 'y' | null>(null);
	let inputEl = $state<HTMLInputElement>();

	$effect(() => {
		const f = file;
		if (!f) {
			preview = null;
			axis = null;
			return;
		}
		const url = URL.createObjectURL(f);
		preview = url;
		const img = new Image();
		img.onload = () => {
			if (preview !== url) return;
			const { naturalWidth: w, naturalHeight: h } = img;
			axis = w > h * 1.02 ? 'x' : h > w * 1.02 ? 'y' : null;
		};
		img.onerror = () => {
			if (preview !== url) return;
			error = a.errProcess;
			file = null;
		};
		img.src = url;
		return () => URL.revokeObjectURL(url);
	});

	function onPick(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const f = input.files?.[0];
		input.value = '';
		if (!f) return;
		const p = avatarFileProblem(f);
		if (p) {
			error = p === 'type' ? a.errType : a.errSize;
			return;
		}
		error = null;
		focus = { x: 0.5, y: 0.5 };
		removed = false;
		file = f;
	}

	function remove() {
		file = null;
		removed = true;
		error = null;
	}

	const pos = $derived(axis === 'x' ? focus.x : axis === 'y' ? focus.y : 0.5);
	const hasAny = $derived(!!file || (!!currentPath && !removed));
</script>

<div class="avatar-picker">
	<span class="label" id="{uid}-label">
		{a.label} <span class="opt">({a.optional})</span>
	</span>
	<div class="row">
		<div class="preview" role="img" aria-label={a.preview}>
			{#if preview}
				<img src={preview} alt="" style:object-position="{focus.x * 100}% {focus.y * 100}%" />
			{:else}
				<Avatar path={removed ? null : currentPath} {name} size={72} />
			{/if}
		</div>
		<div class="controls">
			<div class="buttons">
				<input
					bind:this={inputEl}
					id="{uid}-file"
					class="visually-hidden"
					type="file"
					accept="image/*"
					aria-labelledby="{uid}-label"
					onchange={onPick}
				/>
				<button type="button" class="keycap sm" onclick={() => inputEl?.click()}>
					{hasAny ? a.change : a.choose}
				</button>
				{#if hasAny}
					<button type="button" class="keycap sm danger" onclick={remove}>{a.remove}</button>
				{/if}
			</div>
			{#if preview && axis}
				<label class="slider">
					<span>{a.position}</span>
					<input
						type="range"
						min="0"
						max="1"
						step="0.01"
						value={pos}
						oninput={(e) => {
							const v = Number((e.currentTarget as HTMLInputElement).value);
							focus = axis === 'x' ? { x: v, y: 0.5 } : { x: 0.5, y: v };
						}}
					/>
				</label>
			{/if}
			<p class="hint" class:bad={!!error} aria-live="polite">{error ?? a.hint}</p>
		</div>
	</div>
</div>

<style>
	.label {
		display: block;
		margin-bottom: var(--sp-2);
		font-weight: 600;
		font-size: var(--fs-sm);
	}

	.opt {
		font-weight: 400;
		color: var(--text-dim);
	}

	.row {
		display: flex;
		gap: var(--sp-4);
		align-items: flex-start;
	}

	.preview {
		flex: none;
		width: 72px;
		height: 72px;
		border-radius: 28%;
		overflow: hidden;
		display: grid;
		place-items: center;
	}

	.preview img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
		box-shadow: 0 2px 0 var(--keycap-edge);
	}

	.controls {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
	}

	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-2);
	}

	.slider {
		display: flex;
		align-items: center;
		gap: var(--sp-2);
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}

	.slider input {
		flex: 1;
		min-width: 0;
		min-height: 32px;
		accent-color: var(--accent);
	}

	.hint {
		margin: 0;
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}

	.hint.bad {
		color: var(--error);
	}
</style>
