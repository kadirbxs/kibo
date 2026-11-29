// Kullanıcı adı kuralları: istemci aynası (username.ts) ve SQL listelerinin eşitliği.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	ALLOW_PARTS,
	PROFANE_PARTS,
	PROFANE_WORDS,
	RESERVED_PARTS,
	RESERVED_USERNAMES,
	filterNormalize,
	isProfane,
	normalizeUsername,
	usernameProblem
} from '../../../src/lib/supabase/username';

const sql = readFileSync(
	join(__dirname, '..', '..', '..', 'supabase', 'migrations', '20261129000200_username_rules.sql'),
	'utf8'
);

function sqlList(name: string): string[] {
	const m = new RegExp(`-- sync:${name}:start([\\s\\S]*?)-- sync:${name}:end`).exec(sql);
	if (!m) throw new Error(`marker ${name} missing`);
	return [...m[1].matchAll(/'([^']*)'/g)].map((x) => x[1]);
}

describe('SQL ↔ TS liste eşitliği', () => {
	it.each([
		['reserved', RESERVED_USERNAMES],
		['reserved_parts', RESERVED_PARTS],
		['profane_parts', PROFANE_PARTS],
		['profane_words', PROFANE_WORDS],
		['allow_parts', ALLOW_PARTS]
	] as const)('%s', (name, list) => {
		expect(sqlList(name)).toEqual([...list]);
	});

	it('listeler normalize edilmiş biçimde (filtre bunları bulabilsin)', () => {
		for (const w of [...PROFANE_PARTS, ...PROFANE_WORDS, ...RESERVED_PARTS, ...ALLOW_PARTS]) {
			expect(filterNormalize(w)).toBe(w);
		}
	});

	it('SQL normalize tablosu TS ile aynı karakterleri içerir', () => {
		expect(sql).toContain("'013457@$!8|9', 'oieastasibig'");
		expect(sql).toContain("'şğüöçâîûéèáàóíúñ', 'sguocaiueeaaoiun'");
	});
});

describe('usernameProblem', () => {
	it('biçim', () => {
		expect(usernameProblem('ab')).toBe('format');
		expect(usernameProblem('a'.repeat(21))).toBe('format');
		expect(usernameProblem('Kadir')).toBe('format');
		expect(usernameProblem('kadır')).toBe('format');
		expect(usernameProblem('kadir-x')).toBe('format');
		expect(usernameProblem('kadir_42')).toBeNull();
	});

	it('ayrılmış adlar ve taklit', () => {
		expect(usernameProblem('admin')).toBe('reserved');
		expect(usernameProblem('leaderboard')).toBe('reserved');
		expect(usernameProblem('kibo_official')).toBe('reserved');
		expect(usernameProblem('4dm1n_real')).toBe('reserved');
		expect(usernameProblem('k1bo')).toBe('reserved');
	});

	it('TR + EN küfür, leetspeak ve İ/ı varyantları', () => {
		expect(usernameProblem('fuck')).toBe('profane');
		expect(usernameProblem('fuuuck_you')).toBe('profane');
		expect(usernameProblem('sh1t')).toBe('profane');
		expect(usernameProblem('0r0spu')).toBe('profane');
		expect(usernameProblem('siktir_git')).toBe('profane');
		expect(usernameProblem('yarrak')).toBe('profane');
		expect(usernameProblem('sik')).toBe('profane');
		expect(usernameProblem('amk')).toBe('profane');
		expect(usernameProblem('a55')).toBe('profane');
		expect(isProfane('AMCIK')).toBe(true);
		expect(isProfane('amcık')).toBe(true);
		expect(isProfane('OROSPU')).toBe(true);
		expect(isProfane('Şerefsiz değil, sürtük')).toBe(true);
	});

	it('masum adlar geçer (Scunthorpe)', () => {
		for (const ok of ['i_am_bob', 'classic', 'passion', 'nigeria_fan', 'scunthorpe', 'basketball', 'sikke_ci', 'mustafa', 'cocktail_bar', 'amsterdam']) {
			expect(usernameProblem(ok), ok).toBeNull();
		}
	});

	it('normalizeUsername', () => {
		expect(normalizeUsername('  İrem_K ')).toBe('irem_k');
		expect(normalizeUsername('IŞIK')).toBe('işik');
	});
});
