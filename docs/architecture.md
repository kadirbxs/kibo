# Tuşla — Mimari ve modül sözleşmeleri (Faz 1)

Tipler: `src/lib/engine/types.ts` (kaynak gerçek). Aşağıdaki API'ler modüller arası sözleşmedir; imzalar değişirse bu dosya da güncellenir.

## Yığın notları

- SvelteKit 3 + Svelte 5 (runes zorunlu). Yapılandırma `vite.config.ts` içinde (svelte.config.js YOK).
- `adapter-static`, `paths.base` = `BASE_PATH` env (canlıda `/tusla`). Tüm iç linkler ve fetch'ler base'e duyarlı olmalı (`$app/paths`).
- `src/routes/+layout.ts`: `prerender = true`, `trailingSlash = 'always'`.
- Test: Vitest (`tests/unit/**`, `src/**/*.test.ts`). DOM gerekirse dosya başına `// @vitest-environment jsdom`.
- Bağımlılıklar kurulu: `uplot`, `idb-keyval`, `jsdom` (dev). Yeni bağımlılık eklemeyin.
- Format: Prettier (tab, tek tırnak, printWidth 100). `npm run check` 0 hata, `npm test` yeşil, `npm run build` başarılı olmalı.

## Motor — `src/lib/engine/` (saf TS, Svelte'e bağımlı değil)

- `rng.ts`: `createRng(seed: number): () => number` (mulberry32, [0,1)); `randomSeed(): number` (crypto tabanlı 32-bit). Motorda `Math.random` YASAK.
- `text.ts`: `nfc(s)`; `charsEqual(typed: string, target: string, asciiTolerant: boolean): boolean` (büyük/küçük harfe duyarlı); `asciiFold(ch)`; `normalizeTypable(text)` (’‘→', “”→", …→..., –—→-, NBSP→boşluk, çoklu boşluk → tek, trim).
- `generator.ts`: `GENERATOR_VERSION = 1`; `generateWords(cfg: TestConfig, data: WordData, count: number, rng: () => number): string[]` (punctuation/numbers uygular, art arda aynı kelime yok, TR için büyük harf `toLocaleUpperCase('tr')`); `quoteWords(quote: Quote): string[]`; `customWords(text: string): string[]`; `filterQuotes(data: QuoteData, len: QuoteLength): Quote[]` (short < 100 karakter, medium 100–250, long > 250); `pickQuote(data, len, rng): Quote`.
- `stats.ts`: saf fonksiyonlar — `wpmFrom(chars: number, ms: number)`, `consistency(values: number[]): number` = `100·(1 − tanh(c + c³/3 + c⁵/5))`, c = std/mean (mean 0 → 0), `round2`.
- `session.ts`: `class TypingSession`
  - `constructor(cfg: TestConfig, words: string[], opts?: { moreWords?: (n: number) => string[]; wordlistVersion?: number; quote?: {id, source} })`
  - Alanlar: `words: WordState[]`, `index: number`, `started: boolean`, `finished: boolean`, `failed: boolean`, `version: number` (her değişiklikte artar — UI reaktivitesi için).
  - Metotlar (t = `performance.now()` / `event.timeStamp` ms): `type(char, t): boolean` (kabul edildiyse true), `space(t)`, `backspace(t)`, `deleteWord(t)`, `tick(t): boolean` (süre bittiyse bitirir, true döner), `finish(t)`, `elapsed(t): number` (ms), `live(t): LiveStats`, `result(): TestResult` (timestamp 0; UI doldurur).
  - Kurallar: zamanlayıcı ilk `type`'ta başlar. Kelime modu/alıntı/özel: son kelimenin son harfi doğru yazıldığında (veya son kelimede boşluk) biter. Süre modu: kelime sayısı bitmeye 30 kala `moreWords` ile uzatır. Zen: hedef yok, Shift+Enter ile UI `finish` çağırır; tüm yazılan doğru sayılır.
  - Formüller: WPM = (doğru commit edilmiş kelimelerin karakterleri + o kelimelerden sonraki boşluklar + son kelime tam doğruysa onun karakterleri) / 5 / dk. Raw = basılan tüm karakter + boşluk tuşları (sonradan silinenler dahil) / 5 / dk. Doğruluk = doğru karakter/boşluk vuruşu / toplam karakter/boşluk vuruşu × 100. Saniyelik seri: her tam saniye için o saniyeye kadarki kümülatif wpm, o saniyedeki raw ve hata sayısı; consistency raw serisinden.
- `keylog.ts`: `encodeKeylog(log): string`, `decodeKeylog(s): KeyLogEntry[]` (kompakt), `replayTimeline`.
- `input.ts`: `attachInput(el: HTMLInputElement, h: InputHandlers): () => void` — `InputHandlers = { char(c, t), space(t), backspace(t), deleteWord(t) }`. `compositionstart/end` desteği (`isComposing` sırasında yok say, `compositionend`'de commit), `beforeinput`/`input` tabanlı, Android keyCode 229 için gözcü karakter + değer farkı (`diffInput(prev, next)` saf ve test edilebilir), Ctrl/Alt+Backspace → deleteWord. Tab/Esc/Enter burada ele alınmaz (UI'nin işi).

## Veri — `src/lib/data/`, `static/`

- `static/words/{tr,en}_{200,1k}.json` → `WordData`. Tümü küçük harf (TR kurallarıyla), yalnızca harf, tekrarsız, yaygın ve uygun kelimeler.
- `static/quotes/{tr,en}.json` → `QuoteData`. Yalnızca kamu malı (yazar ölümü + 70 yıl) özgün dilde metin; çeviri yok. `source` = "Yazar — Eser".
- `src/lib/data/loader.ts`: `loadWords(lang, list): Promise<WordData>`, `loadQuotes(lang): Promise<QuoteData>` — base yoluna duyarlı fetch, bellek önbelleği.

## Platform — `src/lib/stores/`, `src/lib/i18n/`, `src/lib/themes/`

- `stores/settings.svelte.ts`: `settings` ($state, localStorage `tusla:settings`, bozuk veride varsayılana dön, try/catch), `Settings` tipi, `DEFAULT_SETTINGS`, `resetSettings()`, `testConfigFrom(s: Settings, seed: number): TestConfig`.
  - Settings alanları: TestConfig'in seed/customText hariç tüm alanları + `customText: string`, `theme: string`, `font: 'jetbrains' | 'roboto' | 'plex' | 'system' | 'lexend'`, `fontSize: number` (1–3, rem), `caretStyle: 'line' | 'block' | 'underline' | 'outline'`, `smoothCaret: boolean`, `liveWpm`, `liveAcc`, `showProgress`, `focusMode: boolean`, `paceCaret: 'off' | 'pb' | 'average' | 'custom'`, `paceWpm: number`, `sound: 'off' | 'click' | 'soft' | 'typewriter'`, `errorSound: boolean`, `quickRestart: 'tab' | 'esc'`, `showKeyboard: boolean`.
- `stores/history.ts` (IndexedDB, idb-keyval): `saveResult(r: TestResult)`, `listResults(limit?)`, `pbKey(cfg)`, `getPersonalBest(cfg): Promise<TestResult | null>`, `averageWpm(cfg, lastN = 10)`, `clearHistory()`, `exportHistory(): Promise<string>`.
- `stores/events.ts`: basit olay yolu — `emit('restart' | 'repeat' | 'focus-input')`, `on(name, fn): () => void`.
- `i18n/`: `tr.ts`, `en.ts` (aynı anahtarlar, TR kaynak tip), `index.ts`: `getT(lang)`, `localeFromPath`, `localizedHref(path, lang)`.
- `themes/index.ts`: `themes: Theme[]` (≥12 özgün tema, WCAG AA metin kontrastı), `applyTheme(id)` → `:root` CSS değişkenleri: `--bg --surface --text --text-dim --accent --error --error-extra --caret`.
- `audio/sounds.ts`: WebAudio ile sentezlenmiş tuş sesleri (dosya yok, lisans sorunu yok): `playKey(kind)`, `playError()`.

## UI

- Rotalar: `src/params/lang.ts` (yalnızca `en` eşleşir), `src/routes/[[lang=lang]]/` altında `+page.svelte` (test), `settings/`, `about/`, `privacy/`. TR varsayılan (`/`), EN `/en/`. `+page.ts` dosyalarında `entries` ile her iki dil prerender. `hreflang` linkleri layout'ta.
- `src/lib/components/layout/`: Header (logo, nav, dil değiştirici), Footer, CommandPalette (Ctrl+K / Ctrl+Shift+P; tüm ayarlar + "testi yeniden başlat").
- `src/lib/components/test/`: `TypingTest.svelte` (orkestratör), `ModeBar.svelte`, `WordsView.svelte` (3 satır görünüm, yalnızca aktif kelime yeniden render), `Caret.svelte` (transform ile konum, pace caret), `LiveStats.svelte`, `ResultScreen.svelte`, `ResultChart.svelte` (uPlot, tema değişkenlerinden renk).
- Kısayollar: hızlı yeniden başlatma (Tab veya Esc ayara göre; Tab+Enter alternatifi), Shift+Enter zen bitirme, Ctrl+K palet. Odak kaybında "devam etmek için tıkla / bir tuşa bas" katmanı.

## Platform uygulama notları (Faz 1)

- İçe aktarma: `#lib/...` TypeScript tarafından uzantısız çözülmüyor → `.ts` uzantısıyla yazın: `#lib/i18n/index.ts`, `#lib/stores/settings.svelte.ts`, `#lib/engine/types.ts`. `.svelte` bileşenleri olduğu gibi. (`$lib` SvelteKit 3'te kaldırıldı.)
- Odak modu: TypingTest yazma başlayınca `document.body.classList.add('typing')`, bitince/yeniden başlatınca/odak kaybında `remove('typing')` yapar. `settings.focusMode` açıkken layout `html[data-focus-mode]` koyar; `.chrome` sınıflı header/footer soluklaşır (app.css).
- `#lib/i18n/links.ts`: `href(path, lang)` → base'e duyarlı yerelleştirilmiş link (`href('/settings/', 'en')`). `fmt(str, vars)` yer tutucu doldurur. Sözlük: `getT(lang)` → `t.result.wpm`, `t.hints.restartTab`, `t.modes.time`, `t.modeBar.punctuation` vb.
- `#lib/stores/ui.svelte.ts`: `ui.paletteOpen`, `openPalette()`, `closePalette()`. Palet açıkken klavye olayları palette kalır (stopPropagation); TypingTest ayrıca `ui.paletteOpen` iken kısayolları yok saymalı.
- `#lib/stores/settings-schema.ts`: `SETTING_DEFS`, `optionLabel(t, key, value)` — mod çubuğu da kullanabilir. `TIME_PRESETS`, `WORD_PRESETS`, `SETTING_OPTIONS`, `SETTING_RANGES` settings.svelte.ts'de.
- `history.averageWpm` kayıt yoksa `null` döner. `pbKey` kategoriyi mod+değer+dil+liste+noktalama+sayılar+ascii'den üretir; `failed` sonuçlar PB/ortalamaya girmez.
- `audio/sounds.ts`: `playKey(kind: 'click' | 'soft' | 'typewriter', variant?: 'char' | 'space' | 'backspace')`, `playError()`, `setVolume(0–1)`, `unlockAudio()`.
- Temalar CSS değişkenleri: `--bg --surface --text --text-dim --accent --error --error-extra --caret`; yazı tipi: `--font-mono`, `--test-font-size` (applyFont). `<html lang>` prerender'da `src/hooks.server.ts` (transformPageChunk, `%tusla.lang%`) ile yazılır.
