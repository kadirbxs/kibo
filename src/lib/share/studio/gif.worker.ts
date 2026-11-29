// GIF kodlayıcı Web Worker'ı (gifenc): kareler ana iş parçacığından RGBA olarak gelir.
import { GIFEncoder, applyPalette, quantize, type GifEncoder } from 'gifenc';

export type GifWorkerIn =
	| { type: 'start'; colors: number }
	| { type: 'frame'; data: ArrayBuffer; w: number; h: number; delay: number }
	| { type: 'finish' };

export type GifWorkerOut = { type: 'ack'; size: number } | { type: 'done'; bytes: Uint8Array };

let enc: GifEncoder | null = null;
let colors = 256;
const post = (m: GifWorkerOut, transfer: Transferable[] = []) =>
	(self as unknown as Worker).postMessage(m, transfer);

self.onmessage = (e: MessageEvent<GifWorkerIn>) => {
	const m = e.data;
	if (m.type === 'start') {
		enc = GIFEncoder();
		colors = m.colors;
	} else if (m.type === 'frame' && enc) {
		const rgba = new Uint8ClampedArray(m.data);
		const palette = quantize(rgba, colors, { format: 'rgb565' });
		const index = applyPalette(rgba, palette, 'rgb565');
		enc.writeFrame(index, m.w, m.h, { palette, delay: m.delay });
		post({ type: 'ack', size: enc.bytesView().length });
	} else if (m.type === 'finish' && enc) {
		enc.finish();
		const bytes = enc.bytes();
		enc = null;
		post({ type: 'done', bytes }, [bytes.buffer]);
	}
};
