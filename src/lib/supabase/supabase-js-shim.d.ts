// GEÇİCİ tip kalıbı: `@supabase/supabase-js` henüz bağımlılık değil.
// `npm i @supabase/supabase-js@2.119.0` (2026-11-04 yayımı) kurulunca BU DOSYAYI SİLİN —
// ortam modülü bildirimi gerçek paketin tiplerini gölgeler. Yalnız client/auth/api.ts'nin
// kullandığı yüzey (supabase-js v2 API'si) tanımlıdır.
declare module '@supabase/supabase-js' {
	export interface SupabaseError {
		message: string;
		code?: string;
		status?: number;
		details?: string;
		hint?: string;
	}
	export interface User {
		id: string;
		email?: string;
		user_metadata: Record<string, unknown>;
		app_metadata: Record<string, unknown>;
		is_anonymous?: boolean;
	}
	export interface Session {
		access_token: string;
		refresh_token: string;
		expires_at?: number;
		user: User;
	}
	export type Provider = 'google' | 'discord' | 'github' | (string & {});
	export type AuthChangeEvent =
		| 'INITIAL_SESSION'
		| 'SIGNED_IN'
		| 'SIGNED_OUT'
		| 'TOKEN_REFRESHED'
		| 'USER_UPDATED'
		| 'PASSWORD_RECOVERY';

	interface Result<T> {
		data: T;
		error: SupabaseError | null;
	}

	export interface PostgrestBuilder<T> extends PromiseLike<Result<T>> {
		select(columns?: string, opts?: { count?: 'exact' | 'planned' | 'estimated'; head?: boolean }): PostgrestBuilder<T>;
		eq(column: string, value: unknown): PostgrestBuilder<T>;
		neq(column: string, value: unknown): PostgrestBuilder<T>;
		in(column: string, values: readonly unknown[]): PostgrestBuilder<T>;
		gt(column: string, value: unknown): PostgrestBuilder<T>;
		order(column: string, opts?: { ascending?: boolean }): PostgrestBuilder<T>;
		limit(n: number): PostgrestBuilder<T>;
		range(from: number, to: number): PostgrestBuilder<T>;
		single(): PostgrestBuilder<T>;
		maybeSingle(): PostgrestBuilder<T>;
		insert(values: unknown): PostgrestBuilder<T>;
		update(values: unknown): PostgrestBuilder<T>;
		delete(): PostgrestBuilder<T>;
	}

	export interface StorageBucketApi {
		upload(
			path: string,
			body: Blob | ArrayBuffer,
			opts?: { upsert?: boolean; contentType?: string; cacheControl?: string }
		): Promise<Result<{ path: string } | null>>;
		remove(paths: string[]): Promise<Result<unknown>>;
		getPublicUrl(path: string): { data: { publicUrl: string } };
	}

	export interface RealtimeChannel {
		on(type: string, filter: Record<string, unknown>, cb: (payload: unknown) => void): RealtimeChannel;
		subscribe(cb?: (status: string, err?: Error) => void): RealtimeChannel;
		send(msg: { type: string; event: string; payload?: unknown }): Promise<string>;
		track(state: Record<string, unknown>): Promise<string>;
		presenceState(): Record<string, unknown[]>;
		unsubscribe(): Promise<string>;
	}

	export interface SupabaseClient {
		auth: {
			getSession(): Promise<Result<{ session: Session | null }>>;
			getUser(): Promise<Result<{ user: User | null }>>;
			signInWithOAuth(opts: {
				provider: Provider;
				options?: { redirectTo?: string; scopes?: string; queryParams?: Record<string, string>; skipBrowserRedirect?: boolean };
			}): Promise<Result<{ provider: Provider; url: string | null }>>;
			signInWithOtp(opts: {
				email: string;
				options?: { emailRedirectTo?: string; captchaToken?: string; shouldCreateUser?: boolean };
			}): Promise<Result<unknown>>;
			exchangeCodeForSession(code: string): Promise<Result<{ session: Session | null; user: User | null }>>;
			signOut(opts?: { scope?: 'global' | 'local' | 'others' }): Promise<{ error: SupabaseError | null }>;
			onAuthStateChange(cb: (event: AuthChangeEvent, session: Session | null) => void): {
				data: { subscription: { unsubscribe(): void } };
			};
		};
		// Database tipi verilmemiş istemcide satırlar `any` (gerçek paketle aynı davranış).
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		from(table: string): PostgrestBuilder<any>;
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		rpc(fn: string, args?: Record<string, unknown>): PostgrestBuilder<any>;
		functions: {
			invoke<T = unknown>(
				name: string,
				opts?: { body?: unknown; method?: 'GET' | 'POST'; headers?: Record<string, string> }
			): Promise<{ data: T | null; error: (SupabaseError & { context?: Response }) | null }>;
		};
		storage: { from(bucket: string): StorageBucketApi };
		channel(name: string, opts?: { config?: { private?: boolean; broadcast?: { self?: boolean }; presence?: { key?: string } } }): RealtimeChannel;
		realtime: { setAuth(token?: string | null): Promise<void> | void };
		removeChannel(ch: RealtimeChannel): Promise<string>;
	}

	export function createClient(
		url: string,
		key: string,
		opts?: {
			auth?: {
				flowType?: 'pkce' | 'implicit';
				persistSession?: boolean;
				autoRefreshToken?: boolean;
				detectSessionInUrl?: boolean;
				storageKey?: string;
			};
			global?: { headers?: Record<string, string> };
		}
	): SupabaseClient;
}
