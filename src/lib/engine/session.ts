// Yazma oturumu: durum makinesi + istatistik. Saf TS, DOM/Svelte bağımsız.
import type {
	CharCounts,
	CharState,
	KeyLogEntry,
	LiveStats,
	SecondSample,
	TestConfig,
	TestResult,
	WordState
} from './types';
import { charsEqual, composeWith, isDecompositionPrefix, nfc } from './text';
import { consistency, round2, wpmFrom } from './stats';
import { GENERATOR_VERSION } from './generator';

export interface SessionOptions {
	/** Süre modunda kelimeler azaldığında n yeni kelime üretir. */
	moreWords?: (n: number) => string[];
	wordlistVersion?: number;
	quote?: { id: number; source: string };
}

/** Hedeften uzun yazımda kabul edilen en fazla fazladan karakter. */
export const EXTRA_LIMIT = 10;
/** Süre modunda kalan kelime sayısı bu eşiğe inince liste uzatılır. */
export const MORE_WORDS_THRESHOLD = 30;
export const MORE_WORDS_BATCH = 50;

function makeWord(target: string, len: number): WordState {
	return {
		target,
		typed: '',
		chars: new Array<CharState>(len).fill('pending'),
		committed: false,
		correct: false
	};
}

export class TypingSession {
	readonly config: TestConfig;
	words: WordState[] = [];
	index = 0;
	started = false;
	finished = false;
	failed = false;
	/** Her durum değişikliğinde artar (UI reaktivitesi için). */
	version = 0;
	/** Tuş günlüğü; t testin başından itibaren tam sayı ms. */
	readonly keylog: KeyLogEntry[] = [];

	private readonly opts: SessionOptions;
	private readonly zen: boolean;
	private readonly limitMs: number;
	private startT = 0;
	private endT = 0;
	private lastT = 0;
	/** Her kelimenin hedefi, kod noktası dizisi olarak. */
	private targets: string[][] = [];
	/** Her kelime için WPM'e yazılan karakter sayısı (commit edilince). */
	private credited: number[] = [];
	/** Aktif kelimenin yazılanı (kod noktaları). */
	private typedCps: string[] = [];
	/** Aktif kelimedeki 'incorrect' + 'extra' sayısı (+ yarım kalmış birleşik karakter). */
	private activeWrong = 0;
	/**
	 * Yarım birleşik karakterin konumu (-1 yok). Hedef NFC'de tek kod noktası olan bir karakterin
	 * (ör. Bengalce ো = ে + া, Tamilce ொ = ெ + ா, Devanagari ऩ = न + ़) ilk parçası yazıldığında
	 * vuruş doğru sayılır ve harf doğru görünür, ama kelime tamamlanana dek doğru sayılmaz.
	 * Bir sonraki birleşik işaret parçayı tamamlar (amend); başka bir vuruş gelirse yanlışa döner.
	 */
	private partial = -1;
	/** Yarım vuruşun tuş günlüğündeki kaydı (tamamlanmazsa geriye dönük yanlışa çevrilir). */
	private partialKey: KeyLogEntry | null = null;
	private committedCorrectChars = 0;
	private totalKeys = 0;
	private correctKeys = 0;
	private rawBuckets: number[] = [];
	private errBuckets: number[] = [];
	private wpmSnaps: number[] = [];
	private history: SecondSample[] = [];

	constructor(cfg: TestConfig, words: string[], opts: SessionOptions = {}) {
		this.config = cfg;
		this.opts = opts;
		this.zen = cfg.mode === 'zen';
		this.limitMs = cfg.mode === 'time' ? cfg.time * 1000 : Infinity;
		if (this.zen) {
			this.pushWord('');
		} else {
			for (const w of words) this.pushWord(nfc(w));
			this.maybeExtend();
			if (this.words.length === 0) this.finished = true;
		}
	}

	// ---------------------------------------------------------------- girdi

	/** Bir karakter yazar. Kabul edildiyse true. ' ' boşluk olarak işlenir. */
	type(char: string, t: number): boolean {
		if (this.finished) return false;
		const cps = Array.from(nfc(char));
		if (cps.length === 0) return false;
		if (cps.length > 1) {
			let all = true;
			for (const cp of cps) all = this.type(cp, t) && all;
			return all;
		}
		const c = cps[0];
		if (c === ' ') return this.space(t);
		if (c === '\n' || c === '\r' || c === '\t') return false;
		if (!this.started) {
			this.started = true;
			this.startT = t;
			this.lastT = t;
		} else if (!this.prepare(t)) return false;

		const w = this.words[this.index];
		const target = this.targets[this.index];
		let pos = this.typedCps.length;

		if (this.zen) {
			this.recordKey(t, { t: 0, k: 'char', c, ok: true });
			this.typedCps.push(c);
			target.push(c);
			w.typed += c;
			w.target = w.typed;
			w.chars.push('correct');
			this.version++;
			return true;
		}

		// Birleşik işaret, önceki kod noktasıyla NFC'de tek karaktere birleşiyorsa (ে + া → ো)
		// önceki karakteri günceller: kod noktası karşılaştırması küme ortasında yanlış hata vermez.
		if (pos > 0) {
			const composed = composeWith(this.typedCps[pos - 1], c);
			if (composed !== null) return this.amend(pos - 1, composed, c, t);
		}

		if (pos >= target.length + EXTRA_LIMIT) return false;
		// Yarım birleşik karakter tamamlanmadı: hata kontrollerinden ÖNCE yanlışa çevrilir.
		// letter: yanlış harf kelimede kalamaz → geri alınır, bu vuruş o konuma göre değerlendirilir.
		const settled = this.settlePartial();
		if (settled && this.config.stopOnError === 'letter') {
			this.removeLast();
			pos = this.typedCps.length;
		}
		const exact = pos < target.length && charsEqual(c, target[pos], this.config.asciiTolerant);
		const prefix = !exact && pos < target.length && isDecompositionPrefix(c, target[pos]);
		const ok = exact || prefix;
		const entry: KeyLogEntry = { t: 0, k: 'char', c, ok };
		if (!ok && pos < target.length) entry.e = target[pos];
		this.recordKey(t, entry);

		if (!ok && this.config.stopOnError === 'letter') {
			if (this.config.difficulty === 'master') this.fail(t);
			this.version++;
			return false;
		}

		if (settled && this.config.difficulty === 'master') {
			this.fail(t);
			this.version++;
			return false;
		}

		this.typedCps.push(c);
		w.typed += c;
		if (pos < target.length) w.chars[pos] = ok ? 'correct' : 'incorrect';
		else w.chars.push('extra');
		if (!ok) this.activeWrong++;
		if (prefix) {
			this.partial = pos;
			this.partialKey = entry;
			this.activeWrong++;
		}

		if (!ok && this.config.difficulty === 'master') {
			this.fail(t);
			this.version++;
			return true;
		}

		// Son kelimenin son harfi doğru yazıldıysa test biter (boşluk gerekmez).
		if (
			exact &&
			this.index === this.words.length - 1 &&
			this.typedCps.length === target.length &&
			(this.config.stopOnError === 'off' || this.activeWrong === 0)
		) {
			this.commitActive(this.activeWrong === 0, false);
			this.finishAt(t);
		}
		this.version++;
		return true;
	}

	/** Boşluk: aktif kelimeyi commit eder. Kabul edildiyse true. */
	space(t: number): boolean {
		if (this.finished || !this.started) return false;
		if (!this.prepare(t)) return false;
		// Boş kelimede boşluk yok sayılır ve günlüğe yazılmaz.
		if (this.typedCps.length === 0) return false;

		if (this.zen) {
			this.recordKey(t, { t: 0, k: 'space', ok: true });
			this.commitActive(true, true);
			if (this.index === this.words.length - 1) this.pushWord('');
			this.index++;
			this.loadActive();
			this.version++;
			return true;
		}

		if (this.settlePartial() && this.config.stopOnError === 'letter') this.removeLast();
		const correct = this.activeCorrect();
		if (!correct && this.config.stopOnError !== 'off') {
			// letter: eksik kelimede boşluk yanlış harf sayılır; word: yanlış kelime commit edilemez.
			this.recordKey(t, { t: 0, k: 'space', ok: false });
			if (this.config.difficulty === 'master') this.fail(t);
			this.version++;
			return false;
		}
		this.recordKey(t, { t: 0, k: 'space', ok: correct });
		const last = this.index === this.words.length - 1;
		this.commitActive(correct, !last);
		if (this.failed || last) {
			this.finishAt(t);
		} else {
			this.index++;
			this.loadActive();
			this.maybeExtend();
		}
		this.version++;
		return true;
	}

	/** Bir karakter siler; boş kelimede (kurallar izin verirse) önceki kelimeye döner. */
	backspace(t: number): boolean {
		if (this.finished || !this.started) return false;
		if (this.config.confidence === 'max') return false;
		if (!this.prepare(t)) return false;
		if (this.typedCps.length > 0) {
			this.removeLast();
		} else if (this.canGoBack()) {
			this.goBack();
		} else return false;
		this.recordKey(t, { t: 0, k: 'backspace' }, false);
		this.version++;
		return true;
	}

	/** Kelimeyi siler (Ctrl/Alt+Backspace); boş kelimede önceki kelimeye dönüp onu siler. */
	deleteWord(t: number): boolean {
		if (this.finished || !this.started) return false;
		if (this.config.confidence === 'max') return false;
		if (!this.prepare(t)) return false;
		if (this.typedCps.length === 0) {
			if (!this.canGoBack()) return false;
			this.goBack();
		}
		this.clearActive();
		this.recordKey(t, { t: 0, k: 'wordDelete' }, false);
		this.version++;
		return true;
	}

	/** Süre modunda süre dolduysa testi bitirir ve true döner. Saniyelik örnekleri de ilerletir. */
	tick(t: number): boolean {
		if (!this.started || this.finished) return false;
		if (t - this.startT >= this.limitMs) {
			this.finishAt(this.startT + this.limitMs);
			this.version++;
			return true;
		}
		this.advance(t);
		return false;
	}

	/** Testi bitirir (zen'de Shift+Enter, ya da UI'nin isteğiyle). */
	finish(t: number): void {
		if (this.finished) return;
		if (!this.started) {
			this.finished = true;
			this.version++;
			return;
		}
		const end = Math.max(this.startT, Math.min(t, this.startT + this.limitMs));
		if (this.zen && this.typedCps.length > 0) this.commitActive(true, false);
		this.finishAt(end);
		this.version++;
	}

	// ------------------------------------------------------------- istatistik

	/** Testin başından itibaren geçen ms. */
	elapsed(t: number): number {
		if (!this.started) return 0;
		if (this.finished) return this.endT - this.startT;
		return Math.max(0, Math.min(t - this.startT, this.limitMs));
	}

	/** Canlı istatistikler; elapsed ms cinsinden. */
	live(t: number): LiveStats {
		const e = this.elapsed(t);
		return {
			wpm: round2(wpmFrom(this.correctChars(), e)),
			raw: round2(wpmFrom(this.totalKeys, e)),
			accuracy: round2(this.accuracy()),
			elapsed: e
		};
	}

	/** Sonuç. timestamp 0 döner; UI doldurur. */
	result(): TestResult {
		const d = this.finished ? this.endT - this.startT : this.started ? this.lastT - this.startT : 0;
		const counts: CharCounts = { correct: 0, incorrect: 0, extra: 0, missed: 0 };
		let wordsTyped = 0;
		let correctWords = 0;
		const n = Math.min(this.index + 1, this.words.length);
		for (let i = 0; i < n; i++) {
			const w = this.words[i];
			if (w.committed || w.typed.length > 0) wordsTyped++;
			if (w.committed ? w.correct : i === this.index && this.activeCorrect()) correctWords++;
			for (const s of w.chars) {
				if (s === 'correct') counts.correct++;
				else if (s === 'incorrect') counts.incorrect++;
				else if (s === 'extra') counts.extra++;
				else if (s === 'missed') counts.missed++;
			}
		}
		const history = this.history.map((s) => ({ ...s }));
		return {
			config: { ...this.config },
			wpm: round2(wpmFrom(this.correctChars(), d)),
			raw: round2(wpmFrom(this.totalKeys, d)),
			accuracy: round2(this.accuracy()),
			consistency: round2(consistency(history.map((s) => s.raw))),
			duration: round2(d / 1000),
			charCounts: counts,
			history,
			keylog: this.keylog.slice(),
			targets: this.words
				.slice(0, Math.min(this.words.length, this.index + 1))
				.map((w) => w.target),
			wordsTyped,
			correctWords,
			failed: this.failed,
			quote: this.opts.quote ? { ...this.opts.quote } : undefined,
			wordlistVersion: this.opts.wordlistVersion ?? 0,
			generatorVersion: GENERATOR_VERSION,
			timestamp: 0
		};
	}

	// ----------------------------------------------------------------- iç

	private pushWord(target: string): void {
		const cps = Array.from(target);
		this.words.push(makeWord(target, cps.length));
		this.targets.push(cps);
		this.credited.push(0);
	}

	private maybeExtend(): void {
		const more = this.opts.moreWords;
		if (this.config.mode !== 'time' || !more) return;
		if (this.words.length - this.index > MORE_WORDS_THRESHOLD) return;
		for (const w of more(MORE_WORDS_BATCH)) this.pushWord(nfc(w));
	}

	/** Olay öncesi: süre dolduysa bitirir (false), değilse saniye örneklerini ilerletir. */
	private prepare(t: number): boolean {
		if (t - this.startT >= this.limitMs) {
			this.finishAt(this.startT + this.limitMs);
			this.version++;
			return false;
		}
		this.advance(t);
		if (t > this.lastT) this.lastT = t;
		return true;
	}

	private advance(t: number): void {
		const until = Math.min(t, this.startT + this.limitMs);
		while (this.startT + (this.wpmSnaps.length + 1) * 1000 <= until) {
			this.wpmSnaps.push(this.correctChars());
		}
	}

	private recordKey(t: number, entry: KeyLogEntry, counts = true): void {
		entry.t = Math.max(0, Math.round(t - this.startT));
		this.keylog.push(entry);
		if (!counts) return;
		this.totalKeys++;
		const sec = Math.max(0, Math.floor((t - this.startT) / 1000));
		this.rawBuckets[sec] = (this.rawBuckets[sec] ?? 0) + 1;
		if (entry.ok) this.correctKeys++;
		else this.errBuckets[sec] = (this.errBuckets[sec] ?? 0) + 1;
	}

	private accuracy(): number {
		return this.totalKeys === 0 ? 100 : (this.correctKeys / this.totalKeys) * 100;
	}

	private activeCorrect(): boolean {
		const len = this.typedCps.length;
		if (len === 0) return false;
		if (this.zen) return true;
		return len === this.targets[this.index].length && this.activeWrong === 0;
	}

	private correctChars(): number {
		const w = this.words[this.index];
		const active = w && !w.committed && this.activeCorrect() ? this.typedCps.length : 0;
		return this.committedCorrectChars + active;
	}

	private commitActive(correct: boolean, withSpace: boolean): void {
		this.settlePartial();
		const w = this.words[this.index];
		w.committed = true;
		w.correct = correct;
		const chars = w.chars;
		for (let i = 0; i < chars.length; i++) if (chars[i] === 'pending') chars[i] = 'missed';
		const credit = correct ? this.typedCps.length + (withSpace ? 1 : 0) : 0;
		this.credited[this.index] = credit;
		this.committedCorrectChars += credit;
		if (!correct && this.config.difficulty !== 'normal') this.failed = true;
	}

	private loadActive(): void {
		this.partial = -1;
		this.partialKey = null;
		const w = this.words[this.index];
		this.typedCps = Array.from(w.typed);
		let wrong = 0;
		for (const s of w.chars) if (s === 'incorrect' || s === 'extra') wrong++;
		this.activeWrong = wrong;
	}

	private canGoBack(): boolean {
		if (this.index === 0 || this.config.confidence !== 'off') return false;
		const prev = this.words[this.index - 1];
		return prev.committed && (this.zen || !prev.correct);
	}

	private goBack(): void {
		this.index--;
		const w = this.words[this.index];
		w.committed = false;
		w.correct = false;
		const chars = w.chars;
		for (let i = 0; i < chars.length; i++) if (chars[i] === 'missed') chars[i] = 'pending';
		this.committedCorrectChars -= this.credited[this.index];
		this.credited[this.index] = 0;
		this.loadActive();
	}

	/** Yarım kalan birleşik karakteri yanlışa çevirir (tamamlanmadan başka vuruş geldi). */
	private settlePartial(): boolean {
		if (this.partial < 0) return false;
		const w = this.words[this.index];
		if (w.chars[this.partial] === 'correct') w.chars[this.partial] = 'incorrect';
		// Doğru sayılmış ilk vuruş aslında hataymış: doğruluk ve saniyelik hata dürüst kalsın.
		const e = this.partialKey;
		if (e?.ok) {
			e.ok = false;
			e.e = this.targets[this.index][this.partial];
			this.correctKeys--;
			const sec = Math.floor(e.t / 1000);
			this.errBuckets[sec] = (this.errBuckets[sec] ?? 0) + 1;
		}
		this.partial = -1;
		this.partialKey = null;
		return true;
	}

	/**
	 * Birleşik işaret önceki karakterle birleşti: konum `at`taki yazılanı `composed` ile değiştirir
	 * ve yeniden değerlendirir. İşaret vuruşu günlüğe ayrı kayıt olarak girer (replay aynı yolu izler).
	 */
	private amend(at: number, composed: string, mark: string, t: number): boolean {
		const w = this.words[this.index];
		const target = this.targets[this.index];
		const prev = this.typedCps[at];
		const wasPartial = this.partial === at;
		const ok = at < target.length && charsEqual(composed, target[at], this.config.asciiTolerant);
		const entry: KeyLogEntry = { t: 0, k: 'char', c: mark, ok };
		if (!ok && at < target.length) entry.e = target[at];
		this.recordKey(t, entry);
		if (!ok && this.config.stopOnError === 'letter') {
			if (this.config.difficulty === 'master') this.fail(t);
			this.version++;
			return false;
		}
		// Önceki durumun etkisini geri al.
		if (wasPartial) {
			this.partial = -1;
			this.partialKey = null;
			this.activeWrong--;
		}
		if (at >= target.length)
			this.activeWrong--; // extra
		else if (w.chars[at] === 'incorrect') this.activeWrong--;
		// Yeni durumu uygula.
		this.typedCps[at] = composed;
		w.typed = w.typed.slice(0, w.typed.length - prev.length) + composed;
		if (at < target.length) w.chars[at] = ok ? 'correct' : 'incorrect';
		if (!ok) this.activeWrong++;
		if (!ok && this.config.difficulty === 'master') {
			this.fail(t);
			this.version++;
			return true;
		}
		if (
			ok &&
			this.index === this.words.length - 1 &&
			this.typedCps.length === target.length &&
			(this.config.stopOnError === 'off' || this.activeWrong === 0)
		) {
			this.commitActive(this.activeWrong === 0, false);
			this.finishAt(t);
		}
		this.version++;
		return true;
	}

	private removeLast(): void {
		const w = this.words[this.index];
		const target = this.targets[this.index];
		const pos = this.typedCps.length - 1;
		const c = this.typedCps.pop()!;
		w.typed = w.typed.slice(0, w.typed.length - c.length);
		if (this.zen) {
			target.pop();
			w.target = w.typed;
			w.chars.pop();
			return;
		}
		if (pos === this.partial) {
			this.partial = -1;
			this.partialKey = null;
			this.activeWrong--;
		}
		if (pos >= target.length) {
			w.chars.pop();
			this.activeWrong--;
		} else {
			if (w.chars[pos] === 'incorrect') this.activeWrong--;
			w.chars[pos] = 'pending';
		}
	}

	private clearActive(): void {
		const w = this.words[this.index];
		this.typedCps = [];
		this.activeWrong = 0;
		this.partial = -1;
		this.partialKey = null;
		w.typed = '';
		if (this.zen) {
			this.targets[this.index] = [];
			w.target = '';
			w.chars = [];
		} else {
			w.chars = new Array<CharState>(this.targets[this.index].length).fill('pending');
		}
	}

	private fail(t: number): void {
		this.failed = true;
		this.finishAt(t);
	}

	private finishAt(end: number): void {
		if (this.finished) return;
		this.advance(end);
		this.endT = end;
		if (end > this.lastT) this.lastT = end;
		this.finished = true;
		this.history = this.buildHistory();
	}

	/**
	 * Saniyelik seri: her tam saniye için kümülatif wpm, o saniyedeki raw ve hata.
	 * Son kısmi saniye ≥ 500 ms ise ayrı örnek olur, daha kısaysa son tam saniyeye katılır.
	 * Test < 1 sn ise tek örnek.
	 */
	private buildHistory(): SecondSample[] {
		const d = this.endT - this.startT;
		const finalWpm = wpmFrom(this.correctChars(), d);
		const raw = (i: number) => this.rawBuckets[i] ?? 0;
		const err = (i: number) => this.errBuckets[i] ?? 0;
		const full = Math.floor(d / 1000);
		const rem = d - full * 1000;
		if (full === 0) {
			let keys = 0;
			let errors = 0;
			for (let i = 0; i < this.rawBuckets.length; i++) keys += raw(i);
			for (let i = 0; i < this.errBuckets.length; i++) errors += err(i);
			return [{ second: 1, wpm: round2(finalWpm), raw: round2(wpmFrom(keys, d)), errors }];
		}
		const out: SecondSample[] = [];
		for (let s = 1; s <= full; s++) {
			out.push({
				second: s,
				wpm: round2(wpmFrom(this.wpmSnaps[s - 1] ?? 0, s * 1000)),
				raw: round2(wpmFrom(raw(s - 1), 1000)),
				errors: err(s - 1)
			});
		}
		if (rem >= 500) {
			out.push({
				second: full + 1,
				wpm: round2(finalWpm),
				raw: round2(wpmFrom(raw(full), rem)),
				errors: err(full)
			});
		} else {
			// Kısa kalan parça (ya da tam sınırda bitişte o andaki tuşlar) son tam saniyeye katılır.
			const lastS = out[out.length - 1];
			lastS.wpm = round2(finalWpm);
			lastS.raw = round2(wpmFrom(raw(full - 1) + raw(full), 1000 + rem));
			lastS.errors = err(full - 1) + err(full);
		}
		return out;
	}
}
