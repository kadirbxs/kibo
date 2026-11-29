# Kibo

Hızlı, sade, çok dilli yazma hızı testi — paylaşım, liderlik ve rekabet odaklı.

> Durum ve yol haritası: `PLAN.md` (Faz A–G, ilerleme listesi en üstte). Mimari: `docs/architecture.md`.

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
(`.github/workflows/deploy.yml`). Taban yol repo adından türetilir (`/kibo`).

Not: `kadirbxs.github.io` altındaki tüm Pages projeleri aynı kökeni (origin) paylaşır;
localStorage / IndexedDB / oturum belirteçleri ortaktır. Bu hesaba güvenilmeyen JS içeren
başka bir Pages projesi koymayın.

## Lisans

Tescilli — tüm hakları saklıdır (`LICENSE`). Kaynak kodun herkese açık görünmesi kullanım
izni vermez. Kelime listeleri ve alıntılar kendi klasörlerindeki lisans notlarına tabidir.
