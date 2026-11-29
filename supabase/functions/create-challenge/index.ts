// create-challenge: "Beni geç" linki. Hesapsız da çalışır (Turnstile + IP hız sınırı; etiket
// "doğrulanmamış"). İstatistikler her durumda sunucuda tuş günlüğünden yeniden hesaplanır —
// istemcinin söylediği wpm kullanılmaz. Girişli kullanıcı kendi doğrulanmış sonucunu bağlarsa
// (resultId) ve günlük o sonucu üretiyorsa meydan okuma "doğrulanmış" olur. 30 gün saklanır.
import { handle, HttpError, rateLimit } from '../_shared/server.ts';
import { json, readJson } from '../_shared/http.ts';
import { verifyTurnstile } from '../_shared/turnstile.ts';
import { challengeId, configFromResultRow, parseServerConfig, recomputeChallenge } from '../_shared/verify.ts';
import { fetchTestData } from '../_shared/wordlists.ts';
import {
	CHALLENGE_KEYLOG_MAX_BYTES,
	LIMITS,
	decompressKeylog,
	utcDay,
	type CreateChallengeResponse,
	type ServerTestConfig
} from '../_shared/engine.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

handle('optional', async ({ req, env, cors, admin, user, ip, ipKey }) => {
	if (user) await rateLimit(admin, `challenge:u:${user.id}`, LIMITS.challengePerUser);
	else await rateLimit(admin, `challenge:ip:${ipKey}`, LIMITS.challengeAnonPerIp);

	const body = (await readJson(req, Math.ceil((CHALLENGE_KEYLOG_MAX_BYTES * 4) / 3) + 8192)) as Record<
		string,
		unknown
	> | null;
	if (!body || typeof body.keylog !== 'string') throw new HttpError('bad_request', 400);

	if (!user) {
		const ok = await verifyTurnstile(env.turnstileSecret, body.turnstileToken, ip);
		if (!ok) throw new HttpError('captcha_failed', 403);
	}

	let config: ServerTestConfig | null;
	let seed: number;
	let linkedResult: { id: string; wpm: number } | null = null;

	if (user && typeof body.resultId === 'string' && UUID_RE.test(body.resultId)) {
		const { data: row, error } = await admin
			.from('results')
			.select('id, user_id, status, flags, seed, wpm, daily_date')
			.eq('id', body.resultId)
			.maybeSingle();
		if (error) throw new Error(error.message);
		if (!row || row.user_id !== user.id) throw new HttpError('not_found', 404);
		// Bitmemiş günlüğün tohumu/tuş günlüğü meydan okumayla herkese açılmamalı.
		if (row.daily_date && String(row.daily_date) >= utcDay(new Date())) {
			throw new HttpError('daily_not_finished', 409);
		}
		const parsed = configFromResultRow(row);
		if (!parsed) throw new HttpError('bad_request', 400);
		config = parsed.config;
		seed = parsed.seed;
		if (row.status === 'verified') linkedResult = { id: row.id, wpm: Number(row.wpm) };
	} else {
		config = parseServerConfig(body.config);
		seed = typeof body.seed === 'number' && Number.isInteger(body.seed) ? body.seed : -1;
		if (seed < 0 || seed > 0xffffffff) throw new HttpError('bad_request', 400);
	}
	{
		// Tohum bitmemiş (bugün/gelecek, UTC) bir günlükle eşleşiyorsa reddet (sızıntı).
		const { count, error } = await admin
			.from('daily_challenges')
			.select('date', { count: 'exact', head: true })
			.eq('seed', seed)
			.gte('date', utcDay(new Date()));
		if (error) throw new Error(error.message);
		if ((count ?? 0) > 0) throw new HttpError('daily_not_finished', 409);
	}
	if (!config) throw new HttpError('bad_request', 400);

	let encoded: string;
	try {
		encoded = await decompressKeylog(body.keylog);
	} catch {
		throw new HttpError('bad_keylog', 400);
	}

	let data;
	try {
		data = await fetchTestData(env.wordlistBase, config);
	} catch {
		throw new HttpError('wordlist_unavailable', 503);
	}
	const r = recomputeChallenge(config, seed, data, encoded);
	if (!r) throw new HttpError('implausible', 422);

	const verified = !!linkedResult && Math.abs(linkedResult.wpm - r.wpm) <= 0.5;

	for (let attempt = 0; attempt < 4; attempt++) {
		const id = challengeId();
		const { data: row, error } = await admin
			.from('challenges')
			.insert({
				id,
				creator: user?.id ?? null,
				config,
				seed,
				keylog: body.keylog,
				wpm: r.wpm,
				accuracy: r.accuracy,
				verified,
				result_id: verified ? linkedResult!.id : null
			})
			.select('id, expires_at')
			.single();
		if (error) {
			if (error.code === '23505') continue; // kimlik çakışması → yeniden dene
			throw new Error(error.message);
		}
		const res: CreateChallengeResponse = {
			id: row.id,
			verified,
			wpm: r.wpm,
			accuracy: r.accuracy,
			expiresAt: row.expires_at
		};
		return json(res, 200, cors);
	}
	throw new Error('challenge id collisions');
});
