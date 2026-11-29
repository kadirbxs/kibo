// Hesap arayüzü saf yardımcıları (src/lib/components/account/helpers.ts).
import { describe, expect, it } from 'vitest';
import { getT, loadLocale } from '../../../src/lib/i18n/index';
import {
	BADGE_IDS,
	avatarFileProblem,
	categoryLabel,
	cleanDisplayName,
	deleteConfirmMatches,
	displayNameProblem,
	exportFileName,
	hueOf,
	initialOf,
	isBadgeId,
	usernameFieldState
} from '../../../src/lib/components/account/helpers';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

await loadLocale('tr');

describe('usernameFieldState', () => {
	it('biçim hatasını nedene ayırır', () => {
		expect(usernameFieldState('')).toEqual({ name: '', state: 'empty' });
		expect(usernameFieldState('  ').state).toBe('empty');
		expect(usernameFieldState('ab').state).toBe('tooShort');
		expect(usernameFieldState('a'.repeat(21)).state).toBe('tooLong');
		expect(usernameFieldState('ada lovelace').state).toBe('chars');
		expect(usernameFieldState('çağrı').state).toBe('chars');
		expect(usernameFieldState('ab-').state).toBe('chars');
	});

	it('normalize eder ve ayrılmış/küfür adlarını yakalar', () => {
		expect(usernameFieldState(' Ada_99 ')).toEqual({ name: 'ada_99', state: 'ok' });
		expect(usernameFieldState('İpek').name).toBe('ipek');
		expect(usernameFieldState('admin').state).toBe('reserved');
		expect(usernameFieldState('kibo_fan').state).toBe('reserved');
		expect(usernameFieldState('leaderboard').state).toBe('reserved');
		expect(usernameFieldState('fuckyou').state).toBe('profane');
	});
});

describe('görünen ad', () => {
	it('boş serbest, uzun ve küfürlü değil', () => {
		expect(displayNameProblem('')).toBeNull();
		expect(displayNameProblem('Ada Lovelace')).toBeNull();
		expect(displayNameProblem('x'.repeat(33))).toBe('tooLong');
		expect(displayNameProblem('shit happens')).toBe('profane');
		expect(cleanDisplayName('  \u0007 Ada  ')).toBe('Ada');
		expect(cleanDisplayName('   ')).toBeNull();
	});
});

describe('avatar ve görünüm', () => {
	it('dosya ön denetimi', () => {
		expect(avatarFileProblem({ type: 'image/png', size: 1000 })).toBeNull();
		expect(avatarFileProblem({ type: 'application/pdf', size: 1000 })).toBe('type');
		expect(avatarFileProblem({ type: 'image/jpeg', size: 11 * 1024 * 1024 })).toBe('size');
	});

	it('baş harf ve ton', () => {
		expect(initialOf('ada')).toBe('A');
		expect(initialOf('ışık')).toBe('I');
		expect(initialOf('')).toBe('?');
		expect(initialOf(null)).toBe('?');
		expect(hueOf('ada')).toBe(hueOf('ada'));
		expect(hueOf('ada')).toBeGreaterThanOrEqual(0);
		expect(hueOf('ada')).toBeLessThan(360);
	});
});

describe('hesap işlemleri', () => {
	it('silme onayı kullanıcı adı (yoksa DELETE), harf duyarsız', () => {
		expect(deleteConfirmMatches(' Ada_99 ', 'ada_99')).toBe(true);
		expect(deleteConfirmMatches('ada', 'ada_99')).toBe(false);
		expect(deleteConfirmMatches('delete', null)).toBe(true);
		expect(deleteConfirmMatches('', null)).toBe(false);
	});

	it('dışa aktarma dosya adı', () => {
		const d = new Date(Date.UTC(2026, 10, 29));
		expect(exportFileName('ada', d)).toBe('kibo-ada-2026-11-29.json');
		expect(exportFileName(null, d)).toBe('kibo-2026-11-29.json');
		expect(exportFileName('../x', d)).toBe('kibo-2026-11-29.json');
	});
});

describe('rozetler ve etiketler', () => {
	it('rozet kimlikleri SQL tohumuyla ve sözlükle aynı', () => {
		const sql = readFileSync(
			join(__dirname, '..', '..', '..', 'supabase', 'migrations', '20261129000300_core.sql'),
			'utf8'
		);
		const seeded = [...sql.matchAll(/\('([a-z0-9_]+)', '[a-z]+', \d+\)/g)].map((m) => m[1]);
		expect([...seeded].sort()).toEqual([...BADGE_IDS].sort());
		for (const lang of ['en', 'tr']) {
			const t = getT(lang);
			for (const id of BADGE_IDS) expect(t.badges[id]).toBeTruthy();
		}
		expect(isBadgeId('wpm_100')).toBe(true);
		expect(isBadgeId('nope')).toBe(false);
	});

	it('categoryLabel', () => {
		const t = getT('en');
		expect(
			categoryLabel(
				{ mode: 'time', mode2: '60', language: 'tr', list: '1k', platform: 'desktop' },
				t
			)
		).toBe('time 60 · Türkçe 1k');
		expect(
			categoryLabel(
				{
					mode: 'words',
					mode2: '25',
					language: 'en',
					list: '200',
					punctuation: true,
					platform: 'mobile'
				},
				t
			)
		).toBe('words 25 · English · punctuation · mobile');
		expect(categoryLabel({ mode: 'quote', mode2: 'medium', language: 'en', list: 'q' }, t)).toBe(
			'quote · English'
		);
	});
});
