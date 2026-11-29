#!/usr/bin/env node
// Edge Function deploy'u öncesi (CI ve yerel `supabase functions serve` için): motoru ve paylaşılan
// saf modülleri `supabase/functions/_shared/vendor/lib/` altına KOPYALAR, göreli uzantısız
// import'lara `.ts` ekler ve `_shared/*.ts` içindeki `../../../src/lib/` öneklerini
// `./vendor/lib/` yapar. Nedenleri:
//   1) Deno, `./types` gibi uzantısız import'ları çözmez (motor Vite/TS tarzı yazılmış).
//   2) Supabase paketleyicisi `supabase/functions` dışındaki dosyaları her sürümde almayabilir.
// Kaynak gerçek her zaman src/lib'dir; vendor/ git'e girmez (supabase/.gitignore).
// `--restore`: _shared import yollarını geri `../../../src/lib/` yapar ve vendor/'u siler.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const shared = join(root, 'supabase', 'functions', '_shared');
const vendor = join(shared, 'vendor');
const SRC_PREFIX = '../../../src/lib/';
const VENDOR_PREFIX = './vendor/lib/';

/** Kopyalanacak src/lib alt dizinleri / dosyaları. */
const COPY = ['engine', 'data/languages.ts', 'supabase/boards.ts', 'supabase/contracts.ts', 'supabase/compress.ts', 'supabase/username.ts'];

const IMPORT_RE = /((?:import|export)\s[^'"]*?from\s*|import\s*\(\s*|import\s+)(['"])(\.{1,2}\/[^'"]+)\2/g;

function walk(dir) {
	const out = [];
	for (const name of readdirSync(dir)) {
		const p = join(dir, name);
		if (statSync(p).isDirectory()) out.push(...walk(p));
		else if (p.endsWith('.ts')) out.push(p);
	}
	return out;
}

function sharedFiles() {
	return readdirSync(shared)
		.filter((f) => f.endsWith('.ts'))
		.map((f) => join(shared, f));
}

function restore() {
	for (const f of sharedFiles()) {
		const s = readFileSync(f, 'utf8');
		const t = s.split(VENDOR_PREFIX).join(SRC_PREFIX);
		if (t !== s) writeFileSync(f, t);
	}
	rmSync(vendor, { recursive: true, force: true });
	console.log('vendor-engine: restored');
}

function addExtensions(file) {
	const dir = dirname(file);
	const missing = [];
	const s = readFileSync(file, 'utf8').replace(IMPORT_RE, (m, head, q, spec) => {
		if (/\.(ts|js|mjs|json)$/.test(spec)) return m;
		const asFile = resolve(dir, `${spec}.ts`);
		const asIndex = resolve(dir, spec, 'index.ts');
		if (existsSync(asFile)) return `${head}${q}${spec}.ts${q}`;
		if (existsSync(asIndex)) return `${head}${q}${spec}/index.ts${q}`;
		missing.push(spec);
		return m;
	});
	writeFileSync(file, s);
	return missing;
}

/** _shared/engine.ts'den erişilebilen vendor dosyaları (eksik import yalnız bunlarda hata). */
function reachable(entry) {
	const seen = new Set();
	const stack = [entry];
	while (stack.length) {
		const f = stack.pop();
		if (seen.has(f) || !existsSync(f)) continue;
		seen.add(f);
		const s = readFileSync(f, 'utf8');
		for (const m of s.matchAll(IMPORT_RE)) stack.push(resolve(dirname(f), m[3]));
	}
	return seen;
}

function vendorize() {
	rmSync(vendor, { recursive: true, force: true });
	for (const item of COPY) {
		const from = join(root, 'src', 'lib', item);
		const to = join(vendor, 'lib', item);
		mkdirSync(dirname(to), { recursive: true });
		cpSync(from, to, { recursive: true });
	}
	// languages.ts dil manifestini JSON olarak içe aktarır (../../../static/words/manifest.json →
	// _shared/static/words/manifest.json). Deno JSON için import özniteliği ister.
	const manifestTo = join(shared, 'static', 'words', 'manifest.json');
	mkdirSync(dirname(manifestTo), { recursive: true });
	cpSync(join(root, 'static', 'words', 'manifest.json'), manifestTo);
	for (const f of walk(vendor)) {
		const s = readFileSync(f, 'utf8');
		const t = s.replace(/(import\s+\w+\s+from\s+'[^']+\.json')(\s*;)/g, "$1 with { type: 'json' }$2");
		if (t !== s) writeFileSync(f, t);
	}
	const problems = new Map();
	for (const f of walk(vendor)) {
		const missing = addExtensions(f);
		if (missing.length) problems.set(f, missing);
	}
	for (const f of sharedFiles()) {
		const s = readFileSync(f, 'utf8');
		const t = s.split(SRC_PREFIX).join(VENDOR_PREFIX);
		if (t !== s) writeFileSync(f, t);
	}
	const used = reachable(join(shared, 'engine.ts'));
	let fatal = false;
	for (const [f, missing] of problems) {
		const rel = relative(root, f);
		if (used.has(f)) {
			fatal = true;
			console.error(`vendor-engine: ${rel}: unresolved import(s) ${missing.join(', ')}`);
		} else {
			console.warn(`vendor-engine: (unused) ${rel}: unresolved ${missing.join(', ')}`);
		}
	}
	if (fatal) process.exit(1);
	console.log(`vendor-engine: ${used.size} reachable modules vendored into ${relative(root, vendor)}`);
}

if (process.argv.includes('--restore')) restore();
else vendorize();
