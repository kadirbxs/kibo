import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/paths', () => ({
	asset: (p: string) => '/kibo/' + p.replace(/^\//, '')
}));

import { clearDataCache, loadQuotes, loadWords } from '../../../src/lib/data/loader';

const staticDir = join(__dirname, '..', '..', '..', 'static');

function fakeFetch(status = 200) {
	return vi.fn(async (url: string) => {
		const rel = url.replace(/^\/kibo\//, '');
		if (status !== 200) return new Response('nope', { status });
		return new Response(readFileSync(join(staticDir, rel), 'utf8'), { status: 200 });
	});
}

describe('loader', () => {
	beforeEach(() => clearDataCache());
	afterEach(() => vi.unstubAllGlobals());

	it('kelime listesini base yoluyla yükler ve önbelleğe alır', async () => {
		const f = fakeFetch();
		vi.stubGlobal('fetch', f);
		const a = await loadWords('tr', '200');
		const b = await loadWords('tr', '200');
		expect(a.words).toHaveLength(200);
		expect(a).toBe(b);
		expect(f).toHaveBeenCalledTimes(1);
		expect(f).toHaveBeenCalledWith('/kibo/words/tr_200.json');
	});

	it('alıntıları yükler', async () => {
		const f = fakeFetch();
		vi.stubGlobal('fetch', f);
		const q = await loadQuotes('en');
		expect(q.language).toBe('en');
		expect(f).toHaveBeenCalledWith('/kibo/quotes/en.json');
	});

	it('HTTP hatasında anlamlı Error verir ve önbelleğe almaz', async () => {
		const bad = fakeFetch(404);
		vi.stubGlobal('fetch', bad);
		await expect(loadWords('en', '1k')).rejects.toThrow(/HTTP 404/);
		const good = fakeFetch();
		vi.stubGlobal('fetch', good);
		await expect(loadWords('en', '1k')).resolves.toMatchObject({ name: '1k' });
	});

	it('geçersiz argümanı reddeder', async () => {
		// kayıtsız dil / dilde olmayan boyut / alıntısı olmayan dil
		await expect(loadWords('xx', '200')).rejects.toThrow(/Geçersiz/);
		await expect(loadWords('tr', '3k' as never)).rejects.toThrow(/Geçersiz/);
		await expect(loadQuotes('xx')).rejects.toThrow(/Geçersiz/);
	});
});
