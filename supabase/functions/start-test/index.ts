// start-test: imzalı, tek kullanımlık jeton + tohum verir; sunucu başlangıç zamanını kaydeder.
// Günlük meydan okumada kullanıcı başına günde TEK jeton (test_tokens_daily_once_idx).
// Canlı odada yapılandırma ve tohum odadan gelir (yalnız oda oyuncularına).
import { handle, HttpError, profileState, rateLimit } from '../_shared/server.ts';
import { json, readJson } from '../_shared/http.ts';
import { signToken } from '../_shared/token.ts';
import { dailyConfig, mode2Of, parseServerConfig } from '../_shared/verify.ts';
import { fetchTestData, fetchWords } from '../_shared/wordlists.ts';
import {
	LIMITS,
	randomSeed,
	utcDay,
	type ServerTestConfig,
	type StartTestResponse
} from '../_shared/engine.ts';

const TOKEN_TTL_MS = 60 * 60 * 1000;
const LANG_RE = /^[a-z]{2,3}$/;
const ROOM_RE = /^[A-Z0-9]{6}$/;

handle('required', async ({ req, env, cors, admin, user, ipKey }) => {
	const uid = user!.id;
	await rateLimit(admin, `start:u:${uid}`, LIMITS.startTestPerUser);
	await rateLimit(admin, `start:ip:${ipKey}`, LIMITS.startTestPerIp);
	if (!env.tokenSecret) throw new Error('TOKEN_SECRET missing');

	const body = (await readJson(req, 4096)) as Record<string, unknown> | null;
	if (!body || typeof body !== 'object') throw new HttpError('bad_request', 400);
	const platform = body.platform === 'mobile' ? 'mobile' : 'desktop';

	const prof = await profileState(admin, uid);
	if (!prof || prof.banned) throw new HttpError('forbidden', 403);

	let config: ServerTestConfig | null = null;
	let seed: number;
	let dailyDate: string | null = null;
	let roomId: string | null = null;

	if (body.daily === true) {
		const lang = (body.config as Record<string, unknown> | undefined)?.language;
		if (typeof lang !== 'string' || !LANG_RE.test(lang)) throw new HttpError('bad_request', 400);
		dailyDate = utcDay(new Date());
		const read = () =>
			admin
				.from('daily_challenges')
				.select('seed, config')
				.eq('date', dailyDate)
				.eq('language', lang)
				.maybeSingle();
		let { data: row, error } = await read();
		if (error) throw new Error(error.message);
		if (!row) {
			// İlk istekte günün tohumu sunucuda rastgele üretilir (tarihten türetilmez → önceden bilinemez).
			let list: '200' | '1k' = '1k';
			try {
				await fetchWords(env.wordlistBase, lang, '1k');
			} catch {
				list = '200';
			}
			const ins = await admin
				.from('daily_challenges')
				.upsert(
					{ date: dailyDate, language: lang, seed: randomSeed(), config: dailyConfig(lang, list) },
					{ onConflict: 'date,language', ignoreDuplicates: true }
				);
			if (ins.error) throw new Error(ins.error.message);
			({ data: row, error } = await read());
			if (error || !row) throw new Error(error?.message ?? 'daily row missing');
		}
		config = parseServerConfig(row.config);
		seed = Number(row.seed);
	} else if (typeof body.roomId === 'string') {
		roomId = body.roomId.toUpperCase();
		if (!ROOM_RE.test(roomId)) throw new HttpError('bad_request', 400);
		const { data: room, error } = await admin
			.from('rooms')
			.select('id, config, seed, status, started_at')
			.eq('id', roomId)
			.maybeSingle();
		if (error) throw new Error(error.message);
		if (!room || (room.status !== 'countdown' && room.status !== 'running')) {
			throw new HttpError('room_unavailable', 409);
		}
		const { data: member } = await admin
			.from('room_players')
			.select('user_id, finished_at')
			.eq('room_id', roomId)
			.eq('user_id', uid)
			.maybeSingle();
		if (!member || member.finished_at) throw new HttpError('room_unavailable', 409);
		if (room.status === 'countdown' && room.started_at && Date.parse(room.started_at) <= Date.now()) {
			await admin.from('rooms').update({ status: 'running' }).eq('id', roomId).eq('status', 'countdown');
		}
		config = parseServerConfig(room.config);
		seed = Number(room.seed);
	} else {
		config = parseServerConfig(body.config);
		seed = randomSeed();
	}
	if (!config) throw new HttpError('bad_request', 400);

	// Dil/liste/alıntı gerçekten var mı (ve önbelleği ısıt).
	try {
		await fetchTestData(env.wordlistBase, config);
	} catch {
		throw new HttpError('wordlist_unavailable', 422);
	}

	const issuedAt = new Date();
	const expiresAt = new Date(issuedAt.getTime() + TOKEN_TTL_MS);
	const { data: tok, error } = await admin
		.from('test_tokens')
		.insert({
			user_id: uid,
			seed,
			mode: config.mode,
			mode2: mode2Of(config),
			language: config.language,
			wordlist: config.mode === 'quote' ? null : config.wordlist,
			config,
			platform,
			daily_date: dailyDate,
			room_id: roomId,
			issued_at: issuedAt.toISOString(),
			expires_at: expiresAt.toISOString()
		})
		.select('id')
		.single();
	let tokenId: string;
	let tokenIssuedAt = issuedAt;
	let tokenExpiresAt = expiresAt;
	if (error) {
		if (error.code !== '23505') throw new Error(error.message);
		if (!roomId) throw new HttpError('daily_already_played', 409);
		// Oda başına tek jeton (test_tokens_room_once_idx): kullanılmamış ve geçerli olanı geri ver.
		const { data: prev, error: e2 } = await admin
			.from('test_tokens')
			.select('id, issued_at, expires_at, used_at')
			.eq('user_id', uid)
			.eq('room_id', roomId)
			.maybeSingle();
		if (e2) throw new Error(e2.message);
		if (!prev || prev.used_at || Date.parse(prev.expires_at) <= Date.now()) {
			throw new HttpError('room_unavailable', 409);
		}
		tokenId = prev.id;
		tokenIssuedAt = new Date(prev.issued_at);
		tokenExpiresAt = new Date(prev.expires_at);
	} else {
		tokenId = tok.id;
	}
	if (dailyDate) {
		// Aynı gün zaten sayılmış sonuç varsa (eski jeton temizlenmiş olsa bile) reddet.
		const { count } = await admin
			.from('results')
			.select('id', { count: 'exact', head: true })
			.eq('user_id', uid)
			.eq('daily_date', dailyDate);
		if ((count ?? 0) > 0) throw new HttpError('daily_already_played', 409);
	}

	const res: StartTestResponse = {
		token: await signToken(env.tokenSecret, tokenId, tokenIssuedAt.getTime()),
		seed,
		config,
		issuedAt: tokenIssuedAt.toISOString(),
		expiresAt: tokenExpiresAt.toISOString(),
		...(dailyDate ? { dailyDate } : {})
	};
	return json(res, 200, cors);
});
