#!/usr/bin/env node
// Kibo içerik verisi doğrulayıcı: static/words/manifest.json, static/words/*.json ve
// static/quotes/*.json. Kelime desenleri manifestten (scripts/wordlists/build.py `pattern`) gelir;
// elle derlenmiş tr/en 200/1k listeleri ek olarak daha sıkı kurallarla denetlenir.
// Kullanım: node scripts/validate-data.mjs   (hata varsa çıkış kodu 1)

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const SIZES = ['200', '1k', '5k', '10k'];
export const LISTS = { 200: 200, '1k': 1000, '5k': 5000, '10k': 10000 };

/** Elle derlenmiş listeler (Kibo'ya ait); geri kalanı wordfreq'ten üretilir (CC BY-SA). */
export const HAND_MADE = new Set(['tr_200', 'tr_1k', 'en_200', 'en_1k']);

/** Elle derlenmiş listelerde izin verilen harfler (manifest deseninden daha sıkı). */
export const WORD_PATTERN = {
	tr: /^[a-zçğıöşü]+$/,
	en: /^[a-z]+$/
};

/** Elle derlenmiş listelerde 2 harften kısa olmasına izin verilen kelimeler. */
export const SHORT_WORD_ALLOW = { tr: new Set(['o']), en: new Set() };

/** Alıntı metninde izin verilen karakterler: yazdırılabilir ASCII + Türkçe harfler + şapkalılar. */
export const QUOTE_CHARSET = /^[\x20-\x7EçğıöşüÇĞİÖŞÜâîûÂÎÛ]+$/;

/** Klavyeyle yazılamayan, normalize edilmesi gereken karakterler. */
export const FORBIDDEN_QUOTE_CHARS = /[‘’“”…–— \t\r\n]/;

export const MIN_QUOTES = 40;
/** Her uzunluk kovasında en az bu kadar alıntı olmalı. */
export const MIN_PER_BUCKET = 8;

/** generator.ts filterQuotes ile aynı sınırlar. */
export function quoteBucket(text) {
	const n = text.length;
	if (n < 100) return 'short';
	if (n <= 250) return 'medium';
	return 'long';
}

function readJson(path, errors) {
	if (!existsSync(path)) {
		errors.push(`${path}: dosya yok`);
		return null;
	}
	try {
		return JSON.parse(readFileSync(path, 'utf8'));
	} catch (e) {
		errors.push(`${path}: geçersiz JSON (${e.message})`);
		return null;
	}
}

let defaultManifest = null;
/** Depodaki manifest (önbellekli). */
export function loadManifest(root = ROOT) {
	if (root === ROOT && defaultManifest) return defaultManifest;
	const m = JSON.parse(readFileSync(join(root, 'static', 'words', 'manifest.json'), 'utf8'));
	if (root === ROOT) defaultManifest = m;
	return m;
}

/** Manifestteki dil kaydı; yoksa undefined. */
export function manifestLanguage(code, manifest = loadManifest()) {
	return manifest.languages?.find((l) => l.code === code);
}

/**
 * Bir kelime listesini doğrular. `opts.pattern` / `opts.caseLocale` verilmezse manifestten okunur
 * (`opts.manifest` ya da depodaki manifest). Elle derlenmiş tr/en 200/1k için ek olarak sıkı harf
 * kümesi ve en az 2 harf kuralı uygulanır.
 */
export function validateWordData(data, lang, list, opts = {}) {
	const label = opts.label ?? `${lang}_${list}`;
	const errors = [];
	const err = (m) => errors.push(`${label}: ${m}`);
	if (!data || typeof data !== 'object') return [`${label}: nesne değil`];
	if (data.language !== lang) err(`language "${data.language}" ≠ "${lang}"`);
	if (data.name !== list) err(`name "${data.name}" ≠ "${list}"`);
	if (data.version !== 1) err(`version ${data.version} ≠ 1`);
	if (!Array.isArray(data.words)) return [...errors, `${label}: words dizi değil`];
	const expected = LISTS[list];
	if (data.words.length !== expected) err(`${data.words.length} kelime, ${expected} olmalı`);
	const info = opts.pattern ? null : manifestLanguage(lang, opts.manifest);
	const source = opts.pattern ?? info?.pattern;
	if (!source) return [...errors, `${label}: dil deseni yok (manifestte "${lang}" kayıtlı mı?)`];
	const pattern = new RegExp(source, 'u');
	const locale = opts.caseLocale ?? info?.caseLocale ?? lang;
	const handMade = HAND_MADE.has(`${lang}_${list}`);
	const seen = new Set();
	data.words.forEach((w, i) => {
		if (typeof w !== 'string' || w.length === 0) return err(`#${i} boş ya da string değil`);
		if (w !== w.normalize('NFC')) err(`#${i} "${w}" NFC değil`);
		if (w !== w.toLocaleLowerCase(locale)) err(`#${i} "${w}" küçük harf değil`);
		if (!pattern.test(w)) err(`#${i} "${w}" izin verilmeyen karakter`);
		if (handMade) {
			if (!WORD_PATTERN[lang].test(w)) err(`#${i} "${w}" izin verilmeyen karakter (elle liste)`);
			if (w.length < 2 && !SHORT_WORD_ALLOW[lang].has(w)) err(`#${i} "${w}" çok kısa`);
		}
		if (seen.has(w)) err(`#${i} "${w}" tekrar`);
		seen.add(w);
	});
	return errors;
}

/** Küçük liste büyük listenin ilk N kelimesi mi. */
export function validateSubset(small, big, label) {
	if (!small?.words || !big?.words) return [];
	const n = small.words.length;
	for (let i = 0; i < n; i++) {
		if (small.words[i] !== big.words[i]) {
			return [
				`${label}: ${small.name} listesi ${big.name} listesinin ilk ${n} kelimesi değil (#${i} "${small.words[i]}" ≠ "${big.words[i]}")`
			];
		}
	}
	return [];
}

/** Manifestin yapısını doğrular (dosya varlığı validateAll'da). */
export function validateManifest(m) {
	const errors = [];
	if (!m || typeof m !== 'object' || !Array.isArray(m.languages)) {
		return ['manifest: languages yok'];
	}
	if (m.version !== 1) errors.push(`manifest: version ${m.version} ≠ 1`);
	const codes = new Set();
	const names = new Set();
	for (const l of m.languages) {
		const at = `manifest/${l?.code}`;
		if (typeof l?.code !== 'string' || !/^[a-z]{2,3}$/.test(l.code))
			errors.push(`${at}: geçersiz kod`);
		else if (codes.has(l.code)) errors.push(`${at}: kod tekrar`);
		codes.add(l?.code);
		if (typeof l?.name !== 'string' || !/^[a-z][a-z-]*$/.test(l.name)) {
			errors.push(`${at}: geçersiz ad "${l?.name}"`);
		} else if (names.has(l.name)) errors.push(`${at}: ad tekrar`);
		names.add(l?.name);
		if (typeof l?.nativeName !== 'string' || !l.nativeName) errors.push(`${at}: nativeName yok`);
		if (l?.dir !== 'ltr' && l?.dir !== 'rtl') errors.push(`${at}: dir "${l?.dir}"`);
		if (typeof l?.caseLocale !== 'string' || !l.caseLocale) errors.push(`${at}: caseLocale yok`);
		if (!Array.isArray(l?.sizes) || l.sizes.length === 0) errors.push(`${at}: boyut yok`);
		else {
			const order = l.sizes.map((s) => SIZES.indexOf(s));
			if (order.some((i) => i < 0)) errors.push(`${at}: bilinmeyen boyut ${l.sizes}`);
			if (order.some((v, i) => i > 0 && v <= order[i - 1])) errors.push(`${at}: boyutlar sırasız`);
			if (l.sizes[0] !== '200') errors.push(`${at}: 200 listesi yok`);
		}
		if (typeof l?.pattern !== 'string') errors.push(`${at}: pattern yok`);
		else {
			try {
				new RegExp(l.pattern, 'u');
			} catch (e) {
				errors.push(`${at}: desen JS'de derlenmiyor (${e.message})`);
			}
		}
	}
	return errors;
}

export function validateQuoteData(data, lang, label = `quotes/${lang}`) {
	const errors = [];
	const err = (m) => errors.push(`${label}: ${m}`);
	if (!data || typeof data !== 'object') return [`${label}: nesne değil`];
	if (data.language !== lang) err(`language "${data.language}" ≠ "${lang}"`);
	if (data.version !== 1) err(`version ${data.version} ≠ 1`);
	if (!Array.isArray(data.quotes)) return [...errors, `${label}: quotes dizi değil`];
	if (data.quotes.length < MIN_QUOTES) err(`${data.quotes.length} alıntı, en az ${MIN_QUOTES}`);
	const ids = new Set();
	const texts = new Set();
	const buckets = { short: 0, medium: 0, long: 0 };
	data.quotes.forEach((q, i) => {
		const at = `#${i} (id ${q?.id})`;
		if (!Number.isInteger(q?.id) || q.id < 1) err(`${at} id pozitif tam sayı değil`);
		else if (ids.has(q.id)) err(`${at} id tekrar`);
		else ids.add(q.id);
		if (typeof q?.text !== 'string' || q.text.length === 0) return err(`${at} text boş`);
		const t = q.text;
		if (t !== t.normalize('NFC')) err(`${at} NFC değil`);
		if (t !== t.trim()) err(`${at} baş/son boşluk`);
		if (/ {2}/.test(t)) err(`${at} çift boşluk`);
		if (FORBIDDEN_QUOTE_CHARS.test(t)) err(`${at} yasak karakter (’ “ … – — NBSP sekme/satır)`);
		if (!QUOTE_CHARSET.test(t)) {
			const bad = [...t].filter((c) => !QUOTE_CHARSET.test(c));
			err(`${at} izin verilmeyen karakter: ${JSON.stringify([...new Set(bad)].join(''))}`);
		}
		if (texts.has(t)) err(`${at} metin tekrar`);
		texts.add(t);
		buckets[quoteBucket(t)]++;
		if (typeof q.source !== 'string' || !/^\S.* — \S.*$/.test(q.source)) {
			err(`${at} source "Yazar — Eser" biçiminde değil`);
		}
	});
	for (const [b, n] of Object.entries(buckets)) {
		if (n < MIN_PER_BUCKET) err(`${b} kovasında ${n} alıntı, en az ${MIN_PER_BUCKET}`);
	}
	return errors;
}

/** Tüm veri dosyalarını doğrular; hata mesajları dizisi döner (boşsa geçerli). */
export function validateAll(root = ROOT) {
	const errors = [];
	const summary = [];
	const wordsDir = join(root, 'static', 'words');
	const manifest = readJson(join(wordsDir, 'manifest.json'), errors);
	if (!manifest) return { errors, summary };
	errors.push(...validateManifest(manifest));
	const expectedFiles = new Set();
	for (const info of manifest.languages ?? []) {
		const lang = info.code;
		const sizes = info.sizes ?? [];
		const loaded = {};
		for (const list of sizes) {
			expectedFiles.add(`${lang}_${list}.json`);
			const data = readJson(join(wordsDir, `${lang}_${list}.json`), errors);
			loaded[list] = data;
			if (data) errors.push(...validateWordData(data, lang, list, { manifest }));
		}
		summary.push(`words/${lang} (${info.name}): ${sizes.join(', ')}`);
		// Önek zinciri: elle listeler kendi aralarında (200 ⊂ 1k), üretilenler kendi aralarında.
		for (let i = 1; i < sizes.length; i++) {
			if (HAND_MADE.has(`${lang}_${sizes[i - 1]}`) !== HAND_MADE.has(`${lang}_${sizes[i]}`))
				continue;
			errors.push(...validateSubset(loaded[sizes[i - 1]], loaded[sizes[i]], `words/${lang}`));
		}
	}
	for (const f of readdirSync(wordsDir)) {
		if (/^[a-z]+_[0-9]+k?\.json$/.test(f) && !expectedFiles.has(f)) {
			errors.push(`words/${f}: manifestte olmayan dosya`);
		}
	}
	const quotesDir = join(root, 'static', 'quotes');
	for (const f of existsSync(quotesDir) ? readdirSync(quotesDir) : []) {
		const m = /^([a-z]+)\.json$/.exec(f);
		if (!m) continue;
		const lang = m[1];
		if (!manifestLanguage(lang, manifest)) errors.push(`quotes/${f}: manifestte olmayan dil`);
		const qd = readJson(join(quotesDir, f), errors);
		if (qd) {
			errors.push(...validateQuoteData(qd, lang));
			const b = { short: 0, medium: 0, long: 0 };
			for (const q of qd.quotes ?? []) if (typeof q?.text === 'string') b[quoteBucket(q.text)]++;
			summary.push(
				`quotes/${lang}: ${qd.quotes?.length ?? 0} (kısa ${b.short}, orta ${b.medium}, uzun ${b.long})`
			);
		}
	}
	return { errors, summary };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
	const { errors, summary } = validateAll(ROOT);
	for (const s of summary) console.log('  ' + s);
	if (errors.length) {
		console.error(`\n${errors.length} hata:`);
		for (const e of errors.slice(0, 200)) console.error('  - ' + e);
		process.exit(1);
	}
	console.log('\nVeri doğrulaması geçti.');
}
