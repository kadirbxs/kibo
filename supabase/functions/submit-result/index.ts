// submit-result: jetonu tek kullanımlık tüketir, metni tohum + sürümlerden yeniden üretir,
// tuş günlüğünü motorla yeniden oynatıp istatistikleri hesaplar, beyanla karşılaştırır,
// makullük kurallarını uygular; sonucu yazar ve (doğrulandıysa) XP/PB/liderlik/rozetleri günceller.
import { handle, HttpError, profileState, rateLimit } from '../_shared/server.ts';
import { json, readJson } from '../_shared/http.ts';
import { verifyToken } from '../_shared/token.ts';
import { parseServerConfig, verifySubmission } from '../_shared/verify.ts';
import { fetchTestData } from '../_shared/wordlists.ts';
import {
	LIMITS,
	boardEntries,
	pbCategory,
	type ClaimedStats,
	type SubmitResultResponse
} from '../_shared/engine.ts';

const MAX_KEYLOG_CHARS = 400_000;

function num(v: unknown): number | null {
	return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function parseClaimed(v: unknown): ClaimedStats | null {
	if (!v || typeof v !== 'object') return null;
	const c = v as Record<string, unknown>;
	const out = {
		wpm: num(c.wpm),
		raw: num(c.raw),
		accuracy: num(c.accuracy),
		consistency: num(c.consistency),
		duration: num(c.duration),
		wordlistVersion: num(c.wordlistVersion),
		generatorVersion: num(c.generatorVersion)
	};
	if (Object.values(out).some((x) => x === null)) return null;
	const quoteId = num(c.quoteId);
	return { ...(out as Omit<ClaimedStats, 'quoteId'>), ...(quoteId !== null ? { quoteId } : {}) };
}

handle('required', async ({ req, env, cors, admin, user, ipKey }) => {
	const uid = user!.id;
	await rateLimit(admin, `submit:u:${uid}`, LIMITS.submitPerUser);
	await rateLimit(admin, `submit:ip:${ipKey}`, LIMITS.submitPerIp);

	const body = (await readJson(req, MAX_KEYLOG_CHARS * 4 + 4096)) as Record<string, unknown> | null;
	if (!body) throw new HttpError('bad_request', 400);
	const claimed = parseClaimed(body.claimed);
	if (!claimed || typeof body.keylog !== 'string' || body.keylog.length > MAX_KEYLOG_CHARS) {
		throw new HttpError('bad_request', 400);
	}

	// 1) İmza
	const t = await verifyToken(env.tokenSecret, body.token);
	if (!t) throw new HttpError('invalid_token', 400);

	// 2) Atomik tek kullanım
	const consumed = await admin.rpc('consume_test_token', { p_token_id: t.id, p_user: uid });
	if (consumed.error) throw new Error(consumed.error.message);
	const tok = (consumed.data as Record<string, unknown>[] | null)?.[0];
	if (!tok) {
		const { data: row } = await admin
			.from('test_tokens')
			.select('user_id, used_at, expires_at')
			.eq('id', t.id)
			.maybeSingle();
		if (!row || row.user_id !== uid) throw new HttpError('invalid_token', 400);
		if (row.used_at) throw new HttpError('token_used', 409);
		throw new HttpError('token_expired', 410);
	}

	const prof = await profileState(admin, uid);
	if (!prof || prof.banned) throw new HttpError('forbidden', 403);

	const config = parseServerConfig(tok.config);
	if (!config) throw new Error('token config invalid');
	const seed = Number(tok.seed);
	const dailyDate = (tok.daily_date as string | null) ?? null;
	const roomId = (tok.room_id as string | null) ?? null;
	const platform = tok.platform === 'mobile' ? 'mobile' : 'desktop';
	const serverElapsedMs = Date.now() - Date.parse(String(tok.issued_at));

	// 3) Veri + doğrulama
	let data;
	try {
		data = await fetchTestData(env.wordlistBase, config);
	} catch {
		throw new HttpError('wordlist_unavailable', 503);
	}
	const v = verifySubmission({ config, seed, data, keylog: body.keylog, claimed, serverElapsedMs });
	if (!v.ok) throw new HttpError(v.error, 422);
	const r = v.result;

	// 3b) Canlı oda: bitişi atomik olarak sahiplen (yalnız finished_at null iken); ikinci bitiş reddedilir.
	if (roomId) {
		const claim = await admin
			.from('room_players')
			.update({ finished_at: new Date().toISOString() })
			.eq('room_id', roomId)
			.eq('user_id', uid)
			.is('finished_at', null)
			.select('user_id');
		if (claim.error) throw new Error(claim.error.message);
		if (!claim.data || claim.data.length === 0) throw new HttpError('room_unavailable', 409);
	}

	// 4) Sonuç satırı (sunucu değerleriyle)
	const ins = await admin
		.from('results')
		.insert({
			user_id: uid,
			mode: config.mode,
			mode2: v.mode2,
			language: config.language,
			wordlist: config.mode === 'quote' ? null : config.wordlist,
			// flags tam yapılandırmayı saklar (meydan okuma/yeniden oynatma için yeniden kurulabilir)
			flags: config,
			platform,
			ascii_tolerant: config.asciiTolerant,
			wpm: r.wpm,
			raw: r.raw,
			accuracy: r.accuracy,
			consistency: r.consistency,
			char_stats: r.charCounts,
			duration: r.duration,
			wordlist_version: r.wordlistVersion,
			generator_version: r.generatorVersion,
			seed,
			daily_date: dailyDate,
			room_id: roomId,
			status: v.status,
			flag_reasons: v.reasons
		})
		.select('id, created_at')
		.single();
	if (ins.error) {
		if (ins.error.code === '23505') throw new HttpError('daily_already_played', 409);
		throw new Error(ins.error.message);
	}
	const resultId = ins.data.id as string;
	const createdAt = new Date(ins.data.created_at as string);

	// 5) XP / PB / liderlik / rozet (tek SQL işlemi)
	let applied = {
		is_pb: false,
		xp_gained: 0,
		xp: 0,
		level: 1,
		verified_tests: 0,
		eligible: false,
		boards: [] as string[],
		new_badges: [] as string[]
	};
	const boardInput = {
		mode: config.mode,
		mode2: v.mode2,
		language: config.language,
		wordlist: config.mode === 'quote' ? null : config.wordlist,
		platform,
		punctuation: config.punctuation,
		numbers: config.numbers,
		asciiTolerant: config.asciiTolerant,
		accuracy: r.accuracy
	};
	const rpc = await admin.rpc('apply_verified_result', {
		p_result_id: resultId,
		p_entries: v.status === 'verified' ? boardEntries(boardInput, createdAt, dailyDate) : [],
		p_pb_category: pbCategory(boardInput)
	});
	if (rpc.error) throw new Error(rpc.error.message);
	applied = { ...applied, ...(rpc.data as typeof applied) };

	// 6) Tuş günlüğü: günlük, PB ve incelemedeki sonuçlar (90 gün saklanır)
	if (dailyDate || applied.is_pb || v.status !== 'verified') {
		const kl = await admin.from('keylogs').insert({ result_id: resultId, data: body.keylog });
		if (kl.error) console.error('keylog insert', kl.error.message);
	}

	// 7) Canlı oda
	if (roomId) {
		await admin
			.from('room_players')
			.update({ wpm: r.wpm, accuracy: r.accuracy, result_id: resultId })
			.eq('room_id', roomId)
			.eq('user_id', uid)
			.is('result_id', null);
		const { count } = await admin
			.from('room_players')
			.select('user_id', { count: 'exact', head: true })
			.eq('room_id', roomId)
			.is('finished_at', null);
		if ((count ?? 0) === 0) await admin.from('rooms').update({ status: 'finished' }).eq('id', roomId);
	}

	const res: SubmitResultResponse = {
		resultId,
		status: v.status,
		// Ayrıntılı şüphe nedenleri istemciye verilmez (hileciye ayar ipucu olmasın); DB'de saklanır.
		reasons: [],
		stats: {
			wpm: r.wpm,
			raw: r.raw,
			accuracy: r.accuracy,
			consistency: r.consistency,
			duration: r.duration,
			charCounts: r.charCounts
		},
		isPb: applied.is_pb,
		xpGained: applied.xp_gained,
		xp: applied.xp,
		level: applied.level,
		newBadges: applied.new_badges,
		verifiedTests: applied.verified_tests,
		leaderboardEligible: applied.eligible,
		boards: applied.boards
	};
	return json(res, 200, cors);
});
