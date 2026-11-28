// Basit, tipli olay yolu: bileşenler arası komutlar (komut paleti → test vb.).
// result-saved: geçerli bir sonuç geçmişe kaydedildi (günlük hedef göstergesi yenilenir).
export type EventName = 'restart' | 'repeat' | 'focus-input' | 'result-saved';

type Handler = () => void;

const handlers = new Map<EventName, Set<Handler>>();

/** Dinleyici ekler; dönen fonksiyon dinleyiciyi kaldırır. */
export function on(name: EventName, fn: Handler): () => void {
	let set = handlers.get(name);
	if (!set) {
		set = new Set();
		handlers.set(name, set);
	}
	set.add(fn);
	return () => {
		set.delete(fn);
	};
}

/** Olayı tüm dinleyicilere iletir. Bir dinleyicinin hatası diğerlerini durdurmaz. */
export function emit(name: EventName): void {
	const set = handlers.get(name);
	if (!set) return;
	for (const fn of [...set]) {
		try {
			fn();
		} catch (err) {
			console.error(`[events] ${name}`, err);
		}
	}
}
