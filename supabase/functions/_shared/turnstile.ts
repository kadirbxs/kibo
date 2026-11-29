// Cloudflare Turnstile sunucu doğrulaması — SAF (fetch enjekte edilir).
const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export async function verifyTurnstile(
	secret: string | undefined,
	token: unknown,
	ip: string | null,
	fetchFn: Fetch = fetch
): Promise<boolean> {
	if (!secret || typeof token !== 'string' || token.length === 0 || token.length > 2048) return false;
	const form = new URLSearchParams({ secret, response: token });
	if (ip && ip !== 'unknown') form.set('remoteip', ip);
	try {
		const res = await fetchFn(SITEVERIFY, { method: 'POST', body: form });
		if (!res.ok) return false;
		const j = (await res.json()) as { success?: boolean };
		return j.success === true;
	} catch {
		return false;
	}
}
