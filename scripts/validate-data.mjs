#!/usr/bin/env node
// Tuşla içerik verisi doğrulayıcı: static/words/*.json ve static/quotes/*.json.
// Kullanım: node scripts/validate-data.mjs   (hata varsa çıkış kodu 1)

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const LANGS = ['tr', 'en'];
export const LISTS = { 200: 200, '1k': 1000 };

/** Kelime listelerinde izin verilen harfler. */
export const WORD_PATTERN = {
	tr: /^[a-zçğıöşü]+$/,
	en: /^[a-z]+$/
};

/** 2 harften kısa olmasına izin verilen kelimeler. */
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

export function validateWordData(data, lang, list, label = `${lang}_${list}`) {
	const errors = [];
	const err = (m) => errors.push(`${label}: ${m}`);
	if (!data || typeof data !== 'object') return [`${label}: nesne değil`];
	if (data.language !== lang) err(`language "${data.language}" ≠ "${lang}"`);
	if (data.name !== list) err(`name "${data.name}" ≠ "${list}"`);
	if (data.version !== 1) err(`version ${data.version} ≠ 1`);
	if (!Array.isArray(data.words)) return [...errors, `${label}: words dizi değil`];
	const expected = LISTS[list];
	if (data.words.length !== expected) err(`${data.words.length} kelime, ${expected} olmalı`);
	const seen = new Set();
	data.words.forEach((w, i) => {
		if (typeof w !== 'string') return err(`#${i} string değil`);
		if (w !== w.normalize('NFC')) err(`#${i} "${w}" NFC değil`);
		if (w !== w.toLocaleLowerCase(lang)) err(`#${i} "${w}" küçük harf değil`);
		if (!WORD_PATTERN[lang].test(w)) err(`#${i} "${w}" izin verilmeyen karakter`);
		if (w.length < 2 && !SHORT_WORD_ALLOW[lang].has(w)) err(`#${i} "${w}" çok kısa`);
		if (seen.has(w)) err(`#${i} "${w}" tekrar`);
		seen.add(w);
	});
	return errors;
}

export function validateSubset(small, big, label) {
	if (!small?.words || !big?.words) return [];
	const n = small.words.length;
	for (let i = 0; i < n; i++) {
		if (small.words[i] !== big.words[i]) {
			return [
				`${label}: 200 listesi 1k listesinin ilk 200'ü değil (#${i} "${small.words[i]}" ≠ "${big.words[i]}")`
			];
		}
	}
	return [];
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
export function validateAll(root) {
	const errors = [];
	const summary = [];
	for (const lang of LANGS) {
		const loaded = {};
		for (const list of Object.keys(LISTS)) {
			const path = join(root, 'static', 'words', `${lang}_${list}.json`);
			const data = readJson(path, errors);
			loaded[list] = data;
			if (data) {
				errors.push(...validateWordData(data, lang, list));
				summary.push(`words/${lang}_${list}: ${data.words?.length ?? 0}`);
			}
		}
		errors.push(...validateSubset(loaded['200'], loaded['1k'], `words/${lang}`));
		const qpath = join(root, 'static', 'quotes', `${lang}.json`);
		const qd = readJson(qpath, errors);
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
	const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
	const { errors, summary } = validateAll(root);
	for (const s of summary) console.log('  ' + s);
	if (errors.length) {
		console.error(`\n${errors.length} hata:`);
		for (const e of errors) console.error('  - ' + e);
		process.exit(1);
	}
	console.log('\nVeri doğrulaması geçti.');
}
