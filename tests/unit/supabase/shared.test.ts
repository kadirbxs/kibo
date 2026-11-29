// Paylaşılan saf yardımcılar: tahta/periyot, XP/seviye, PB kategorisi, jeton, CORS, sıkıştırma, avatar.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

// @supabase/supabase-js henüz kurulu değil (bkz. src/lib/supabase/supabase-js-shim.d.ts);
// burada yalnız saf yardımcılar test edilir.
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({}) }));
import {
	BOARD_KEY_RE,
	PERIOD_RE,
	boardEntries,
	boardKey,
	dailyBoardKey,
	isoWeek,
	levelForXp,
	levelProgress,
	parseBoardKey,
	pbCategory,
	periodKeys,
	xpForLevel,
	xpForResult
} from '../../../src/lib/supabase/boards';
import { compressKeylog, decompressKeylog, CHALLENGE_KEYLOG_MAX_BYTES } from '../../../src/lib/supabase/compress';
import { avatarPath, avatarPublicUrl, centerCrop } from '../../../src/lib/supabase/avatar';
import { callbackUrl, safeReturnPath } from '../../../src/lib/supabase/auth';
import { detectPlatform, serverConfigFrom, submitBody } from '../../../src/lib/supabase/api';
import { signToken, verifyToken, safeEqual } from '../../../supabase/functions/_shared/token';
import { corsHeaders, hashIp, isAllowedOrigin, parseOrigins } from '../../../supabase/functions/_shared/http';
import { encodeKeylog, decodeKeylog } from '../../../src/lib/engine/keylog';
import type { TestConfig, TestResult } from '../../../src/lib/engine/types';

const migrations = join(__dirname, '..', '..', '..', 'supabase', 'migrations');
const coreSql = readFileSync(join(migrations, '20261129000300_core.sql'), 'utf8');

const base = {
	mode: 'time',
	mode2: '60',
	language: 'tr',
	wordlist: '1k',
	platform: 'desktop',
	accuracy: 97
};

describe('liderlik tahtaları', () => {
	it('seçili alt küme dışındakiler tahtaya girmez', () => {
		expect(boardKey(base)).toBe('time60-tr-1k-desktop');
		expect(boardKey({ ...base, mode: 'words', mode2: '25', wordlist: '200', platform: 'mobile' })).toBe(
			'words25-tr-200-mobile'
		);
		expect(boardKey({ ...base, mode2: '30' })).toBeNull();
		expect(boardKey({ ...base, wordlist: '5k' })).toBeNull();
		expect(boardKey({ ...base, punctuation: true })).toBeNull();
		expect(boardKey({ ...base, asciiTolerant: true })).toBeNull();
		expect(boardKey({ ...base, accuracy: 70 })).toBeNull();
		expect(boardKey({ ...base, mode: 'quote', mode2: '12' })).toBeNull();
		expect(boardKey({ ...base, language: 'TR' })).toBeNull();
	});

	it('anahtarlar SQL CHECK regex’iyle aynı biçimde', () => {
		const sqlBoard = /board ~ '(\^.*?\$)'/.exec(coreSql)![1];
		const sqlPeriod = /period ~ '(\^.*?\$)'/.exec(coreSql)![1];
		const sqlBoardRe = new RegExp(sqlBoard);
		const sqlPeriodRe = new RegExp(sqlPeriod.replace(/\[0-9\]/g, '\\d'));
		for (const k of ['time15-en-200-desktop', 'words25-fil-1k-mobile', 'daily-tr-desktop', 'time60-x-1k-desktop', 'time30-en-200-desktop', 'daily-tr']) {
			expect(BOARD_KEY_RE.test(k)).toBe(sqlBoardRe.test(k));
		}
		for (const p of ['all', 'day:2026-11-29', 'week:2026-W48', 'week:2026-48', 'month:2026-11']) {
			expect(PERIOD_RE.test(p)).toBe(sqlPeriodRe.test(p));
		}
	});

	it('parseBoardKey', () => {
		expect(parseBoardKey('time15-en-200-desktop')).toEqual({
			kind: 'ranked',
			mode: 'time',
			mode2: '15',
			language: 'en',
			wordlist: '200',
			platform: 'desktop'
		});
		expect(parseBoardKey('daily-tr-mobile')).toEqual({ kind: 'daily', language: 'tr', platform: 'mobile' });
		expect(parseBoardKey('nope')).toBeNull();
	});

	it('ISO hafta (UTC) Postgres IYYY-"W"IW ile aynı', () => {
		expect(isoWeek(new Date('2026-11-29T23:59:00Z'))).toBe('2026-W48');
		expect(isoWeek(new Date('2027-01-01T00:00:00Z'))).toBe('2026-W53');
		expect(isoWeek(new Date('2024-12-30T12:00:00Z'))).toBe('2025-W01');
		expect(isoWeek(new Date('2021-01-03T12:00:00Z'))).toBe('2020-W53');
		expect(periodKeys(new Date('2026-03-01T00:30:00Z'))).toEqual({
			all: 'all',
			day: 'day:2026-03-01',
			week: 'week:2026-W09'
		});
	});

	it('boardEntries: üç periyot; günlük yalnız kendi tahtası', () => {
		const at = new Date('2026-11-29T10:00:00Z');
		expect(boardEntries(base, at)).toEqual([
			{ board: 'time60-tr-1k-desktop', period: 'all' },
			{ board: 'time60-tr-1k-desktop', period: 'day:2026-11-29' },
			{ board: 'time60-tr-1k-desktop', period: 'week:2026-W48' }
		]);
		expect(boardEntries(base, at, '2026-11-29')).toEqual([{ board: 'daily-tr-desktop', period: 'day:2026-11-29' }]);
		expect(boardEntries({ ...base, mode2: '30' }, at)).toEqual([]);
		expect(dailyBoardKey('tr', 'tablet')).toBeNull();
	});
});

describe('XP / seviye / PB', () => {
	it('XP = süre × doğruluk²; seviye eğrisi', () => {
		expect(xpForResult(60, 100)).toBe(60);
		expect(xpForResult(60, 50)).toBe(15);
		expect(xpForResult(0, 100)).toBe(0);
		expect(levelForXp(0)).toBe(1);
		expect(levelForXp(49)).toBe(1);
		expect(levelForXp(50)).toBe(2);
		expect(levelForXp(4050)).toBe(10);
		expect(xpForLevel(levelForXp(1234))).toBeLessThanOrEqual(1234);
		const p = levelProgress(100);
		expect(p.level).toBe(2);
		expect(p.ratio).toBeGreaterThan(0);
		expect(p.ratio).toBeLessThan(1);
	});

	it('pbCategory bayrakları ve alıntıyı kodlar', () => {
		expect(pbCategory(base)).toBe('time:60:tr:1k:-:desktop');
		expect(pbCategory({ ...base, punctuation: true, numbers: true, asciiTolerant: true })).toBe(
			'time:60:tr:1k:pna:desktop'
		);
		expect(pbCategory({ ...base, mode: 'quote', mode2: '7' })).toBe('quote:7:tr:q:-:desktop');
	});
});

describe('jeton', () => {
	const secret = 'x'.repeat(40);
	const id = '0f8fad5b-d9cb-469f-a165-70867728950e';

	it('imzalı jeton doğrulanır; değiştirilmiş jeton reddedilir', async () => {
		const tok = await signToken(secret, id, 1_800_000_000_000);
		expect(await verifyToken(secret, tok)).toEqual({ id, issuedAt: 1_800_000_000_000 });
		const [a, b, sig] = tok.split('.');
		expect(await verifyToken(secret, `${a}.${Number(b) + 1}.${sig}`)).toBeNull();
		expect(await verifyToken('y'.repeat(40), tok)).toBeNull();
		expect(await verifyToken(secret, 'nope')).toBeNull();
		expect(await verifyToken(secret, 42)).toBeNull();
	});

	it('kısa sır reddedilir; safeEqual', async () => {
		await expect(signToken('short', id, 1)).rejects.toThrow();
		expect(safeEqual('abc', 'abc')).toBe(true);
		expect(safeEqual('abc', 'abd')).toBe(false);
		expect(safeEqual('abc', 'ab')).toBe(false);
	});
});

describe('CORS / IP', () => {
	it('izinli origin listesi', () => {
		const allowed = parseOrigins('https://kadirbxs.github.io/, http://localhost:5173');
		expect(allowed).toEqual(['https://kadirbxs.github.io', 'http://localhost:5173']);
		expect(parseOrigins(undefined)).toContain('https://kadirbxs.github.io');
		expect(isAllowedOrigin('https://kadirbxs.github.io', allowed)).toBe(true);
		expect(isAllowedOrigin('https://evil.example', allowed)).toBe(false);
		expect(corsHeaders('https://evil.example', allowed)['Access-Control-Allow-Origin']).toBeUndefined();
		expect(corsHeaders('http://localhost:5173', allowed)['Access-Control-Allow-Origin']).toBe('http://localhost:5173');
	});

	it('IP özeti tuzlu ve kararlı', async () => {
		const a = await hashIp('1.2.3.4', 's1');
		expect(a).toMatch(/^[0-9a-f]{24}$/);
		expect(await hashIp('1.2.3.4', 's1')).toBe(a);
		expect(await hashIp('1.2.3.4', 's2')).not.toBe(a);
	});
});

describe('tuş günlüğü sıkıştırma', () => {
	it('gidiş-dönüş ve boyut sınırı', async () => {
		const log = Array.from({ length: 600 }, (_, i) => ({
			t: i * 110 + (i % 7) * 13,
			k: 'char' as const,
			c: 'abcçdefgğhıijklmnoöprsştuüvyz'[i % 29],
			ok: i % 17 !== 0
		}));
		const enc = encodeKeylog(log);
		const z = await compressKeylog(enc);
		expect(z.length).toBeLessThan(enc.length);
		expect(await decompressKeylog(z)).toBe(enc);
		expect(decodeKeylog(await decompressKeylog(z))).toHaveLength(600);
		await expect(decompressKeylog('!!!')).rejects.toThrow();
		const tooBig = btoa('a'.repeat(CHALLENGE_KEYLOG_MAX_BYTES + 10));
		await expect(decompressKeylog(tooBig)).rejects.toThrow('too_large');
	});
});

describe('istemci yardımcıları', () => {
	it('avatar kırpma ve yollar', () => {
		expect(centerCrop(400, 300)).toEqual({ sx: 50, sy: 0, size: 300 });
		expect(centerCrop(300, 400, 0.5, 0)).toEqual({ sx: 0, sy: 0, size: 300 });
		expect(centerCrop(300, 400, 0.5, 1)).toEqual({ sx: 0, sy: 100, size: 300 });
		const uid = '0f8fad5b-d9cb-469f-a165-70867728950e';
		const path = avatarPath(uid, 1700000000000);
		expect(path).toBe(`${uid}.webp?v=1700000000000`);
		// SQL CHECK profiles_avatar_own ile aynı biçim
		expect(new RegExp(`^${uid}\\.webp(\\?v=[0-9]{1,13})?$`).test(path)).toBe(true);
		expect(avatarPublicUrl('https://abc.supabase.co/', path)).toBe(
			`https://abc.supabase.co/storage/v1/object/public/avatars/${path}`
		);
		expect(avatarPublicUrl('https://abc.supabase.co', null)).toBeNull();
	});

	it('callback adresi ve güvenli dönüş yolu', () => {
		expect(callbackUrl('https://kadirbxs.github.io', '/kibo')).toBe('https://kadirbxs.github.io/kibo/auth/callback/');
		expect(callbackUrl('http://localhost:5173', '')).toBe('http://localhost:5173/auth/callback/');
		expect(safeReturnPath('/kibo/tr/stats/', '/kibo')).toBe('/kibo/tr/stats/');
		expect(safeReturnPath('//evil.example/x', '/kibo')).toBe('/kibo/');
		expect(safeReturnPath('https://evil.example', '/kibo')).toBe('/kibo/');
		expect(safeReturnPath('/\\evil', '')).toBe('/');
		expect(safeReturnPath(null, '')).toBe('/');
	});

	it('serverConfigFrom / submitBody / detectPlatform', () => {
		const cfg: TestConfig = {
			mode: 'time',
			language: 'tr',
			wordlist: '1k',
			time: 60,
			words: 25,
			quoteLength: 'all',
			punctuation: false,
			numbers: false,
			difficulty: 'normal',
			stopOnError: 'off',
			confidence: 'off',
			blind: false,
			asciiTolerant: false,
			seed: 9
		};
		expect(serverConfigFrom(cfg)).not.toHaveProperty('seed');
		expect(serverConfigFrom({ ...cfg, mode: 'zen' })).toBeNull();
		expect(serverConfigFrom({ ...cfg, mode: 'practice' })).toBeNull();
		const r = {
			config: cfg,
			wpm: 80,
			raw: 85,
			accuracy: 97,
			consistency: 70,
			duration: 60,
			keylog: [{ t: 0, k: 'char', c: 'a', ok: true }],
			wordlistVersion: 1,
			generatorVersion: 1
		} as unknown as TestResult;
		const b = submitBody('tok', r, 'desktop');
		expect(b.keylog).toBe('1:0+a');
		expect(b.claimed).toMatchObject({ wpm: 80, duration: 60, wordlistVersion: 1 });
		expect(detectPlatform({ userAgent: 'Mozilla/5.0 (Linux; Android 14) Mobile' })).toBe('mobile');
		expect(detectPlatform({ userAgent: 'Mozilla/5.0 (Macintosh)', maxTouchPoints: 5 })).toBe('mobile');
		expect(detectPlatform({ userAgent: 'Mozilla/5.0 (Windows NT 10.0)' })).toBe('desktop');
	});
});
