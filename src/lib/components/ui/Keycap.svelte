<!--
	Tuş kapağı düğmesi. Basınca gerçekten çöker (alt kenar gölgesi kısalır + translateY);
	`pressed` true iken çökük kalır. Stil app.css'teki global `.keycap` sınıfındadır, böylece
	ham <button class="keycap"> da aynı görünür.

	Varyantlar:
	  - düğme (varsayılan): <Keycap onclick={…}>Kaydet</Keycap>
	  - bağlantı: <Keycap href="/tusla/settings/">Ayarlar</Keycap>
	  - toggle: <Keycap pressed={on} led onclick={() => (on = !on)}>noktalama</Keycap>
	Görünüm: tone 'default' | 'mod' (vurgu renkli, birincil eylem) | 'danger'; size 'md' | 'sm';
	icon (kare, yalnızca ikon — aria-label verin); quiet (seçili değilken soluk legend);
	homing (seçiliyken legend altında vurgu çizgisi).
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

	type Common = {
		children?: Snippet;
		tone?: 'default' | 'mod' | 'danger';
		size?: 'md' | 'sm';
		icon?: boolean;
		quiet?: boolean;
		homing?: boolean;
		/** toggle tuşlarında kilit LED'i göster */
		led?: boolean;
		/** toggle durumu: tanımlıysa aria-pressed yazılır ve tuş basılı kalır */
		pressed?: boolean;
		class?: string;
		ref?: HTMLElement | null;
	};

	type Props = Common &
		(
			| ({ href: string } & Omit<HTMLAnchorAttributes, 'class' | 'children'>)
			| ({ href?: undefined } & Omit<HTMLButtonAttributes, 'class' | 'children'>)
		);

	let {
		children,
		tone = 'default',
		size = 'md',
		icon = false,
		quiet = false,
		homing = false,
		led = false,
		pressed,
		class: klass = '',
		ref = $bindable(null),
		...rest
	}: Props = $props();

	const cls = $derived(
		[
			'keycap',
			tone !== 'default' && tone,
			size === 'sm' && 'sm',
			icon && 'icon',
			quiet && 'quiet',
			homing && 'homing',
			klass
		]
			.filter(Boolean)
			.join(' ')
	);
</script>

{#if rest.href !== undefined}
	<a bind:this={ref} class={cls} {...rest as HTMLAnchorAttributes}>
		{@render children?.()}
	</a>
{:else}
	<button
		bind:this={ref}
		type="button"
		class={cls}
		aria-pressed={pressed}
		{...rest as HTMLButtonAttributes}
	>
		{#if led}<span class="led" aria-hidden="true"></span>{/if}
		{@render children?.()}
	</button>
{/if}
