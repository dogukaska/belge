# Belge Tarayıcı

Kamerayla tara veya galeriden görsel seç. Sayfa köşelerini ve görünümü önizlemede düzenleyip PDF olarak indir. [Belge Tarayıcı’yı aç](https://dogukaska.github.io/belge/)

- **Belge** kipinde bir veya daha fazla sayfayı PDF ya da görsel olarak indir.
- **Kitap** kipinde sayfaları sırayla ekle. İlk sayfayı ön kapak veya iç sayfa olarak seç. Son sayfayı arka kapak yapabilir, **Arka kapağı iç sayfa yap** ile seçimi geri alabilirsin. Kitabı PDF olarak indir veya EPUB’a dönüştür.
- PDF hazır olduğunda **PDF Küçült’te aç** ile dosyayı yeniden seçmeden devam edebilirsin. Aktarım engellenirse indirdiğin PDF’i küçültme aracında seç.

## PDF araçları

- Sayfaları sırala, döndür veya sil. PDF’leri birleştir. [PDF Düzenle](https://dogukaska.github.io/belge/pdf/) · [PDF Birleştir](https://dogukaska.github.io/belge/pdf/?arac=birlestir)
- Boyutu küçült, kenarları kırp, sayfaları ayır, numara veya filigran ekle, form doldur, görsel imza ekle ya da baskı düzeni hazırla. [PDF araçları](https://dogukaska.github.io/belge/pdf-araclari/?arac=kucult)
- Taramayı aranabilir yap, metni veya sayfaları görsel olarak çıkar. [OCR PDF](https://dogukaska.github.io/belge/pdf-araclari/?arac=ocr) · [PDF’den Metin Çıkar](https://dogukaska.github.io/belge/pdf-araclari/?arac=metin) · [PDF’yi Görsele Çevir](https://dogukaska.github.io/belge/gorsele-cevir/)
- Görseldeki yazıyı Türkçe OCR ile kopyala. [Metni Kopyala](https://dogukaska.github.io/belge/ocr/)

Dosyalar tarayıcıda işlenir. Kitap taramaları bu tarayıcıda saklanır. Tarayıcı verilerini temizlemeden önce çıktıyı indir. PDF Küçült gibi ek PDF araçlarında üst sınır 100 MB ve 250 sayfadır. Kamera için tarayıcı izni gerekir.

## Kaynaklar ve lisanslar

Köşe algılama için [scanic](https://github.com/marquaye/scanic) (MIT) ve [OpenCV.js](https://opencv.org) (Apache-2.0), sayfa düzleştirme için [UVDoc](https://github.com/tanguymagne/UVDoc) (MIT) ve [ONNX Runtime Web](https://onnxruntime.ai/docs/get-started/with-javascript/web.html) (MIT) kullanılır. PDF ve çıktı araçları [PDF-Lib](https://github.com/Hopding/pdf-lib) ve [Fontkit](https://github.com/Hopding/fontkit) (MIT), [PDF.js](https://github.com/mozilla/pdf.js) ve [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0), [DejaVu](https://dejavu-fonts.github.io/) ve [JSZip](https://github.com/Stuk/jszip) kullanır. [DejaVu lisans bildirimi](vendor/DEJAVU-LICENSE) · [JSZip lisans bildirimi](vendor/JSZIP-LICENSE.md)
