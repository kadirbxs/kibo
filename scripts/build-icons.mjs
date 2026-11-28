// Tuşla uygulama ikonlarını üretir: static/icons/{icon.svg, icon-192.png, icon-512.png,
// maskable-512.png, apple-touch-icon.png}. Çıktılar repoya commitlenir; yalnızca tasarım
// değiştiğinde `npm run icons` ile yeniden üretin.
//
// "ş" harfi sistem yazı tipinden (Segoe UI / Arial / sans-serif) çizilir, ardından resvg ile
// path'e çevrilir; böylece yayınlanan icon.svg tarayıcının yazı tiplerine bağlı değildir.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'static', 'icons');

const C = {
	bg: '#202227',
	face: '#2c2f36',
	faceLight: '#353943',
	edge: '#17191d',
	legend: '#e8e2d4',
	accent: '#5aa9b5'
};

/** 512×512 tuval üzerinde keycap (etek + üst yüzey + "ş" + F/J kabartması). */
function keycap() {
	return `
	<defs>
		<linearGradient id="face" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="${C.faceLight}"/>
			<stop offset="1" stop-color="${C.face}"/>
		</linearGradient>
	</defs>
	<rect x="40" y="52" width="432" height="424" rx="76" fill="${C.edge}"/>
	<rect x="82" y="68" width="348" height="330" rx="58" fill="url(#face)"/>
	<rect x="83.5" y="69.5" width="345" height="327" rx="56.5" fill="none" stroke="#ffffff" stroke-opacity="0.07" stroke-width="3"/>
	<text x="256" y="286" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-weight="600" font-size="250" fill="${C.legend}">ş</text>
	<rect x="222" y="362" width="68" height="10" rx="5" fill="${C.accent}"/>`;
}

/**
 * @param {{ background?: boolean; scale?: number }} [o]
 * background: tam kare #202227 zemin (maskable / apple); scale: keycap ölçeği (merkezden).
 */
function svg({ background = false, scale = 1 } = {}) {
	const off = (512 * (1 - scale)) / 2;
	return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
	${background ? `<rect width="512" height="512" fill="${C.bg}"/>` : ''}
	<g transform="translate(${off} ${off}) scale(${scale})">${keycap()}
	</g>
</svg>`;
}

const fontOpts = { loadSystemFonts: true, defaultFontFamily: 'Arial' };

/** @param {string} source @param {number} size */
function png(source, size) {
	const r = new Resvg(source, { font: fontOpts, fitTo: { mode: 'width', value: size } });
	return r.render().asPng();
}

/** Metni path'e çevrilmiş (usvg sadeleştirilmiş) SVG. */
function flatSvg(source) {
	return new Resvg(source, { font: fontOpts }).toString() + '\n';
}

mkdirSync(outDir, { recursive: true });

const any = svg();
// Maskable güvenli bölge: merkezden %40 yarıçaplı daire → keycap ~%62 ölçekte sığar.
const maskable = svg({ background: true, scale: 0.62 });
// iOS saydamlığı siyaha boyar; opak zemin + biraz kenar boşluğu.
const apple = svg({ background: true, scale: 0.8 });

const outputs = [
	['icon.svg', flatSvg(any)],
	['icon-192.png', png(any, 192)],
	['icon-512.png', png(any, 512)],
	['maskable-512.png', png(maskable, 512)],
	['apple-touch-icon.png', png(apple, 180)]
];

for (const [name, data] of outputs) {
	writeFileSync(join(outDir, name), data);
	console.log(`static/icons/${name} (${data.length} bayt)`);
}
