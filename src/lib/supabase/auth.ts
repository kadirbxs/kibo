// Giriş/çıkış — OAuth (Google, Discord, GitHub) PKCE akışı. E-posta (sihirli bağlantı) kodu
// hazır ama alan adı + SMTP gelene dek sunucuda kapalı (supabase/config.toml [auth.email]).
import type { Session, User } from '@supabase/supabase-js';
import { getSupabase, requireSupabase } from './client';

export type OAuthProvider = 'google' | 'discord' | 'github';
export const OAUTH_PROVIDERS: readonly OAuthProvider[] = ['google', 'discord', 'github'];

/** Giriş sonrası dönülecek sayfa (callback sayfası okur). */
export const RETURN_TO_KEY = 'kibo:auth-return';

/**
 * Callback adresi: `<origin><base>[/<dil>]/auth/callback/` (trailingSlash = always). Dil öneki
 * (`tr`) verilirse callback sayfası o dilde açılır. Supabase "Redirect URLs" listesinde birebir
 * bulunmalı (docs/supabase.md; ör. `…/kibo/auth/callback/` ve `…/kibo/tr/auth/callback/`).
 */
export function callbackUrl(origin: string, base: string, localePrefix?: string | null): string {
	const b = base.replace(/\/+$/, '');
	const l =
		localePrefix && /^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/.test(localePrefix) ? `/${localePrefix}` : '';
	return `${origin.replace(/\/+$/, '')}${b}${l}/auth/callback/`;
}

/**
 * Yalnız aynı origin'deki, base altındaki göreli yolları kabul eder (açık yönlendirme önleme;
 * aynı origin'deki diğer GitHub Pages projelerine de dönülmez). Callback sayfasının kendisi
 * (döngü) kökle değiştirilir.
 */
export function safeReturnPath(path: string | null | undefined, base: string): string {
	const b = base.replace(/\/+$/, '');
	const fallback = `${b}/`;
	if (!path || !path.startsWith('/') || path.startsWith('//') || path.includes('\\'))
		return fallback;
	if (/[\u0000-\u001f]/.test(path)) return fallback;
	if (b && path !== b && !path.startsWith(b + '/') && !path.startsWith(b + '?')) return fallback;
	if (/\/auth\/callback\/?(?:[?#]|$)/.test(path)) return fallback;
	return path;
}

/**
 * OAuth girişini başlatır (tarayıcı sağlayıcıya yönlenir). Google'da yalnız temel kapsamlar
 * (email/profile → doğrulamasız yayınlanabilir), GitHub'da `read:user user:email`, Discord'da `identify email`.
 */
export async function signInWithProvider(
	provider: OAuthProvider,
	opts: { base: string; returnTo?: string; localePrefix?: string | null }
): Promise<void> {
	const sb = requireSupabase();
	try {
		sessionStorage.setItem(
			RETURN_TO_KEY,
			safeReturnPath(opts.returnTo ?? location.pathname + location.search, opts.base)
		);
	} catch {
		/* gizli mod: dönüş yolu kök olur */
	}
	const scopes =
		provider === 'github'
			? 'read:user user:email'
			: provider === 'discord'
				? 'identify email'
				: undefined;
	const { error } = await sb.auth.signInWithOAuth({
		provider,
		options: { redirectTo: callbackUrl(location.origin, opts.base, opts.localePrefix), scopes }
	});
	if (error) throw new Error(error.message);
}

/** E-posta sihirli bağlantı (alan adı + SMTP açılınca; Turnstile jetonu gerekir). */
export async function signInWithEmail(
	email: string,
	opts: { base: string; captchaToken: string }
): Promise<void> {
	const sb = requireSupabase();
	const { error } = await sb.auth.signInWithOtp({
		email,
		options: {
			emailRedirectTo: callbackUrl(location.origin, opts.base),
			captchaToken: opts.captchaToken
		}
	});
	if (error) throw new Error(error.message);
}

/**
 * `/auth/callback/` sayfası çağırır: URL'deki `?code=` PKCE kodunu oturuma çevirir, dönüş yolunu
 * verir. Hata parametresi (`?error_description=`) varsa fırlatır.
 */
export async function completeSignIn(
	url: URL,
	base: string
): Promise<{ user: User | null; returnTo: string }> {
	const sb = requireSupabase();
	const err = url.searchParams.get('error_description') ?? url.searchParams.get('error');
	if (err) throw new Error(err);
	const code = url.searchParams.get('code');
	if (!code) throw new Error('missing_code');
	const { data, error } = await sb.auth.exchangeCodeForSession(code);
	if (error) throw new Error(error.message);
	let returnTo: string | null = null;
	try {
		returnTo = sessionStorage.getItem(RETURN_TO_KEY);
		sessionStorage.removeItem(RETURN_TO_KEY);
	} catch {
		/* yok say */
	}
	return { user: data.user, returnTo: safeReturnPath(returnTo, base) };
}

export async function signOut(): Promise<void> {
	const sb = getSupabase();
	if (!sb) return;
	await sb.auth.signOut({ scope: 'local' });
}

export async function currentSession(): Promise<Session | null> {
	const sb = getSupabase();
	if (!sb) return null;
	const { data } = await sb.auth.getSession();
	return data.session;
}

/** Oturum değişikliklerini dinler; aboneliği kaldıran fonksiyon döner. */
export function onAuthChange(cb: (session: Session | null) => void): () => void {
	const sb = getSupabase();
	if (!sb) return () => {};
	const { data } = sb.auth.onAuthStateChange((_event, session) => cb(session));
	return () => data.subscription.unsubscribe();
}
