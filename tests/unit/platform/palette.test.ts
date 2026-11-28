import { describe, expect, it } from 'vitest';
import {
	filterCommands,
	flattenCommands,
	fold,
	fuzzyScore,
	type Command
} from '#lib/components/layout/palette.ts';

describe('komut paleti araması', () => {
	it('fold Türkçe harfleri katlar', () => {
		expect(fold('İŞLEM Iğdır çiçek')).toBe('islem igdir cicek');
	});

	it('alt-dizi eşleşmesi ve ret', () => {
		expect(fuzzyScore('ynd', 'yeniden başlat')).toBeGreaterThan(0);
		expect(fuzzyScore('zzz', 'yeniden başlat')).toBe(-1);
		expect(fuzzyScore('', 'x')).toBe(0);
		expect(fuzzyScore('gun bat', 'gün batımı')).toBeGreaterThan(0);
	});

	it('düz eşleşme dağınık eşleşmeden önce gelir', () => {
		const cmds: Command[] = [
			{ id: 'a', label: 'tema seç' },
			{ id: 'b', label: 'testi yeniden başlat' }
		];
		expect(filterCommands(cmds, 'tema').map((c) => c.id)).toEqual(['a']);
		expect(filterCommands(cmds, 'te')[0].id).toBe('a');
		expect(filterCommands(cmds, '')).toBe(cmds);
	});

	it('alt listeler düzleştirilir', () => {
		const cmds: Command[] = [
			{
				id: 'theme',
				label: 'tema seç…',
				children: () => [{ id: 'gece', label: 'gece' }]
			}
		];
		const flat = flattenCommands(cmds);
		expect(flat.map((c) => c.label)).toEqual(['tema seç…', 'tema seç › gece']);
		expect(filterCommands(flat, 'gece')[0].id).toBe('theme/gece');
	});
});
