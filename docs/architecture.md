# Kibo — Mimari ve modül sözleşmeleri

Tipler: `src/lib/engine/types.ts` (kaynak gerçek). Aşağıdaki API'ler modüller arası sözleşmedir; imzalar değişirse bu dosya da güncellenir.

## Yığın notları

- SvelteKit 3 + Svelte 5 (runes zorunlu). Yapılandırma `vite.config.ts` içinde (svelte.config.js YOK).
- `adapter-static`, `paths.base` = `BASE_PATH` env (canlıda `/kibo`). Tüm iç linkler ve fetch'ler base'e duyarlı olmalı (`$app/paths`).
- `src/routes/+layout.ts`: `prerender = true`, `trailingSlash = 'always'`.
- Test: Vitest (`tests/unit/**`, `src/**/*.test.ts`). DOM gerekirse dosya başına `// @vitest-environment jsdom`.
- Bağımlılıklar kurulu: `uplot`, `idb-keyval`, `jsdom` (dev). Yeni bağımlılık eklemeyin.
- Format: Prettier (tab, tek tırnak, printWidth 100). `npm run check` 0 hata, `npm test` yeşil, `npm run build` başarılı olmalı.

## Motor — `src/lib/engine/` (saf TS, Svelte'e bağımlı değil)

- `rng.ts`: `createRng(seed: number): () => number` (mulberry32, [0,1)); `randomSeed(): number` (crypto tabanlı 32-bit). Motorda `Math.random` YASAK.
- `text.ts`: `nfc(s)`; `charsEqual(typed: string, target: string, asciiTolerant: boolean): boolean` (büyük/küçük harfe duyarlı); `asciiFold(ch)`; `normalizeTypable(text)` (’‘→', “”→", …→..., –—→-, NBSP→boşluk, çoklu boşluk → tek, trim); `composeWith(prev, mark)` (birleşik işaret önceki kod noktasıyla NFC'de tek kod noktasına birleşiyorsa onu döner: ে+া→ো, न+़→ऩ); `isDecompositionPrefix(typed, target)` (Latin/Yunan/Kiril dışı betiklerde iki vuruşlu karakterin ilk parçası); `graphemes(s)` (Intl.Segmenter — **yalnız çizim/caret**).
- **Karşılaştırma kod noktası düzeyindedir** (grapheme değil). Session, iki vuruşla yazılan kanonik eşdeğerleri birleştirir: işaret vuruşu önceki yazılanı günceller (`amend`), ilk parça "yarım" olarak doğru sayılır ama kelime tamamlanmadan doğru sayılmaz; tamamlanmazsa vuruş günlükte geriye dönük yanlışa çevrilir. Tam doğru yazılan Hintçe/Bengalce/Tamilce/Arapça kelime %100 doğruluk verir (`tests/unit/engine/scripts.test.ts`). Composition (IME) olayları `input.ts`'de.
- **WPM karakter sayımı kod noktası tabanlıdır** (tüm dillerde 5 kod noktası = 1 kelime). Devanagari gibi betiklerde bir küme birden çok kod noktası olduğundan WPM Latin'e göre yüksek çıkar; dil başına ölçek (ör. grapheme tabanlı) ileride liderlik için ele alınacak — şimdilik bilinçli olarak değiştirilmedi.
- `generator.ts`: `GENERATOR_VERSION = 1`; `generateWords(cfg: TestConfig, data: WordData, count: number, rng: () => number): string[]` (punctuation/numbers uygular, art arda aynı kelime yok, büyük harf dilin `caseLocale`'i ile, ör. TR `i → İ`); `quoteWords(quote: Quote): string[]`; `customWords(text: string): string[]`; `filterQuotes(data: QuoteData, len: QuoteLength): Quote[]` (short < 100 karakter, medium 100–250, long > 250); `pickQuote(data, len, rng): Quote`.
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

- `static/words/<kod>_<boyut>.json` → `WordData`; `static/words/manifest.json` dil kaydı (`code, name, nativeName, dir, caseLocale, sizes, pattern`). Üreteç `scripts/wordlists/build.py` (wordfreq, CC BY-SA; inceleme çıkarmaları `scripts/wordlists/exclude/<kod>.txt`); tr/en 200/1k elle derlenmiş (Kibo'ya ait). Doğrulama `scripts/validate-data.mjs` manifestten (desen + önek zinciri + yetim dosya). Korece manifestte yok (wordfreq biçimbirim böler).
- `static/quotes/{tr,en}.json` → `QuoteData`. Yalnızca kamu malı (yazar ölümü + 70 yıl) özgün dilde metin; çeviri yok. `source` = "Yazar — Eser".
- `src/lib/data/loader.ts`: `loadWords(lang, list): Promise<WordData>`, `loadQuotes(lang): Promise<QuoteData>` — base yoluna duyarlı fetch, bellek önbelleği. Doğrulama kayıttan: dil kayıtlı + boyut o dilin `sizes`'ında (alıntı için `quotes: true`).
- `src/lib/data/languages.ts` — **test dili kaydı** (saf, fetch yok; manifest JSON'u derleme zamanında içe aktarılır → eşzamanlı, SSR-güvenli). `TypingLanguageInfo = { code, name ('turkish'), nativeName ('Türkçe'), dir, caseLocale, sizes: Wordlist[], quotes, layouts?, pattern }`; alıntı/düzen bilgisi `EXTRAS`'tan (yalnız tr, en). `TYPING_LANGUAGES` (manifestteki tüm diller; en, tr başta, sonra İngilizce ada göre), `hasQuotes(code)`, `typingDir(code)`, `wordsDir(cfg)` (custom/zen → 'auto'), `typingLanguageLabel(code, size)` → 'turkish 1k', `parseTypingLanguageId(id)`, `WORDLIST_SIZES`, `type TypingLang = string`, `isTypingLang`, `getTypingLanguage`, `hasWordlist(code, size)`, `caseLocale(code)`, `typingLanguageName(code)` (yerel ad), `hasKeyboardLayouts(code)`, `typingLanguageId(code, size)` → `'turkish'` / `'turkish_1k'` (arayüzde boşlukla). **Veri şekli değişmedi:** `config.language` kısa kod, `config.wordlist` boyut (`'200' | '1k' | '5k' | '10k'`); eski IDB geçmiş/keystats/missed kayıtları göçsüz geçerli (`isResultShape` kayıtlı her kodu kabul eder).
- Düzen özellikleri (ekran klavyesi, ısı haritası, düzen önerisi) yalnız `layouts` tanımlı dillerde; `defaultLayoutFor(lang)` (engine/layout.ts) kayıttaki ilk düzen, yoksa `us`. Dersler tr-q/tr-f/us (tr+en) olarak kalır; `lessonTitle(lesson, locale)` çevirisi olmayan dilde İngilizce.

## Platform — `src/lib/stores/`, `src/lib/i18n/`, `src/lib/themes/`

- `stores/settings.svelte.ts`: `settings` ($state, localStorage `kibo:settings`, bozuk veride varsayılana dön, try/catch), `Settings` tipi, `DEFAULT_SETTINGS`, `resetSettings()`, `testConfigFrom(s: Settings, seed: number): TestConfig`.
  - `language` (TypingLang, varsayılan `'en'`) ve `wordlist` seçenekleri kayıttan (`SETTING_OPTIONS`); dilde olmayan boyut `'200'`'e düşer (sanitize + dil değişince efekt). Kayıtlı ayar yoksa `applyDefaultTypingLanguage(uiLocale)` test dilini arayüz dilinden seçer (`initialTypingLanguage`: kayıtlıysa o, değilse `en`).
  - Settings alanları: TestConfig'in seed/customText hariç tüm alanları + `customText: string`, `theme: string`, `font: 'jetbrains' | 'roboto' | 'plex' | 'system' | 'lexend'`, `fontSize: number` (1–3, rem), `caretStyle: 'line' | 'block' | 'underline' | 'outline'`, `smoothCaret: boolean`, `liveWpm`, `liveAcc`, `showProgress`, `focusMode: boolean`, `paceCaret: 'off' | 'pb' | 'average' | 'custom'`, `paceWpm: number`, `sound: 'off' | 'click' | 'soft' | 'typewriter'`, `errorSound: boolean`, `quickRestart: 'tab' | 'esc'`, `showKeyboard: boolean`.
- `stores/history.ts` (IndexedDB, idb-keyval): `saveResult(r: TestResult)`, `listResults(limit?)`, `pbKey(cfg)`, `getPersonalBest(cfg): Promise<TestResult | null>`, `averageWpm(cfg, lastN = 10)`, `clearHistory()`, `exportHistory(): Promise<string>`.
- `stores/events.ts`: basit olay yolu — `emit('restart' | 'repeat' | 'focus-input')`, `on(name, fn): () => void`.
- `i18n/` (arayüz dili = `UiLocale`, test dilinden ayrı):
  - `locales.ts`: `UI_LOCALES` (`{ code, name, nativeName, dir, ogLocale }`, yalnız sözlüğü olanlar: en, tr), `type UiLocale`, `DEFAULT_LOCALE = 'en'`, `type PrefixedLocale`, `PREFIXED_LOCALES`, `UI_LOCALE_CODES`, `UI_LOCALE_KEY = 'kibo:ui-locale'`, `isUiLocale`, `getUiLocale`, `localeDir`, `matchUiLocale(navigator.languages)`. Yeni dil = `dicts/xx.ts` + bir satır.
  - `dicts/en.ts` **kaynak** sözlük (`export type Dict = typeof en`); diğerleri `: Dict` (eksik/fazla anahtar = derleme hatası).
  - `index.ts` (saf): `loadLocale(code): Promise<Dict>` (en dışı sözlükler `import.meta.glob` ile tembel parça), `getT(code)` eşzamanlı (yüklenmemişse en), `isLocaleLoaded`, `fmt`, `localeFromPath(path, base?)`, `stripLocale(path, base?)`, `localizedHref(path, locale)`, `langFromParam(param)`, `localeEntries()` (prerender girdileri). Hepsi listeden; sabit kod yok.
  - `links.ts` (SvelteKit): `href(path, locale)` base'e duyarlı; `pageLocale(params, pathname)` (hata sayfası/toast için).
  - `preference.ts`: `suggestLocale(...)` (saf), `chosenUiLocale`/`rememberUiLocale`, `isBannerDismissed`/`dismissBanner` (`kibo:locale-banner-dismissed`).
- `themes/index.ts`: `themes: Theme[]` (≥12 özgün tema, WCAG AA metin kontrastı), `applyTheme(id)` → `:root` CSS değişkenleri: `--bg --surface --text --text-dim --accent --error --error-extra --caret`.
- `audio/sounds.ts`: WebAudio ile sentezlenmiş tuş sesleri (dosya yok, lisans sorunu yok): `playKey(kind)`, `playError()`.

## UI

- Rotalar: `src/params/lang.ts` (varsayılan dışındaki `UI_LOCALES` kodlarını eşler), `src/routes/[[lang=lang]]/` altında `+page.svelte` (test), `settings/`, `stats/`, `lessons/`, `about/`, `privacy/`. **EN kökte (`/`), diğerleri önekli (`/tr/…`).** `+page.ts` `entries = localeEntries()`. `[[lang=lang]]/+layout.ts` `load` sözlüğü bekler ve `{ lang }` döner (prerender HTML çevrili, yanıp sönme yok); kök `+layout.ts` hata sayfaları için de yükler. Layout: her dil için `hreflang` + `x-default` (= kök EN), `og:locale` (+ alternate), istemci gezinmesinde `<html lang dir>`; ilk ziyarette `applyDefaultTypingLanguage(lang)`.
- **Test dili seçici** `src/lib/components/language/LanguagePicker.svelte` (kök `[[lang]]/+layout.svelte`'te bir kez; `ui.langPickerOpen` / `openLanguagePicker()`): native `<dialog>` + `showModal()` (odak tuzağı, Esc), arama (İngilizce ad, yerel ad, kod, aksansız; 'german 5k' boyut belirteci), dil başına boyut çipleri, ↑↓ dil · ←→ boyut · Enter, son kullanılanlar (`kibo:recent-langs`, en fazla 5), telefonda tam ekran. Saf mantık `src/lib/data/language-picker.ts`. Açanlar: ModeBar dil düğmesi ('turkish 1k'), komut paleti ('test dili…' → ara + tüm dil×boyut kimlikleri), ayarlar sayfası. Alıntısı olmayan dilde alıntı modu gizlenir (`availableOptions`, settings sanitize/efekt → 'time').
- **RTL / karmaşık betikler:** `WordsView` `dir` + `lang` alır; harfler satır içi span (flex öğesi değil) → Arapça bitişme ve Devanagari kümeleri korunur. `Caret` harf kutularını `Range.getBoundingClientRect` ile küme (grapheme) bazında ölçer; RTL'de mantıksal başlangıç sağ kenardır. Bileşen CSS'i mantıksal özellikler kullanır (inline-start/end); kasıtlı fiziksel olanlar: %50 ortalama, ekran klavyesi, transform'la konumlanan imleç.
- Header: `LocaleMenu.svelte` (listeden, yerel adlar, ↑/↓/Home/End/Esc; seçim `kibo:ui-locale`). `LocaleBanner.svelte`: tarayıcı dili (veya kökte kayıtlı test dili, eski TR kullanıcıları) başka bir desteklenen dili tercih ediyorsa önerilen dilde kapatılabilir bant; yönlendirme yok.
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
- Temalar CSS değişkenleri: `--bg --surface --text --text-dim --accent --error --error-extra --caret`; yazı tipi: `--font-mono`, `--test-font-size` (applyFont). `<html lang dir>` prerender'da `src/hooks.server.ts` (transformPageChunk, `%kibo.lang%` / `%kibo.dir%`, `UI_LOCALES`'tan) ile yazılır.

## Faz 2 — analiz, pratik, tekrar, hayalet, düzenler, dersler, hedefler (mantık katmanı)

Tipler: `types.ts` — `Mode` += `'practice'`, `PracticeKind = 'weak' | 'missed'`, `KeyboardLayout = 'tr-q' | 'tr-f' | 'us'`, `TestConfig.practiceKind/practiceWords`, `KeyLogEntry.e` (yanlış vuruşta beklenen), `TestResult.targets` (ulaşılan hedef kelimeler).

### Motor (saf)

- `analysis.ts` — günlük, hedeflerle oturum kurallarıyla (stopOnError dahil) yeniden yürütülür. Anahtarlar `toLocaleLowerCase(lang)` ile küçük harf; boşluk `' '`.
  - `keyStats(keylog, targets, opts?: { lang?, stopOnError? }): Record<char, { hits, errors, totalIntervalMs, intervalCount }>` — aralık: aynı kelimede bir önceki konumdaki doğru harften bu doğru vuruşa (≤ 2000 ms).
  - `bigramStats(keylog, targets, opts?): Record<bigram, { count, errors, totalMs }>` — count = zamanlanmış başarılı geçiş, errors = ilk harf doğruyken ikincide hata.
  - `missedWords(keylog, targets, opts?)` (yanlış boşluk vuruşu olan kelimeler), `normalizeWord(w, lang)`.
  - `KeyAggregate = { keys, bigrams, tests }`, `emptyAggregate()`, `mergeAggregate(agg | null, {keys, bigrams}, decay = 0.9)` (saf, üstel sönüm, küçükleri budar).
  - `weakestKeys(agg, n): { key, errorRate, avgMs, score }[]` (≥ 5 deneme, boşluk hariç), `slowestBigrams(agg, n, minCount = 3): { bigram, avgMs, errorRate, count }[]`, `practiceWeights(agg, nKeys = 8, nBigrams = 8): Map<string, number>`.
- `generator.ts` — `generateWeighted(cfg: {language}, data, weights: Map<char|bigram, number>, count, rng)` (~%30 düz, puanla orantılı seed'li örnekleme, art arda tekrar yok, noktalama yok), `wordWeight(word, weights, lang)`.
- `replay.ts` — `class Replay(result)`: `duration` (ms), `seek(ms): TypingSession` (ileri artımlı, geri baştan kurar; sona sarınca bitirir), `session`, `time`. `replayAt(result, ms)`, `replayResult(result): TestResult` (tam oynatma orijinalle aynı wpm/raw/doğruluk/seri). Süre modunda hedeflerin sonuna yazılmayan `…` eklenir.
  - Hayalet: `ghostTimeline(keylog, {stopOnError?})`, `ghostAt(timeline, ms)`, `ghostCharsAt(keylog, ms, opts?)`, `createGhost(keylog, opts?) => (ms) => chars` — net doğru ilerleme (boşluklar dahil); `pacePosition(lengths, chars)` ile çizilir.
- `layout.ts` — `LAYOUTS[layout] = { id, rows: code[][] (rakam, Q, A, Z, boşluk), keys: Record<code, { normal, shift }> }`, `KEYBOARD_LAYOUTS`, `FINGERS: Record<code, Finger>` (`'l-pinky' … 'r-pinky' | 'thumb'`), `HOME_KEYS` (fiziksel: KeyA S D F J K L Semicolon), `charToKey(layout, ch): { code, shift } | null`, `fingerFor(layout, ch)`, `detectLayout(samples: {code, key}[]): KeyboardLayout | null` (≥ 15 harf örneği, > %80 uyum, eşitlikte null), `resolveLayout(setting, detected, lang)`.
- `input.ts` — `InputHandlers.onKeySample?(code, key)`: harf üreten keydown'larda (değiştiricisiz) çağrılır; `isLetterSample(e)` saf.

### Dersler — `src/lib/lessons/index.ts`

- `Lesson = { id ('tr-f-01'), layout, language, kind: 'letters'|'review'|'shift'|'punctuation'|'numbers'|'words', title: {tr, en}, keys (yeni), allowed (kümülatif), targetWpm, targetAcc: 95 }`.
- `LESSONS[layout]` (tr-q 18, tr-f 18, us 17), `ALL_LESSON_IDS`, `lessonById(id)`, `nextLesson(lesson)`, `lessonStars(lesson, wpm, acc): 0–3`.
- `lessonDrill(lesson, wordData | null, rng, count = 30): string[]` — yalnızca `allowed` karakterler (testle doğrulanır); gerçek kelime havuzu < 15 ise seed'li hece kalıpları. UI dersi `mode: 'custom'` + `customText = drill.join(' ')` ile çalıştırabilir.

### Depolar

- `stores/keystats.ts` (IDB `tusla-keystats` (eski ad korunur)/`agg`, anahtar = dil): `recordResultStats(r)`, `getKeyAggregate(lang): Promise<KeyAggregate | null>`, `clearKeyStats()`, saf `analyzable(r)`, `resultStats(r)`.
- `stores/missed.ts` (IDB `tusla-missed` (eski ad korunur)/`words`, anahtar `lang:word`): Leitner `LEITNER_DAYS = [1,2,4,8,16]`. `recordMissed(r, { now?, exclude? })` (kaçırılan → kutu 1, hemen vadeli), `dueWords(lang, n, now?)`, `reviewOutcome(lang, word, correct, now?)` (doğru → üst kutu, kutu 5'te doğru → silinir; yanlış → kutu 1, vade 1 gün), `listMissed(lang?)`, `clearMissed()`. Saf: `missedFromResult(r)`, `applyMiss`, `applyReview`, `selectDue`, `reviewOutcomes(r, words)`.
- `stores/lessons.ts` (localStorage `kibo:lessons`): `LessonProgress = { bestWpm, bestAcc, stars, completedAt | null }`, `loadLessonProgress()`, `recordLessonResult(lesson, wpm, acc, now?)`, `clearLessonProgress()`, saf `parseLessonProgress(raw)`, `mergeLessonResult(...)`.
- `stores/goals.ts` (saf): `DailyGoal = { kind: 'minutes'|'tests', value (0 = kapalı) }`, `sanitizeGoal`, `dayKey(date)`, `activityByDay(results): Map<'YYYY-MM-DD', { tests, seconds }>`, `currentStreak(map, today?)` (bugün boşsa dünden sayar), `longestStreak(map)`, `goalProgress(goal, map, today?): { done, target, ratio, reached } | null`.
- `stores/history.ts`: `pbKey` practice için `practice:<kind>`; `importHistory(json): Promise<{ added, duplicates, invalid }>` (timestamp'e göre tekrar atlanır, bozuk dosya hata fırlatır), saf `parseHistoryImport(json)`, `isResultShape(v)`.
- `stores/layout-detect.svelte.ts`: `layoutDetect` ($state `{ detected, samples }`), `addKeySample(code, key)` (son 60 örnek), `resetKeySamples()`. TypingTest `onKeySample`'ı buna bağlar.

### Ayarlar

- Yeni alanlar: `practiceKind: 'weak' | 'missed'` (varsayılan weak), `layout: 'auto' | 'tr-q' | 'tr-f' | 'us'` (varsayılan auto), `dailyGoal: DailyGoal` (varsayılan `{minutes, 0}`), `paceCaret` += `'ghost'`, `mode` += `'practice'`. `testConfigFrom` practiceKind'i yalnızca practice modunda taşır. `resolvedLayout(settings, detected)`.
- `SETTING_DEFS`: `practiceKind` (test), `layout` (davranış). `dailyGoal` özel denetim ister (SETTING_DEFS'te yok).

### Test arayüzü mantığı

- `prepareTest` practice: `DataLoaders.keyAggregate?` / `dueWords?` enjekte edilir. `cfg.practiceWords` varsa aynen kullanılır; yoksa weak → `generateWeighted` (≥ 3 ağırlık), missed → vadesi gelenler (≥ 3) + dolgu, seed'li karıştırma. Veri yetmezse normal kelimeler ve `PreparedTest.notice = 'noData'`. Seçilen kelimeler `cfg.practiceWords`'e yazılır (sonuçla saklanır; tekrar/replay aynı metni kullanır). Practice PB tutmaz.
- TypingTest: geçerli sonuç kaydından sonra `recordResultStats`; missed pratiğinde her ulaşılan kelime için `reviewOutcome`, diğer modlarda `recordMissed`. `repeat` practice metnini yeniden kullanır. `paceCaret === 'ghost'` → PB sonucunun keylog'u `createGhost` ile tempo imlecini sürer.
