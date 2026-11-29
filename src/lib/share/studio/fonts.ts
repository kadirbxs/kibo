// Stüdyo yazı tipleri: dev rakamlar için Lexend 800/900 ("Kibo Display") yalnız stüdyo açılınca
// yüklenir; ana paket büyümez. Kart metinleri için çekirdek yazı tipleri de açıkça istenir
// (fonts.ready yalnız kullanımdaki yüzleri bekler; canvas çizimi yazı tipini tetiklemez).
import lexend800 from '@fontsource/lexend/files/lexend-latin-800-normal.woff2?url';
import lexend900 from '@fontsource/lexend/files/lexend-latin-900-normal.woff2?url';
import lexend800ext from '@fontsource/lexend/files/lexend-latin-ext-800-normal.woff2?url';
import lexend900ext from '@fontsource/lexend/files/lexend-latin-ext-900-normal.woff2?url';
import { MONO, SANS } from '../templates/draw.ts';

const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
const LATIN_EXT = 'U+0100-02AF, U+0304, U+0308, U+0329, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF';

let loading: Promise<void> | null = null;

export function loadStudioFonts(): Promise<void> {
	if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
	loading ??= (async () => {
		const faces = [
			[lexend800, '800', LATIN],
			[lexend900, '900', LATIN],
			[lexend800ext, '800', LATIN_EXT],
			[lexend900ext, '900', LATIN_EXT]
		].map(
			([url, weight, range]) =>
				new FontFace('Kibo Display', `url(${url}) format('woff2')`, {
					weight,
					unicodeRange: range,
					display: 'block'
				})
		);
		for (const f of faces) document.fonts.add(f);
		await Promise.all([
			...faces.map((f) => f.load().catch(() => null)),
			...[`400 40px ${MONO}`, `400 40px ${SANS}`, `500 40px ${SANS}`, `600 40px ${SANS}`].map(
				(f) => document.fonts.load(f, '0123456789wpmKiboçğışöüİ').catch(() => [])
			)
		]);
		await document.fonts.ready;
	})();
	return loading;
}
