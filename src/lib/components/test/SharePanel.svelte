<script lang="ts">
	import type { TestResult } from '#lib/engine/types.ts';
	import type { UiLocale } from '#lib/i18n/locales.ts';
	import { fmt, type Dict } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import { cardToBlob, renderShareCard, shareFilename, shareText } from '#lib/share/card.ts';
	import { modeLabel, percent } from '#lib/share/format.ts';

	let { t, result, lang }: { t: Dict; result: TestResult; lang: UiLocale } = $props();

	let blob = $state<Blob | null>(null);
	let previewUrl = $state('');
	let status = $state('');
	let statusTimer: ReturnType<typeof setTimeout> | undefined;

	// Yetenekler yalnızca tarayıcıda belirlenir (prerender'da düğmeler gizli kalır).
	let canCopyImage = $state(false);
	let canCopyText = $state(false);
	let canShareFiles = $state(false);

	const siteUrl = $derived(
		typeof location === 'undefined' ? '' : new URL(href('/', lang), location.origin).href
	);
	const filename = $derived(shareFilename(result));
	const alt = $derived(
		fmt(t.share.previewAlt, {
			wpm: Math.round(result.wpm),
			acc: percent(result.accuracy, t),
			mode: modeLabel(result.config, t)
		})
	);

	function say(msg: string) {
		status = msg;
		clearTimeout(statusTimer);
		statusTimer = setTimeout(() => (status = ''), 4000);
	}

	function pngFile(b: Blob): File {
		return new File([b], filename, { type: 'image/png' });
	}

	$effect(() => {
		const r = result;
		const url = siteUrl;
		let cancelled = false;
		let objectUrl = '';
		blob = null;
		renderShareCard(r, { t, lang, url })
			.then(cardToBlob)
			.then((b) => {
				if (cancelled) return;
				blob = b;
				objectUrl = URL.createObjectURL(b);
				previewUrl = objectUrl;
				canShareFiles =
					typeof navigator.canShare === 'function' && navigator.canShare({ files: [pngFile(b)] });
			})
			.catch(() => {
				if (!cancelled) say(t.share.failed);
			});
		return () => {
			cancelled = true;
			if (objectUrl) URL.revokeObjectURL(objectUrl);
			if (previewUrl === objectUrl) previewUrl = '';
		};
	});

	$effect(() => {
		canCopyText = !!navigator.clipboard?.writeText;
		canCopyImage = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write;
		return () => clearTimeout(statusTimer);
	});

	function download() {
		if (!blob) return;
		const a = document.createElement('a');
		const url = URL.createObjectURL(blob);
		a.href = url;
		a.download = filename;
		document.body.append(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		say(t.share.downloaded);
	}

	async function copyImage() {
		if (!blob) return;
		try {
			await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
			say(t.share.imageCopied);
		} catch {
			say(t.share.failed);
		}
	}

	async function copyText() {
		try {
			await navigator.clipboard.writeText(shareText(result, t, siteUrl));
			say(t.share.textCopied);
		} catch {
			say(t.share.failed);
		}
	}

	async function share() {
		if (!blob) return;
		try {
			await navigator.share({
				files: [pngFile(blob)],
				title: t.share.shareTitle,
				text: shareText(result, t, siteUrl)
			});
			say(t.share.shared);
		} catch (e) {
			// Kullanıcı paylaşım sayfasını kapattıysa sessiz kal.
			if (!(e instanceof DOMException && e.name === 'AbortError')) say(t.share.failed);
		}
	}
</script>

<section class="share" aria-label={t.share.title}>
	<div class="preview" aria-busy={!previewUrl}>
		{#if previewUrl}
			<img src={previewUrl} {alt} width="1200" height="630" />
		{:else}
			<span class="placeholder">{t.share.rendering}</span>
		{/if}
	</div>
	<div class="actions">
		<button type="button" class="btn" onclick={download} disabled={!blob}>
			{t.share.download}
		</button>
		{#if canCopyImage}
			<button type="button" class="btn" onclick={copyImage} disabled={!blob}>
				{t.share.copyImage}
			</button>
		{/if}
		{#if canShareFiles}
			<button type="button" class="btn" onclick={share} disabled={!blob}>
				{t.share.share}
			</button>
		{/if}
		{#if canCopyText}
			<button type="button" class="btn" onclick={copyText}>{t.share.copyText}</button>
		{/if}
	</div>
	<p class="status" role="status" aria-live="polite">{status}</p>
</section>

<style>
	.share {
		display: grid;
		gap: 0.75rem;
		justify-items: center;
		width: 100%;
	}

	.preview {
		width: min(100%, 480px);
		aspect-ratio: 1200 / 630;
		border-radius: var(--radius-sm, 8px);
		overflow: hidden;
		background: var(--surface);
		display: grid;
		place-items: center;
	}

	.preview img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}

	.placeholder {
		color: var(--text-dim);
		font-size: 0.875rem;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.5rem;
	}

	.btn:disabled {
		opacity: 0.5;
		cursor: default;
	}

	.status {
		min-height: 1.25em;
		margin: 0;
		font-size: 0.875rem;
		color: var(--text-dim);
	}
</style>
