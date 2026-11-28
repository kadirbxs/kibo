// Kısa bildirimler (toast). Host: src/lib/components/ui/Toast.svelte (kök layout'ta bir kez).
// Kullanım: toast('Kaydedildi'); toast('Yeni sürüm hazır', { action: { label: 'yenile', run: reload }, timeout: 0 })

export interface ToastAction {
	label: string;
	run: () => void;
}

export interface ToastOptions {
	action?: ToastAction;
	/** ms; 0 = kullanıcı kapatana kadar kalır. Varsayılan: 5000, eylem varsa 9000. */
	timeout?: number;
}

export interface ToastItem {
	id: number;
	message: string;
	action?: ToastAction;
	timeout: number;
}

const MAX_VISIBLE = 3;

export const toasts = $state<{ items: ToastItem[] }>({ items: [] });

const timers = new Map<number, ReturnType<typeof setTimeout>>();
let nextId = 1;

function schedule(item: ToastItem): void {
	if (item.timeout > 0) {
		timers.set(
			item.id,
			setTimeout(() => dismissToast(item.id), item.timeout)
		);
	}
}

/** Bir bildirim gösterir; kimliğini döndürür (dismissToast ile kapatmak için). */
export function toast(message: string, opts: ToastOptions = {}): number {
	const item: ToastItem = {
		id: nextId++,
		message,
		action: opts.action,
		timeout: opts.timeout ?? (opts.action ? 9000 : 5000)
	};
	toasts.items.push(item);
	while (toasts.items.length > MAX_VISIBLE) dismissToast(toasts.items[0].id);
	schedule(item);
	return item.id;
}

export function dismissToast(id: number): void {
	clearTimeout(timers.get(id));
	timers.delete(id);
	const i = toasts.items.findIndex((t) => t.id === id);
	if (i >= 0) toasts.items.splice(i, 1);
}

/** Fare üstündeyken / odaktayken zamanlayıcıyı durdurur (host çağırır). */
export function pauseToast(id: number): void {
	clearTimeout(timers.get(id));
	timers.delete(id);
}

/** Duraklatılan bildirimin zamanlayıcısını yeniden başlatır (host çağırır). */
export function resumeToast(id: number): void {
	const item = toasts.items.find((t) => t.id === id);
	if (item && !timers.has(id)) schedule(item);
}
