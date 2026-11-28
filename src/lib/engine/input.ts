// Klavye girdisi: görünmez <input> üzerinden masaüstü ve mobil (Android 229) desteği.
// Mantık saf fonksiyonlarda (diffInput, opsFromBeforeInput); DOM katmanı incedir.

export interface InputHandlers {
	char(c: string, t: number): void;
	space(t: number): void;
	backspace(t: number): void;
	deleteWord(t: number): void;
	/** İsteğe bağlı: harf üreten her keydown için (code, key) örneği — düzen algılama için. */
	onKeySample?(code: string, key: string): void;
}

export type InputOp =
	{ type: 'char'; c: string } | { type: 'space' } | { type: 'backspace' } | { type: 'deleteWord' };

/** Input değerinde her zaman duran gözcü karakter: silinirse geri silme algılanır. */
export const SENTINEL = ' ';

/** Metni (eklenen karakterleri) işlemlere çevirir. ' ' → space; satır sonu/sekme yok sayılır. */
export function textToOps(text: string): InputOp[] {
	const ops: InputOp[] = [];
	for (const c of Array.from(text.normalize('NFC'))) {
		if (c === ' ') ops.push({ type: 'space' });
		else if (c === '\n' || c === '\r' || c === '\t' || c === SENTINEL) continue;
		else ops.push({ type: 'char', c });
	}
	return ops;
}

/**
 * Önceki ve yeni input değeri arasındaki farkı işlemlere çevirir:
 * ortak önekten sonra eskide kalan her kod noktası bir geri silme, yenide eklenen her kod noktası
 * bir karakter/boşluk. (Otomatik düzeltme gibi değiştirmeler sil + yaz olarak görünür.)
 */
export function diffInput(prev: string, next: string): InputOp[] {
	const a = Array.from(prev.normalize('NFC'));
	const b = Array.from(next.normalize('NFC'));
	let p = 0;
	while (p < a.length && p < b.length && a[p] === b[p]) p++;
	const ops: InputOp[] = [];
	for (let i = p; i < a.length; i++) ops.push({ type: 'backspace' });
	ops.push(...textToOps(b.slice(p).join('')));
	return ops;
}

/**
 * beforeinput olayının işlemleri. null: bu olay burada ele alınmaz (composition, otomatik
 * düzeltme vb. — input olayındaki fark yolu işler). Boş dizi: olay yutulur (yapıştırma vb.).
 */
export function opsFromBeforeInput(inputType: string, data: string | null): InputOp[] | null {
	switch (inputType) {
		case 'insertText':
			return data == null ? null : textToOps(data);
		case 'deleteContentBackward':
			return [{ type: 'backspace' }];
		case 'deleteWordBackward':
		case 'deleteSoftLineBackward':
		case 'deleteHardLineBackward':
			return [{ type: 'deleteWord' }];
		case 'insertCompositionText':
		case 'insertReplacementText':
			return null;
		default:
			// insertLineBreak, insertParagraph, insertFromPaste, insertFromDrop, deleteContentForward…
			return [];
	}
}

export function dispatchOps(ops: InputOp[], h: InputHandlers, t: number): void {
	for (const op of ops) {
		if (op.type === 'char') h.char(op.c, t);
		else if (op.type === 'space') h.space(t);
		else if (op.type === 'backspace') h.backspace(t);
		else h.deleteWord(t);
	}
}

const LETTER = /^\p{L}$/u;
/** Composition verisi gerçek bir kelime parçası mı (ölü tuş değil). */
const COMPOSING_WORD = /^[\p{L}\p{N}]+$/u;

/** Düzen algılamaya uygun keydown mı: tek harf, Ctrl/Alt/Meta yok, composition yok. */
export function isLetterSample(e: {
	key: string;
	code: string;
	ctrlKey: boolean;
	altKey: boolean;
	metaKey: boolean;
	isComposing?: boolean;
}): boolean {
	return !!e.code && !e.ctrlKey && !e.altKey && !e.metaKey && !e.isComposing && LETTER.test(e.key);
}

/**
 * Görünmez input'a dinleyiciler bağlar; ayırma fonksiyonu döner.
 * Tab/Esc/Enter burada ele alınmaz (UI'nin işi).
 */
export function attachInput(el: HTMLInputElement, h: InputHandlers): () => void {
	let composing = false;
	let last = SENTINEL;

	const reset = () => {
		el.value = SENTINEL;
		last = SENTINEL;
		try {
			el.setSelectionRange(SENTINEL.length, SENTINEL.length);
		} catch {
			/* odakta değilse bazı tarayıcılar hata verebilir */
		}
	};

	const flush = (t: number) => {
		const value = el.value;
		if (value !== last) dispatchOps(diffInput(last, value), h, t);
		reset();
	};

	const onKeyDown = (e: KeyboardEvent) => {
		if (h.onKeySample && isLetterSample(e)) h.onKeySample(e.code, e.key);
		if (e.key === 'Backspace' && (e.ctrlKey || e.altKey) && !e.isComposing && !composing) {
			e.preventDefault();
			h.deleteWord(e.timeStamp);
		}
	};

	const onBeforeInput = (e: InputEvent) => {
		if (composing || e.isComposing) return;
		const ops = opsFromBeforeInput(e.inputType, e.data);
		if (ops === null || !e.cancelable) return; // input olayındaki fark yolu işler
		e.preventDefault();
		dispatchOps(ops, h, e.timeStamp);
	};

	const onInput = (e: Event) => {
		const ie = e as InputEvent;
		if (composing || ie.isComposing) {
			// Android Gboard tüm kelimeyi composition içinde tutar: harfler bitişi beklemeden
			// işlenir. Masaüstü ölü tuşları ('^', '¨' gibi harf olmayan veri) bitişe kadar bekler.
			if (ie.data && COMPOSING_WORD.test(ie.data)) {
				const value = el.value;
				if (value !== last) {
					dispatchOps(diffInput(last, value), h, e.timeStamp);
					last = value;
				}
			}
			return;
		}
		flush(e.timeStamp);
	};

	const onCompositionStart = () => {
		composing = true;
	};

	const onCompositionEnd = (e: CompositionEvent) => {
		composing = false;
		flush(e.timeStamp);
	};

	const onFocus = () => reset();

	reset();
	el.addEventListener('keydown', onKeyDown);
	el.addEventListener('beforeinput', onBeforeInput);
	el.addEventListener('input', onInput);
	el.addEventListener('compositionstart', onCompositionStart);
	el.addEventListener('compositionend', onCompositionEnd);
	el.addEventListener('focus', onFocus);
	return () => {
		el.removeEventListener('keydown', onKeyDown);
		el.removeEventListener('beforeinput', onBeforeInput);
		el.removeEventListener('input', onInput);
		el.removeEventListener('compositionstart', onCompositionStart);
		el.removeEventListener('compositionend', onCompositionEnd);
		el.removeEventListener('focus', onFocus);
	};
}
