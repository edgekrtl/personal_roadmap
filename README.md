# Yaşam Yol Haritası

Kişisel strateji piramidi ve gidişat izleme aracı. Hayatı proje mantığıyla yönetmek için: **Vizyon (3–5 yıl) → 4 yaşam ekseni → çeyreklik hedefler → gösterge takibi → haftalık review**.

## Özellikler

- **Piramit:** 4 eksen (Kariyer/İş, Sağlık/Spor, Finans, İlişkiler/Kişisel Gelişim) altında çeyreklik hedefler. Her hedef üç gösterge tipinden biriyle izlenir: takvim işaretleme, sayaç veya kilometre taşları.
- **Takvim:** Çeyreğin tamamı ısı haritası olarak; güne tıklayınca yan panelde o günün işaretlemeleri görünür ve düzenlenebilir.
- **Haftalık Review:** Her hedefe 0–5 odak puanı, haftanın notu ve hesaplanan hizalanma yüzdesi.
- **Gidişat:** Haftalık hizalanma grafiği, istatistikler, review arşivi ve (Claude içinde çalışırken) yapay zekâ destekli hafta yorumu.
- **Yedekle / Geri yükle:** Tüm veri JSON olarak dışa/içe aktarılabilir — kopyalar arasında veri taşımanın yolu budur.

## Dosyalar

| Dosya | Açıklama |
|---|---|
| `index.html` | Bağımsız sürüm. Tek dosya, kurulum gerektirmez; tarayıcıda açman yeterli. Veriler tarayıcının localStorage'ında saklanır. |
| `src/yasam-yol-haritasi.jsx` | Claude artifact kaynak kodu. Claude.ai'de artifact olarak çalıştırılan sürüm budur; veriler Claude'un kalıcı deposunda saklanır. |

## Kullanım

**Bağımsız (GitHub Pages veya yerel):**
1. `index.html` dosyasını tarayıcıda aç, ya da
2. Repo ayarlarından **Settings → Pages → Deploy from a branch → main** seçerek yayınla; `https://<kullanıcı-adın>.github.io/<repo-adı>/` adresinden her cihazda erişilir.

**Claude içinde:** `src/yasam-yol-haritasi.jsx` içeriğini Claude'a verip artifact olarak çalıştırmasını iste.

## Önemli notlar

- **Veri, koddan ayrıdır.** Bu repo yalnızca kodu saklar; girdilerin (hedefler, işaretlemeler, review'lar) çalıştırdığın kopyanın deposundadır. Verini güvenceye almak için uygulama içindeki **Yedekle / Geri yükle** panelinden düzenli olarak JSON dışa aktar.
- Her kopya (Claude sohbet artifact'i, yayınlanmış artifact, GitHub Pages sürümü) **ayrı depo** kullanır. Kopyalar arası geçişte veriyi JSON yedeğiyle taşı.
- Bağımsız sürümde localStorage kullanıldığından tarayıcı verilerini temizlersen kayıtlar silinir — JSON yedeği bu yüzden de önemli.
- **Claude yorumu** özelliği yalnızca Claude içinde çalışan kopyada aktiftir; bağımsız sürümde bu buton hata mesajı verir (API anahtarı gerektirir, kod içinde anahtar saklamak güvenli olmadığından eklenmemiştir).
