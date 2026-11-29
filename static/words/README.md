# Kelime listeleri / Word lists

## Türkçe

`tr_200.json`, `tr_1k.json`, `en_200.json` ve `en_1k.json` dosyaları Kibo (eski adıyla Tuşla) için **elle derlenmiştir**. Kelimeler, genel dil bilgisine dayanarak yaklaşık kullanım sıklığına göre sıralanmıştır; `*_200` listesi her zaman `*_1k` listesinin ilk 200 kelimesidir.

- Hiçbir dış sıklık listesi kopyalanmamıştır (ör. FrequencyWords / OpenSubtitles türevleri **kullanılmadı**); başka yazma sitelerinin kelime listeleri de kullanılmamıştır.
- Kurallar: tümü küçük harf (Türkçe kurallarıyla: I→ı, İ→i), yalnızca harf, tekrar yok, özel isim / kısaltma / argo yok. Türkçe yazım TDK'ye göredir; şapkalı harf (â, î, û) içeren kelimeler bilinçli olarak dışarıda bırakılmıştır.
- Doğrulama: `node scripts/validate-data.mjs`

Alıntılar (`static/quotes/`) yalnızca kamu malı metinlerden, özgün dilinde (çeviri yok) seçilmiştir: yazarları 1955'ten önce ölmüştür.

**Lisans:** Elle derlenen bu listeler Kibo’ya aittir (bkz. kök `LICENSE`). İleride eklenecek, açık lisanslı derlemlerden türetilmiş listeler kendi lisans dosyasını taşır.

## English

The word lists in this folder were **compiled by hand** for Kibo (formerly Tuşla), ordered by approximate frequency from general language knowledge. No external frequency list (e.g. FrequencyWords) and no other typing site's word list was used. `*_200` is always the first 200 words of `*_1k`. Owned by Kibo (see root `LICENSE`); future lists derived from openly licensed corpora carry their own licence file. Quotes in `static/quotes/` are public-domain texts in their original language (authors died before 1955).
