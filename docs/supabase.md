# Kibo — Supabase kurulum ve işletim kılavuzu

Backend tamamen isteğe bağlıdır: `PUBLIC_SUPABASE_URL` / `PUBLIC_SUPABASE_ANON_KEY` yoksa
`getSupabase()` null döner ve site hesapsız aynen çalışır.

## Dosyalar

| Yol | İçerik |
| --- | --- |
| `supabase/config.toml` | Auth (Google/Discord/GitHub açık, e-posta kapalı), redirect listesi, fonksiyon ayarları |
| `supabase/migrations/2026112900{01..07}00_*.sql` | base → username_rules → core → rls → rpc → storage_realtime → cron (tekrar çalıştırılabilir) |
| `supabase/functions/` | `start-test`, `submit-result`, `create-challenge`, `delete-account`, `export-data`, `_shared/` |
| `supabase/scripts/vendor-engine.mjs` | Deploy öncesi motoru `_shared/vendor/`'a kopyalar (aşağıda "Motor uyumu") |
| `supabase/tests/rls.sql` | Staging güvenlik denetimleri (psql) |
| `src/lib/supabase/` | İstemci: `client.ts`, `auth.ts`, `api.ts` + saf `boards.ts`, `username.ts`, `contracts.ts`, `compress.ts`, `avatar.ts` |
| `.github/workflows/supabase.yml`, `keepalive.yml`, `backup.yml` | CI deploy, keepalive, şifreli yedek |

## 1. Proje oluşturma (dashboard)

1. supabase.com → New project → ad `kibo`, bölge **Central EU (Frankfurt)**, güçlü DB şifresi
   (parola yöneticisine; GitHub secret `SUPABASE_DB_PASSWORD`). Ücretsiz katmanda 2 proje var:
   ikincisi `kibo-staging` (göç/RLS denemeleri; Windows Home'da Docker yok).
2. Project Settings → General → **Reference ID** = `<ref>` (secret `SUPABASE_PROJECT_REF`).
3. Project Settings → API Keys: `anon`/publishable anahtar → `PUBLIC_SUPABASE_ANON_KEY`
   (gizli değil, RLS korur). `service_role`/secret anahtar **yalnız** Edge Function ortamında
   otomatik bulunur; frontend'e, repoya, Actions'a konmaz.
4. Account → Access Tokens → yeni token → secret `SUPABASE_ACCESS_TOKEN`.
5. Realtime → Settings → **"Allow public access" kapalı** (yalnız özel kanallar; oda politikası göçte).
6. Database → Extensions: `pg_cron` göçte açılır; açılamazsa "Bakım" bölümüne bakın.

## 2. Auth

Authentication → URL Configuration:

- **Site URL:** `https://kadirbxs.github.io/kibo/`
- **Redirect URLs:** `https://kadirbxs.github.io/kibo/auth/callback/`, `https://kadirbxs.github.io/kibo/`,
  `http://localhost:5173/auth/callback/`, `http://localhost:5173/`, `http://localhost:4173/kibo/auth/callback/`

İstemci PKCE kullanır (`flowType: 'pkce'`); dönüş `<base>/auth/callback/?code=…` → sayfa
`completeSignIn(url, base)` çağırır (`detectSessionInUrl` kapalı). Oturum anahtarı `kibo:auth`.

Tüm sağlayıcılarda geri dönüş (callback / redirect) adresi **aynıdır**:

```
https://<ref>.supabase.co/auth/v1/callback
```

| Sağlayıcı | Nerede | Ayar |
| --- | --- | --- |
| Google | console.cloud.google.com → APIs & Services → OAuth consent screen (External, yalnız `email`, `profile`, `openid` → doğrulama gerekmez) → Credentials → OAuth client ID (Web) | Authorized JavaScript origins: `https://kadirbxs.github.io`; Authorized redirect URIs: yukarıdaki callback. Onay ekranında `<ref>.supabase.co` görünür (özel auth alan adı ücretli). |
| Discord | discord.com/developers → New Application → OAuth2 | Redirects: callback. Kapsamlar istemcide `identify email`. |
| GitHub | github.com/settings/developers → New OAuth App | Homepage `https://kadirbxs.github.io/kibo/`, Authorization callback URL: callback. |

Client ID/secret'lar dashboard → Authentication → Providers'a girilir (ya da `supabase config push`
ile `SUPABASE_AUTH_EXTERNAL_{GOOGLE,DISCORD,GITHUB}_{CLIENT_ID,SECRET}` ortam değişkenlerinden).

**E-posta:** kod hazır (`signInWithEmail`), ama alan adsız Gmail-From DMARC'tan kalır →
Providers → Email **kapalı**. Alan adı + SMTP (Resend/Brevo) gelince: SMTP ayarları, Email açık,
Attack Protection → CAPTCHA = Turnstile (secret), istemcide `captchaToken`.

## 3. Sırlar

**GitHub Actions secrets** (repo → Settings → Secrets and variables → Actions):

| Ad | Kullanan |
| --- | --- |
| `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF` | `supabase.yml` (db push + functions deploy) |
| `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY` | `keepalive.yml`; ayrıca `deploy.yml` build adımına env olarak verilmeli |
| `SUPABASE_POOLER_URL` | `backup.yml` — Connect → **Session pooler** URI (`postgresql://postgres.<ref>:<şifre>@aws-0-eu-central-1.pooler.supabase.com:5432/postgres`) |
| `BACKUP_PASSPHRASE` | `backup.yml` (GPG simetrik; parola yöneticisinde de saklayın) |

**Edge Function sırları** (`supabase secrets set --project-ref <ref> KEY=value` ya da dashboard → Edge Functions → Secrets):

| Ad | Değer |
| --- | --- |
| `TOKEN_SECRET` | ≥ 32 karakter rastgele (`openssl rand -base64 48`) — jeton HMAC'i |
| `IP_HASH_SALT` | rastgele — rate limit için IP özeti (ham IP saklanmaz) |
| `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile secret (hesapsız meydan okuma) |
| `ALLOWED_ORIGINS` | `https://kadirbxs.github.io,http://localhost:5173` (boşsa bu varsayılan) |
| `WORDLIST_BASE_URL` | `https://kadirbxs.github.io/kibo` (boşsa bu) |

`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` Edge Runtime'da otomatik vardır.

**Turnstile:** dash.cloudflare.com → Turnstile → Add widget → hostname `kadirbxs.github.io`,
`localhost` → site key istemciye (gizli değil), secret key → `TURNSTILE_SECRET_KEY`.

**Frontend ortamı:** `client.ts` `import.meta.env.PUBLIC_SUPABASE_URL` okur. Vite bunu yalnız
`vite.config.ts`'e `envPrefix: ['VITE_', 'PUBLIC_']` eklenirse açar (ya da SvelteKit 3 `src/env.ts`
`defineEnvVars({ PUBLIC_SUPABASE_URL: { public: true, static: true }, … })` + `$app/env/public`).
Bağımlılık: `npm i @supabase/supabase-js@2.119.0` (2026-11-04) — kurunca
`src/lib/supabase/supabase-js-shim.d.ts` **silinmeli** ve `tests/unit/supabase/shared.test.ts`
içindeki `vi.mock('@supabase/supabase-js')` kaldırılabilir.

## 4. İlk dağıtım

CI (`supabase.yml`) main'e push'ta: `supabase link` → `db push --include-all` →
`node supabase/scripts/vendor-engine.mjs` → `functions deploy --use-api`. Sırlar yoksa atlar.
Elle (Docker gerekmez):

```bash
npx supabase@2.122.1 login
npx supabase@2.122.1 link --project-ref <ref>
npx supabase@2.122.1 db push
node supabase/scripts/vendor-engine.mjs
npx supabase@2.122.1 functions deploy --use-api
node supabase/scripts/vendor-engine.mjs --restore   # yerel kopyayı geri al
psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls.sql   # yalnız staging
```

Tipler: `npx supabase@2.122.1 gen types typescript --project-id <ref> > src/lib/supabase/database.types.ts`.

## 5. Veri modeli ve güvenlik özeti

- **profiles** (kayıtta tetikleyiciyle; `username` onboarding'de `set_username` RPC'siyle, 30 günde
  bir değişir, hız sınırlı, biçim/ayrılmış/küfür denetimi). İstemci yalnız `display_name, country,
  keyboard_layout, avatar_path` günceller (sütun GRANT'ı + RLS; `avatar_path` CHECK ile yalnız kendi nesnesi).
- **results / personal_bests / leaderboard_entries / user_badges / challenges / keylogs / test_tokens**:
  istemciden yazma YOK; Edge Function'lar service_role ile yazar. Herkes yalnız `verified` sonuçları
  okur; `results.seed` sütununa GRANT yok (bugünün günlük metni sızmasın).
- **daily_challenges**: tohum `start-test`'te sunucuda rastgele üretilir; RLS ile gün bitene (UTC) kadar okunamaz.
  Kullanıcı başına günde tek jeton (kısmi unique index) + tek sonuç (`unique(user_id, daily_date)`).
- **follows** sahibi ekler/siler (≤ 2000); **reports** girişli kullanıcı kendi adına (20/saat), admin günceller.
- **rooms/room_players**: yalnız üyeler okur; `create_room/join_room/leave_room/start_room` RPC'leri,
  ≤ 5 oyuncu; Realtime `room:<KOD>` özel kanalı yalnız üyelere (realtime.messages politikası).
- **Storage `avatars`**: public okuma; yazma yalnız `<uid>.webp`, ≤ 100 KB, `image/webp`.
- Liderlik: tahtalar `time15|time60|words25` × dil × `200|1k` × `desktop|mobile` + `daily-<dil>-<cihaz>`;
  periyot `all | day:YYYY-MM-DD | week:YYYY-Www` (UTC). Giriş için ≥ 10 doğrulanmış test, ≥ %75 doğruluk,
  noktalama/sayı/ASCII-tolere hariç. `leaderboard()` RPC'si sayfa + çağıranın kendi sırasını döndürür.

### Doğrulama (submit-result)

İmza → atomik jeton tüketimi (tek kullanım, 1 saat) → kelime listesi yayındaki siteden (`WORDLIST_BASE_URL`,
sürüm eşleşmezse `stale_client`) → metin tohumdan yeniden üretilir → günlük `TypingSession`'a yeniden
oynatılır (doğru/yanlış istemciden alınmaz) → sunucu değerleri yazılır. Şüpheler: wpm > 300, beyan
farkı, jeton→gönderim süresi testten kısa, tuş aralığı varyasyonu < 0.1 → `flagged`; tekrarlı aralık
ve toplu girdi (IME) → `review`. Nedenler DB'de (`flag_reasons`), istemciye verilmez.
Dürüst tanım: kararlı bir hileci "insan gibi" günlük üretebilir → ≥ 10 test şartı + bildir + admin kuyruğu.

## 6. Motor uyumu (önerilen motor değişiklikleri — `src/lib/engine` bu işte değiştirilmedi)

1. **Uzantılı import'lar:** motor `./types` gibi uzantısız import kullanıyor; Deno çözmez. Şimdilik
   `vendor-engine.mjs` deploy öncesi kopyalayıp `.ts` ekliyor. Kalıcı: motorda `./types.ts` +
   tsconfig `allowImportingTsExtensions` (ya da `rewriteRelativeImportExtensions`); o zaman vendor
   adımı yalnız "functions dizini dışı dosya" sorunu için kalır.
2. **Metin hazırlığı motora:** `prepareTest` (`components/test/helpers.ts`) metin üretim sırasını
   (ilk 100 kelime, 50'şer ek parti) tanımlıyor; sunucu bunu `_shared/verify.ts regenerate`'te
   yineliyor (eşitlik testle korunuyor: `tests/unit/supabase/verify.test.ts`). Önerilen:
   `engine/prepare.ts` (`prepareWords(cfg, data)`), UI ve sunucu ortak kullanır.
3. **Sunucu modu için UI:** test başlarken `startTest()` jetonundaki `seed` + `config`
   (`testConfigFromServer`) kullanılmalı; aksi halde metin eşleşmez.
4. Dil başına `caseLocale` kayıttan geliyor; sunucu `languages.ts`'i de vendor'lar — yeni dil kaydı
   deploy'la sunucuya geçer.

## 7. Bakım

pg_cron işleri (`20261129000700_cron.sql`): her gün 03:17 UTC `private.maintenance()` — tuş günlükleri
90 gün, süresi dolan meydan okumalar (30 gün), jetonlar, rate_limits, eski günlük/haftalık liderlik
periyotları, terk edilmiş odalar; 00:05 UTC dünün `daily_top10` rozetleri. pg_cron yoksa:
`curl -X POST "$URL/rest/v1/rpc/run_maintenance" -H "apikey: $SERVICE_KEY" -H "Authorization: Bearer $SERVICE_KEY"`
(service_role; yalnız güvenli bir zamanlayıcıda, ör. ayrı private repo Actions).

**Keepalive:** ücretsiz proje 7 gün istek almazsa **otomatik duraklar** (veri kalır, dashboard'dan
"Restore" gerekir). `keepalive.yml` Pzt/Per 06:23 UTC `badges` tablosunu sorgular. GitHub, 60 gün
commit olmayan repoda zamanlanmış iş akışlarını kapatır → ayda bir commit/elle çalıştırma.

**Yedek:** ücretsiz katmanda otomatik yedek yok. `backup.yml` Pazar 02:41 UTC session pooler üzerinden
`pg_dump -Fc` (public, private, auth, storage meta) → GPG AES256 → 30 günlük artifact. Geri yükleme:
`gpg -d kibo-YYYYMMDD.dump.gpg > k.dump && pg_restore --no-owner -d "$STAGING_DB_URL" k.dump`.
Storage nesneleri (avatarlar) dump'a girmez; kayıpları kabul edilebilir (kullanıcı yeniden yükler).

## 8. Ücretsiz katman kota hesabı

| Kaynak | Sınır | Tahmin |
| --- | --- | --- |
| DB | 500 MB | sonuç satırı + dizinler ≈ 0,8 KB → 300k sonuç ≈ 240 MB; tuş günlüğü yalnız PB/günlük/inceleme (~3 KB, 90 gün); liderlik upsert'li (kullanıcı × tahta × periyot), eski günlük/haftalık periyotlar silinir. `results` 300k'yı geçince eski doğrulanmamışları/eski sonuçları arşivleme planı. |
| Storage | 1 GB | avatar ≤ 60 KB → ~16k kullanıcı |
| Egress | 5 GB/ay | avatar 60 KB (CDN önbellekli, `cacheControl 3600`), liderlik sayfası ~10 KB, submit ~5 KB → ~300k sayfa görüntüleme/ay |
| Realtime | 2M mesaj/ay, 200 eşzamanlı bağlantı | ilerleme kelime bitişinde: 60 sn × ~1,5 mesaj × 5 oyuncu × 5 alıcı ≈ 2,3k mesaj/yarış → ~850 yarış/ay |
| Edge Functions | 500k çağrı/ay | test başına 2 çağrı → ~250k sunucu doğrulamalı test/ay |
| Projeler | 2 | prod + staging (ikisi de 7 günde duraklar; staging'i de keepalive'a ekleyin ya da gerektiğinde açın) |

## Açık sorular

- ASCII-tolere ve noktalamalı sonuçlar için ayrı tahta isteniyor mu (şimdilik dereceli değil)?
- Günlük meydan okuma ayarı sabit `time 60` + `1k` (yoksa `200`); dil başına farklı mod istenir mi?
- 10 doğrulanmış test eşiğine ulaşınca önceki PB'ler liderliğe geri doldurulsun mu (şimdilik yalnız sonrakiler)?
- Cihaz (desktop/mobile) istemci beyanı; sunucu doğrulayamaz.
