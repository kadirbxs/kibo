// Tipli backend sarmalayıcıları. Yazmalar (sonuç, PB, liderlik, meydan okuma) yalnız Edge
// Function'lar üzerinden; istemci doğrudan yalnız okur + kendi profilinin izinli sütunlarını,
// takiplerini, bildirimlerini ve avatarını yazar (RLS: supabase/migrations/*_rls.sql).
import type { TestConfig, TestResult } from '../engine/types';
import { encodeKeylog } from '../engine/keylog';
import { requireSupabase, supabaseConfig } from './client';
import { avatarObjectName, avatarPath, avatarPublicUrl, resizeAvatar } from './avatar';
import { compressKeylog } from './compress';
import type {
	ApiErrorCode,
	CreateChallengeResponse,
	Platform,
	ServerTestConfig,
	StartTestRequest,
	StartTestResponse,
	SubmitResultRequest,
	SubmitResultResponse,
	SubmittableMode
} from './contracts';
import { SUBMITTABLE_MODES } from './contracts';
import { normalizeUsername, usernameProblem, type UsernameProblem } from './username';

export class ApiError extends Error {
	constructor(
		readonly code: ApiErrorCode | string,
		readonly status?: number
	) {
		super(code);
		this.name = 'ApiError';
	}
}

// ------------------------------------------------------------------ saf yardımcılar

/** Sonuç sunucuya gönderilebilir mi (zen/özel/pratik doğrulanamaz). */
export function isSubmittable(cfg: Pick<TestConfig, 'mode'>): cfg is Pick<TestConfig, 'mode'> & {
	mode: SubmittableMode;
} {
	return (SUBMITTABLE_MODES as readonly string[]).includes(cfg.mode);
}

/** Yerel TestConfig → jetonla sabitlenecek sunucu yapılandırması (submittable değilse null). */
export function serverConfigFrom(cfg: TestConfig): ServerTestConfig | null {
	if (!isSubmittable(cfg)) return null;
	return {
		mode: cfg.mode,
		language: cfg.language,
		wordlist: cfg.wordlist,
		time: cfg.time,
		words: cfg.words,
		quoteLength: cfg.quoteLength,
		punctuation: cfg.punctuation,
		numbers: cfg.numbers,
		difficulty: cfg.difficulty,
		stopOnError: cfg.stopOnError,
		confidence: cfg.confidence,
		blind: cfg.blind,
		asciiTolerant: cfg.asciiTolerant
	};
}

/** Jeton yanıtından testin yerel TestConfig'i (seed sunucudan → metin sunucuyla aynı üretilir). */
export function testConfigFromServer(base: TestConfig, res: StartTestResponse): TestConfig {
	return { ...base, ...res.config, seed: res.seed };
}

/** Sonuçtan submit gövdesi. */
export function submitBody(token: string, r: TestResult, platform: Platform): SubmitResultRequest {
	return {
		token,
		keylog: encodeKeylog(r.keylog),
		platform,
		claimed: {
			wpm: r.wpm,
			raw: r.raw,
			accuracy: r.accuracy,
			consistency: r.consistency,
			duration: r.duration,
			wordlistVersion: r.wordlistVersion,
			generatorVersion: r.generatorVersion,
			quoteId: r.quote?.id
		}
	};
}

/** Kaba platform tespiti (sunucu doğrulayamaz; tahtaları ayırmak için beyan). */
export function detectPlatform(
	nav: { userAgent?: string; maxTouchPoints?: number } | undefined
): Platform {
	if (!nav) return 'desktop';
	const ua = nav.userAgent ?? '';
	if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return 'mobile';
	// iPadOS masaüstü UA'sı: dokunmatik Mac
	if (/Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1) return 'mobile';
	return 'desktop';
}

async function invoke<T>(name: string, body?: unknown): Promise<T> {
	const sb = requireSupabase();
	const { data, error } = await sb.functions.invoke<T>(name, { body: body ?? {} });
	if (error) {
		let code = 'server_error';
		let status: number | undefined;
		const ctx = error.context;
		if (ctx && typeof ctx.json === 'function') {
			status = ctx.status;
			try {
				const j = (await ctx.json()) as { error?: string };
				if (j?.error) code = j.error;
			} catch {
				/* gövde JSON değil */
			}
		}
		throw new ApiError(code, status);
	}
	return data as T;
}

/** PostgREST yanıtı → veri (hata → ApiError). Tip, çağıranın beklediği satır şeklidir. */
function check<T = unknown>(res: {
	data: unknown;
	error: { message: string; code?: string } | null;
}): T {
	if (res.error) throw new ApiError(res.error.code ?? res.error.message);
	return res.data as T;
}

// ------------------------------------------------------------------ test

export function startTest(req: StartTestRequest): Promise<StartTestResponse> {
	return invoke<StartTestResponse>('start-test', req);
}

export function submitResult(
	token: string,
	r: TestResult,
	platform: Platform
): Promise<SubmitResultResponse> {
	return invoke<SubmitResultResponse>('submit-result', submitBody(token, r, platform));
}

// ------------------------------------------------------------------ liderlik

export interface LeaderboardRow {
	rank: number;
	user_id: string;
	username: string;
	display_name: string | null;
	avatar_path: string | null;
	country: string | null;
	level: number;
	wpm: number;
	accuracy: number;
	result_id: string;
	created_at: string;
	is_self: boolean;
}

/** `board`: boards.ts boardKey/dailyBoardKey; `period`: 'all' | 'day:YYYY-MM-DD' | 'week:YYYY-Www'. */
export async function leaderboard(opts: {
	board: string;
	period: string;
	country?: string | null;
	limit?: number;
	offset?: number;
}): Promise<{ rows: LeaderboardRow[]; self: LeaderboardRow | null }> {
	const sb = requireSupabase();
	const limit = opts.limit ?? 50;
	const offset = opts.offset ?? 0;
	const data = check<LeaderboardRow[] | null>(
		await sb.rpc('leaderboard', {
			p_board: opts.board,
			p_period: opts.period,
			p_country: opts.country ?? null,
			p_limit: limit,
			p_offset: offset
		})
	);
	const rows = (data ?? []).map((r) => ({
		...r,
		rank: Number(r.rank),
		wpm: Number(r.wpm),
		accuracy: Number(r.accuracy)
	}));
	const self = rows.find((r) => r.is_self) ?? null;
	return { rows: rows.filter((r) => r.rank > offset && r.rank <= offset + limit), self };
}

// ------------------------------------------------------------------ profil

export interface PublicProfile {
	id: string;
	username: string;
	display_name: string | null;
	avatar_path: string | null;
	country: string | null;
	keyboard_layout: string | null;
	xp: number;
	level: number;
	verified_tests: number;
	created_at: string;
	followers: number;
	following: number;
	is_following: boolean;
	personal_bests: {
		category: string;
		wpm: number;
		accuracy: number;
		raw: number;
		consistency: number;
		result_id: string;
		created_at: string;
	}[];
	badges: { badge_id: string; awarded_at: string }[];
	recent: {
		id: string;
		mode: string;
		mode2: string;
		language: string;
		wordlist: string | null;
		wpm: number;
		accuracy: number;
		created_at: string;
	}[];
}

export async function profileByUsername(username: string): Promise<PublicProfile | null> {
	const sb = requireSupabase();
	return check<PublicProfile | null>(
		await sb.rpc('profile_by_username', { p_username: normalizeUsername(username) })
	);
}

export interface OwnProfile {
	id: string;
	username: string | null;
	display_name: string | null;
	avatar_path: string | null;
	country: string | null;
	keyboard_layout: string | null;
	xp: number;
	level: number;
	verified_tests: number;
	username_changed_at: string | null;
}

export async function myProfile(userId: string): Promise<OwnProfile | null> {
	const sb = requireSupabase();
	return check<OwnProfile | null>(
		await sb
			.from('profiles')
			.select(
				'id,username,display_name,avatar_path,country,keyboard_layout,xp,level,verified_tests,username_changed_at'
			)
			.eq('id', userId)
			.maybeSingle()
	);
}

/** Yalnız izinli sütunlar (sütun bazlı GRANT): display_name, country, keyboard_layout. */
export async function updateProfile(
	userId: string,
	patch: Partial<Pick<OwnProfile, 'display_name' | 'country' | 'keyboard_layout'>>
): Promise<void> {
	const sb = requireSupabase();
	check(await sb.from('profiles').update(patch).eq('id', userId));
}

export type SetUsernameResult =
	| { ok: true; username: string }
	| {
			ok: false;
			error: UsernameProblem | 'taken' | 'cooldown' | 'rate_limited' | 'not_authenticated';
	  };

/** Önce istemcide denetler (anlık geri bildirim), sonra RPC (asıl denetim + hız sınırı). */
export async function setUsername(input: string): Promise<SetUsernameResult> {
	const name = normalizeUsername(input);
	const local = usernameProblem(name);
	if (local) return { ok: false, error: local };
	const sb = requireSupabase();
	const data = check<{ ok: boolean; username?: string; error?: string }>(
		await sb.rpc('set_username', { p_name: name })
	);
	if (data.ok && data.username) return { ok: true, username: data.username };
	return {
		ok: false,
		error: (data.error ?? 'format') as Exclude<SetUsernameResult, { ok: true }>['error']
	};
}

/**
 * Ad boşta mı (onboarding'de anlık geri bildirim; asıl denetim set_username'de). profiles herkese
 * okunur (RLS), yalnız kimlik sütunu istenir. Kendi adın boşta sayılır.
 */
export async function usernameAvailable(input: string, selfId?: string | null): Promise<boolean> {
	const name = normalizeUsername(input);
	const sb = requireSupabase();
	const row = check<{ id: string } | null>(
		await sb.from('profiles').select('id').eq('username', name).maybeSingle()
	);
	return !row || (!!selfId && row.id === selfId);
}

/** Avatar: kırp → 256 px WebP ≤ 60 KB → Storage `avatars/<uid>.webp` → profiles.avatar_path. */
export async function uploadAvatar(
	userId: string,
	file: Blob,
	focus?: { x: number; y: number }
): Promise<string> {
	const sb = requireSupabase();
	const blob = await resizeAvatar(file, focus);
	const up = await sb.storage
		.from('avatars')
		.upload(avatarObjectName(userId), blob, {
			upsert: true,
			contentType: 'image/webp',
			cacheControl: '3600'
		});
	if (up.error) throw new ApiError(up.error.message);
	const path = avatarPath(userId);
	check(await sb.from('profiles').update({ avatar_path: path }).eq('id', userId));
	return path;
}

export async function removeAvatar(userId: string): Promise<void> {
	const sb = requireSupabase();
	await sb.storage.from('avatars').remove([avatarObjectName(userId)]);
	check(await sb.from('profiles').update({ avatar_path: null }).eq('id', userId));
}

export function avatarUrl(path: string | null | undefined): string | null {
	const cfg = supabaseConfig();
	return cfg ? avatarPublicUrl(cfg.url, path) : null;
}

// ------------------------------------------------------------------ takip

export async function follow(me: string, userId: string): Promise<void> {
	const sb = requireSupabase();
	check(await sb.from('follows').insert({ follower: me, followee: userId }));
}

export async function unfollow(me: string, userId: string): Promise<void> {
	const sb = requireSupabase();
	check(await sb.from('follows').delete().eq('follower', me).eq('followee', userId));
}

export async function followingIds(me: string): Promise<string[]> {
	const sb = requireSupabase();
	const rows = check<{ followee: string }[] | null>(
		await sb.from('follows').select('followee').eq('follower', me)
	);
	return (rows ?? []).map((r) => r.followee);
}

// ------------------------------------------------------------------ meydan okuma

export async function createChallenge(opts: {
	result: TestResult;
	config: ServerTestConfig;
	turnstileToken?: string;
	resultId?: string;
}): Promise<CreateChallengeResponse> {
	return invoke<CreateChallengeResponse>('create-challenge', {
		config: opts.config,
		seed: opts.result.config.seed,
		keylog: await compressKeylog(encodeKeylog(opts.result.keylog)),
		turnstileToken: opts.turnstileToken,
		resultId: opts.resultId
	});
}

export interface ChallengeRow {
	id: string;
	creator: string | null;
	config: ServerTestConfig;
	seed: number;
	keylog: string;
	wpm: number;
	accuracy: number;
	verified: boolean;
	created_at: string;
	expires_at: string;
}

export async function getChallenge(id: string): Promise<ChallengeRow | null> {
	if (!/^[A-Za-z0-9]{8}$/.test(id)) return null;
	const sb = requireSupabase();
	// Tablo doğrudan okunamaz (listeleme kapalı); yalnız kimlikle RPC.
	const rows = check<ChallengeRow[] | null>(await sb.rpc('get_challenge', { p_id: id }));
	const row = rows?.[0];
	return row
		? { ...row, seed: Number(row.seed), wpm: Number(row.wpm), accuracy: Number(row.accuracy) }
		: null;
}

// ------------------------------------------------------------------ bildir / hesap

export type ReportTarget = 'profile' | 'result' | 'challenge' | 'avatar' | 'username';
export type ReportReason = 'cheating' | 'offensive_name' | 'offensive_avatar' | 'spam' | 'other';

export async function report(
	me: string,
	target: { type: ReportTarget; id: string },
	reason: ReportReason,
	details?: string
): Promise<void> {
	const sb = requireSupabase();
	check(
		await sb.from('reports').insert({
			reporter: me,
			target_type: target.type,
			target_id: target.id,
			reason,
			details: details?.slice(0, 500) ?? null
		})
	);
}

export function exportData(): Promise<unknown> {
	return invoke<unknown>('export-data');
}

/** Hesabı ve tüm verisini kalıcı siler; onay için kullanıcı adı (yoksa 'DELETE') gerekir. */
export function deleteAccount(confirm: string): Promise<{ deleted: true }> {
	return invoke<{ deleted: true }>('delete-account', { confirm });
}
