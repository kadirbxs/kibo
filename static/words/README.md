# Kelime listeleri / Word lists

Dosyalar: `<kod>_<boyut>.json` (`{ language, name, version, words }`, sıklığa göre sıralı; küçük
boyut büyüğün ilk N kelimesidir) ve `manifest.json` (dil kaydı: kod, İngilizce kimlik, yerel ad,
yön, büyük/küçük harf yereli, boyutlar, doğrulama deseni). Uygulama manifesti derleme zamanında
içe aktarır (`src/lib/data/languages.ts`); dosyalar çalışma zamanında gerektikçe indirilir.

## İki kaynak, iki lisans / Two sources, two licences

| Dosyalar / Files | Kaynak / Source | Lisans / Licence |
| --- | --- | --- |
| `tr_200`, `tr_1k`, `en_200`, `en_1k` | Kibo için elle derlendi / hand-compiled for Kibo | Kibo'ya ait, tüm hakları saklıdır (kök `LICENSE`) / owned by Kibo, all rights reserved |
| Diğer tümü (tr/en 5k ve 10k dahil) / everything else (incl. tr/en 5k and 10k) | [wordfreq](https://github.com/rspeer/wordfreq) verisinden türetildi / derived from wordfreq data | **CC BY-SA 4.0** — bkz. / see [`LICENSE-wordfreq.md`](LICENSE-wordfreq.md) |

CC BY-SA yalnız kelime listesi verisine uygulanır, Kibo uygulama koduna değil.
CC BY-SA applies only to the word-list data, not to the Kibo application code.

## Türkçe

**Elle derlenen listeler** (`tr_200`, `tr_1k`, `en_200`, `en_1k`): genel dil bilgisine dayanarak
yaklaşık kullanım sıklığına göre sıralanmıştır; hiçbir dış sıklık listesi ya da başka yazma
sitesinin listesi kopyalanmamıştır. Kurallar: tümü küçük harf (Türkçe kurallarıyla: I→ı, İ→i),
yalnızca harf, tekrar yok, özel isim / kısaltma / argo yok; şapkalı harfli kelimeler bilinçli
olarak dışarıda. `*_200` her zaman `*_1k`'nın ilk 200 kelimesidir.

**Üretilen listeler** (diğer tüm dosyalar): `scripts/wordlists/build.py` wordfreq verisinden
üretir — NFC, dilin alfabesi/betiği (manifestteki `pattern`), küfür filtresi (LDNOOBW, CC BY 4.0),
Latin betikli dillerde İngilizce sızıntı filtresi, Zipf ≥ 1.5. Ardından her dil örneklenerek
elle incelendi; çöpler (özel ad, marka, İngilizce, kısaltma, parça, küfür)
`scripts/wordlists/exclude/<kod>.txt` listelerine yazılıp üreteç yeniden çalıştırıldı. JSON
dosyaları **elle düzenlenmez**. İncelemeyi geçemeyen boyut yayınlanmaz (`REVIEW_MAX`).

Yayın sınırları (inceleme): fa, ur, hi, bn, ta, id, ms, fil yalnız 200/1k/5k (10k kuyruğunda %11–20 çöp). Bilinen sınırlama: wordfreq Almancada ß'yi ss'ye katlar ("strasse", "weiss" — İsviçre yazımı); geri getirmek sözlük ister.

Dışarıda kalan diller: **Korece** (wordfreq Korece'yi biçimbirimlere böler: 는, 을, 하… — yazma
testi için kullanılamaz), **Vietnamca** (hece tabanlı; ikinci aşama), boşluksuz yazılan diller
(ja, zh, th…).

Doğrulama: `node scripts/validate-data.mjs` (manifest + her dil/boyut; desen manifestten).

Alıntılar (`static/quotes/`, yalnız tr ve en) kamu malı metinlerden, özgün dilinde seçilmiştir
(yazarları 1955'ten önce ölmüştür). Alıntısı olmayan dillerde alıntı modu gizlenir.

## English

**Hand-compiled lists** (`tr_200`, `tr_1k`, `en_200`, `en_1k`) were compiled by hand for Kibo,
ordered by approximate frequency from general language knowledge; no external frequency list and
no other typing site's list was used. Owned by Kibo (root `LICENSE`).

**Generated lists** (all other files) are produced by `scripts/wordlists/build.py` from wordfreq
data (CC BY-SA 4.0, see `LICENSE-wordfreq.md`): NFC, per-language alphabet/script filter, LDNOOBW
profanity filter, English-leak filter for Latin-script languages, then a manual review per language
whose removals live in `scripts/wordlists/exclude/<code>.txt` (never hand-edit the JSON). Korean is
excluded (wordfreq tokenises it into morphemes); Vietnamese and unspaced scripts are a later phase.
Validate with `node scripts/validate-data.mjs`.
