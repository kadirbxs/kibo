import { describe, expect, it } from 'vitest';
import { saveResult } from '#lib/stores/history.ts';
import type { TestResult } from '#lib/engine/types.ts';

describe('saveResult', () => {
	it('IndexedDB yokken false döner (sonuç ekranı "kaydedildi" demesin)', async () => {
		expect(typeof indexedDB).toBe('undefined');
		expect(await saveResult({ timestamp: 1 } as TestResult)).toBe(false);
	});
});
