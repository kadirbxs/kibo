import { describe, expect, it } from 'vitest';
import { getT, loadLocale } from '#lib/i18n/index.ts';
import {
	countUp,
	firstVisibleLine,
	fitSize,
	formatSize,
	frameInsets,
	gifSize,
	mirror,
	progress,
	replayTiming,
	speedLabel,
	stackUp,
	wpmAt,
	wrapWords
} from '#lib/share/templates/layout.ts';
import { alpha, parseColor } from '#lib/share/templates/draw.ts';
import { chooseVideoPlan, firstSupported, formatBytes, gifFrameCount, type EncodeCaps } from '#lib/share/studio/plan.ts';
import { clipLength, gainAt, normalizeClip, sourceTimeAt } from '#lib/share/studio/clip.ts';
import { coverRect, gifFrameAt } from '#lib/share/studio/media.ts';
import { exportFilename, hypeText, intentUrl } from '#lib/share/studio/intents.ts';
import { buildCardData } from '#lib/share/studio/data.ts';
import { demoResult } from '#lib/share/studio/demo.ts';
import { wordDisplay } from '#lib/share/templates/replay.ts';
import { TEMPLATES } from '#lib/share/templates/index.ts';
import { shortcutFor, type ShortcutState } from '#lib/components/test/helpers.ts';

await loadLocale('tr');
const en = getT('en');
const tr = getT('tr');

describe('şablon yerleşim matematiği', () => {
	it('biçim boyutları', () => {
		expect(formatSize('story')).toEqual({ w: 1080, h: 1920 });
		expect(formatSize('story', true)).toEqual({ w: 720, h: 1280 });
		expect(formatSize('square')).toEqual({ w: 1080, h: 1080 });
		expect(gifSize('story')).toEqual({ w: 480, h: 852 });
		expect(gifSize('square')).toEqual({ w: 480, h: 480 });
	});

	it('ilerleme ve sayaç', () => {
		expect(progress(0.5, 0, 1)).toBe(0.5);
		expect(progress(-1, 0, 1)).toBe(0);
		expect(progress(2, 1, 1)).toBe(1);
		expect(countUp(142, 0, 0.2, 1.9)).toBe(0);
		expect(countUp(142, 5, 0.2, 1.9)).toBe(142);
		expect(countUp(142, 1, 0.2, 1.9)).toBeGreaterThan(0);
	});

	it('wpmAt seriyi aradeğerler', () => {
		const h = [
			{ second: 1, wpm: 60, raw: 60, errors: 0 },
			{ second: 2, wpm: 100, raw: 100, errors: 0 }
		];
		expect(wpmAt(h, 0)).toBe(0);
		expect(wpmAt(h, 0.5)).toBe(30);
		expect(wpmAt(h, 1.5)).toBe(80);
		expect(wpmAt(h, 9)).toBe(100);
		expect(wpmAt([], 3, 42)).toBe(42);
	});

	it('replay zamanlaması 5–15 sn ve hız', () => {
		const short = replayTiming(8);
		expect(short.speed).toBe(1);
		expect(short.total).toBeCloseTo(10.5);
		const long = replayTiming(60);
		expect(long.speed).toBe(6);
		expect(long.total).toBeLessThanOrEqual(15);
		expect(replayTiming(1).total).toBe(5);
		expect(speedLabel(1)).toBe('');
		expect(speedLabel(6)).toBe('6×');
		expect(speedLabel(1.73)).toBe('1.7×');
	});

	it('kelime sarma ve görünür pencere', () => {
		expect(wrapWords([30, 30, 30, 30], 70, 5)).toEqual([[0, 1], [2, 3]]);
		expect(wrapWords([100, 10], 50, 5)).toEqual([[0], [1]]);
		expect(firstVisibleLine(0, 10, 4)).toBe(0);
		expect(firstVisibleLine(5, 10, 4)).toBe(4);
		expect(firstVisibleLine(9, 10, 4)).toBe(6);
		expect(firstVisibleLine(3, 3, 4)).toBe(0);
	});

	it('fitSize genişliğe sığdırır', () => {
		const measure = (s: number) => s * 3;
		expect(fitSize(measure, 100, 600)).toBe(100);
		expect(fitSize(measure, 100, 150)).toBe(50);
	});

	it('alttan yukarı yığın ve çerçeve payları', () => {
		expect(stackUp(100, [10, 20], 5)).toEqual([65, 80]);
		// yüksekliği 0 olan öğe aralık almaz
		expect(stackUp(100, [0, 10, 20], 5)).toEqual([65, 65, 80]);
		const f = frameInsets(1080, 1920);
		expect(f.M).toBe(72);
		expect(f.bottom).toBeLessThan(1920);
	});

	it('şablon sırası: Hype, Klasik, Tekrar', () => {
		expect(TEMPLATES.map((x) => x.id)).toEqual(['hype', 'classic', 'replay']);
	});

	it('RTL aynası', () => {
		const m = mirror(1000, true);
		expect(m.x(100)).toBe(900);
		expect(m.align('left')).toBe('right');
		expect(m.align('center')).toBe('center');
		expect(mirror(1000, false).x(100)).toBe(100);
	});

	it('renk ayrıştırma', () => {
		expect(parseColor('#fff')).toEqual([255, 255, 255]);
		expect(parseColor('#5aa9b5')).toEqual([90, 169, 181]);
		expect(parseColor('rgb(1, 2, 3)')).toEqual([1, 2, 3]);
		expect(alpha('#000000', 0.5)).toBe('rgba(0,0,0,0.5)');
		expect(alpha('var(--x)', 0.5)).toBe('var(--x)');
	});
});

describe('kodlama yedek sırası', () => {
	const none: EncodeCaps = {
		avc: false,
		aac: false,
		vp9: false,
		vp8: false,
		opus: false,
		recorderMp4: null,
		recorderWebm: null
	};

	it('WebCodecs H.264 + AAC önce', () => {
		const p = chooseVideoPlan({ ...none, avc: true, aac: true, recorderMp4: 'video/mp4' }, true);
		expect(p).toMatchObject({ kind: 'webcodecs', container: 'mp4', audio: 'aac' });
	});

	it('AAC yoksa Safari MediaRecorder MP4', () => {
		const p = chooseVideoPlan({ ...none, avc: true, recorderMp4: 'video/mp4' }, true);
		expect(p).toMatchObject({ kind: 'recorder', container: 'mp4', audio: true });
	});

	it('sonra sessiz MP4', () => {
		const p = chooseVideoPlan({ ...none, avc: true, vp9: true, opus: true }, true);
		expect(p).toMatchObject({ kind: 'webcodecs', container: 'mp4', audio: null, silentFallback: true });
	});

	it('müzik istenmezse AAC gerekmez', () => {
		const p = chooseVideoPlan({ ...none, avc: true }, false);
		expect(p).toMatchObject({ kind: 'webcodecs', container: 'mp4', audio: null, silentFallback: false });
	});

	it('en son WebM, hiçbiri yoksa none', () => {
		expect(chooseVideoPlan({ ...none, vp8: true, opus: true }, true)).toMatchObject({
			container: 'webm',
			video: 'vp8',
			audio: 'opus'
		});
		expect(chooseVideoPlan({ ...none, recorderWebm: 'video/webm' }, true)).toMatchObject({
			kind: 'recorder',
			container: 'webm'
		});
		expect(chooseVideoPlan(none, true)).toEqual({ kind: 'none' });
	});

	it('firstSupported fırlatan türü atlar', () => {
		const ok = (m: string) => {
			if (m === 'a') throw new Error('x');
			return m === 'c';
		};
		expect(firstSupported(['a', 'b', 'c'], ok)).toBe('c');
		expect(firstSupported(['a'], ok)).toBeNull();
	});

	it('GIF sınırları ve boyut biçimi', () => {
		expect(gifFrameCount(10)).toBe(90);
		expect(gifFrameCount(4, 30)).toBe(60);
		expect(formatBytes(512)).toBe('512 B');
		expect(formatBytes(5.5 * 1024 * 1024)).toBe('5.5 MB');
	});
});

describe('müzik klibi', () => {
	it('parametreleri düzeltir', () => {
		const p = normalizeClip({ start: 100, fadeIn: 9, fadeOut: 9, volume: 2 }, 30, 6);
		expect(p.duration).toBe(6);
		expect(p.start).toBe(24);
		expect(p.fadeIn + p.fadeOut).toBeCloseTo(6);
		expect(p.volume).toBe(1);
		expect(normalizeClip({}, 30, 40).duration).toBe(40);
		expect(normalizeClip({}, 30, 90).duration).toBe(60);
		expect(normalizeClip({ start: 5 }, 3, 6).start).toBe(0);
	});

	it('klip süresi: en uzun kaynak, ≤ 60 sn, kısaltma şablon süresine kadar', () => {
		expect(clipLength({ template: 6 })).toEqual({ min: 6, max: 6, value: 6 });
		expect(clipLength({ template: 6, video: 22.5 }).value).toBe(22.5);
		expect(clipLength({ template: 6, video: 10, audio: 31 }).value).toBe(31);
		expect(clipLength({ template: 6, audio: 200 })).toEqual({ min: 6, max: 60, value: 60 });
		expect(clipLength({ template: 6, audio: 30, trim: 2 }).value).toBe(6);
		expect(clipLength({ template: 6, audio: 30, trim: 12 }).value).toBe(12);
		expect(clipLength({ template: 6, audio: 30, trim: 99 }).value).toBe(30);
		expect(clipLength({ template: 10.5, video: NaN }).value).toBe(10.5);
	});

	it('döngüsüz kısa ses tekrar etmez, fade-out şarkının sonunda', () => {
		const p = normalizeClip({ start: 0, fadeIn: 0, fadeOut: 1, volume: 1 }, 8, 20, false);
		expect(p.duration).toBe(20);
		expect(p.length).toBe(8);
		expect(gainAt(7.5, p)).toBeCloseTo(0.5);
		expect(gainAt(12, p)).toBe(0);
		expect(sourceTimeAt(12, p, 8)).toBe(8);
	});

	it('kazanç zarfı', () => {
		const p = normalizeClip({ start: 0, fadeIn: 1, fadeOut: 2, volume: 0.8 }, 30, 10);
		expect(gainAt(0, p)).toBe(0);
		expect(gainAt(0.5, p)).toBeCloseTo(0.4);
		expect(gainAt(5, p)).toBeCloseTo(0.8);
		expect(gainAt(9, p)).toBeCloseTo(0.4);
		expect(gainAt(11, p)).toBe(0);
	});

	it('kısa kaynakta döngü', () => {
		const p = normalizeClip({ start: 0 }, 4, 6);
		expect(sourceTimeAt(5, p, 4)).toBe(1);
	});
});

describe('medya yerleşimi', () => {
	it('cover + kaydırma boşluk bırakmaz', () => {
		const r = coverRect(1000, 1000, 1080, 1920, { zoom: 1, ox: 0, oy: 0 });
		expect(r.h).toBe(1920);
		expect(r.x).toBe(-(1920 - 1080) / 2);
		const left = coverRect(1000, 1000, 1080, 1920, { zoom: 1, ox: 1, oy: 0 });
		expect(left.x).toBe(0);
		const right = coverRect(1000, 1000, 1080, 1920, { zoom: 1, ox: -5, oy: 0 });
		expect(right.x + right.w).toBe(1080);
	});

	it('GIF karesi zamana göre (döngüsel)', () => {
		const frames = [
			{ image: 'a', end: 0.1 },
			{ image: 'b', end: 0.3 },
			{ image: 'c', end: 0.4 }
		];
		expect(gifFrameAt(frames, 0.4, 0)).toBe('a');
		expect(gifFrameAt(frames, 0.4, 0.15)).toBe('b');
		expect(gifFrameAt(frames, 0.4, 0.35)).toBe('c');
		expect(gifFrameAt(frames, 0.4, 0.45)).toBe('a');
	});
});

describe('paylaşım metni ve niyetler', () => {
	const r = demoResult({ wpm: 140 });

	it('yerelleşmiş kışkırtıcı metin, Latin rakam', () => {
		const e = hypeText(r, en, 'https://k.io/');
		expect(e).toMatch(/^\d+ wpm in .+\. https:\/\/k\.io\/$/);
		expect(e).not.toContain('👀');
		const t = hypeText(r, tr, 'https://k.io/', true);
		expect(t).toMatch(/^Yeni rekor: .+ testinde \d+ wpm 🔥 https:\/\/k\.io\/$/);
	});

	it('intent bağlantıları', () => {
		const text = 'hi 👀 https://k.io/';
		expect(intentUrl('x', text, 'https://k.io/')).toBe(`https://x.com/intent/post?text=${encodeURIComponent(text)}`);
		expect(intentUrl('whatsapp', text, 'https://k.io/')).toContain('https://wa.me/?text=');
		const tg = new URL(intentUrl('telegram', text, 'https://k.io/'));
		expect(tg.searchParams.get('url')).toBe('https://k.io/');
		expect(tg.searchParams.get('text')).toBe('hi 👀');
		const rd = new URL(intentUrl('reddit', text, 'https://k.io/'));
		expect(rd.searchParams.get('title')).toBe('hi 👀');
	});

	it('dosya adı', () => {
		expect(exportFilename(r, 'hype', 'mp4')).toMatch(/^kibo-\d+wpm-hype\.mp4$/);
	});
});

describe('kart verisi ve replay akışı', () => {
	it('örnek sonuç gerçek oturumdan, akış oynatılabilir', () => {
		const r = demoResult();
		expect(r.keylog.length).toBeGreaterThan(50);
		const d = buildCardData(r, { t: en, uiDir: 'ltr', url: 'https://k.io/kibo/', caption: 'x'.repeat(80) });
		expect(d.url).toBe('k.io/kibo');
		expect(d.caption.length).toBe(60);
		expect(d.replay).not.toBeNull();
		const start = d.replay!.at(0);
		const end = d.replay!.at(d.replay!.durationMs);
		expect(start.index).toBe(0);
		expect(end.words.filter((w) => w.committed).length).toBeGreaterThan(5);
		// geri sarma baştan kurar
		expect(d.replay!.at(0).index).toBe(0);
	});

	it('PB başarısız sonuçta gösterilmez; fazla harfler görünür', () => {
		const r = { ...demoResult(), failed: true };
		expect(buildCardData(r, { t: en, uiDir: 'ltr', url: '', isPb: true }).isPb).toBe(false);
		expect(wordDisplay({ target: 'abc', typed: 'abcde' })).toBe('abcde');
		expect(wordDisplay({ target: 'abc', typed: 'a' })).toBe('abc');
	});
});

describe('S kısayolu', () => {
	const base: ShortcutState = {
		quickRestart: 'tab',
		phase: 'result',
		inputFocused: false,
		started: false,
		zen: false,
		onNextButton: false,
		inEditable: false,
		onControl: false,
		paletteOpen: false,
		resultLocked: false
	};
	const key = (k: string) => ({ key: k, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, repeat: false });

	it('sonuç ekranında S stüdyoyu açar, diğer tuşlar yeni test', () => {
		expect(shortcutFor(key('s'), base)).toBe('share');
		expect(shortcutFor(key('S'), base)).toBe('share');
		expect(shortcutFor(key('a'), base)).toBe('next');
	});

	it('kilitte, stüdyo/palet açıkken ya da yazarken S paylaşmaz', () => {
		expect(shortcutFor(key('s'), { ...base, resultLocked: true })).toBe('swallow');
		expect(shortcutFor(key('s'), { ...base, paletteOpen: true })).toBeNull();
		expect(shortcutFor(key('s'), { ...base, phase: 'test' })).not.toBe('share');
	});
});
