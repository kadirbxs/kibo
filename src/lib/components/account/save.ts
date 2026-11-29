// Profil kaydetme adımları (onboarding ve profil düzenleme ortak): izinli sütunlar + avatar.
// Başarılı yazımlar yerel profile de işlenir (patchProfile) → başlık/profil anında güncellenir.
import { removeAvatar, updateProfile, uploadAvatar, type OwnProfile } from '#lib/supabase/api.ts';
import { patchProfile } from '#lib/stores/user.svelte.ts';

export interface ProfileExtras {
	country?: string | null;
	displayName?: string | null;
	avatar?: { file: File | null; focus: { x: number; y: number }; removed: boolean };
}

/** Sütunları ve avatarı yazar; avatar hatası ayrı bildirilir (profil yine kaydedilmiş olur). */
export async function saveProfileExtras(
	uid: string,
	current: OwnProfile | null,
	x: ProfileExtras
): Promise<{ avatarError: string | null }> {
	const patch: Partial<Pick<OwnProfile, 'country' | 'display_name'>> = {};
	if (x.country !== undefined && x.country !== (current?.country ?? null))
		patch.country = x.country;
	if (x.displayName !== undefined && x.displayName !== (current?.display_name ?? null)) {
		patch.display_name = x.displayName;
	}
	if (Object.keys(patch).length) {
		await updateProfile(uid, patch);
		patchProfile(patch);
	}
	let avatarError: string | null = null;
	if (x.avatar?.file) {
		try {
			const path = await uploadAvatar(uid, x.avatar.file, x.avatar.focus);
			patchProfile({ avatar_path: path });
		} catch (err) {
			avatarError = err instanceof Error ? err.message : String(err);
		}
	} else if (x.avatar?.removed && current?.avatar_path) {
		try {
			await removeAvatar(uid);
			patchProfile({ avatar_path: null });
		} catch (err) {
			avatarError = err instanceof Error ? err.message : String(err);
		}
	}
	return { avatarError };
}
