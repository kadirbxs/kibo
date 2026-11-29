// Supabase istemcisi — tembel oluşturulur; ortam değişkenleri yoksa (ya da sunucu tarafı
// prerender'da) null döner, site backend'siz aynen çalışır.
//
// Ortam: PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY (anon/publishable anahtar; gizli DEĞİL,
// RLS korur). Vite bunları `import.meta.env`'e yalnız `envPrefix` 'PUBLIC_' içerirse koyar →
// vite.config.ts: `envPrefix: ['VITE_', 'PUBLIC_']` (ya da SvelteKit 3 `src/env.ts` +
// `defineEnvVars({ PUBLIC_SUPABASE_URL: { public: true, static: true } ... })`). Bkz. docs/supabase.md.
// service_role anahtarı ASLA burada olmaz.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type { SupabaseClient };

export interface SupabaseConfig {
	url: string;
	anonKey: string;
}

/** localStorage anahtarı (aynı origin'deki diğer kadirbxs.github.io projeleriyle çakışmasın). */
export const AUTH_STORAGE_KEY = 'kibo:auth';

let override: SupabaseConfig | null | undefined;
let instance: SupabaseClient | null | undefined;

function envConfig(): SupabaseConfig | null {
	// Vite yalnız birebir `import.meta.env.X` ifadesini derlemede değiştirir; bu yazım korunmalı.
	const url = (import.meta.env.PUBLIC_SUPABASE_URL as string | undefined)?.trim();
	const anonKey = (import.meta.env.PUBLIC_SUPABASE_ANON_KEY as string | undefined)?.trim();
	if (!url || !anonKey || !/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)/.test(url)) return null;
	return { url: url.replace(/\/+$/, ''), anonKey };
}

/** Testler / özel kurulum için yapılandırmayı elle ver (null = backend kapalı). */
export function configureSupabase(cfg: SupabaseConfig | null): void {
	override = cfg;
	instance = undefined;
}

/** Etkin yapılandırma ya da null (backend kapalı). */
export function supabaseConfig(): SupabaseConfig | null {
	return override !== undefined ? override : envConfig();
}

/** Backend açık mı (UI giriş düğmelerini buna göre gösterir). */
export function isBackendEnabled(): boolean {
	return supabaseConfig() !== null;
}

/**
 * Paylaşılan istemci; tarayıcı dışında ya da yapılandırma yoksa null.
 * PKCE akışı: OAuth dönüşü `?code=` ile `/auth/callback/` sayfasına gelir, orada
 * `exchangeCodeForSession` çağrılır (detectSessionInUrl kapalı — tek yer orası).
 */
export function getSupabase(): SupabaseClient | null {
	if (instance !== undefined) return instance;
	if (typeof window === 'undefined') return null; // prerender/SSR: önbelleğe alma
	const cfg = supabaseConfig();
	instance = cfg
		? createClient(cfg.url, cfg.anonKey, {
				auth: {
					flowType: 'pkce',
					persistSession: true,
					autoRefreshToken: true,
					detectSessionInUrl: false,
					storageKey: AUTH_STORAGE_KEY
				}
			})
		: null;
	return instance;
}

/** İstemci yoksa hata fırlatan sürüm (yalnız backend gerektiren akışlarda). */
export function requireSupabase(): SupabaseClient {
	const sb = getSupabase();
	if (!sb) throw new Error('backend_disabled');
	return sb;
}
