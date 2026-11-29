// encodeGif: pump yeniden girişi (kare çoğalması → 'finish' hiç gönderilmez) ve önceden iptal.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const prepared: number[] = [];
vi.mock('#lib/share/studio/compose.ts', () => ({
	prepareFrame: vi.fn(async (_scene: unknown, t: number) => {
		prepared.push(t);
		await new Promise((r) => setTimeout(r, 1));
	}),
	renderFrame: vi.fn()
}));

const { exportGif } = await import('#lib/share/studio/encode.ts');

class FakeWorker {
	static instances: FakeWorker[] = [];
	onmessage: ((e: { data: unknown }) => void) | null = null;
	onerror: ((e: unknown) => void) | null = null;
	frames = 0;
	finished = 0;
	terminated = false;
	constructor() {
		FakeWorker.instances.push(this);
	}
	postMessage(m: { type: string }) {
		if (this.terminated) return;
		// gerçek işçi gibi: her kare için hemen (eşzamansız) 'ack'
		if (m.type === 'frame') {
			this.frames++;
			const size = this.frames;
			queueMicrotask(() => this.onmessage?.({ data: { type: 'ack', size } }));
		} else if (m.type === 'finish') {
			this.finished++;
			queueMicrotask(() => this.onmessage?.({ data: { type: 'done', bytes: new Uint8Array(4) } }));
		}
	}
	terminate() {
		this.terminated = true;
	}
}

beforeEach(() => {
	prepared.length = 0;
	FakeWorker.instances = [];
	vi.stubGlobal('Worker', FakeWorker);
	vi.stubGlobal('document', {
		createElement: () => ({
			getContext: () => ({ getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) })
		})
	});
});
afterEach(() => vi.unstubAllGlobals());

const job = (signal: AbortSignal) => ({
	scene: {} as never,
	w: 4,
	h: 4,
	duration: 1,
	animDuration: 1,
	signal,
	onProgress: () => {}
});

describe('exportGif', () => {
	it('her kareyi tam bir kez gönderir ve biter (yeniden giriş yok)', async () => {
		const res = await exportGif(job(new AbortController().signal));
		expect(res.mime).toBe('image/gif');
		const w = FakeWorker.instances[0];
		expect(w.frames).toBe(15);
		expect(w.finished).toBe(1);
		expect(prepared).toEqual(Array.from({ length: 15 }, (_, i) => i / 15));
	});

	it('önceden iptal edilmiş sinyalle askıda kalmaz, AbortError ile reddeder', async () => {
		const ac = new AbortController();
		ac.abort();
		await expect(exportGif(job(ac.signal))).rejects.toMatchObject({ name: 'AbortError' });
		expect(FakeWorker.instances.every((w) => w.terminated)).toBe(true);
	});
});
