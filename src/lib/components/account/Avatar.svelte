<!--
	Kullanıcı avatarı: Storage'daki görsel ya da (yoksa / yüklenemezse) baş harfli renkli kapak.
	`src` verilirse (yerel önizleme) o kullanılır. Dekoratif: adı yanında yazılıdır (alt="").
-->
<script lang="ts">
	import { avatarUrl } from '#lib/supabase/api.ts';
	import { hueOf, initialOf } from './helpers.ts';

	let {
		path = null,
		src = null,
		name = null,
		size = 32
	}: { path?: string | null; src?: string | null; name?: string | null; size?: number } = $props();

	let failed = $state(false);
	const url = $derived(src ?? avatarUrl(path));
	$effect(() => {
		void url;
		failed = false;
	});
</script>

<span class="avatar" style:--av-size="{size}px" style:--av-hue={hueOf(name)} aria-hidden="true">
	{#if url && !failed}
		<img
			src={url}
			alt=""
			width={size}
			height={size}
			loading="lazy"
			decoding="async"
			onerror={() => (failed = true)}
		/>
	{:else}
		<span class="initial">{initialOf(name)}</span>
	{/if}
</span>

<style>
	.avatar {
		display: inline-grid;
		place-items: center;
		flex: none;
		width: var(--av-size);
		height: var(--av-size);
		border-radius: 28%;
		overflow: hidden;
		background: color-mix(in oklch, oklch(0.62 0.09 var(--av-hue)) 70%, var(--surface));
		box-shadow: 0 2px 0 var(--keycap-edge);
		color: var(--bg);
		font-weight: 600;
		font-size: calc(var(--av-size) * 0.46);
		line-height: 1;
		user-select: none;
	}

	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}
</style>
