# Tuşla

Türkçe ve İngilizce yazma hızı testi. Reklamsız, hızlı, F ve Q klavye desteğiyle.

> Durum: Faz 0 — iskelet. Yol haritası için `PLAN.md` dosyasına bakın.

## Geliştirme

```sh
npm install
npm run dev      # http://localhost:5173
npm test         # birim testleri (Vitest)
npm run check    # tip kontrolü
npm run build    # statik çıktı: build/
```

## Yayın

`main` dalına her push, GitHub Actions ile GitHub Pages'e otomatik yayınlanır
(`.github/workflows/deploy.yml`). Repo ayarlarında **Settings → Pages → Source: GitHub Actions** seçili olmalı.

## Lisans

Kod: MIT. Kelime listeleri (eklendiğinde): CC-BY-SA 4.0, `static/words/LICENSE`.
