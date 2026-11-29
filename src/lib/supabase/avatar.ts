// Avatar hazırlama: kare kırp → 256 px WebP ≤ 60 KB. Saf hesaplar test edilir; canvas kısmı
// yalnız tarayıcıda çalışır. Sunucu sınırı (Storage bucket): image/webp, ≤ 100 KB.

export const AVATAR_SIZE = 256;
export const AVATAR_MAX_BYTES = 60 * 1024;
/** Denenecek WebP kaliteleri (büyükten küçüğe). */
export const AVATAR_QUALITIES = [0.86, 0.78, 0.7, 0.6, 0.5, 0.4, 0.3] as const;

export interface CropRect {
	sx: number;
	sy: number;
	size: number;
}

/**
 * Ortalanmış kare kırpma. focusX/focusY (0–1) kullanıcının seçtiği merkez; kare görüntü
 * dışına taşmaz.
 */
export function centerCrop(width: number, height: number, focusX = 0.5, focusY = 0.5): CropRect {
	const size = Math.max(1, Math.min(width, height));
	const clamp = (v: number, max: number) => Math.min(Math.max(0, v), Math.max(0, max));
	const sx = clamp(Math.round(width * focusX - size / 2), width - size);
	const sy = clamp(Math.round(height * focusY - size / 2), height - size);
	return { sx, sy, size };
}

/** Kullanıcının nesne yolu: `<uid>.webp` (Storage RLS ile aynı). */
export function avatarObjectName(uid: string): string {
	return `${uid}.webp`;
}

/** profiles.avatar_path değeri (önbellek kırıcı sürümle): `<uid>.webp?v=<ms>`. */
export function avatarPath(uid: string, version: number = Date.now()): string {
	return `${avatarObjectName(uid)}?v=${Math.floor(version)}`;
}

/** Herkese açık URL; path yoksa null. */
export function avatarPublicUrl(supabaseUrl: string, path: string | null | undefined): string | null {
	if (!path) return null;
	return `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/avatars/${path}`;
}

/**
 * Tarayıcıda: görseli kare kırpıp 256 px WebP'ye çevirir; ≤ 60 KB olana dek kaliteyi düşürür.
 * WebP kodlayıcı yoksa (eski Safari) ya da sınır tutmazsa hata fırlatır.
 */
export async function resizeAvatar(
	file: Blob,
	focus: { x: number; y: number } = { x: 0.5, y: 0.5 }
): Promise<Blob> {
	const bitmap = await createImageBitmap(file);
	try {
		const crop = centerCrop(bitmap.width, bitmap.height, focus.x, focus.y);
		const canvas =
			typeof OffscreenCanvas !== 'undefined'
				? new OffscreenCanvas(AVATAR_SIZE, AVATAR_SIZE)
				: Object.assign(document.createElement('canvas'), {
						width: AVATAR_SIZE,
						height: AVATAR_SIZE
					});
		const ctx = canvas.getContext('2d') as
			| CanvasRenderingContext2D
			| OffscreenCanvasRenderingContext2D
			| null;
		if (!ctx) throw new Error('avatar_canvas');
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(bitmap, crop.sx, crop.sy, crop.size, crop.size, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
		for (const quality of AVATAR_QUALITIES) {
			const blob = await toWebp(canvas, quality);
			if (blob.type !== 'image/webp') throw new Error('avatar_webp_unsupported');
			if (blob.size <= AVATAR_MAX_BYTES) return blob;
		}
		throw new Error('avatar_too_large');
	} finally {
		bitmap.close();
	}
}

function toWebp(canvas: OffscreenCanvas | HTMLCanvasElement, quality: number): Promise<Blob> {
	if ('convertToBlob' in canvas) return canvas.convertToBlob({ type: 'image/webp', quality });
	return new Promise((resolve, reject) =>
		canvas.toBlob(
			(b) => (b ? resolve(b) : reject(new Error('avatar_encode'))),
			'image/webp',
			quality
		)
	);
}
