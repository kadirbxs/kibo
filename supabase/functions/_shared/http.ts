// HTTP yardımcıları — SAF (web standardı Request/Response/crypto; Deno API'si yok).

export const DEFAULT_ORIGINS = [
	'https://kadirbxs.github.io',
	'http://localhost:5173',
	'http://127.0.0.1:5173',
	'http://localhost:4173'
];

/** "a,b,c" → liste; boşsa varsayılanlar. Sondaki eğik çizgiler atılır. */
export function parseOrigins(env: string | undefined | null): string[] {
	const list = (env ?? '')
		.split(',')
		.map((s) => s.trim().replace(/\/+$/, ''))
		.filter(Boolean);
	return list.length > 0 ? list : DEFAULT_ORIGINS;
}

/**
 * Origin izinli mi. Not: tüm `kadirbxs.github.io` projeleri aynı origin'i paylaşır
 * (PLAN "Aynı origin") — o hesaptaki diğer Pages repolarına güvenilmeyen JS konmamalı.
 * Origin başlığı olmayan istekler (curl, sunucu) CORS kapsamı dışındadır; yetki JWT ile denetlenir.
 */
export function isAllowedOrigin(origin: string | null, allowed: readonly string[]): boolean {
	if (!origin) return true;
	return allowed.includes(origin.replace(/\/+$/, ''));
}

export function corsHeaders(origin: string | null, allowed: readonly string[]): Record<string, string> {
	const h: Record<string, string> = {
		'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
		'Access-Control-Allow-Methods': 'POST, OPTIONS',
		'Access-Control-Max-Age': '86400',
		Vary: 'Origin'
	};
	if (origin && isAllowedOrigin(origin, allowed)) h['Access-Control-Allow-Origin'] = origin;
	return h;
}

export function json(body: unknown, status: number, cors: Record<string, string>, extra: Record<string, string> = {}) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra }
	});
}

export function fail(code: string, status: number, cors: Record<string, string>) {
	return json({ error: code }, status, cors);
}

/** Gövdeyi en fazla `limit` bayt okuyup JSON ayrıştırır; aşım/bozuk → null. */
export async function readJson(req: Request, limit: number): Promise<unknown | null> {
	const len = Number(req.headers.get('content-length') ?? '0');
	if (len > limit) return null;
	const reader = req.body?.getReader();
	if (!reader) return null;
	const chunks: Uint8Array[] = [];
	let total = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		total += value.length;
		if (total > limit) {
			await reader.cancel().catch(() => {});
			return null;
		}
		chunks.push(value);
	}
	const buf = new Uint8Array(total);
	let off = 0;
	for (const c of chunks) {
		buf.set(c, off);
		off += c.length;
	}
	try {
		return JSON.parse(new TextDecoder().decode(buf));
	} catch {
		return null;
	}
}

/** İstemci IP'si (Supabase Edge: x-forwarded-for ilk değer). */
export function clientIp(req: Request): string {
	const xff = req.headers.get('x-forwarded-for');
	if (xff) return xff.split(',')[0].trim();
	return req.headers.get('cf-connecting-ip') ?? req.headers.get('x-real-ip') ?? 'unknown';
}

/** IP'yi tuzlu SHA-256 ile özetler (ham IP saklanmaz — KVKK/GDPR). */
export async function hashIp(ip: string, salt: string): Promise<string> {
	const data = new TextEncoder().encode(`${salt}:${ip}`);
	const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
	let hex = '';
	for (const b of digest.subarray(0, 12)) hex += b.toString(16).padStart(2, '0');
	return hex;
}

/** Authorization: Bearer <jwt> → jwt ya da null. */
export function bearer(req: Request): string | null {
	const h = req.headers.get('authorization') ?? '';
	const m = /^Bearer\s+(.+)$/i.exec(h);
	return m ? m[1].trim() : null;
}
