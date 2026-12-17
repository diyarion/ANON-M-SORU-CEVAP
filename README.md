# 🎭 Maske

Arkadaşlarınla oynayabileceğin, **online ve anonim soru-cevap oyunu**. Herkes bir soru yazar, herkes tüm sorulara anonim cevap verir. Sonunda her soru ve cevaplar ortak ekranda görünür, ama kimin ne yazdığı sır kalır.

## Nasıl oynanır?

1. **Oda kur ya da katıl:** Önce ismini yaz. Biri oda kurar, 4 harfli kodu arkadaşlarına gönderir.
2. **Soru yaz:** Herkes anonim bir soru yazar (varsayılan 120 sn).
3. **Cevapla:** Her oyuncuya tüm sorular kendine özel karışık sırayla gelir. Kendi sorun da dahil herkes anonim cevap yazar.
4. **Sonuçlar:** Her soru ve altındaki anonim cevaplar herkesin ortak ekranında sırayla gösterilir.

## Özellikler

- 3-15 kişi, oda koduyla katılım
- Süreli turlar, üstte geri sayım çubuğu
- Herkes bitirince süre dolmasını beklemeden devam eder
- Oyundan çıkan ya da bağlantısı kopan oyuncu beklenmez, oyun otomatik ilerler
- Bağlantısı kopan oyuncu aynı odaya otomatik geri döner
- Oda kurucusu süreleri lobide ayarlar ve soruları ilerletir
- Yazan kişi bilgisi hiçbir oyuncuya gönderilmez, cevaplar her gösterimde karıştırılır
- Telefon ve bilgisayarda çalışan modern arayüz

## Kurulum

[Node.js](https://nodejs.org) kurulu olmalı.

```bash
git clone https://github.com/KULLANICI_ADIN/maske.git
cd maske
npm install
npm start
```

Tarayıcıda `http://localhost:3000` adresini aç. Aynı wifi'deki telefonlar bilgisayarın IP adresiyle (`http://192.168.x.x:3000`) bağlanabilir.

## Online yayınlama

GitHub Pages Node.js sunucusunu çalıştıramaz, bu yüzden [Render](https://render.com) gibi bir servis kullan:

- **Build Command:** `npm install`
- **Start Command:** `npm start`

Kısa süreli denemeler için `ngrok http 3000` komutu da işini görür.

## Teknolojiler

Node.js, Express, Socket.IO, HTML, CSS ve JavaScript

## Proje yapısı

```
maske/
├─ server.js        # oda, süre ve oyun akışı yönetimi
├─ package.json
└─ public/
   ├─ index.html
   ├─ style.css
   └─ app.js        # istemci tarafı
```
