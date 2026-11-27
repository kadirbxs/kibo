# Yazma Hızı Sitesi — Uygulama Planı (v2, eleştiri turu sonrası)

## Bağlam

Monkeytype ve 10fastfingers'ın güçlü yanlarını birleştiren, üzerine yeni özellikler ekleyen, tasarımı özgün ve daha iyi bir yazma hızı sitesi. **GitHub Pages** üzerinde ücretsiz yayın; hesap / liderlik / günlük meydan okuma için **ücretsiz Supabase**. GitHub ve Supabase kurulumlarını **Claude in Chrome ile ben yaparım**; kullanıcı yalnızca giriş/şifre/2FA adımlarını yapar. Arayüz ve testler **TR + EN**, yeni dil eklemeye hazır mimari. Domain şimdilik yok (`<kullanıcı>.github.io`), ileride ~10$/yıl.

Çalışma dizini boş: `C:\Users\Kadir\Desktop\type`.

Hukuki çizgi: Monkeytype (GPL-3) kodu, adı, logosu, temaları ve kelime listeleri kopyalanmaz; tasarım ve kod özgün.

**Temel strateji:** Backend gerektirmeyen her özellik önce çıkar (sıfır backend riski, en çok değer), hesaplar ve sosyal özellikler sonra gelir. Her faz sonunda site canlıdadır.

---

## 1. Rakip analizi

| Alan      | Monkeytype                  | 10fastfingers     | Bizim site                                                                 |
| --------- | --------------------------- | ----------------- | -------------------------------------------------------------------------- |
| Modlar    | time/words/quote/zen/custom | 1 dk top-200/1000 | Hepsi + günlük meydan okuma + zayıf tuş modu + kaçırılan kelimeler tekrarı |
| Görünüm   | Minimal, çok tema           | Eski, reklamlı    | Özgün minimal tasarım, odak modu, reklamsız                                |
| Analiz    | WPM/raw/hata grafiği        | Basit             | + tuş ısı haritası, bigram analizi, ilerleme paneli, replay, PB hayaleti   |
| Öğrenme   | Yok                         | Ders sistemi      | Q ve **F klavye** dersleri, adaptif antrenman, otomatik düzen tespiti      |
| Türkçe    | İkincil                     | Var               | Birinci sınıf: doğru İ/ı, F klavye, ASCII-tolere modu, TR alıntılar        |
| Mobil/PWA | Kısıtlı                     | Zayıf             | Duyarlı tasarım, ayrı mobil sıralama, çevrimdışı PWA                       |

---

## 2. Teknoloji yığını

- **SvelteKit + Svelte 5 + TypeScript**, `adapter-static`.
  - Statik rotalar (ana sayfa, `/learn/*`, `/about`, `/privacy`, `/leaderboard` kabuğu, `/en/...`) **prerender** edilir → gerçek 200 yanıtı, SEO ve link önizlemeleri çalışır.
  - `404.html` SPA fallback **yalnızca** `/u/[username]` gibi dinamik rotalar için.
- **Stil:** Saf CSS + CSS değişkenleri (tema = değişken seti).
- **Grafik:** `uPlot`.
- **Yerel depolama:** ayarlar `localStorage`, geçmiş + tuş günlükleri **IndexedDB** (`idb-keyval`).
- **Backend:** Supabase, **EU (Frankfurt) bölgesi** (KVKK/GDPR).
- **i18n:** Tipli sözlükler (`tr.ts`, `en.ts`) + URL önekli diller: `/` = TR, `/en/` = EN, `hreflang` etiketleri.
- **Test:** Vitest + Playwright. **Hata izleme:** Sentry ücretsiz katman (Faz 1'den itibaren). **Analitik:** GoatCounter (çerezsiz → onay bandı gerekmez).
- **PWA:** `@vite-pwa/sveltekit`, "yeni sürüm var, yenile" bildirimi; Supabase çağrıları asla önbelleğe alınmaz.
- **CI/CD:** GitHub Actions: lint + typecheck + test + build + `actions/deploy-pages`; ayrı iş: `supabase db push` + `functions deploy` (access token secret).
- Repo adı önerisi: `<kullanıcı>.github.io` (kök URL, `base` ayarı gerekmez).

---

## 3. Proje yapısı

```
src/lib/
  engine/          # Saf TS, UI'dan bağımsız, hem tarayıcıda hem Edge Function'da çalışır
    rng.ts           # mulberry32 seed'li RNG (asla Math.random)
    generator.ts     # kelime/alıntı/zayıf-tuş metin üretimi; GENERATOR_VERSION
    session.ts       # test durumu: kelimeler, girilen, doğru/yanlış/ekstra/eksik
    stats.ts         # wpm, raw, accuracy, consistency, saniyelik seri
    keylog.ts        # [ms, char|BKSP, ok] günlüğü, sıkıştırma
    input.ts         # girdi normalizasyonu (composition, Android 229, diff)
    layout.ts        # Q/F düzen tanımları + otomatik tespit
  components/      # TypingArea, Caret, WordsView, ResultScreen, ResultChart,
                   # KeyboardHeatmap, CommandPalette, ThemePicker, LessonView ...
  stores/          # settings, theme, user, history (IndexedDB)
  supabase/        # client.ts, api.ts, database.types.ts (supabase gen types)
  i18n/  themes/
src/routes/
  [[lang=lang]]/ +page, daily/, leaderboard/, learn/[lesson]/, stats/, settings/,
                 about/, privacy/, auth/callback/
  u/[username]/
static/words/ (TR/EN 200/1k/5k/10k + LICENSE-wordlists CC-BY-SA)  quotes/  fonts/  sounds/
scripts/build-wordlists.ts
supabase/migrations/*.sql
supabase/functions/start-test/ submit-result/ delete-account/ _shared/(engine kopyası/import)
.github/workflows/deploy.yml  supabase.yml  keepalive.yml  backup.yml
tests/unit/  tests/e2e/
```

---

## 4. Yazma motoru (en kritik parça)

**Girdi işleme:**

- Görünmez `<input>`; `autocomplete/autocorrect/autocapitalize/spellcheck = off`.
- `compositionstart/end` desteklenir; `isComposing` sırasında girdi yok sayılır (â/î/û ölü tuşlar, IME).
- Android (keyCode 229): olaya güvenilmez; input değeri bir önceki değerle karşılaştırılır (diff). Silmeyi algılamak için gözcü karakter kullanılır.
- Zaman damgası: `event.timeStamp`.
- Kısayollar: Tab/Esc hızlı yeniden başlatma, Ctrl+Backspace kelime silme.

**Metin kuralları:**

- Karşılaştırma **birebir ve büyük/küçük harfe duyarlı** (NFC normalize).
- `toLocaleLowerCase('tr')` yalnızca kelime listesi hazırlarken kullanılır. Not: varsayılan `'İ'.toLowerCase()` iki karakter döner.
- Alıntılar klavyeyle yazılabilir karakterlere normalize edilir: ’→', “”→", …→..., tireler.
- **ASCII-tolere modu** (ayar): ı→i, ş→s gibi karşılıklar kabul edilir. US klavyeli TR kullanıcılar için; liderlikte ayrı işaretlenir.

**İstatistik tanımları (kesin):**

- Zamanlayıcı ilk tuşta başlar. Kelime modu, son kelimenin son karakterinde biter (boşluk gerekmez).
- WPM = (doğru kelimelerin karakterleri + aralarındaki boşluklar) / 5 / dakika.
- Raw = süre boyunca basılan tüm karakter tuşları (silinenler dahil) / 5 / dakika.
- Doğruluk = doğru tuş vuruşu / toplam karakter vuruşu.
- Tutarlılık = `100 · (1 − tanh(c + c³/3 + c⁵/5))`, burada c = saniyelik raw WPM'in varyasyon katsayısı.
- 10FF kategorisi ayrıca kendi "doğru kelime sayısı/dk" metriğini gösterir.

**Render ve kayıt:**

- Render: yalnızca aktif kelime güncellenir; caret `transform` ile konumlanır; 3 satırlık görünüm. Hedef: tuştan ekrana < 16 ms.
- Tuş günlüğü yerelde IndexedDB'ye yazılır → replay, PB hayaleti ve ısı haritası backend olmadan çalışır.
- Determinizm: `rng.ts` + versiyonlu kelime listeleri. Her sonuç `wordlist_version` ve `generator_version` saklar.

---

## 5. Özellik kataloğu

### 5.1 Çekirdek (Monkeytype paritesi)

- Modlar: süre (15/30/60/120/özel), kelime (10/25/50/100/özel), alıntı (kısa/orta/uzun), zen, özel metin.
- Seçenekler: noktalama, sayılar, zorluk (normal/uzman/usta), hataya durma (harf/kelime), kör mod, güven modu.
- Sonuç ekranı:
  - WPM, raw, doğruluk, tutarlılık, karakter dökümü
  - saniyelik WPM/raw/hata grafiği
  - PB rozeti
  - tekrar / sonraki / aynı metin seçenekleri
- Canlı WPM/doğruluk/ilerleme göstergeleri ve pace caret (PB/ortalama/özel).
- Komut paleti (`Ctrl+K`): tüm ayarlar klavyeden.
- Görünüm ayarları:
  - yazı tipi ve boyutu
  - caret stili ve yumuşaklığı
  - tuş sesleri
  - ekran klavyesi
  - 15–20 özgün hazır tema

### 5.2 10fastfingers'tan

- Klasik **1 dk top-200 / top-1000** testi (ayrı kategori).
- Ders sistemi ve yarış ruhu: dersler Faz 2'de, günlük meydan okuma Faz 3'te.

### 5.3 Farklılaştırıcılar

**Backend gerektirmeyenler (Faz 2'de çıkar):**

1. **Tuş ısı haritası + bigram analizi** (Q ve F klavye görseli).
2. **Adaptif zayıf tuş modu:** zayıf tuş ve bigram'ları içeren gerçek kelimelerle test.
3. **Kaçırılan kelimeler tekrarı:** aralıklı tekrarla.
4. **Replay** ve **PB hayaletine karşı yarış.**
5. **Q + F klavye dersleri:** parmak renkli ekran klavyesi, ders başına hedefler.
6. **Otomatik düzen tespiti:** `event.code` ile yazılan karakter karşılaştırılarak F/Q algılanır ve önerilir.
7. **İlerleme paneli:**
   - WPM zaman grafiği
   - seri (streak)
   - aktivite takvimi
   - hedefler
8. **Odak modu:** yazarken arayüz solar.
9. **Erişilebilirlik:**
   - disleksi dostu yazı tipi
   - renk körü temalar
   - azaltılmış hareket
   - tam klavye navigasyonu
   - ARIA
10. **Paylaşım kartı:** sonucu canvas ile PNG yapar.

**Backend gerektirenler (Faz 3):** 11. **Günlük meydan okuma:** dil başına tek metin; sayılan tek deneme, pratik o denemeden sonra açılır. Wordle tarzı paylaşım. 12. **Global ve günlük liderlik tabloları:** masaüstü ve mobil ayrı; ASCII-tolere ayrı. 13. **Herkese açık profiller** ve PB'ler.

**v1 sonrası (bilinçli ertelenenler):**

- canlı yarış odaları
- XP/başarımlar
- tema editörü
- kod modu
- sertifika
- alıntı önerme
- yerel geçmişi hesaba senkronlama
- **sınıf/öğretmen grupları** (F klavye okullarda öğretiliyor; boş bir niş)

---

## 6. Tasarım yönü

- İsim ve logo Faz 0'da birlikte seçilir. Öneriler: Tuşla, Klavyo, Akış.
- Ana sayfa tek ekrana odaklı: üstte ince mod çubuğu, ortada metin, altta ipuçları. Reklam ve açılır pencere yok.
- Tipografi:
  - metin için monospace (JetBrains Mono / Roboto Mono / IBM Plex Mono, hepsi OFL)
  - arayüz için Inter
  - fontlar self-host
- Yumuşak caret ve satır geçişleri; sonuç ekranında sayı animasyonu; `prefers-reduced-motion` desteklenir.
- Varsayılan koyu tema, otomatik açık/koyu; tüm temalar WCAG AA kontrastında.
- Mobilde tek sütun düzen.
- Ses paketleri yalnızca açık lisanslı (CC0) kaynaklardan.

---

## 7. Supabase: veri modeli, güvenlik, işletim

**Tablolar** (`supabase/migrations/`):

- `profiles(id → auth.users ON DELETE CASCADE, username, display_name, avatar_url, country, keyboard_layout, is_admin, username_changed_at, created_at)`
  - username: yalnızca `[a-z0-9_]{3,20}`, `lower(username)` üzerinde unique index
  - ayrılmış isimler listesi ve TR+EN küfür filtresi (leetspeak ve İ/ı varyantları dahil)
- `test_tokens(id, user_id, seed, mode, issued_at, used)`: sunucunun verdiği başlangıç jetonları.
- `results(id, user_id, mode, mode2, language, flags, platform(desktop|mobile), ascii_tolerant, wpm, raw, accuracy, consistency, char_stats, duration, wordlist_version, generator_version, daily_date, status(verified|flagged|review), created_at)`
  - `UNIQUE(user_id, daily_date)`
- `keylogs(result_id, data)`: yalnızca PB ve günlük sonuçlar için, **90 gün saklama** (biyometrik veri olabilir).
- `personal_bests` ve `leaderboard_alltime` / `leaderboard_daily` **gerçek tablolar**; view değil (performans ve RLS netliği). Yalnızca `submit-result` günceller.
- `daily_challenges(date, language, seed)` — seed tarihten türetilmez, sunucuda rastgele üretilir ve gün bitene kadar gizlidir (RLS ile okunamaz). Metin yalnızca `start-test` jetonuyla açılır, böylece önceden ezberlenemez. `reports(...)` vb.: `reports(result_id, reporter, reason)`, `rate_limits(key, window, count)`.

**RLS:**

- `profiles`: herkes okur; sahibi yalnızca `display_name/country/keyboard_layout` sütunlarını güncelleyebilir (sütun bazlı GRANT). Username değişimi RPC ile yapılır (hız sınırlı).
- `results`, `personal_bests`, `leaderboard_*`: herkes yalnızca `status='verified'` satırları okur. **İstemciden insert/update yok.**

**Edge Functions:**

- `start-test`:
  - imzalı jeton ve seed verir, sunucu başlangıç zamanını kaydeder
  - günlük meydan okumada kullanıcı başına bir jeton
- `submit-result`:
  - jetonu doğrular (tek kullanımlık; gerçek geçen süre ≈ test süresi)
  - metni seed + versiyonlardan yeniden üretir, tuş günlüğünden istatistikleri yeniden hesaplar ve istemcinin gönderdiğiyle karşılaştırır
  - makullük kuralları: WPM > 300, insan dışı düzenli tuş aralıkları, süre tutarsızlığı
  - hız sınırı (`rate_limits` tablosu, kullanıcı + IP)
  - PB ve liderlik tablolarını günceller
- `delete-account`: auth kullanıcısını siler (service role); cascade ile tüm veri gider.

**Hile caydırıcılığı (dürüst tanım):** Kararlı bir hileci sahte ama "insan gibi" bir tuş günlüğü üretebilir. Bu yüzden ek katmanlar var:

- Liderliğe giriş için en az 10 doğrulanmış test gerekir.
- "Bildir" butonu ve admin inceleme kuyruğu bulunur.
- Zen, özel metin ve kod modlarında liderlik yoktur.
- Sertifika v1'de yok.

**Auth:**

- Başlangıçta yalnızca **GitHub OAuth**. Supabase'in dahili e-postası gerçek kullanıcılara gitmiyor.
  - GitHub OAuth uygulamasının callback adresi `https://<ref>.supabase.co/auth/v1/callback` olur.
  - Supabase'de Site URL github.io adresi olur; redirect izin listesine github.io ve `localhost` eklenir.
  - PKCE akışı ve `/auth/callback` rotası kullanılır.
- Google OAuth ve e-posta (Resend/Brevo ücretsiz SMTP + Cloudflare Turnstile) sonra eklenir.
- Hesapsız kullanım tamamen serbest.

**İşletim:**

- **Keepalive:** `keepalive.yml` haftada iki kez REST ile gerçek bir tabloyu sorgular. GitHub, 60 gün commit olmazsa zamanlanmış iş akışlarını kapatır; bunu README'de belirt ve aylık otomatik boş commit ekle.
- **Yedek:** ücretsiz katmanda yedek yok. `backup.yml` haftalık `pg_dump` alır, şifreli artifact olarak saklar; public repoya **asla** commitlenmez.
- **Migration akışı:**
  - SQL dosyaları repo'da
  - `supabase.yml` main'e push'ta `db push` çalıştırır
  - tipler `supabase gen types` ile üretilir
  - Windows Home'da Docker yoksa ikinci ücretsiz Supabase projesi staging olarak kullanılır
- **Gizlilik (KVKK/GDPR):**
  - `/privacy` sayfası: tuş zamanlama verisi açıkça belirtilir
  - veri dışa aktarma (JSON) ve hesap silme profil ayarlarında
  - çerezsiz analitik

**Kurulum (Claude in Chrome ile ben yaparım):**

- Supabase projesini oluştururum (EU bölgesi).
- Auth ayarlarını ve URL'leri yaparım.
- GitHub OAuth uygulamasını oluşturup Supabase'e bağlarım.
- Access token oluşturup GitHub Secrets'a eklerim.
- Repo ve Pages ayarlarını yaparım.

Kullanıcı yalnızca oturum açar ve 2FA onaylar. `service_role` anahtarı yalnızca Edge Function ve CI secret'ında durur, asla frontend'e veya repoya girmez.

---

## 8. İçerik ve lisanslar

- **Kelime listeleri:**
  - kaynak: FrequencyWords (OpenSubtitles, CC-BY-SA 4.0) ve/veya Leipzig Corpora (CC-BY)
  - `scripts/build-wordlists.ts` ile temizlenir: küfür, özel isim ve kısaltma ayıklanır, ardından elle gözden geçirilir
  - türev olduğu için `static/words/LICENSE` CC-BY-SA 4.0 ve atıf taşır; uygulama kodu ayrı lisanslıdır (MIT önerisi)
- **Alıntılar:**
  - TR: ölümünden 70+ yıl geçmiş yazarlar
  - EN: hem ABD'de hem TR/AB'de kamu malı olan eserler
  - çeviri kullanılmaz (çevirmen telifi var); her alıntı kaynak ve yazar bilgisiyle saklanır
- **Fontlar** OFL, **sesler** CC0; `about` sayfasında tüm atıflar listelenir.
- **Yeni dil ekleme:** wordlist JSON + i18n dosyası + manifest girişi + layout tanımı. README'de tek sayfalık rehber olarak anlatılır.

---

## 9. Yol haritası

**Faz 0: Kurulum**

- İsim ve logo seçimi, `git init`, SvelteKit iskeleti, ESLint/Prettier, Vitest, Playwright, Sentry.
- Claude in Chrome ile GitHub reposu oluşturulur, Pages ayarı "Source: GitHub Actions" yapılır.
- `deploy.yml` ile ilk sayfa canlıya çıkar.

**Faz 1: Çekirdek test (v0.1, hesapsız)**

- `engine/*` ve birim testleri.
- Ana ekran, tüm modlar, sonuç ekranı, grafik, ayarlar, temalar, komut paleti.
- TR/EN arayüz ve URL'ler, kelime listeleri, alıntılar.
- Yerel geçmiş ve PB'ler (IndexedDB), `/privacy` ve `/about` sayfaları.

**Faz 2: Backend'siz farklılaştırıcılar (v0.2)**

- Isı haritası, bigram, zayıf tuş modu, kaçırılan kelimeler tekrarı, replay, PB hayaleti.
- Q/F dersleri, düzen tespiti, ilerleme paneli, odak modu, paylaşım kartı, PWA.

**Faz 3: Hesaplar ve rekabet (v0.3 → v1.0)**

- Supabase kurulumu (Chrome ile), migration'lar ve RLS.
- GitHub OAuth, profiller ve username kuralları.
- `start-test`, `submit-result` ve `delete-account` fonksiyonları.
- Liderlik tabloları, günlük meydan okuma, bildir/inceleme kuyruğu.
- Keepalive, yedek ve CI migration'ları.

**Faz 4: Cila (v1.0)**

- Erişilebilirlik denetimi ve Lighthouse ≥ 95.
- SEO: prerender, hreflang, locale başına statik OG görseli.
- README ve katkı rehberi; isteğe bağlı domain.

**v1 sonrası:** canlı yarış odaları (Realtime; anonim giriş, özel kanallar + RLS, ilerleme 1–2 Hz; ücretsiz kota ~2M mesaj/ay), e-posta girişi, XP/başarımlar, tema editörü, kod modu, sınıf grupları, yeni diller.

---

## 10. Doğrulama

- **Birim testleri (Vitest):**
  - WPM, raw, doğruluk ve tutarlılık bilinen girdilerle
  - kelime modu bitişi, geri silme kuralları, İ/ı/I/i durumları, ASCII-tolere eşlemeleri
  - aynı seed ve versiyonla aynı metin üretilmesi
  - `submit-result` doğrulayıcısının sahte günlükleri ve yanlış istatistikleri yakalaması
- **E2E testleri (Playwright):**
  - gerçek tuş simülasyonuyla 15 saniyelik test ve beklenen sonuç değerleri
  - hızlı yeniden başlatma, tema ve dil değişimi
  - mobil viewport'ta input diff yolu
  - prerender rotalarının 200 döndüğü
- **Güvenlik testleri:**
  - anon anahtarla `results` tablosuna insert ve `profiles.is_admin` güncelleme denemeleri reddedilmeli
  - jetonsuz veya yeniden kullanılan jetonla gönderim reddedilmeli
  - 400 WPM gönderimi `flagged` olmalı
  - günlük meydan okumada ikinci deneme reddedilmeli
- **Canlı kontrol:** her deploy sonrası Claude in Chrome ile canlı URL'de test çözülür, konsol okunur, giriş akışı denenir, ekran görüntüsü alınır.
- **Gerçek cihaz:** Android Gboard ve iOS klavyesinde, ayrıca F klavyeyle (Windows'ta düzen değiştirerek) elle test.
- **Performans:** Lighthouse ≥ 95; DevTools Performance ile tuş gecikmesi < 16 ms.
