<!--
	Ekran klavyesi: CSS ile çizilmiş tuş kapakları (Q, F, US). Kabın genişliğine ölçeklenir
	(container query birimleri; 360px'te yatay kaydırma yok).

	<KeyboardView layout="tr-f" pressed={codes} next="a" fingers lang="tr" decorative />
	<KeyboardView layout="tr-q" heat={{ a: 0.4 }} heatTitle={(ch) => '…'} lang="en" />

	- pressed: basılı tuşların KeyboardEvent.code kümesi → tuş çöker
	- next: sıradaki karakter → tuşu (ve gerekirse karşı eldeki shift) vurgulanır
	- fingers: tuşlar parmağa göre renklenir, altta açıklama
	- heat: karakter → 0..1 yoğunluk (--accent-2 → --error); ekran okuyucu için metin listesi
	- marked: vurgulanacak karakterler (ör. dersin yeni tuşları)
	- decorative: canlı yazmada olduğu gibi yalnızca görsel → aria-hidden
-->
<script lang="ts">
	import type { Finger } from '#lib/engine/layout.ts';
	import type { KeyboardLayout, Language } from '#lib/engine/types.ts';
	import { fmt, getT } from '#lib/i18n/index.ts';
	import { heatForKey, heatPercent, keyboardCells, keysForChar, type KeyCell } from './geometry.ts';

	let {
		layout,
		pressed,
		next = null,
		fingers = false,
		heat,
		heatTitle,
		marked,
		compact = false,
		decorative = false,
		lang
	}: {
		layout: KeyboardLayout;
		pressed?: ReadonlySet<string>;
		next?: string | null;
		fingers?: boolean;
		heat?: Readonly<Record<string, number>>;
		/** ısı ipucu / erişilebilir liste metni; yoksa yüzde gösterilir */
		heatTitle?: (ch: string, value: number) => string;
		marked?: readonly string[];
		compact?: boolean;
		decorative?: boolean;
		lang: Language;
	} = $props();

	const t = $derived(getT(lang));
	const cells = $derived(keyboardCells(layout));
	const target = $derived(keysForChar(layout, next));
	const markedSet = $derived(new Set(marked ?? []));
	const layoutName = $derived(t.keyboard.layouts[layout]);

	const FINGER_GROUP: Record<Finger, 'pinky' | 'ring' | 'middle' | 'index' | 'thumb'> = {
		'l-pinky': 'pinky',
		'l-ring': 'ring',
		'l-middle': 'middle',
		'l-index': 'index',
		'r-index': 'index',
		'r-middle': 'middle',
		'r-ring': 'ring',
		'r-pinky': 'pinky',
		thumb: 'thumb'
	};
	const LEGEND = ['pinky', 'ring', 'middle', 'index', 'thumb'] as const;

	function keyName(ch: string): string {
		return ch === ' ' ? t.keyboard.keys.space : ch;
	}

	function isMarked(c: KeyCell): boolean {
		if (markedSet.size === 0 || c.kind !== 'char') return false;
		return (
			(c.normal !== undefined && markedSet.has(c.normal)) ||
			(c.shift !== undefined && markedSet.has(c.shift))
		);
	}

	/** Shift karakteri yalnızca harfin büyüğü değilse ayrıca yazılır. */
	function showShift(c: KeyCell): boolean {
		if (!c.shift || !c.normal || c.shift === c.normal) return false;
		return c.shift !== c.normal.toLocaleUpperCase(lang === 'tr' ? 'tr' : 'en');
	}

	function legend(c: KeyCell): string {
		if (c.kind === 'mod') return c.mod === 'space' ? '' : t.keyboard.keys[c.mod ?? 'space'];
		return c.normal ?? '';
	}

	function heatText(ch: string, v: number): string {
		return heatTitle ? heatTitle(ch, v) : `${keyName(ch)}: ${heatPercent(v)}%`;
	}

	function cellTitle(c: KeyCell, h: number | null): string | undefined {
		if (h === null) return undefined;
		const ch = c.code === 'Space' ? ' ' : (c.normal ?? '');
		return heatText(heat?.[ch] !== undefined ? ch : (c.shift ?? ch), h);
	}

	const nextFinger = $derived.by(() => {
		if (!target) return null;
		const f = cells.find((c) => c.code === target.code)?.finger;
		if (!f) return null;
		const name = t.keyboard.fingerFull[f];
		return target.shift ? fmt(t.keyboard.withShift, { finger: name }) : name;
	});

	const label = $derived.by(() => {
		if (heat) return fmt(t.keyboard.heatLabel, { layout: layoutName });
		if (next && nextFinger)
			return fmt(t.keyboard.labelNext, {
				layout: layoutName,
				key: keyName(next),
				finger: nextFinger
			});
		return fmt(t.keyboard.label, { layout: layoutName });
	});

	/** Erişilebilir ısı listesi: yüksekten düşüğe. */
	const heatRows = $derived(
		heat
			? Object.entries(heat)
					.filter(([, v]) => Number.isFinite(v))
					.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
			: []
	);
</script>

<div class="kb" class:compact class:fingers class:heat={!!heat}>
	<div
		class="plate-kb"
		role={decorative ? undefined : 'img'}
		aria-label={decorative ? undefined : label}
		aria-hidden={decorative ? 'true' : undefined}
	>
		<div class="grid">
			{#each cells as c (c.code)}
				{@const h = heatForKey(c, heat)}
				{@const isNext = !!target && (target.code === c.code || target.shift === c.code)}
				<div
					class="k {c.kind}"
					class:space={c.code === 'Space'}
					class:down={pressed?.has(c.code) ?? false}
					class:next={isNext}
					class:bump={c.bump}
					class:marked={isMarked(c)}
					class:hot={h !== null}
					data-finger={c.finger ? FINGER_GROUP[c.finger] : undefined}
					style:grid-column="{c.col} / span {c.span}"
					style:grid-row="{c.row} / span {c.rowSpan}"
					style:--heat={h !== null ? `${heatPercent(h)}%` : undefined}
					title={cellTitle(c, h)}
				>
					{#if c.kind === 'char' && showShift(c)}
						<span class="sh">{c.shift}</span>
					{/if}
					<span class="nm">{legend(c)}</span>
				</div>
			{/each}
		</div>
	</div>

	{#if fingers}
		<ul class="legend" aria-label={t.keyboard.fingersTitle}>
			{#each LEGEND as f (f)}
				<li><span class="sw" data-finger={f} aria-hidden="true"></span>{t.keyboard.fingers[f]}</li>
			{/each}
		</ul>
	{/if}

	{#if heat && !decorative}
		<div class="scale" aria-hidden="true">
			<span>{t.keyboard.heatLow}</span>
			<span class="bar"></span>
			<span>{t.keyboard.heatHigh}</span>
		</div>
		<ul class="visually-hidden" aria-label={t.keyboard.heatList}>
			{#each heatRows as [ch, v] (ch)}
				<li>{heatText(ch, v)}</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.kb {
		/* Parmak renkleri tema değişkenlerinden türetilir; iki elde aynı parmak aynı renk. */
		--fg-index: var(--accent);
		--fg-middle: var(--accent-2);
		--fg-ring: color-mix(in srgb, var(--accent) 45%, var(--error));
		--fg-pinky: color-mix(in srgb, var(--accent-2) 40%, var(--accent));
		--fg-thumb: var(--text-dim);
		container-type: inline-size;
		width: 100%;
		max-width: 52rem;
		margin-inline: auto;
		display: flex;
		flex-direction: column;
		gap: var(--sp-3);
	}

	@supports (color: oklch(from red l c h)) {
		.kb {
			--fg-ring: oklch(from var(--accent) l c calc(h + 100));
			--fg-pinky: oklch(from var(--accent) l c calc(h - 75));
		}
	}

	.kb.compact {
		max-width: 38rem;
	}

	.plate-kb {
		padding: 1.2cqi 1.2cqi 0.6cqi;
		border-radius: var(--radius-plate);
		background: var(--plate);
		box-shadow: inset 0 1px 2px color-mix(in srgb, #000 30%, transparent);
	}

	.grid {
		/* 1 birim = satır genişliğinin 1/15'i (plaka iç boşluğu düşülür). */
		--u: calc(97.6cqi / 15);
		--gap: calc(var(--u) * 0.08);
		--depth: max(2px, calc(var(--u) * 0.09));
		display: grid;
		grid-template-columns: repeat(60, minmax(0, 1fr));
		grid-auto-rows: calc(var(--u) * 0.94);
		font-size: max(8px, calc(var(--u) * 0.36));
		line-height: 1;
		user-select: none;
		-webkit-user-select: none;
	}

	.k {
		--face: var(--surface);
		--legend: var(--text);
		--edge: var(--keycap-edge);
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		margin: var(--gap) var(--gap) calc(var(--gap) + var(--depth));
		border-radius: max(3px, calc(var(--u) * 0.14));
		background: var(--face);
		color: var(--legend);
		font-family: var(--font-ui);
		font-weight: 500;
		box-shadow:
			inset 0 1px 0 color-mix(in srgb, #fff 7%, transparent),
			0 var(--depth) 0 var(--edge);
		transition:
			transform var(--dur-key) var(--ease-key),
			box-shadow var(--dur-key) var(--ease-key),
			background-color var(--dur) var(--ease);
		min-width: 0;
		overflow: hidden;
	}

	.k.mod {
		--face: var(--surface-sunk);
		--legend: var(--legend-dim);
		font-size: 0.72em;
		justify-content: flex-start;
		align-items: flex-end;
		padding: 0 0 0.55em 0.6em;
		white-space: nowrap;
	}

	.k.space {
		--face: var(--surface);
	}

	.nm {
		font-size: 1.05em;
	}

	.char .nm {
		font-family: var(--font-mono);
	}

	/* Shift karakteri: sol üstte küçük. */
	.sh {
		position: absolute;
		left: 0.38em;
		top: 0.3em;
		font-family: var(--font-mono);
		font-size: 0.68em;
		color: var(--legend-dim);
	}

	.char:has(.sh) .nm {
		transform: translate(0.2em, 0.25em);
	}

	/* F ve J kabartısı */
	.bump::after {
		content: '';
		position: absolute;
		left: 50%;
		bottom: 14%;
		width: 26%;
		height: max(1.5px, calc(var(--u) * 0.05));
		border-radius: 2px;
		background: currentColor;
		opacity: 0.55;
		transform: translateX(-50%);
	}

	/* Parmak renkleri: yüzde hafif ton + altta tam renkli şerit. */
	.fingers .k[data-finger] {
		--face: color-mix(in srgb, var(--fc) 24%, var(--surface));
		--edge: color-mix(in srgb, var(--fc) 40%, var(--keycap-edge));
	}

	.fingers .k.mod[data-finger] {
		--face: color-mix(in srgb, var(--fc) 14%, var(--surface-sunk));
	}

	[data-finger='pinky'] {
		--fc: var(--fg-pinky);
	}

	[data-finger='ring'] {
		--fc: var(--fg-ring);
	}

	[data-finger='middle'] {
		--fc: var(--fg-middle);
	}

	[data-finger='index'] {
		--fc: var(--fg-index);
	}

	[data-finger='thumb'] {
		--fc: var(--fg-thumb);
	}

	/* Isı: --accent-2 → --error; yoğunluk arttıkça yüzde daha fazla. */
	.k.hot {
		--heat-col: color-mix(in oklab, var(--error) var(--heat), var(--accent-2));
		--face: color-mix(in srgb, var(--heat-col) calc(14% + var(--heat) * 0.46), var(--surface));
		--edge: color-mix(in srgb, var(--heat-col) 45%, var(--keycap-edge));
	}

	/* Yeni tuşlar (ders): legend altında hardal çizgi. */
	.k.marked {
		box-shadow:
			inset 0 0 0 2px var(--accent-2),
			0 var(--depth) 0 var(--edge);
	}

	/* Sıradaki tuş: vurgu renkli kapak. */
	.kb .k.next {
		--face: var(--accent);
		--legend: var(--on-accent);
		--edge: color-mix(in srgb, var(--accent) 45%, var(--keycap-edge));
	}

	.kb .k.next .sh {
		color: color-mix(in srgb, var(--on-accent) 75%, var(--accent));
	}

	/* Basılı tuş: gerçekten çöker. */
	.kb .k.down {
		--face: var(--surface-hover);
		transform: translateY(calc(var(--depth) - 1px));
		box-shadow:
			inset 0 1px 0 color-mix(in srgb, #fff 4%, transparent),
			0 1px 0 var(--edge);
	}

	.kb .k.next.down {
		--face: color-mix(in srgb, var(--accent) 85%, var(--text));
	}

	.legend {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--sp-1) var(--sp-4);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}

	.legend li {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
	}

	.sw {
		width: 0.85em;
		height: 0.85em;
		border-radius: 3px;
		background: var(--fc);
	}

	.scale {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--sp-2);
		font-size: var(--fs-xs);
		color: var(--text-dim);
	}

	.scale .bar {
		width: 7rem;
		height: 0.5rem;
		border-radius: 999px;
		background: linear-gradient(
			90deg,
			color-mix(in srgb, var(--accent-2) 30%, var(--surface)),
			var(--error)
		);
	}
</style>
