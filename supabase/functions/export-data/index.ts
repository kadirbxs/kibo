// export-data: kullanıcının tüm verisini JSON olarak döndürür (KVKK/GDPR veri taşınabilirliği).
// Tohumlar ve tuş günlükleri dahil (istemci tablolardan okuyamaz; yalnız burada sahibine verilir).
import { handle, rateLimit } from '../_shared/server.ts';
import { json } from '../_shared/http.ts';
import { LIMITS } from '../_shared/engine.ts';

handle('required', async ({ cors, admin, user }) => {
	const uid = user!.id;
	await rateLimit(admin, `export:u:${uid}`, LIMITS.exportPerUser);

	const q = async (p: PromiseLike<{ data: unknown; error: { message: string } | null }>) => {
		const { data, error } = await p;
		if (error) throw new Error(error.message);
		return data;
	};

	const [profile, results, personalBests, badges, following, followers, challenges, reports, keylogs] =
		await Promise.all([
			q(admin.from('profiles').select('*').eq('id', uid).maybeSingle()),
			q(admin.from('results').select('*').eq('user_id', uid).order('created_at', { ascending: true })),
			q(admin.from('personal_bests').select('*').eq('user_id', uid)),
			q(admin.from('user_badges').select('badge_id, awarded_at, result_id').eq('user_id', uid)),
			q(admin.from('follows').select('followee, created_at').eq('follower', uid)),
			q(admin.from('follows').select('follower, created_at').eq('followee', uid)),
			q(admin.from('challenges').select('*').eq('creator', uid)),
			q(admin.from('reports').select('target_type, target_id, reason, details, status, created_at').eq('reporter', uid)),
			q(
				admin
					.from('keylogs')
					.select('result_id, data, created_at, results!inner(user_id)')
					.eq('results.user_id', uid)
			)
		]);

	const out = {
		format: 'kibo-export',
		version: 1,
		exportedAt: new Date().toISOString(),
		account: {
			id: uid,
			email: user!.email ?? null,
			providers: user!.app_metadata?.providers ?? [],
			createdAt: user!.created_at
		},
		profile,
		results,
		personalBests,
		badges,
		following,
		followers,
		challenges,
		reports,
		keylogs: ((keylogs as { result_id: string; data: string; created_at: string }[]) ?? []).map(
			({ result_id, data, created_at }) => ({ result_id, data, created_at })
		)
	};
	return json(out, 200, cors, { 'Content-Disposition': 'attachment; filename="kibo-export.json"' });
});
