// Kibo service worker — çevrimdışı çalışma ve "yeni sürüm hazır" akışı.
// SvelteKit bu dosyayı otomatik derler ve kaydeder (<base>/service-worker.js, kapsam <base>/).
//
// Stratejiler:
// - Kurulumda: değişmez build dosyaları (yazı tipleri hariç), anahtar statik dosyalar
//   (manifest, ikonlar, alıntı JSON'ları, yalnızca varsayılan en/tr 200 kelime listeleri) ve
//   prerender edilmiş sayfalar önbelleğe alınır. Diğer kelime listeleri (~38 dil × 4 boyut ≈ 10 MB)
//   ÖNCEDEN ALINMAZ: ilk kullanımda çalışma zamanı önbelleğine (DATA_CACHE) girer.
// - Sayfa gezinmeleri: önce ağ; ağ yoksa önbellekteki prerender sayfası, o da yoksa kök sayfa.
// - /words/ ve /quotes/ JSON: stale-while-revalidate, DATA_CACHE'te. Bu önbellek sürümden bağımsızdır
//   (SW güncellemesinde silinmez) → kullanıcının daha önce kullandığı diller çevrimdışı da çalışır.
// - /_app/immutable/: önce önbellek (dosya adları hash'li).
// - Başka kökenler (gelecekteki Supabase vb.) ve GET olmayan istekler: hiç dokunulmaz.
// - Yeni sürüm kendiliğinden devreye girmez; sayfa { type: 'SKIP_WAITING' } mesajı gönderir.
import { self } from '$app/service-worker';
import { assets, immutable, prerendered } from '$app/manifest';
import { version } from '$app/env';

const PREFIX = 'kibo-';
const CACHE = `${PREFIX}${version || 'dev'}`;
/** Kelime/alıntı verisi için kalıcı çalışma zamanı önbelleği (sürümler arası korunur). */
const DATA_CACHE = `${PREFIX}data-v1`;

/** Kapsam URL'si = köken + base + '/' (ör. https://kadirbxs.github.io/kibo/). */
const scope = new URL(self.registration.scope);

/** Base'e göre göreli yolu (başında '/' olsun ya da olmasın) mutlak URL'ye çevirir. */
function toUrl(path: string): string {
	return new URL(path.replace(/^\/+/, ''), scope).href;
}

const FONT_RE = /\.(woff2?|ttf|otf)$/i;
const KEY_STATIC_RE =
	/^\/?(manifest\.webmanifest|icons\/.+|words\/(en|tr)_200\.json|quotes\/.+\.json)$/;
const DATA_RE = /\/(words|quotes)\/[^/]+\.json$/;

function precacheList(): string[] {
	const urls = new Set<string>();
	for (const { path } of immutable) {
		// Yazı tipleri (5 aile × birçok alt küme) çok yer kaplar; kullanılınca önbelleğe girer.
		if (!FONT_RE.test(path)) urls.add(toUrl(path));
	}
	for (const { path } of assets) {
		if (KEY_STATIC_RE.test(path)) urls.add(toUrl(path));
	}
	for (const { path } of prerendered) urls.add(toUrl(path));
	urls.add(scope.href);
	return [...urls];
}

self.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(CACHE);
			const list = precacheList();
			// Tek bir eksik dosya tüm kurulumu bozmasın: tek tek ekle.
			await Promise.all(list.map((url) => cache.add(url).catch(() => undefined)));
			// SPA yedeği (adapter-static fallback) — bilinmeyen rotalar çevrimdışıyken.
			await cache.add(toUrl('404.html')).catch(() => undefined);
		})()
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			// Aynı kökende (github.io) başka uygulamaların önbelleklerine dokunma: yalnızca kibo-*.
			for (const key of await caches.keys()) {
				if (key.startsWith(PREFIX) && key !== CACHE && key !== DATA_CACHE) {
					await caches.delete(key);
				}
			}
			await self.clients.claim();
		})()
	);
});

self.addEventListener('message', (event) => {
	if (event.data && (event.data as { type?: string }).type === 'SKIP_WAITING') {
		void self.skipWaiting();
	}
});

function cacheable(res: Response): boolean {
	return res.ok && res.type === 'basic';
}

async function networkFirstPage(request: Request): Promise<Response> {
	const cache = await caches.open(CACHE);
	try {
		const res = await fetch(request);
		if (cacheable(res)) void cache.put(request, res.clone());
		return res;
	} catch {
		const url = new URL(request.url);
		url.search = '';
		url.hash = '';
		const candidates = [url.href];
		if (!url.pathname.endsWith('/')) candidates.push(url.href + '/');
		for (const c of candidates) {
			const hit = await cache.match(c);
			if (hit) return hit;
		}
		return (
			(await cache.match(toUrl('404.html'))) ?? (await cache.match(scope.href)) ?? Response.error()
		);
	}
}

async function staleWhileRevalidate(event: FetchEvent): Promise<Response> {
	const cache = await caches.open(DATA_CACHE);
	// Önce kalıcı veri önbelleği, yoksa kurulumda önceden alınan (sürüm önbelleği) kopya.
	const cached =
		(await cache.match(event.request, { ignoreSearch: true })) ??
		(await (await caches.open(CACHE)).match(event.request, { ignoreSearch: true }));
	const network = fetch(event.request)
		.then((res) => {
			if (cacheable(res)) void cache.put(event.request, res.clone());
			return res;
		})
		.catch(() => undefined);
	if (cached) {
		event.waitUntil(network);
		return cached;
	}
	return (await network) ?? Response.error();
}

async function cacheFirst(request: Request): Promise<Response> {
	const cache = await caches.open(CACHE);
	const cached = await cache.match(request);
	if (cached) return cached;
	const res = await fetch(request);
	if (cacheable(res)) void cache.put(request, res.clone());
	return res;
}

async function networkFirst(request: Request): Promise<Response> {
	const cache = await caches.open(CACHE);
	try {
		return await fetch(request);
	} catch {
		return (await cache.match(request, { ignoreSearch: true })) ?? Response.error();
	}
}

self.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET') return;

	const url = new URL(request.url);
	// Başka kökenler (Supabase, CDN, analitik…) asla önbelleğe alınmaz.
	if (url.origin !== scope.origin) return;
	// Kapsam dışı (aynı github.io kökenindeki başka projeler) — dokunma.
	if (!url.href.startsWith(scope.href)) return;
	// Aralık istekleri (medya) önbellekle uyumsuz.
	if (request.headers.has('range')) return;

	const rel = url.pathname.slice(scope.pathname.length);
	// SvelteKit sürüm denetimi ve çalışma zamanı env dosyası her zaman ağdan gelmeli.
	if (rel === '_app/version.json' || rel === '_app/env.js') return;

	if (request.mode === 'navigate') {
		event.respondWith(networkFirstPage(request));
	} else if (DATA_RE.test(url.pathname)) {
		event.respondWith(staleWhileRevalidate(event));
	} else if (rel.startsWith('_app/immutable/')) {
		event.respondWith(cacheFirst(request));
	} else {
		// Diğer statik dosyalar ve __data.json: önce ağ, çevrimdışıysa önbellek.
		event.respondWith(networkFirst(request));
	}
});
