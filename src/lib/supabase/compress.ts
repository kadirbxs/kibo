// Tuş günlüğü sıkıştırma (meydan okuma linkleri) — saf, bağımlılıksız; tarayıcı, Deno ve
// Node 18+'te ortak web API'leri (CompressionStream 'deflate-raw', TextEncoder, btoa/atob).
// Edge Function'lar da bunu import eder: içine başka modül import'u EKLEMEYİN.

/** Sıkıştırılmış meydan okuma günlüğünün üst sınırı (bayt). */
export const CHALLENGE_KEYLOG_MAX_BYTES = 32 * 1024;
/** Açılmış günlüğün üst sınırı (zip bombası koruması). */
export const KEYLOG_MAX_CHARS = 256 * 1024;

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream, limit?: number) {
	const writer = stream.writable.getWriter();
	void writer.write(data as unknown as BufferSource).catch(() => {});
	void writer.close().catch(() => {});
	const reader = stream.readable.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		total += value.length;
		if (limit !== undefined && total > limit) {
			await reader.cancel().catch(() => {});
			throw new Error('too_large');
		}
		chunks.push(value);
	}
	const out = new Uint8Array(total);
	let off = 0;
	for (const c of chunks) {
		out.set(c, off);
		off += c.length;
	}
	return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
	let bin = '';
	for (let i = 0; i < bytes.length; i += 0x8000) {
		bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	}
	return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
	if (!/^[A-Za-z0-9+/]*={0,2}$/.test(b64)) throw new Error('bad_base64');
	const bin = atob(b64);
	const out = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
	return out;
}

/** encodeKeylog çıktısını deflate-raw + base64 yapar. */
export async function compressKeylog(encoded: string): Promise<string> {
	const bytes = new TextEncoder().encode(encoded);
	return bytesToBase64(await pipe(bytes, new CompressionStream('deflate-raw')));
}

/** compressKeylog tersi; boyut sınırları aşılırsa 'too_large' hatası. */
export async function decompressKeylog(b64: string): Promise<string> {
	const bytes = base64ToBytes(b64);
	if (bytes.length > CHALLENGE_KEYLOG_MAX_BYTES) throw new Error('too_large');
	const out = await pipe(bytes, new DecompressionStream('deflate-raw'), KEYLOG_MAX_CHARS * 4);
	const text = new TextDecoder('utf-8', { fatal: true }).decode(out);
	if (text.length > KEYLOG_MAX_CHARS) throw new Error('too_large');
	return text;
}
