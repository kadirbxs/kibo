<!--
	Paylaşım Stüdyosu: tam ekran modal (yerel <dialog> → odak tuzağı + Esc). Canlı önizleme,
	şablon/biçim/arka plan/müzik denetimleri, MP4/GIF/PNG dışa aktarma ve dağıtım.
	Tembel yüklenir (TypingTest dinamik import eder); ana paketi büyütmez.
	Tüm işleme tarayıcıda; yüklenen medya hiçbir yere gönderilmez.
-->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { TestResult } from '#lib/engine/types.ts';
	import type { UiLocale } from '#lib/i18n/locales.ts';
	import { localeDir } from '#lib/i18n/locales.ts';
	import { fmt, type Dict } from '#lib/i18n/index.ts';
	import { href } from '#lib/i18n/links.ts';
	import { readThemeColors } from '#lib/share/card.ts';
	import { TEMPLATES, getTemplate, type TemplateId } from '#lib/share/templates/index.ts';
	import { formatSize, gifSize, type ShareFormat } from '#lib/share/templates/layout.ts';
	import { buildCardData, CAPTION_MAX } from '#lib/share/studio/data.ts';
	import { BACKGROUND_IDS, drawBackground, type BackgroundId } from '#lib/share/studio/backgrounds.ts';
	import { renderFrame, STICKERS, type Scene } from '#lib/share/studio/compose.ts';
	import { coverRect, loadMedia, MAX_MEDIA_MB, MediaLoadError, type MediaView, type UserMedia } from '#lib/share/studio/media.ts';
	import { clipLength, decodeAudioFile, normalizeClip, renderClip, type ClipParams } from '#lib/share/studio/clip.ts';
	import { renderTrack, TRACK_IDS, type TrackId } from '#lib/share/studio/tracks.ts';
	import { exportGif, exportPng, exportVideo, planVideo, type ExportResult } from '#lib/share/studio/encode.ts';
	import { formatBytes } from '#lib/share/studio/plan.ts';
	import { exportFilename, hypeText, intentUrl, INTENT_IDS, INTENT_NAMES } from '#lib/share/studio/intents.ts';
	import { loadStudioFonts } from '#lib/share/studio/fonts.ts';

	let {
		t,
		lang,
		result,
		isPb = false,
		pbDiff = null,
		onclose
	}: {
		t: Dict;
		lang: UiLocale;
		result: TestResult;
		isPb?: boolean;
		pbDiff?: number | null;
		onclose: () => void;
	} = $props();

	const s = $derived(t.studio);
	const uid = $props.id();

	// ------------------------------------------------------------------ durum
	const mobile =
		typeof matchMedia !== 'undefined' && matchMedia('(max-width: 760px), (pointer: coarse)').matches;
	const colors = readThemeColors();
	const ACCENTS = [colors.accent, colors.accent2, '#ff3d6e', '#3ddc97', '#4dabff', '#b06bff', '#ff8c42', '#ffffff'];

	// Stüdyo her zaman Hype ile açılır (axiom tarzı kart; diğerleri tek dokunuşla).
	let template = $state<TemplateId>('hype');
	let format = $state<ShareFormat>('story');
	let compact = $state(mobile);
	let bgPreset = $state<BackgroundId>('gradient');
	let media = $state.raw<UserMedia | null>(null);
	let mediaName = $state('');
	let view = $state<MediaView>({ zoom: 1, ox: 0, oy: 0 });
	let dim = $state(0.15);
	let blur = $state(0);
	let accent = $state(colors.accent);
	let caption = $state('');
	let stickers = $state<string[]>([]);
	let tab = $state<'look' | 'media' | 'music'>('look');

	// Tek ses kaynağı çalar: hazır parça, kullanıcı şarkısı ya da arka plan videosunun sesi.
	// Kaynaklar ayrı saklanır; biri seçilince diğeri susar ama silinmez (geri seçilebilir).
	type Music = { kind: 'none' } | { kind: 'track'; id: TrackId } | { kind: 'file' } | { kind: 'video' };
	let music = $state<Music>({ kind: 'none' });
	let trackBuf = $state.raw<AudioBuffer | null>(null);
	let fileBuf = $state.raw<AudioBuffer | null>(null);
	let fileName = $state('');
	let videoAudio = $state.raw<AudioBuffer | null>(null);
	const musicSource = $derived(
		music.kind === 'track'
			? trackBuf
			: music.kind === 'file'
				? fileBuf
				: music.kind === 'video'
					? videoAudio
					: null
	);
	let clip = $state({ start: 0, volume: 0.8, fadeIn: 0.5, fadeOut: 1.5 });
	/** Kullanıcının kısalttığı klip süresi (null = en uzun kaynak). */
	let trim = $state<number | null>(null);

	let playing = $state(true);
	let busyMsg = $state('');
	let errorMsg = $state('');
	let toast = $state('');
	let toastTimer: ReturnType<typeof setTimeout> | undefined;

	type Phase = 'idle' | 'encoding' | 'done';
	let phase = $state<Phase>('idle');
	let progress = $state(0);
	let output = $state.raw<ExportResult | null>(null);
	let outputUrl = $state('');
	let outputNote = $state('');
	let abort: AbortController | null = null;
	let canShareOutput = $state(false);

	let dlg = $state<HTMLDialogElement>();
	let canvas = $state<HTMLCanvasElement>();
	let fontsReady = $state(false);

	const siteUrl = $derived(
		typeof location === 'undefined' ? '' : new URL(href('/', lang), location.origin).href
	);
	const uiDir = $derived(localeDir(lang));
	const tpl = $derived(getTemplate(template));

	function cardData() {
		return buildCardData(result, { t, uiDir, url: siteUrl, caption, isPb, pbDiff });
	}

	// Önizleme verisi (Replay akışı tek örnek; kaydırma artımlı).
	const data = $derived(cardData());
	/** Şablon animasyonunun süresi; sonrasında son kare tutulur. */
	const animDuration = $derived(tpl.duration(data));
	// Klip = min(60, max(şablon, yüklenen video, seçili kullanıcı sesi)); hazır parçalar uzatmaz.
	const lengths = $derived(
		clipLength({
			template: animDuration,
			video: media?.kind === 'video' ? media.duration : null,
			audio: music.kind === 'file' ? fileBuf?.duration : music.kind === 'video' ? videoAudio?.duration : null,
			trim
		})
	);
	const duration = $derived(lengths.value);
	const size = $derived(formatSize(format, compact));
	/** Önizleme iç çözünürlüğü (ekranda küçültülür). */
	const preview = $derived(format === 'square' ? { w: 720, h: 720 } : { w: 540, h: 960 });

	function scene(d = data): Scene {
		return {
			template: tpl,
			data: d,
			style: { colors, accent, busyBackground: !!media || bgPreset !== 'theme' },
			background: media ? { kind: 'media', media, view: { ...view } } : { kind: 'preset', id: bgPreset },
			palette: { bg: colors.bg, accent, accent2: colors.accent2, text: colors.text, error: colors.error },
			dim,
			blur,
			stickers: [...stickers]
		};
	}

	function say(msg: string) {
		toast = msg;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => (toast = ''), 3500);
	}

	// ------------------------------------------------------------- önizleme döngüsü
	let actx: AudioContext | null = null;
	let clipBuf: AudioBuffer | null = null;
	let audioSrc: AudioBufferSourceNode | null = null;
	let audioStart = 0;
	let t0 = performance.now();
	let pausedAt = 0;

	function clock(): number {
		if (!playing) return pausedAt;
		if (actx && audioSrc) return Math.max(0, actx.currentTime - audioStart) % duration;
		return ((performance.now() - t0) / 1000) % duration;
	}

	function restartClock() {
		t0 = performance.now();
		pausedAt = 0;
		restartAudio();
	}

	function stopAudio() {
		try {
			audioSrc?.stop();
		} catch {
			/* zaten durmuş */
		}
		audioSrc?.disconnect();
		audioSrc = null;
	}

	function restartAudio() {
		stopAudio();
		if (!actx || !clipBuf || !playing || phase === 'encoding') return;
		const src = actx.createBufferSource();
		src.buffer = clipBuf;
		src.loop = true;
		src.connect(actx.destination);
		audioStart = actx.currentTime + 0.05;
		src.start(audioStart);
		audioSrc = src;
	}

	onMount(() => {
		dlg?.showModal();
		const prevOverflow = document.documentElement.style.overflow;
		document.documentElement.style.overflow = 'hidden';
		void loadStudioFonts().then(() => (fontsReady = true));
		let raf = 0;
		const loop = () => {
			raf = requestAnimationFrame(loop);
			const c = canvas;
			if (!c || phase === 'encoding') return;
			const ctx = c.getContext('2d');
			if (!ctx) return;
			const time = clock();
			syncVideo(time);
			renderFrame(ctx, { t: time, duration, animDuration, w: c.width, h: c.height }, scene());
		};
		raf = requestAnimationFrame(loop);
		return () => {
			cancelAnimationFrame(raf);
			document.documentElement.style.overflow = prevOverflow;
			stopAudio();
			void actx?.close();
			media?.close();
			if (outputUrl) URL.revokeObjectURL(outputUrl);
			abort?.abort();
			clearTimeout(toastTimer);
		};
	});

	// Şablon/biçim değişince baştan oynat.
	$effect(() => {
		void template;
		void format;
		untrack(restartClock);
	});

	/**
	 * Video arka planı kendi hızında oynar; yalnız klip saatinden saparsa (klip başa sardı, video
	 * klipten uzun ya da duraklatıldı) hizalanır. Klipten kısa video döngüye girer.
	 */
	function syncVideo(time: number) {
		const m = media;
		if (m?.kind !== 'video' || m.el.seeking) return;
		const want = m.duration < duration ? time % m.duration : Math.min(time, m.duration);
		if (Math.abs(m.el.currentTime - want) > 0.3) m.el.currentTime = want;
	}

	// Video arka planı önizlemede oynasın.
	$effect(() => {
		const m = media;
		if (m?.kind === 'video') {
			if (playing && phase !== 'encoding') void m.el.play().catch(() => {});
			else m.el.pause();
		}
	});

	function togglePlay() {
		if (playing) {
			pausedAt = clock();
			playing = false;
			stopAudio();
		} else {
			playing = true;
			t0 = performance.now() - pausedAt * 1000;
			restartAudio();
		}
	}

	// ------------------------------------------------------------------- müzik
	function ensureAudio(): AudioContext {
		actx ??= new AudioContext();
		if (actx.state === 'suspended') void actx.resume();
		return actx;
	}

	// Hazır parçalar döngüye girer; kullanıcı sesi ve video sesi tekrar etmez. Video sesi
	// görüntüyle senkron kalsın diye hep baştan başlar.
	const clipParams = $derived<ClipParams>(
		normalizeClip(
			music.kind === 'video' ? { ...clip, start: 0 } : clip,
			musicSource?.duration ?? 0,
			duration,
			music.kind === 'track'
		)
	);
	const startMax = $derived(
		music.kind === 'video' ? 0 : Math.max(0, (musicSource?.duration ?? 0) - clipParams.duration)
	);

	let clipTimer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => {
		const src = musicSource;
		const p = clipParams;
		clearTimeout(clipTimer);
		if (!src) {
			clipBuf = null;
			untrack(stopAudio);
			return;
		}
		clipTimer = setTimeout(async () => {
			try {
				clipBuf = await renderClip(src, p, src.sampleRate);
				untrack(restartClock);
			} catch {
				clipBuf = null;
			}
		}, 200);
		return () => clearTimeout(clipTimer);
	});

	async function pickTrack(id: TrackId | null) {
		ensureAudio();
		if (!id) {
			music = { kind: 'none' };
			return;
		}
		music = { kind: 'track', id };
		trackBuf = null;
		clip.start = 0;
		try {
			const buf = await renderTrack(id);
			// Bu arada başka seçim yapıldıysa eski sonucu yok say.
			if (music.kind === 'track' && music.id === id) trackBuf = buf;
		} catch {
			errorMsg = s.audioError;
		}
	}

	function pickSource(kind: 'file' | 'video') {
		ensureAudio();
		music = { kind };
		clip.start = 0;
	}

	async function onAudioFile(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		ensureAudio();
		errorMsg = '';
		if (file.size > MAX_MEDIA_MB * 1024 * 1024) {
			errorMsg = fmt(s.tooLarge, { mb: MAX_MEDIA_MB });
			return;
		}
		busyMsg = s.mediaLoading;
		try {
			fileBuf = await decodeAudioFile(file);
			fileName = file.name;
			music = { kind: 'file' };
			clip.start = 0;
			trim = null;
		} catch {
			errorMsg = s.audioError;
		} finally {
			busyMsg = '';
		}
	}

	// -------------------------------------------------------------------- medya
	async function onMediaFile(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		ensureAudio();
		errorMsg = '';
		busyMsg = s.mediaLoading;
		try {
			const m = await loadMedia(file);
			media?.close();
			media = m;
			mediaName = file.name;
			trim = null;
			// Videonun sesi varsa ve müzik seçili değilse otomatik ses olur (müzik seçiliyse dokunma).
			let va: AudioBuffer | null = null;
			if (m.kind === 'video') {
				try {
					va = await decodeAudioFile(file);
				} catch {
					va = null; // ses izi yok ya da çözülemedi
				}
			}
			if (media !== m) return; // bu arada başka dosya seçildi
			videoAudio = va;
			if (va && music.kind === 'none') music = { kind: 'video' };
			else if (!va && music.kind === 'video') music = { kind: 'none' };
			view = { zoom: 1, ox: 0, oy: 0 };
			// Arka plan net görünsün: okunurluğu bilgi bloğunun arkasındaki yumuşak geçiş sağlar.
			dim = 0.15;
			blur = 0;
		} catch (err) {
			errorMsg =
				err instanceof MediaLoadError && err.code === 'tooLarge'
					? fmt(s.tooLarge, { mb: MAX_MEDIA_MB })
					: s.mediaError;
		} finally {
			busyMsg = '';
		}
	}

	function removeMedia() {
		media?.close();
		media = null;
		mediaName = '';
		dim = 0.15;
		videoAudio = null;
		if (music.kind === 'video') music = { kind: 'none' };
	}

	// Önizlemede sürükleyerek konumlama.
	let drag: { x: number; y: number; ox: number; oy: number } | null = null;
	function onPointerDown(e: PointerEvent) {
		if (!media || !canvas) return;
		canvas.setPointerCapture(e.pointerId);
		drag = { x: e.clientX, y: e.clientY, ox: view.ox, oy: view.oy };
	}
	function onPointerMove(e: PointerEvent) {
		if (!drag || !media || !canvas) return;
		const rect = canvas.getBoundingClientRect();
		const k = canvas.width / rect.width;
		const r = coverRect(media.width, media.height, canvas.width, canvas.height, view);
		const slackX = (r.w - canvas.width) / 2;
		const slackY = (r.h - canvas.height) / 2;
		const clamp = (v: number) => Math.max(-1, Math.min(1, v));
		view.ox = slackX > 0.5 ? clamp(drag.ox + ((e.clientX - drag.x) * k) / slackX) : 0;
		view.oy = slackY > 0.5 ? clamp(drag.oy + ((e.clientY - drag.y) * k) / slackY) : 0;
	}
	function onPointerUp() {
		drag = null;
	}

	function toggleSticker(st: string) {
		stickers = stickers.includes(st)
			? stickers.filter((x) => x !== st)
			: stickers.length >= 4
				? [...stickers.slice(1), st]
				: [...stickers, st];
	}

	// ------------------------------------------------------------- dışa aktarım
	function clearOutput() {
		if (outputUrl) URL.revokeObjectURL(outputUrl);
		output = null;
		outputUrl = '';
		outputNote = '';
		canShareOutput = false;
	}

	function outputFile(r: ExportResult): File {
		return new File([r.blob], exportFilename(result, template, r.ext), { type: r.mime });
	}

	async function runExport(kind: 'video' | 'gif' | 'png') {
		if (phase === 'encoding') return;
		clearOutput();
		errorMsg = '';
		phase = 'encoding';
		progress = 0;
		stopAudio();
		const ctl = new AbortController();
		abort = ctl;
		try {
			await loadStudioFonts();
			// Dışa aktarım için ayrı veri (Replay akışı önizlemeyle paylaşılmaz).
			const sc = scene(cardData());
			let r: ExportResult;
			if (kind === 'png') {
				const full = formatSize(format, false);
				r = await exportPng(sc, full.w, full.h, duration, animDuration);
			} else if (kind === 'gif') {
				const g = gifSize(format);
				r = await exportGif({
					scene: sc,
					w: g.w,
					h: g.h,
					duration,
					animDuration,
					signal: ctl.signal,
					onProgress: (p) => (progress = p)
				});
			} else {
				const fps = 30;
				let audio: AudioBuffer | null = null;
				if (musicSource) audio = await renderClip(musicSource, clipParams, 48000);
				const plan = await planVideo(size.w, size.h, fps, !!audio);
				if (plan.kind === 'none') throw new Error('no-video');
				r = await exportVideo(
					{
						scene: sc,
						w: size.w,
						h: size.h,
						duration,
						animDuration,
						fps,
						audio,
						signal: ctl.signal,
						onProgress: (p) => (progress = p)
					},
					plan
				);
				const notes: string[] = [];
				if (r.ext === 'webm') notes.push(s.webmFallback);
				if (r.silentFallback) notes.push(s.silentFallback);
				outputNote = notes.join(' ');
			}
			output = r;
			outputUrl = URL.createObjectURL(r.blob);
			try {
				canShareOutput = typeof navigator.canShare === 'function' && navigator.canShare({ files: [outputFile(r)] });
			} catch {
				canShareOutput = false;
			}
			phase = 'done';
		} catch (err) {
			phase = 'idle';
			if (err instanceof DOMException && err.name === 'AbortError') say(s.cancelled);
			else errorMsg = err instanceof Error && err.message === 'no-video' ? s.noVideo : s.failed;
			if (!(err instanceof DOMException)) console.warn('[studio] export failed', err);
		} finally {
			abort = null;
			if (phase !== 'encoding') restartClock();
		}
	}

	function cancelExport() {
		abort?.abort();
	}

	// ------------------------------------------------------------------- dağıtım
	const text = $derived(hypeText(result, t, siteUrl, isPb));

	async function shareOutput() {
		if (!output) return;
		try {
			await navigator.share({ files: [outputFile(output)], text, title: t.share.shareTitle });
		} catch (e) {
			if (!(e instanceof DOMException && e.name === 'AbortError')) say(t.share.failed);
		}
	}

	function download(blob: Blob, name: string) {
		const a = document.createElement('a');
		const url = URL.createObjectURL(blob);
		a.href = url;
		a.download = name;
		document.body.append(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1500);
		say(s.downloaded);
	}

	async function pngBlob(): Promise<Blob> {
		if (output?.ext === 'png') return output.blob;
		await loadStudioFonts();
		const full = formatSize(format, false);
		return (await exportPng(scene(cardData()), full.w, full.h, duration, animDuration)).blob;
	}

	async function quickPng() {
		try {
			download(await pngBlob(), exportFilename(result, template, 'png'));
		} catch {
			say(t.share.failed);
		}
	}

	async function copyImage() {
		try {
			// Safari kullanıcı jestini korumak için Promise<Blob> ister.
			await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob() })]);
			say(s.copied);
		} catch {
			say(t.share.failed);
		}
	}

	async function copyText() {
		try {
			await navigator.clipboard.writeText(text);
			say(s.copied);
		} catch {
			say(t.share.failed);
		}
	}

	function openIntent(id: (typeof INTENT_IDS)[number]) {
		window.open(intentUrl(id, text, siteUrl), '_blank', 'noopener,noreferrer');
	}

	const canCopyImage = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write;

	// Arka plan küçük resimleri (statik kare).
	function thumb(node: HTMLCanvasElement, id: BackgroundId) {
		const ctx = node.getContext('2d');
		if (ctx)
			drawBackground(ctx, id, 1.3, node.width, node.height, {
				bg: colors.bg,
				accent: colors.accent,
				accent2: colors.accent2,
				text: colors.text,
				error: colors.error
			});
	}

	function close() {
		abort?.abort();
		dlg?.close();
	}
</script>

<dialog
	bind:this={dlg}
	class="studio"
	aria-labelledby="{uid}-title"
	dir={uiDir}
	onclose={onclose}
	oncancel={(e) => {
		if (phase === 'encoding') {
			e.preventDefault();
			cancelExport();
		}
	}}
>
	<header class="bar">
		<h2 id="{uid}-title">{s.title}</h2>
		<button type="button" class="keycap sm icon" onclick={close} aria-label={s.close} title={s.close}>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
		</button>
	</header>

	<div class="body">
		<section class="stage" aria-label={s.previewLabel}>
			<div class="frame" class:square={format === 'square'}>
				<canvas
					bind:this={canvas}
					width={preview.w}
					height={preview.h}
					class:draggable={!!media}
					aria-label={s.previewLabel}
					onpointerdown={onPointerDown}
					onpointermove={onPointerMove}
					onpointerup={onPointerUp}
					onpointercancel={onPointerUp}
				></canvas>
				{#if !fontsReady}<span class="loading">{s.loading}</span>{/if}
				<button
					type="button"
					class="play"
					onclick={togglePlay}
					aria-label={playing ? s.pause : s.play}
					title={playing ? s.pause : s.play}
				>
					{#if playing}
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" /></svg>
					{:else}
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5l12 7-12 7z" /></svg>
					{/if}
				</button>
			</div>
		</section>

		<section class="sheet">
			<div class="row seg" role="group" aria-label={s.template}>
				{#each TEMPLATES as tp (tp.id)}
					<button type="button" class="keycap sm" aria-pressed={template === tp.id} onclick={() => (template = tp.id)}>
						{s.templates[tp.id]}
					</button>
				{/each}
				<span class="sep" aria-hidden="true"></span>
				{#each ['story', 'square'] as const as f (f)}
					<button type="button" class="keycap sm" aria-pressed={format === f} onclick={() => (format = f)}>
						{s.formats[f]}
					</button>
				{/each}
			</div>

			<div class="tabs" role="tablist" aria-label={s.title}>
				{#each ['look', 'media', 'music'] as const as id (id)}
					<button
						type="button"
						role="tab"
						id="{uid}-tab-{id}"
						aria-selected={tab === id}
						aria-controls="{uid}-panel"
						class:active={tab === id}
						onclick={() => (tab = id)}
					>
						{s.tabs[id]}
					</button>
				{/each}
			</div>

			<div class="panel" role="tabpanel" id="{uid}-panel" aria-labelledby="{uid}-tab-{tab}">
				{#if tab === 'look'}
					<label class="field">
						<span>{s.caption}</span>
						<input
							type="text"
							maxlength={CAPTION_MAX}
							bind:value={caption}
							placeholder={s.captionPlaceholder}
							autocomplete="off"
						/>
					</label>
					<fieldset class="field">
						<legend>{s.accent}</legend>
						<div class="swatches">
							{#each ACCENTS as c (c)}
								<button
									type="button"
									class="swatch"
									style="--c: {c}"
									aria-pressed={accent === c}
									aria-label={c}
									onclick={() => (accent = c)}
								></button>
							{/each}
						</div>
					</fieldset>
					<fieldset class="field">
						<legend>{s.stickers}</legend>
						<div class="stickers">
							{#each STICKERS as st (st)}
								<button
									type="button"
									class="sticker"
									aria-pressed={stickers.includes(st)}
									onclick={() => toggleSticker(st)}>{st}</button
								>
							{/each}
						</div>
					</fieldset>
				{:else if tab === 'media'}
					<fieldset class="field">
						<legend>{s.background}</legend>
						<div class="bgs">
							{#each BACKGROUND_IDS as id (id)}
								<button
									type="button"
									class="bg"
									aria-pressed={!media && bgPreset === id}
									onclick={() => {
										removeMedia();
										bgPreset = id;
									}}
								>
									<canvas width="72" height="96" use:thumb={id} aria-hidden="true"></canvas>
									<span>{s.backgrounds[id]}</span>
								</button>
							{/each}
						</div>
					</fieldset>
					<div class="field">
						<span class="label">{s.upload}</span>
						<div class="row">
							<label class="keycap sm file">
								{s.uploadMedia}
								<input type="file" accept="image/*,video/*,.gif,.mov" onchange={onMediaFile} />
							</label>
							{#if media}
								<span class="fname" title={mediaName}>{mediaName}</span>
								<button type="button" class="keycap sm" onclick={removeMedia}>{s.removeMedia}</button>
							{/if}
							{#if music.kind === 'none' || music.kind === 'video'}
								<!-- Kısayol: arka planı bozmadan müzik ekle (sekme değişmez). -->
								<label class="keycap sm file">
									{s.addMusic}
									<input type="file" accept="audio/*" onchange={onAudioFile} />
								</label>
							{/if}
						</div>
						{#if media}<p class="hint">{s.dragHint}</p>{/if}
					</div>
					{#if media}
						<label class="slider">
							<span>{s.zoom}</span>
							<input type="range" min="1" max="3" step="0.01" bind:value={view.zoom} />
						</label>
					{/if}
					<label class="slider">
						<span>{s.dim}</span>
						<input type="range" min="0" max="0.85" step="0.01" bind:value={dim} />
					</label>
					<label class="slider">
						<span>{s.blur}</span>
						<input type="range" min="0" max="1" step="0.01" bind:value={blur} />
					</label>
					<p class="hint rights">{s.rights}</p>
				{:else}
					<fieldset class="field">
						<legend>{s.music}</legend>
						<div class="chips">
							<button type="button" class="keycap sm" aria-pressed={music.kind === 'none'} onclick={() => pickTrack(null)}>
								{s.noMusic}
							</button>
							{#if videoAudio}
								<button type="button" class="keycap sm" aria-pressed={music.kind === 'video'} onclick={() => pickSource('video')}>
									{s.videoSound}
								</button>
							{/if}
							{#each TRACK_IDS as id (id)}
								<button
									type="button"
									class="keycap sm"
									aria-pressed={music.kind === 'track' && music.id === id}
									onclick={() => pickTrack(id)}
								>
									{s.tracks[id]}
								</button>
							{/each}
							{#if fileBuf}
								<button
									type="button"
									class="keycap sm fname-chip"
									aria-pressed={music.kind === 'file'}
									title={fileName}
									onclick={() => pickSource('file')}
								>
									{fileName}
								</button>
							{/if}
							<label class="keycap sm file">
								{s.uploadAudio}
								<input type="file" accept="audio/*" onchange={onAudioFile} />
							</label>
						</div>
					</fieldset>
					{#if musicSource}
						{#if startMax > 0}
							<label class="slider">
								<span>{s.start} · {fmt(s.seconds, { n: clipParams.start.toFixed(1) })}</span>
								<input type="range" min="0" max={startMax} step="0.1" bind:value={clip.start} />
							</label>
						{/if}
						<label class="slider">
							<span>{s.volume}</span>
							<input type="range" min="0" max="1" step="0.01" bind:value={clip.volume} />
						</label>
						<label class="slider">
							<span>{s.fadeIn} · {fmt(s.seconds, { n: clipParams.fadeIn.toFixed(1) })}</span>
							<input type="range" min="0" max="4" step="0.1" bind:value={clip.fadeIn} />
						</label>
						<label class="slider">
							<span>{s.fadeOut} · {fmt(s.seconds, { n: clipParams.fadeOut.toFixed(1) })}</span>
							<input type="range" min="0" max="4" step="0.1" bind:value={clip.fadeOut} />
						</label>
					{/if}
					<p class="hint rights">{s.rights}</p>
				{/if}
				{#if busyMsg}<p class="hint" role="status">{busyMsg}</p>{/if}
				{#if errorMsg}<p class="error" role="alert">{errorMsg}</p>{/if}
			</div>

			<div class="export">
				{#if phase === 'encoding'}
					<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress * 100)}>
						<div class="fill" style="width: {Math.round(progress * 100)}%"></div>
					</div>
					<div class="row between">
						<span class="hint">{fmt(s.encoding, { p: Math.round(progress * 100) })}</span>
						<button type="button" class="keycap sm" onclick={cancelExport}>{s.cancel}</button>
					</div>
				{:else if phase === 'done' && output}
					<div class="done">
						{#if output.ext === 'mp4' || output.ext === 'webm'}
							<!-- svelte-ignore a11y_media_has_caption -->
							<video src={outputUrl} controls loop playsinline class="thumb"></video>
						{:else}
							<img src={outputUrl} alt={s.previewLabel} class="thumb" />
						{/if}
						<div class="grow">
							<p class="ready">{fmt(s.ready, { size: formatBytes(output.blob.size) })}</p>
							{#if outputNote}<p class="hint">{outputNote}</p>{/if}
							<div class="row">
								{#if canShareOutput}
									<button type="button" class="keycap sm mod" onclick={shareOutput}>{s.shareFile}</button>
								{/if}
								<button
									type="button"
									class="keycap sm"
									class:mod={!canShareOutput}
									onclick={() => output && download(output.blob, exportFilename(result, template, output.ext))}
								>
									{s.download}
								</button>
								<button type="button" class="keycap sm" onclick={clearOutput}>✕</button>
							</div>
							{#if output.ext === 'gif'}<p class="hint">{s.instagramNote}</p>{/if}
						</div>
					</div>
				{:else}
					{#if lengths.max - lengths.min > 0.5}
						<label class="slider">
							<span>{s.clipLength} · {fmt(s.seconds, { n: duration.toFixed(1) })}</span>
							<input
								type="range"
								min={lengths.min}
								max={lengths.max}
								step="0.1"
								value={duration}
								oninput={(e) => {
									const v = Number(e.currentTarget.value);
									trim = v >= lengths.max - 0.05 ? null : v;
								}}
							/>
						</label>
					{/if}
					<div class="formats">
						<button type="button" class="keycap mod big" onclick={() => runExport('video')} title={s.exportMp4Hint}>
							<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h11v12H4zM15 10l5-3v10l-5-3" /></svg>
							{s.exportMp4}
						</button>
						<button type="button" class="keycap" onclick={() => runExport('gif')} title={s.exportGifHint}>{s.exportGif}</button>
						<button type="button" class="keycap" onclick={() => runExport('png')} title={s.exportPngHint}>{s.exportPng}</button>
						<div class="seg mini" role="group" aria-label={s.quality}>
							<button type="button" class="keycap sm" aria-pressed={!compact} onclick={() => (compact = false)}>{s.qualityHd}</button>
							<button type="button" class="keycap sm" aria-pressed={compact} onclick={() => (compact = true)}>{s.qualitySd}</button>
						</div>
					</div>
					<p class="hint">{s.exportMp4Hint}</p>
				{/if}
				<div class="quick" role="group" aria-label={s.quickActions}>
					<span class="label">{s.postTo}</span>
					{#each INTENT_IDS as id (id)}
						<button type="button" class="link" onclick={() => openIntent(id)}>{INTENT_NAMES[id]}</button>
					{/each}
					<span class="sep" aria-hidden="true"></span>
					<button type="button" class="link" onclick={copyText}>{s.copyText}</button>
					{#if canCopyImage}<button type="button" class="link" onclick={copyImage}>{s.copyImage}</button>{/if}
					<button type="button" class="link" onclick={quickPng}>{t.share.download}</button>
				</div>
			</div>
		</section>
	</div>
	<p class="toast" role="status" aria-live="polite">{toast}</p>
</dialog>

<style>
	.studio {
		position: fixed;
		inset: 0;
		width: 100vw;
		height: 100dvh;
		max-width: none;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		background: color-mix(in srgb, var(--bg) 96%, #000);
		color: var(--text);
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	.studio::backdrop {
		background: color-mix(in srgb, #000 60%, transparent);
	}

	.bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--sp-3) var(--sp-4) 0;
		flex: none;
	}

	.bar h2 {
		margin: 0;
		font-size: var(--fs-md);
		font-weight: 600;
	}

	.icon svg,
	.play svg,
	.formats svg {
		width: 1.1em;
		height: 1.1em;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.body {
		flex: 1;
		min-height: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(22rem, 30rem);
		gap: var(--sp-6);
		padding: var(--sp-3) var(--sp-4) var(--sp-4);
	}

	.stage {
		min-height: 0;
		display: grid;
		place-items: center;
	}

	.frame {
		position: relative;
		height: 100%;
		max-height: 100%;
		aspect-ratio: 9 / 16;
		max-width: 100%;
		border-radius: 18px;
		overflow: hidden;
		box-shadow: 0 30px 80px -30px #000;
		background: #000;
	}

	.frame.square {
		aspect-ratio: 1;
		height: auto;
		width: min(100%, 72vh);
	}

	canvas {
		display: block;
		width: 100%;
		height: 100%;
	}

	canvas.draggable {
		cursor: grab;
		touch-action: none;
	}

	.loading {
		position: absolute;
		inset: auto 0 1rem;
		text-align: center;
		font-size: var(--fs-xs);
		color: #fff;
	}

	.play {
		position: absolute;
		inset-block-end: 0.75rem;
		inset-inline-end: 0.75rem;
		width: 2.5rem;
		height: 2.5rem;
		border-radius: 50%;
		border: 0;
		display: grid;
		place-items: center;
		background: color-mix(in srgb, #000 55%, transparent);
		color: #fff;
	}

	.sheet {
		min-height: 0;
		display: flex;
		flex-direction: column;
		gap: var(--sp-3);
		background: var(--surface-sunk, var(--surface));
		border-radius: var(--radius-plate);
		padding: var(--sp-4);
		overflow: hidden;
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sp-2);
	}

	.row.between {
		justify-content: space-between;
	}

	.seg {
		gap: var(--sp-1) var(--sp-2);
	}

	.sep {
		width: 1px;
		height: 1.5rem;
		background: var(--line);
		margin: 0 var(--sp-1);
	}

	.tabs {
		display: flex;
		gap: var(--sp-4);
		border-bottom: 1px solid var(--line);
	}

	.tabs button {
		border: 0;
		background: none;
		color: var(--text-dim);
		font: inherit;
		font-size: var(--fs-sm);
		padding: var(--sp-2) 0;
		border-bottom: 2px solid transparent;
		margin-bottom: -1px;
	}

	.tabs button.active {
		color: var(--text);
		border-bottom-color: var(--accent);
	}

	.panel {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: var(--sp-4);
		padding-inline-end: var(--sp-1);
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
		border: 0;
		margin: 0;
		padding: 0;
		min-width: 0;
	}

	.field > span,
	.field legend,
	.label,
	.slider span {
		font-size: var(--fs-xs);
		color: var(--text-dim);
		padding: 0;
	}

	.field legend {
		margin-bottom: var(--sp-2);
	}

	input[type='text'] {
		font: inherit;
		font-size: var(--fs-sm);
		padding: 0.6em 0.8em;
		border-radius: var(--radius-sm);
		border: 1px solid var(--line);
		background: var(--bg);
		color: var(--text);
	}

	.swatches,
	.stickers,
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--sp-2);
	}

	.swatch {
		width: 2rem;
		height: 2rem;
		border-radius: 50%;
		border: 2px solid transparent;
		background: var(--c);
		box-shadow: 0 0 0 1px var(--line);
	}

	.swatch[aria-pressed='true'] {
		border-color: var(--bg);
		box-shadow: 0 0 0 2px var(--text);
	}

	.sticker {
		width: 2.6rem;
		height: 2.6rem;
		font-size: 1.4rem;
		border-radius: var(--radius-sm);
		border: 1px solid var(--line);
		background: var(--bg);
	}

	.sticker[aria-pressed='true'] {
		border-color: var(--accent);
		background: color-mix(in srgb, var(--accent) 22%, var(--bg));
	}

	.bgs {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(4.5rem, 1fr));
		gap: var(--sp-2);
	}

	.bg {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.25rem;
		padding: 0.3rem;
		border-radius: var(--radius-sm);
		border: 2px solid transparent;
		background: none;
		color: var(--text-dim);
		font: inherit;
		font-size: 0.7rem;
	}

	.bg canvas {
		width: 100%;
		height: auto;
		aspect-ratio: 3 / 4;
		border-radius: 6px;
	}

	.bg[aria-pressed='true'] {
		border-color: var(--accent);
		color: var(--text);
	}

	.file {
		position: relative;
		overflow: hidden;
		max-width: 14rem;
		text-overflow: ellipsis;
	}

	.file input {
		position: absolute;
		inset: 0;
		opacity: 0;
		cursor: pointer;
	}

	.fname {
		font-size: var(--fs-xs);
		color: var(--text-dim);
		max-width: 10rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.fname-chip {
		max-width: 12rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.slider {
		display: grid;
		gap: var(--sp-1);
	}

	.slider input {
		width: 100%;
		accent-color: var(--accent);
	}

	.hint {
		margin: 0;
		font-size: var(--fs-xs);
		color: var(--text-dim);
		line-height: 1.45;
	}

	.rights {
		padding-top: var(--sp-2);
		border-top: 1px solid var(--line);
	}

	.error {
		margin: 0;
		font-size: var(--fs-xs);
		color: var(--error);
	}

	.export {
		flex: none;
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
		padding-top: var(--sp-3);
		border-top: 1px solid var(--line);
	}

	.formats {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sp-2);
	}

	.formats .big {
		flex: 1;
		min-width: 8rem;
		font-size: var(--fs-md);
	}

	.seg.mini {
		display: flex;
		gap: var(--sp-1);
		margin-inline-start: auto;
	}

	.progress {
		height: 0.6rem;
		border-radius: 999px;
		background: color-mix(in srgb, var(--text) 12%, transparent);
		overflow: hidden;
	}

	.fill {
		height: 100%;
		background: var(--accent);
		transition: width 120ms linear;
	}

	.done {
		display: flex;
		gap: var(--sp-3);
		align-items: flex-start;
	}

	.thumb {
		width: 5.5rem;
		max-height: 9rem;
		object-fit: contain;
		border-radius: var(--radius-sm);
		background: #000;
		flex: none;
	}

	.grow {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--sp-2);
	}

	.ready {
		margin: 0;
		font-weight: 600;
		font-size: var(--fs-sm);
	}

	.quick {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sp-1) var(--sp-3);
		font-size: var(--fs-xs);
	}

	.link {
		border: 0;
		background: none;
		padding: 0.2rem 0;
		color: var(--text);
		font: inherit;
		text-decoration: underline;
		text-decoration-color: var(--line);
		text-underline-offset: 3px;
	}

	.link:hover {
		text-decoration-color: var(--accent);
	}

	.toast {
		position: fixed;
		inset-block-end: 1rem;
		inset-inline: 0;
		margin: 0 auto;
		width: fit-content;
		max-width: 90vw;
		padding: 0.5rem 0.9rem;
		border-radius: 999px;
		background: var(--text);
		color: var(--bg);
		font-size: var(--fs-xs);
		pointer-events: none;
		opacity: 0;
		transition: opacity 200ms;
	}

	.toast:not(:empty) {
		opacity: 1;
	}

	/* Telefon: önizleme üstte, denetimler altta kaydırılabilir sayfa. */
	@media (max-width: 760px) {
		.body {
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: minmax(0, 46dvh) minmax(0, 1fr);
			gap: var(--sp-3);
			padding: var(--sp-2) 0 0;
		}

		.frame {
			border-radius: 12px;
		}

		.frame.square {
			width: auto;
			height: 100%;
		}

		.sheet {
			border-radius: 18px 18px 0 0;
			padding: var(--sp-3) var(--sp-4) calc(var(--sp-3) + env(safe-area-inset-bottom));
			box-shadow: 0 -10px 30px -12px #000;
		}

		.seg.mini {
			margin-inline-start: 0;
		}
	}
</style>
