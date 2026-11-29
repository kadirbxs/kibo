// Dereceli (sunucu doğrulamalı) test akışı: jeton alma/önbellek, gönderim, sıra sorgusu.
// TypingTest kullanır. Hata hiçbir zaman testi engellemez: jeton alınamazsa test yerel kalır.
import type { TestConfig, TestResult } from '../engine/types';
import type { Platform, StartTestResponse, SubmitResultResponse } from './contracts';
import {
	ApiError,
	detectPlatform,
	leaderboard,
	serverConfigFrom,
	startTest,
	submitResult
} from './api';
import { TicketCache, ticketKey, withTimeout } from './ranked';

const cache = new TicketCache();
const inflight = new Map<string, Promise<void>>();
/** Son hatadan sonra bir süre jeton istenmez (backend kapalıyken her testte beklenmesin). */
let pausedUntil = 0;
let lastError: string | null = null;

/** Tarayıcının platform beyanı (sunucu doğrulayamaz; tahtaları ayırır). */
export function currentPlatform(): Platform {
	return typeof navigator === 'undefined' ? 'desktop' : detectPlatform(navigator);
}

function errCode(err: unknown): string {
	if (err instanceof ApiError) return err.code;
	if (err instanceof Error && err.message === 'timeout') return 'timeout';
	if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
	return 'network';
}

/** Geçici hatalar (ağ/zaman aşımı/soğuk başlatma) kısa, kalıcı olanlar uzun süre duraklatır. */
function pauseFor(code: string, now: number): void {
	const ms =
		code === 'rate_limited'
			? 5 * 60_000
			: code === 'forbidden' || code === 'unauthorized'
				? 60_000
				: code === 'network' || code === 'offline' || code === 'timeout'
					? 5_000
					: 15_000;
	pausedUntil = now + ms;
}

/** Yeniden denemeye değer geçici hata mı. */
function transient(code: string): boolean {
	return code === 'network' || code === 'timeout' || code === 'server_error';
}

/** start-test; geçici hatada bir kez (kısa beklemeyle) yeniden dener. */
async function requestTicket(sc: NonNullable<ReturnType<typeof serverConfigFrom>>, platform: Platform) {
	try {
		return await startTest({ config: sc, platform });
	} catch (err) {
		if (!transient(errCode(err))) throw err;
		await new Promise((r) => setTimeout(r, 600));
		return startTest({ config: sc, platform });
	}
}

/** Arka planda bir jeton ister (gösterilmemiş jeton önbelleğe girer, sonraki teste hazır). */
export function prefetchTicket(cfg: TestConfig, platform: Platform): void {
	const key = ticketKey(cfg, platform);
	if (cache.has(key) || inflight.has(key) || Date.now() < pausedUntil) return;
	const sc = serverConfigFrom(cfg);
	if (!sc) return;
	const p = requestTicket(sc, platform)
		.then((t) => {
			lastError = null;
			cache.put(key, t);
		})
		.catch((err) => {
			lastError = errCode(err);
			pauseFor(lastError, Date.now());
		})
		.finally(() => inflight.delete(key));
	inflight.set(key, p);
}

/**
 * Bu test için jeton: önbellekten ya da yeni istekle (en çok `timeoutMs` beklenir). Alınamazsa
 * null → test yerel kalır. Zaman aşımında geç gelen jeton önbelleğe düşer (sonraki teste).
 */
export async function acquireTicket(
	cfg: TestConfig,
	platform: Platform,
	timeoutMs = 9000
): Promise<StartTestResponse | null> {
	const key = ticketKey(cfg, platform);
	const hit = cache.take(key);
	if (hit) return hit;
	prefetchTicket(cfg, platform);
	const p = inflight.get(key);
	if (!p) return null;
	try {
		await withTimeout(p, timeoutMs);
	} catch {
		lastError = 'timeout';
		return null;
	}
	return cache.take(key);
}

/** Son jeton hatası (sonuç ekranında "neden dereceli değil" iletisi için). */
export function lastTicketError(): string | null {
	return lastError;
}

/** Kullanıcı değişince / çıkışta: jetonlar kullanıcıya bağlıdır. */
export function resetRanked(): void {
	cache.clear();
	inflight.clear();
	pausedUntil = 0;
	lastError = null;
}

/** Sonucu gönderir; hata kodu ApiError.code ya da 'timeout'/'offline'/'network'. */
export async function submitRanked(
	ticket: StartTestResponse,
	r: TestResult,
	platform: Platform
): Promise<{ ok: true; res: SubmitResultResponse } | { ok: false; code: string }> {
	try {
		const res = await withTimeout(submitResult(ticket.token, r, platform), 20_000);
		return { ok: true, res };
	} catch (err) {
		return { ok: false, code: errCode(err) };
	}
}

/** Tahtadaki kendi sıran (tüm zamanlar): genel ve ülke içi; bilinmiyorsa null. */
export async function fetchOwnRanks(
	board: string,
	country: string | null
): Promise<{ global: number | null; country: number | null }> {
	const one = async (c: string | null) => {
		try {
			const { self } = await leaderboard({ board, period: 'all', country: c, limit: 1 });
			return self?.rank ?? null;
		} catch {
			return null;
		}
	};
	const [g, c] = await Promise.all([one(null), country ? one(country) : Promise.resolve(null)]);
	return { global: g, country: c };
}
