// Hesap durumu: Supabase oturumu + kendi profili. Backend yoksa (yerel derleme / ortam değişkeni
// yok) `account.enabled` false kalır ve hiçbir ağ isteği yapılmaz; site hesapsız aynen çalışır.
// Kök layout'taki AccountHost `initAccount()` çağırır (yalnız tarayıcıda, bir kez).
import type { Session } from '@supabase/supabase-js';
import { isBackendEnabled } from '../supabase/client';
import { onAuthChange, signOut as authSignOut, currentSession } from '../supabase/auth';
import { myProfile, type OwnProfile } from '../supabase/api';
import { resetRanked } from '../supabase/ranked-flow';

export const account = $state({
	/** Backend yapılandırılmış mı (giriş düğmeleri buna göre). Derleme ortamından gelir → SSR'de de doğru. */
	enabled: isBackendEnabled(),
	/** İlk oturum okuması bitti mi (yanıp sönmeyi önler). */
	ready: false,
	session: null as Session | null,
	profile: null as OwnProfile | null,
	/** Profil okunamadı (ağ hatası). */
	profileError: false
});

/** Hesap diyalogları (kök layout'ta bir kez bağlanır). */
export const accountUi = $state({
	signInOpen: false,
	onboardingOpen: false,
	editOpen: false
});

/** Bu oturumda "sonra" denildiyse onboarding kendiliğinden açılmaz. */
const ONBOARDING_LATER_KEY = 'kibo:onboarding-later';

let started = false;
let profileToken = 0;
let resolveReady: () => void = () => {};
/** İlk oturum okuması bitince çözülür (test başlarken dereceli mi diye kısa süre beklenir). */
export const accountReady: Promise<void> = new Promise((r) => (resolveReady = r));

export function userId(): string | null {
	return account.session?.user.id ?? null;
}

export function isSignedIn(): boolean {
	return !!account.session;
}

/** Giriş yapılmış ama kullanıcı adı seçilmemiş. */
export function needsOnboarding(): boolean {
	return !!account.session && !!account.profile && !account.profile.username;
}

export async function refreshProfile(): Promise<void> {
	const uid = userId();
	const my = ++profileToken;
	if (!uid) {
		account.profile = null;
		account.profileError = false;
		return;
	}
	try {
		const p = await myProfile(uid);
		if (my !== profileToken) return;
		account.profile = p;
		account.profileError = false;
		if (p && !p.username && !onboardingDeferred()) accountUi.onboardingOpen = true;
	} catch (err) {
		if (my !== profileToken) return;
		console.warn('[account] profil okunamadı', err);
		account.profileError = true;
	}
}

/** Profilin bir kısmını yerelde günceller (sunucu yazımı başarılı olduktan sonra). */
export function patchProfile(patch: Partial<OwnProfile>): void {
	if (account.profile) account.profile = { ...account.profile, ...patch };
}

function setSession(s: Session | null) {
	const prev = account.session?.user.id ?? null;
	account.session = s;
	const changed = (s?.user.id ?? null) !== prev;
	if (changed) resetRanked();
	if (changed || (s && !account.profile)) void refreshProfile();
}

/** Oturumu okur ve değişiklikleri dinler; ikinci çağrı etkisizdir. */
export function initAccount(): void {
	if (started || typeof window === 'undefined') return;
	started = true;
	account.enabled = isBackendEnabled();
	if (!account.enabled) {
		account.ready = true;
		resolveReady();
		return;
	}
	onAuthChange((s) => setSession(s));
	void currentSession()
		.then((s) => setSession(s))
		.catch(() => setSession(null))
		.finally(() => {
			account.ready = true;
			resolveReady();
		});
}

export async function signOut(): Promise<void> {
	try {
		await authSignOut();
	} finally {
		account.session = null;
		account.profile = null;
		accountUi.onboardingOpen = false;
		accountUi.editOpen = false;
		profileToken++;
		resetRanked();
	}
}

export function openSignIn(): void {
	accountUi.signInOpen = true;
}

export function deferOnboarding(): void {
	accountUi.onboardingOpen = false;
	try {
		sessionStorage.setItem(ONBOARDING_LATER_KEY, '1');
	} catch {
		/* gizli mod */
	}
}

function onboardingDeferred(): boolean {
	try {
		return sessionStorage.getItem(ONBOARDING_LATER_KEY) === '1';
	} catch {
		return false;
	}
}
