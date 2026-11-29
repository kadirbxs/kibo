// İmzalı test jetonu — SAF (yalnız WebCrypto; Deno + Node). Biçim:
//   <token-id (uuid)>.<issuedAt ms>.<HMAC-SHA256(secret, "<id>.<issuedAt>") base64url>
// İmza, veritabanına gitmeden sahte/bozuk jetonları eler; tek kullanımlık olma ve yapılandırma
// veritabanındaki test_tokens satırından gelir (consume_test_token atomik günceller).

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function b64url(bytes: ArrayBuffer): string {
	let bin = '';
	for (const b of new Uint8Array(bytes)) bin += String.fromCharCode(b);
	return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hmac(secret: string, msg: string): Promise<string> {
	if (!secret || secret.length < 32) throw new Error('TOKEN_SECRET must be at least 32 characters');
	const enc = new TextEncoder();
	const key = await crypto.subtle.importKey(
		'raw',
		enc.encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign']
	);
	return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}

/** Sabit zamanlı karşılaştırma. */
export function safeEqual(a: string, b: string): boolean {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}

export async function signToken(secret: string, id: string, issuedAtMs: number): Promise<string> {
	const payload = `${id}.${Math.floor(issuedAtMs)}`;
	return `${payload}.${await hmac(secret, payload)}`;
}

/** İmza geçerliyse { id, issuedAt } (ms), değilse null. */
export async function verifyToken(
	secret: string,
	token: unknown
): Promise<{ id: string; issuedAt: number } | null> {
	if (typeof token !== 'string' || token.length > 200) return null;
	const parts = token.split('.');
	if (parts.length !== 3) return null;
	const [id, issued, sig] = parts;
	if (!UUID_RE.test(id) || !/^\d{1,15}$/.test(issued)) return null;
	const expected = await hmac(secret, `${id}.${issued}`);
	if (!safeEqual(sig, expected)) return null;
	return { id, issuedAt: Number(issued) };
}
