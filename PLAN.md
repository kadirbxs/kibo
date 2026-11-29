# Kibo — Faz 3+ Planı (yeniden markalama, çok dil, Paylaşım Stüdyosu, Supabase, rekabet)

> Eski plan (Tuşla v2, Faz 0–2 tamam): `docs/PLAN-v2-tusla.md`. Mimari: `docs/architecture.md`.

## İlerleme (her alt adımda güncellenir — context sıfırlanırsa buradan devam)
- [x] A1 Marka: Kibo adı + logo + ikonlar
- [ ] A2 Veri göçü (tusla→kibo anahtarları, tr/en→kimlikler)
- [x] A3 Lisans: tescilli
- [x] A4 Repo yeniden adlandırma + tusla yönlendirme reposu (SW temizleyici)
- [x] A5 Tip ayrımı UiLocale / TypingLang (config.language = dil kodu, geçmiş uyumlu)
- [x] A6 i18n çok dilli altyapı (EN kök, /tr/ …, tembel sözlük, dir, dil menüsü + öneri bandı)
- [x] A7 CSS mantıksal özellikler + Arapça/Hintçe RTL (satır içi harf span, küme bazlı caret)
- [x] B  Paylaşım Stüdyosu MVP (genişletme turu sonra: Grafik/Rekor/Düello şablonları, 16:9)
- [x] C  Test dilleri (38 dil, aramalı seçici; korece çıkarıldı; fa/ur/hi/bn/ta/id/ms/fil 5k sınırı)
- [~] D  Supabase — YAPILDI: proje `dpawqzbbsgfzogefaolf` (eu-west-1), göçler+5 Edge Function CI ile kuruldu, site URL/redirect ayarlı, GitHub OAuth açık (OAuth app id 4065881), e-posta sağlayıcı kapalı, GitHub secrets/vars tamam.
       SIRADA: Discord + Google OAuth uygulamaları (secret'ı kullanıcı yapıştırır), UI: giriş modalı, /auth/callback, onboarding (kullanıcı adı, ülke, avatar), profil, liderlik sayfaları; canlıda uçtan uca test; rls.sql'i projede çalıştır.
- [ ] E  Meydan okuma, arkadaşlar, canlı yarış
- [ ] F  20 arayüz dili
- [ ] G  Son kapı

## Bağlam
Tuşla (SvelteKit 5 statik site, TR+EN, GitHub Pages `/tusla`) Faz 2'yi tamamladı. Kullanıcı istekleri:
1) global, kolay okunur bir isim + logo → **Kibo** seçildi;
2) Supabase: kayıt/giriş, profil fotoğrafı, liderlik, “baya bir şey”;
3) Paylaşımı öne çıkarmak: axiom.trade PnL kartları gibi, arka plana GIF/video/müzik eklenen, yarış hissi yaratan paylaşım;
4) Monkeytype gibi çok sayıda test dili/varyantı (turkish, turkish 1k, 5k…);
5) çok dilli arayüz;
6) açık kaynak değil (ileride reklam düşünülüyor, şimdilik reklama dokunulmuyor).

Kararlar (kullanıcıyla netleşti):
- İsim **Kibo**. Alan adı şimdilik yok → repo `kibo`, adres `kadirbxs.github.io/kibo/`. Repo şimdilik public kalır, ileride private yapılacak (o zaman Cloudflare Pages'e geçilir).
- Giriş: **Google, Discord, GitHub, e-posta (şifre + sihirli bağlantı)**.
- Paylaşım: **MP4 (müzikli) + GIF + PNG**. Hazır paket (animasyonlu arka planlar, telifsiz müzik) + kullanıcı **kendi GIF/video/görsel/şarkısını** yükleyebilir.
- Arayüz: **EN varsayılan (`/`) + 20 dil** (biri RTL).
- Test dilleri: **~45 dil, her biri 200/1k/5k/10k**; CJK ikinci aşamada.
- Rekabet: liderlik (global/ülke/günlük/haftalık), profil+avatar+XP/rozet, meydan okuma linki, arkadaşlar + canlı yarış odaları.
- Reklam: hiç dokunulmuyor.

Mevcut mimariden önemli bulgular:
- `src/lib/engine/types.ts` içindeki `Language = 'tr'|'en'` hem arayüz hem test dili için kullanılıyor → **ikiye ayrılmalı**.
- i18n: `src/lib/i18n/{index,tr,en,links}.ts`, `src/params/lang.ts` yalnızca `en` eşliyor, regex'lerde `/en` sabit; TR kökte. `Dict` tipi `tr.ts`'ten türüyor (~550 anahtar).
- Veri: `src/lib/data/loader.ts` (`loadWords`, `loadQuotes`), `static/words/{tr,en}_{200,1k}.json`, `scripts/validate-data.mjs` (Latin regex'leri). `Wordlist='200'|'1k'`.
- Paylaşım: `src/lib/share/card.ts` (`renderShareCard`, 1200×630 canvas PNG), `share/format.ts`, `components/test/SharePanel.svelte` (sonuç ekranında bir sekme).
- Marka: ~60 dosyada “Tuşla/tusla”; localStorage anahtarları `tusla:*`, idb-keyval `'tusla'`, SW cache `tusla-`, `%tusla.lang%` placeholder; logo motifi “ş” (`Logo.svelte`, `favicon.svg`, `scripts/build-icons.mjs`, `card.ts`).
- Motor: `generator.ts`/`text.ts`/`layout.ts` `tr` sabitlerine bağlı; RTL ve grapheme desteği yok. Bağımlılıklarda Supabase yok.

---

## Çalışma yöntemi (context ve “mükemmel olana kadar” döngüsü)
- Repodaki **PLAN.md bu planla değiştirilir**; her alt adım bitince işaretlenir. Hafıza dosyası (`tusla-project.md` → `kibo-project.md`) her faz sonunda güncellenir. Böylece context özetlense de iş PLAN.md + git log'dan kaldığı yerden sürer.
- Her alt adım = 1 commit (kadirbxs@users.noreply.github.com). Büyük, paralel işler (20 dil çevirisi, 45 dil kelime listesi, Share şablonları) **workflow/alt ajanlarla** dağıtılır; ana context'e yalnızca özet döner.
- **Her faz kapısı:** `npm run check` + `vitest` + build + headless Chrome görsel kontrol (EN, TR, AR-RTL, mobil 390px) + **token sınırlı** inceleme (en fazla 2 inceleyici, yalnız diff'i okur; yalnız hata/güvenlik bulguları 1 doğrulayıcıyla kontrol edilir; düşük/orta efor; inceleme başına ≈100k token) → bulunanlar düzeltilir → tekrar → temizse deploy + canlı kontrol → sonraki faz.

---

## Eleştiri turu 1 sonrası düzeltmeler (aşağıdaki fazlara işlendi; çakışmada bu bölüm geçerli)
- **Eski SW:** `tusla` yönlendirme reposuna, önbellekleri silip kendini kaldıran bir `service-worker.js` da konur; yoksa eski kullanıcılar önbellekli Tuşla'da kalır.
- **Geçmiş kaybı:** `src/lib/stores/history.ts` `isResultShape` yalnız `tr|en` kabul ediyor → `migrate.ts` geçmiş/PB/hedef/kaçırılan kayıtlarında `tr`+`1k` → `turkish_1k` eşlemesi yapar; doğrulayıcı eski+yeni kimlikleri kabul eder; içe aktarma da aynı eşlemeden geçer.
- **Aynı origin:** tüm `kadirbxs.github.io` projeleri origin paylaşır (Supabase oturumu dahil) → o hesaptaki diğer Pages repolarına güvenilmeyen JS konmaz; README'de not.
- **E-posta girişi alan adı ister:** alan adsız Gmail-From gönderimi DMARC'tan kalır. → Faz D OAuth-only (Google/Discord/GitHub) çıkar; **e-posta + sihirli bağlantı arayüzü/kodu hazır ama alan adı alınınca açılır** (ucuz bir alan adı alındığında tek ayar). Google OAuth: yalnız temel kapsamlar (email/profile) → doğrulamasız yayınlanır; onay ekranında `xxx.supabase.co` görünür (özel auth alan adı ücretli).
- **Müzik lisansı:** Pixabay yeniden dağıtımı yasaklıyor → hazır parçalar **yalnız CC0**, `static/share/music/PROVENANCE.md`.
- **Kodlama yedekleri:** codec başına `isConfigSupported`; sıra: WebCodecs MP4(H.264+AAC) → Safari `MediaRecorder` MP4 → sessiz MP4 → WebM. Telefonda varsayılan 720×1280. iPhone HEVC `.mov` çözülemezse açık hata mesajı. iOS'ta kodlama bitince **ayrı "Paylaş" düğmesi** (share yeni dokunuş ister). Instagram'a GIF sabit görsel düşer → orada MP4 önerilir.
- **Kelime kaynağı:** FrequencyWords yerine/yanında **wordfreq** verisi (CC-BY-SA 4.0, çok kaynaklı). İnceleme geçmeyen dilde 10k/5k yayınlanmaz (1k/5k'da durur). Vietnamca, Tay/Lao/Khmer (boşluksuz) ikinci aşama.
- **Grapheme:** karşılaştırma **kod noktası** + composition olayları; grapheme yalnız çizim/caret. WPM karakter sayımı dil başına tanımlı. Hintçe/Korece IME ayrı ele alınır.
- **RTL:** harf başına `<span>` Arapça bitişmeyi bozabilir → kelime düzeyi render + caret `Range.getBoundingClientRect`. **Arapça+Hintçe teknik denemesi Faz A'ya alındı** (motor tasarımını etkiler).
- **Tembel sözlükler:** `[[lang]]/+layout.ts` `load` içinde await edilir (prerender'da sözlük olsun, yanıp sönme olmasın). Build ~1.250 HTML + ~15 MB liste: kabul edilebilir.
- **Sorgu parametreli sayfalar** (`/u/`, `/challenge/`): `searchParams` yalnız tarayıcıda okunur.
- **OG önizleme:** GitHub Pages/Supabase dinamik HTML veremez → meydan okuma linkleri ücretsiz **Cloudflare Worker** (`kibo.<hesap>.workers.dev/c/<id>`: OG etiketleri + görsel + yönlendirme); o zamana dek dil başına statik OG görseli.
- **Anonim meydan okuma:** "doğrulanmamış" etiketi, keylog ≤ 32 KB sıkıştırılmış, 30 gün saklama, Turnstile + IP rate limit.
- **Moderasyon:** kullanıcı adı/avatar için bildir + admin kaldırma; bio/link v1'de yok.
- **Paylaşım i18n:** canvas `ctx.direction`, font yüklemesi beklenir, WPM rakamları Latin.
- **Liderlik kapsamı:** dereceli tahtalar seçili alt kümede (süre 15/60, kelime 25; her dil grubunun temel varyantı + 1k; masaüstü/mobil); periyotlar UTC.
- **Kota:** 2 ücretsiz proje (prod+staging ikisi de dolar), 5 GB egress, 2M Realtime mesaj/ay, 7 gün boşta kalınca otomatik duraklama (keepalive bunu önler). Yedek `pg_dump` **session pooler** üzerinden (Actions IPv6 yok).
- **Canlı odalar:** özel kanallar + RLS, ilerleme kelime bitişinde gönderilir (2 Hz değil), oda ≤ 5 kişi → mesaj kotası korunur. Faz E'nin sonunda.
- **Kapsam sırası:** Paylaşım Stüdyosu önce MVP (3 şablon: Klasik/Hype/Replay; 9:16 + 1:1; 8 arka plan, 5 CC0 parça; yükleme), sonra genişletme turu. Kod/atasözü listeleri ertelendi. Hukuki sayfalarda EN+TR bağlayıcı, diğer diller "bilgilendirme amaçlı çeviri".
- **Harici hazırlıklar Faz A'da başlar** (Discord/GitHub/Google OAuth uygulamaları, Cloudflare hesabı + Turnstile) çünkü bekleme süreleri olabilir.

## Faz A — Kibo'ya geçiş ve altyapı ayrımı
1. **Marka:** yeni logo (yuvarlak köşeli keycap içinde geometrik “k”, ana renk vurgusu), `Logo.svelte`, `favicon.svg`, `scripts/build-icons.mjs` ile tüm PNG ikonlar, `manifest.webmanifest`, `app.html`, i18n `meta.siteName`, share kartı, README, `package.json` adı. “Tuşla” metni tamamen kalkar.
2. **Veri göçü:** `src/lib/stores/migrate.ts` — ilk açılışta `tusla:*`/`tusla-*` localStorage ve `'tusla'` IDB içeriğini `kibo` anahtarlarına kopyalar (bir kez, bayrakla). SW cache öneki `kibo-`.
3. **Lisans:** MIT `LICENSE` → “Copyright © Kibo. All rights reserved.” (tescilli). Kelime listeleri CC-BY-SA atfıyla `static/words/LICENSE` + `/about` atıf sayfasında kalır.
4. **Repo:** Chrome ile `tusla` → `kibo` yeniden adlandırma (BASE_PATH otomatik `/kibo`); ayrıca küçük bir `tusla` reposu açılıp tüm yolları `/kibo/...`'ya yönlendiren `index.html`+`404.html` konur (eski linkler kırılmaz).
5. **Tip ayrımı:** `UiLocale` (arayüz) ve `TypingLanguageId` (ör. `turkish_1k`) ayrı tipler; `Language` kullanımları (`settings.svelte.ts`, `loader.ts`, `generator.ts`, `layout.ts`, `analysis.ts`, `lessons/`) buna göre bölünür.
6. **i18n çok dilli altyapı:** `src/lib/i18n/locales.ts` (kod, ad, yerel ad, `dir`, bayrak yok — dil ≠ ülke). EN kökte, diğerleri `/tr/`, `/de/`… (`src/params/lang.ts` listeden). `localeFromPath/stripLocale/localizedHref` regex yerine listeden. Sözlükler `import.meta.glob` ile **tembel** yüklenir (21 sözlük pakete gömülmez). `<html lang dir>` `hooks.server.ts`'de (`%kibo.lang%`, `%kibo.dir%`). Tüm hreflang + x-default. İlk ziyarette `navigator.languages` ile öneri bandı (zorla yönlendirme yok, tercih saklanır). Eski TR kök URL'leri için: kökte TR tercihli kullanıcıya `/tr/`'ye öneri.
7. **CSS RTL hazırlığı:** fiziksel `left/right/margin-left` → mantıksal (`inline-start` vb.).

## Faz B — Paylaşım Stüdyosu (en öne çıkan özellik)
Amaç: her sonuç bir “PnL kartı” gibi gösterilmek istenen bir medya olsun.
- **Öne çıkarma:** sonuç ekranında sekme yerine WPM'in hemen altında büyük birincil **“Paylaş”** düğmesi; PB'de otomatik konfeti + “Bu rekoru paylaş” vurgusu; kısayol `S`. Stüdyo tam ekran modal (`src/lib/components/share/ShareStudio.svelte`).
- **Şablonlar** (`src/lib/share/templates/*.ts`, ortak `drawFrame(ctx, t, data, media)` arayüzü): *Klasik* (mevcut kart), *Hype* (dev WPM, sayaç animasyonu), *Replay* (yazılan metin tuş günlüğünden canlı yeniden yazılır — rakiplerde yok), *Grafik* (WPM eğrisi çizilerek), *Rekor* (PB farkı “+12 wpm”), *Düello* (meydan okuma sonucu: sen vs rakip). Sonrası: sıralama rozeti (“TR #14”, “Günün #3'ü”) Faz D'den gelir.
- **Biçimler:** 1:1 (1080²), 9:16 (1080×1920, Story/Reels/TikTok), 16:9 (1200×675, X/Discord).
- **Arka plan:** hazır paket (~30 animasyon: prosedürel canvas/shader animasyonları + birkaç küçük WebM döngü — telif sorunu sıfır) + kullanıcı yüklemesi: görsel, GIF, video. Kırp/konumla, karartma, bulanıklık, vurgu rengi, çıkartmalar/emoji, kendi başlık metni.
- **Müzik:** hazır CC0 parçalar (MVP 5, sonra ~15; `static/share/music/` + PROVENANCE) + kullanıcı kendi ses dosyası; başlangıç noktası seçimi, ses düzeyi, fade in/out. Uyarı metni: “Yüklediğin içeriğin haklarından sen sorumlusun”.
- **Gizlilik/maliyet:** tüm işleme tarayıcıda; yüklenen medya **sunucuya gitmez**.
- **Kodlama:** `mediabunny` (WebCodecs; MP4 H.264+AAC çıktı, kullanıcı video/ses çözme) → MP4; `gifenc` Web Worker'da → GIF (≤ 6 sn, 15 fps, 480 px, sessiz); PNG mevcut yol. WebCodecs yoksa `MediaRecorder` WebM yedeği. GIF girdi çözme `ImageDecoder`, yoksa `gifuct-js`. İlerleme çubuğu + iptal.
- **Dağıtım:** `navigator.share({files})` (mobilde doğrudan TikTok/Instagram/WhatsApp), indir, kopyala, X/Reddit/WhatsApp/Telegram metin+link intent'leri. Hazır, dile göre yerelleşen kışkırtıcı metinler (“142 wpm. Sıra sende 👀”).
- Hazır paket dosyaları tembel yüklenir (stüdyo açılınca); ana sayfa paketi büyümez.

## Faz C — Test dilleri (~45 dil × 200/1k/5k/10k)
- **Kaynak:** hermitdave/FrequencyWords (OpenSubtitles, CC-BY-SA 4.0) — Monkeytype listeleri kopyalanmaz.
- `scripts/build-wordlists.ts`: indir → NFC → dile özgü harf regex'i (`scripts/lang-config.ts`: alfabe, `toLocaleLowerCase` locale'i, min/max uzunluk, ayrılacak eklemeler) → küfür filtresi (LDNOOBW, CC-BY) → tekrar/özel ad/kısaltma ayıklama → ilk N → `static/words/<lang>/<id>.json` + `version`. Diller paralel alt ajanlarla örneklenip gözden geçirilir.
- **Kimlikler** Monkeytype tarzı: `english`, `english_1k`, `english_5k`, `english_10k`, `turkish`, `turkish_1k`, `turkish_5k`, `turkish_10k`, `german`…; ek varyantlar: `turkish_f` yerine düzen ayrı ayar kalır; `english_doubled`/`code_javascript`, `code_python`, `code_sql` (anahtar kelime/tanımlayıcı listeleri, kendi yazdığımız), `turkish_proverbs`/`english_idioms` (kamu malı).
- **Manifest** `static/languages.json`: grup (ör. Turkish → 4 varyant), yazı yönü, bölünme kuralı, ascii-fold tablosu, varsayılan düzen.
- **Seçici:** Monkeytype benzeri ama daha iyi: aramalı modal (yerel ad + İngilizce ad + takma ad), grup/varyant çipleri, son kullanılanlar, favoriler; komut paleti entegrasyonu; mod çubuğunda dil adı tıklanabilir.
- **Motor genelleştirme:** `generator.ts` locale'i manifestten; `text.ts` grapheme bazlı karşılaştırma (`Intl.Segmenter`) ve dil başına `asciiFold`; `WordsView`/`Caret` RTL (`dir="rtl"`, caret konumu mantıksal); `validate-data.mjs` manifestten regex. Alıntılar: en, tr, de, fr, es, pt, it, ru için kamu malı (Gutenberg/Wikisource) setleri; diğer dillerde alıntı modu gizli.
- Klavye/ders/ısı haritası düzenleri şimdilik tr-q/tr-f/us (+ ders sistemi yalnız TR/EN); diğer dillerde ekran klavyesi gizlenir.

## Faz D — Supabase: hesaplar ve rekabet çekirdeği
- **Kurulum (Chrome ile ben, sen yalnız giriş/2FA):** Supabase projesi (EU Frankfurt) + ikinci proje staging; Google Cloud OAuth istemcisi, Discord uygulaması, GitHub OAuth uygulaması; e-posta girişi kodu hazır ama alan adı + SMTP (Resend/Brevo) gelene dek kapalı; Cloudflare Turnstile (e-posta formu ve anonim meydan okuma). Site URL ve redirect listesi: `kadirbxs.github.io/kibo/`, `localhost`. Gizli anahtarlar yalnız GitHub Secrets/Edge Function env'de.
- **Göç dosyaları** `supabase/migrations/` (PLAN v2 §7 modeli korunur, genişletilir): `profiles` (+ `avatar_path`, `country`, `xp`, `level`, `bio`, `links`), `results`, `test_tokens`, `personal_bests`, `leaderboard_entries(board, period_key, user_id, wpm, acc, result_id)` (global/ülke × all-time/günlük/haftalık × mod × dil × cihaz), `daily_challenges`, `badges`/`user_badges`, `follows`, `challenges`, `reports`, `rate_limits`, `keylogs` (90 gün). RLS: istemciden yalnız okuma + kendi profilinin izinli sütunları; yazmalar Edge Function'larla.
- **Edge Functions:** `start-test`, `submit-result` (yeniden üretim + istatistik yeniden hesaplama + makullük + rate limit → PB, liderlik, XP, rozet), `create-challenge`, `delete-account`, `export-data`.
- **Frontend:** `src/lib/supabase/{client,api,auth}.ts`, `stores/user.svelte.ts`; giriş modalı (4 sağlayıcı), `/auth/callback/` (PKCE), onboarding (kullanıcı adı `[a-z0-9_]{3,20}` + küfür/ayrılmış isim filtresi, ülke, avatar). Avatar: istemcide kırp → 256 px WebP ≤ 60 KB → Storage `avatars/<uid>.webp` (RLS: yalnız sahibi yazar). Hesapsız kullanım aynen serbest; girişte yerel PB/geçmiş özeti hesaba “doğrulanmamış” olarak alınabilir.
- **Sayfalar:** `/leaderboard/` (sekme: All-time/Günlük/Haftalık, filtre: mod, dil, cihaz, ülke; kendi sıranı sabit satırda gösterir), `/u/?name=` profil (statik host olduğu için sorgu parametreli prerender kabuk), `/settings/account/`, `/daily/`.
- **XP/rozet:** XP = doğrulanmış test süresi × doğruluk çarpanı; seviye eğrisi; rozetler (ilk 100 wpm, 7 gün seri, 10 dil, günlük top-10, meydan okuma kazanma…). Profil ve paylaşım kartında görünür.
- **Paylaşıma bağlanır:** sıralama rozeti, seviye, avatar şablonlarda.
- İşletim: `keepalive.yml`, `backup.yml` (şifreli artifact), `supabase.yml` (db push), `/privacy` güncellemesi (OAuth, avatar, tuş verisi).

## Faz E — Meydan okuma linki, arkadaşlar, canlı yarış
- **Meydan okuma:** her sonuç “Beni geç” linki üretir (`/challenge/?id=…`; hesapsız da: seed+mod+dil+tuş günlüğü `challenges` tablosuna anonim, rate limitli). Açan kişi aynı metni, paylaşanın **hayaletine** karşı yazar; bitişte Düello kartı → tekrar paylaşım (viral döngü). Paylaşım metinleri bu linki içerir.
- **Arkadaşlar:** takip et/takipçi, arkadaş sıralaması sekmesi, profilde son sonuçlar.
- **Canlı yarış odaları:** Supabase Realtime broadcast + presence (2–10 kişi), oda kodu/davet linki, geri sayım, 2 Hz ilerleme, bitiş sıralaması; sunucu sonucu yine `submit-result` ile doğrulanır. Hızlı eşleşme kuyruğu (aynı dil/mod) sonra.

## Faz F — 20 arayüz dili
- Diller: en, tr, de, es, fr, pt, it, ru, uk, pl, nl, ar (RTL), fa (RTL), hi, id, vi, ja, ko, zh, az (+ gerekirse sv).
- `scripts/i18n-sync.ts`: EN kaynak sözlükten eksik/değişen anahtarları bulur; çeviriler paralel alt ajanlarla (dil başına bir), `{placeholder}` ve çoğul (`Intl.PluralRules`) korunur. Sayı/tarih `Intl` ile. CI'da eksik anahtar = hata.
- Hukuk/yardım sayfaları (privacy, about) de çevrilir; her dilde hreflang. Faz A–E metinleri bittikten sonra yapılır (iki kez çeviri olmasın); arada yeni anahtarlar EN'e düşer.

## Faz G — Son kapı
- E2E (Playwright): test çöz, dil değiştir (TR/AR), paylaşım MP4/GIF üretimi, giriş akışı (staging), liderlik görünümü.
- Güvenlik: anon anahtarla `results` insert / `is_admin` update reddi, tekrar kullanılan jeton reddi, 400 wpm → flagged, Storage'a başkasının avatarını yazma reddi.
- Lighthouse ≥ 95, tuş gecikmesi < 16 ms, Supabase ücretsiz kota hesapları (DB 500 MB, Storage 1 GB, Realtime 200 bağlantı) README'de.

## Doğrulama
- Her faz: `npm run check`, `npx vitest run`, `npm run build`, headless Chrome (`--remote-debugging-port=9333`, build `/kibo/` altında `python -m http.server`) ile EN/TR/AR/mobil ekran görüntüleri; inceleme ajanı; deploy sonrası canlı URL kontrolü.
- Paylaşım: üretilen MP4'ün süre/ses kanalı, GIF boyutu (< 8 MB), PNG; Chrome + Firefox + mobil (Android) `navigator.share`.
- Diller: her dil için 200/1k/5k/10k dosya sayısı, regex doğrulama, 30 sn test çözümü (RTL dahil).
- Supabase: staging projesinde göçler + RLS testleri, 4 giriş sağlayıcısı canlıda denenir.
