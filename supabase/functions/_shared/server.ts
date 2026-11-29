// Deno'ya özgü ortak katman: ortam, service_role istemcisi, CORS'lu işleyici, kimlik, hız sınırı.
// (Saf yardımcılar http.ts / verify.ts / token.ts'de; bu dosya yalnız Edge Runtime'da çalışır.)
import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2.119.0';
import { bearer, clientIp, corsHeaders, fail, hashIp, isAllowedOrigin, parseOrigins } from './http.ts';
import { DEFAULT_WORDLIST_BASE } from './wordlists.ts';

export type { SupabaseClient, User };

export interface Env {
	supabaseUrl: string;
	serviceKey: string;
	tokenSecret: string;
	turnstileSecret: string | undefined;
	ipSalt: string;
	allowedOrigins: string[];
	wordlistBase: string;
}

function readEnv(): Env {
	const get = (k: string) => Deno.env.get(k)?.trim() || undefined;
	const supabaseUrl = get('SUPABASE_URL');
	const serviceKey = get('SUPABASE_SERVICE_ROLE_KEY');
	if (!supabaseUrl || !serviceKey) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing');
	return {
		supabaseUrl,
		serviceKey,
		tokenSecret: get('TOKEN_SECRET') ?? '',
		turnstileSecret: get('TURNSTILE_SECRET_KEY'),
		ipSalt: get('IP_HASH_SALT') ?? get('TOKEN_SECRET') ?? 'kibo',
		allowedOrigins: parseOrigins(get('ALLOWED_ORIGINS')),
		wordlistBase: get('WORDLIST_BASE_URL') ?? DEFAULT_WORDLIST_BASE
	};
}

let cachedAdmin: SupabaseClient | null = null;

/** service_role istemcisi (RLS'i aşar) — yalnız sunucuda. */
export function adminClient(env: Env): SupabaseClient {
	cachedAdmin ??= createClient(env.supabaseUrl, env.serviceKey, {
		auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
	});
	return cachedAdmin;
}

export interface Ctx {
	req: Request;
	env: Env;
	cors: Record<string, string>;
	admin: SupabaseClient;
	user: User | null;
	ip: string;
	/** tuzlu IP özeti (rate limit anahtarı) */
	ipKey: string;
}

/** Fonksiyonun döndürdüğü kodlu hata (handle yakalar → JSON yanıt). */
export class HttpError extends Error {
	constructor(
		readonly code: string,
		readonly status: number
	) {
		super(code);
	}
}

/**
 * CORS + yöntem + kimlik + hata yakalama sarmalayıcısı.
 * auth 'required': geçerli kullanıcı JWT'si yoksa 401. 'optional': anon anahtarla da çalışır.
 */
export function handle(auth: 'required' | 'optional', fn: (ctx: Ctx) => Promise<Response>): void {
	Deno.serve(async (req) => {
		let env: Env;
		try {
			env = readEnv();
		} catch (e) {
			console.error(e);
			return new Response(JSON.stringify({ error: 'server_error' }), { status: 500 });
		}
		const origin = req.headers.get('origin');
		const cors = corsHeaders(origin, env.allowedOrigins);
		if (req.method === 'OPTIONS') {
			return new Response(null, { status: isAllowedOrigin(origin, env.allowedOrigins) ? 204 : 403, headers: cors });
		}
		if (!isAllowedOrigin(origin, env.allowedOrigins)) return fail('origin_not_allowed', 403, cors);
		if (req.method !== 'POST') return fail('bad_request', 405, cors);
		try {
			const admin = adminClient(env);
			const jwt = bearer(req);
			let user: User | null = null;
			if (jwt) {
				const { data, error } = await admin.auth.getUser(jwt);
				if (!error && data.user && !data.user.is_anonymous) user = data.user;
			}
			if (auth === 'required' && !user) return fail('unauthorized', 401, cors);
			const ip = clientIp(req);
			const ipKey = await hashIp(ip, env.ipSalt);
			return await fn({ req, env, cors, admin, user, ip, ipKey });
		} catch (e) {
			if (e instanceof HttpError) return fail(e.code, e.status, cors);
			console.error(e);
			return fail('server_error', 500, cors);
		}
	});
}

/** Sabit pencere hız sınırı (SQL rate_limit_hit). Aşıldıysa 429 fırlatır. */
export async function rateLimit(
	admin: SupabaseClient,
	key: string,
	limit: { window: number; max: number }
): Promise<void> {
	const { data, error } = await admin.rpc('rate_limit_hit', {
		p_key: key,
		p_window_seconds: limit.window,
		p_max: limit.max
	});
	if (error) throw new Error(`rate_limit_hit: ${error.message}`);
	if (data !== true) throw new HttpError('rate_limited', 429);
}

/** Profil yasaklı mı / kullanıcı adı seçilmiş mi. */
export async function profileState(
	admin: SupabaseClient,
	userId: string
): Promise<{ banned: boolean; username: string | null; country: string | null } | null> {
	const { data, error } = await admin
		.from('profiles')
		.select('banned, username, country')
		.eq('id', userId)
		.maybeSingle();
	if (error) throw new Error(error.message);
	return data as { banned: boolean; username: string | null; country: string | null } | null;
}
