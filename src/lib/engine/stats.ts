// Saf istatistik fonksiyonları.

/** Karakter sayısı ve milisaniyeden WPM (5 karakter = 1 kelime). */
export function wpmFrom(chars: number, ms: number): number {
	if (!(ms > 0)) return 0;
	return chars / 5 / (ms / 60000);
}

export function mean(values: number[]): number {
	if (values.length === 0) return 0;
	let s = 0;
	for (const v of values) s += v;
	return s / values.length;
}

/** Popülasyon standart sapması. */
export function stdDev(values: number[]): number {
	if (values.length === 0) return 0;
	const m = mean(values);
	let s = 0;
	for (const v of values) s += (v - m) * (v - m);
	return Math.sqrt(s / values.length);
}

/** Tutarlılık = 100·(1 − tanh(c + c³/3 + c⁵/5)), c = std/mean (mean 0 → 0). */
export function consistency(values: number[]): number {
	const m = mean(values);
	if (m === 0) return 0;
	const c = stdDev(values) / m;
	return 100 * (1 - Math.tanh(c + c ** 3 / 3 + c ** 5 / 5));
}

export function round2(n: number): number {
	return Math.round(n * 100) / 100;
}
