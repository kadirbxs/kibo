// "Yeni sürüm hazır" akışı. Service worker'ı SvelteKit kaydeder; burada yalnızca kaydı izleriz.
// Yeni SW kurulup beklemeye geçince (ve sayfa zaten bir SW tarafından yönetiliyorsa)
// `pwa.updateReady` true olur. `applyUpdate()` bekleyen SW'ye SKIP_WAITING gönderir;
// kontrol el değiştirince sayfa bir kez yenilenir.

export const pwa = $state({ updateReady: false });

let waiting: ServiceWorker | null = null;
let started = false;
let reloading = false;

/** Sekme tekrar görünür olduğunda en fazla bu sıklıkta güncelleme denetle. */
const CHECK_INTERVAL = 60 * 60 * 1000;

function markWaiting(sw: ServiceWorker | null) {
	// İlk kurulumda (controller yok) "güncelleme" yoktur.
	if (!sw || !navigator.serviceWorker.controller) return;
	waiting = sw;
	pwa.updateReady = true;
}

function track(sw: ServiceWorker | null) {
	if (!sw) return;
	if (sw.state === 'installed') return markWaiting(sw);
	sw.addEventListener('statechange', () => {
		if (sw.state === 'installed') markWaiting(sw);
	});
}

function watch(reg: ServiceWorkerRegistration) {
	markWaiting(reg.waiting);
	track(reg.installing);
	reg.addEventListener('updatefound', () => track(reg.installing));

	let lastCheck = Date.now();
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState !== 'visible') return;
		if (Date.now() - lastCheck < CHECK_INTERVAL) return;
		lastCheck = Date.now();
		reg.update().catch(() => undefined);
	});
}

/** Tarayıcıda bir kez çağrılır (UpdateToast onMount'ta çağırır). Tekrar çağrılırsa bir şey yapmaz. */
export function initPwa(): void {
	if (started || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
	started = true;
	const sw = navigator.serviceWorker;
	sw.addEventListener('controllerchange', () => {
		if (!reloading) return;
		reloading = false;
		location.reload();
	});
	sw.ready.then(watch).catch(() => undefined);
}

/** Bekleyen sürümü etkinleştirip sayfayı yeniler. */
export function applyUpdate(): void {
	pwa.updateReady = false;
	if (!waiting) {
		location.reload();
		return;
	}
	reloading = true;
	waiting.postMessage({ type: 'SKIP_WAITING' });
}

/** Bildirimi bu oturum için gizler (güncelleme bir sonraki açılışta kendiliğinden devreye girer). */
export function dismissUpdate(): void {
	pwa.updateReady = false;
}
