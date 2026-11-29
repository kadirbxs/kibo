// delete-account: auth kullanıcısını service_role ile siler; ON DELETE CASCADE profili, sonuçları,
// PB/liderlik girişlerini, rozetleri, takipleri, meydan okumaları, jetonları ve tuş günlüklerini
// siler (bildirimlerde reporter null olur). Avatar nesnesi Storage'dan ayrıca silinir.
// Onay: gövdede `confirm` = kullanıcı adı (kullanıcı adı yoksa 'DELETE').
import { handle, HttpError, profileState, rateLimit } from '../_shared/server.ts';
import { json, readJson } from '../_shared/http.ts';
import { LIMITS } from '../_shared/engine.ts';

handle('required', async ({ req, cors, admin, user }) => {
	const uid = user!.id;
	await rateLimit(admin, `delete:u:${uid}`, LIMITS.deletePerUser);
	const body = (await readJson(req, 1024)) as { confirm?: unknown } | null;
	const prof = await profileState(admin, uid);
	const expected = prof?.username ?? 'DELETE';
	if (!body || typeof body.confirm !== 'string' || body.confirm.trim().toLowerCase() !== expected.toLowerCase()) {
		throw new HttpError('bad_request', 400);
	}

	const rm = await admin.storage.from('avatars').remove([`${uid}.webp`]);
	if (rm.error) console.error('avatar remove', rm.error.message);

	const { error } = await admin.auth.admin.deleteUser(uid);
	if (error) throw new Error(error.message);
	return json({ deleted: true }, 200, cors);
});
