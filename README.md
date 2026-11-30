# Barkodify — POS İptal & Tekrar Okutma Barkod Üretici

Mağaza kasasında (POS) iptal edilen bir işlemin ekran fotoğraflarını **%100 tarayıcı içinde** (`tesseract.js` WebAssembly OCR) okuyarak **Datalogic QuickScan QD2430 (2D Area Imager)** barkod okuyucunun telefon ekranından hatasız okuyabileceği yüksek kontrastlı barkod kartlarına dönüştüren sunucusuz (serverless) Progressive Web App (PWA).

## Özellikler

- **%100 Cihaz İçi OCR & Gizlilik:** Görseller ve fiş verileri hiçbir sunucuya gönderilmez; `tesseract.js` (`tur`, `OEM.LSTM_ONLY`) tamamen kullanıcının cihazında çalışır.
- **Sıralı Kuyruk (Sequential Queue):** Çoklu fiş fotoğrafları telefon belleğini yormamak için tek worker üzerinden sırayla işlenir ve her adım anlık ilerleme çubuğuyla gösterilir.
- **HTML5 Canvas Görüntü Ön İşleme:** POS monitör çekimlerindeki LCD moiré dalgalanmalarını ve parlamaları temizlemek için 1600–2000 px genişliğe ölçekleme, gri tonlama, 3×3 Gauss yumuşatma ve yerel adaptif kontrast artırma uygulanır (koyu tema ekranları otomatik terslenir).
- **Akıllı Fiş Ayrıştırma ve Sağlama:**
  - Satır sıra numarası, 13 haneli barkod, `%` KDV öncesindeki ürün adı, adet ve birim/satır fiyatlarını ayıklar.
  - Sadece sayısal alanlarda (`O->0`, `B->8`, `I/l->1`, `S->5` vb.) OCR karakter düzeltmesi yapar.
  - Eksik veya tutarsız adetleri `Math.round(lineTotal / unitPrice)` formülüyle otomatik hesaplar/doğrular.
  - EAN-13 checksum doğrulaması yapar; hatalı veya 13 haneden farklı barkodları kırmızı **"Hatalı / Kontrol Gerekli"** çerçevesiyle işaretler ve `CODE128` fallback ile yine okunabilir şekilde çizer.
  - Fiş altındaki genel toplam satırıyla (`7 x 14.199,93`) okunan ürünleri karşılaştırarak doğrulama özeti sunar.
- **Çoklu Fotoğraf Birleştirme & Eksik Satır Tespiti:** Kaydırılarak çekilen fotoğraflardaki kesişen satırları `${rowIndex}_${barcode}` bileşik anahtarıyla tekilleştirir (farklı satırlardaki aynı ürünleri silmez), sıra numarasına göre dizer ve atlanan satır varsa uyarır.
- **Kasa Okutmaya Özel Barkod Kartları:**
  - Telefon sistem genelinde Karanlık Mod kullansa bile barkod alanı her zaman saf `#FFFFFF` zemin, `#000000` keskin çizgiler (`shape-rendering="crispEdges"`) ve geniş quiet zone ile çizilir.
  - Adet `1` ise adet rozeti gösterilmez; `2` ve üzeri adetlerde barkod üzerinde dikkat çekici kırmızı **`X ADET`** uyarısı çıkar.
  - Kart üzerine dokunarak **Okutuldu** işaretlemesi / geri alma, satır içi düzenleme ve **Manuel Barkod Ekleme** modalı bulunur.
- **Sessiz Dokunsal Geri Bildirim:** Ses efekti kullanılmaz; destekleyen cihazlarda `navigator.vibrate` ve iOS dahil tüm cihazlarda 250 ms hafif `subtle-shake` CSS animasyonu tetiklenir.
- **PWA Desteği:** `vite-plugin-pwa` ile ana ekrana kurulabilir ve uygulama kabuğu + Tesseract önbelleklemesi ile çevrimdışı kullanıma hazırdır.

## Teknoloji Yığını

- **Framework:** Vite + React 19 + TypeScript
- **Stil:** Tailwind CSS v4 + Lucide React
- **OCR:** `tesseract.js` (WebAssembly)
- **Barkod:** `jsbarcode` (EAN-13 & CODE128 SVG)
- **PWA:** `vite-plugin-pwa` (Workbox)
- **Test:** Vitest

## Kurulum ve Geliştirme

> Gereksinim: **Node.js 20.19+** veya **22.12+**

```bash
# Bağımlılıkları yükle
npm install

# Geliştirme sunucusunu başlat
npm run dev

# Birim testlerini çalıştır
npm run test

# TypeScript tip kontrolü
npm run typecheck

# Production build al (dist/ klasörüne üretilir)
npm run build
```

## Yayınlama (Deploy)

Proje `vite.config.ts` içinde göreli taban yolu (`base: process.env.VITE_BASE_PATH ?? './'`) ve `public/.nojekyll` ile hem **GitHub Pages** hem **Vercel** için hazır yapılandırılmıştır:

- **GitHub Pages:** Repoda `.github/workflows/deploy.yml` iş akışı hazırdır. GitHub deposunda **Settings → Pages → Build and deployment → Source** seçeneğini **GitHub Actions** olarak seçtiğinizde `main` dalına her push sonrasında otomatik yayınlanır.
- **Vercel:** Depoyu Vercel'e bağladığınızda varsayılan Vite build komutu (`npm run build`) ve çıktı klasörü (`dist`) ile ek ayar gerekmeden yayına alınır.
