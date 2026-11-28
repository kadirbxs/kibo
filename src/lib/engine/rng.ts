// Deterministik rastgele sayı üreteci. Motorda Math.random kullanılmaz.

/** mulberry32: 32-bit tohumdan [0, 1) aralığında sayı üreten hızlı ve deterministik üreteç. */
export function createRng(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** Kripto tabanlı 32-bit işaretsiz tohum. */
export function randomSeed(): number {
	const buf = new Uint32Array(1);
	globalThis.crypto.getRandomValues(buf);
	return buf[0] >>> 0;
}

/** [0, n) aralığında tam sayı. */
export function randInt(rng: () => number, n: number): number {
	return Math.floor(rng() * n);
}
