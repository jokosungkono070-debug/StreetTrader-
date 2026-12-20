# StreetTrader

StreetTrader adalah penerima webhook TradingView dan dashboard pemantauan candle BTCUSD serta XAUUSD. Aplikasi ini hanya menerima dan menampilkan data untuk pemantauan dan analisis; tidak ada transaksi otomatis.

## Persyaratan

- Node.js 20 atau lebih baru
- npm

## Instalasi dan menjalankan lokal

```bash
npm install
WEBHOOK_SECRET='ganti-dengan-rahasia-yang-kuat' npm start
```

Buka `http://localhost:3000`. Endpoint `GET /health` memeriksa status server, `GET /latest` menampilkan candle terakhir untuk kedua simbol, dan `POST /webhook` menerima candle TradingView. Server membaca port dari `PORT` (default `3000`).

Webhook hanya diterima jika rahasia cocok. Kirimkan rahasia melalui header `X-Webhook-Secret`, header `Authorization: Bearer <secret>`, atau properti `secret` di payload JSON. Simpan rahasia sebagai environment variable `WEBHOOK_SECRET`; jangan masukkan rahasia sungguhan ke kode atau repositori. Jika rahasia diletakkan dalam pesan alert TradingView, batasi akses alert tersebut.

Contoh body JSON:

```json
{
  "secret": "ganti-dengan-rahasia-yang-kuat",
  "symbol": "BTCUSD",
  "time": "{{time}}",
  "open": "{{open}}",
  "high": "{{high}}",
  "low": "{{low}}",
  "close": "{{close}}",
  "volume": "{{volume}}"
}
```

`symbol` harus BTCUSD atau XAUUSD (opsional dengan prefiks exchange TradingView seperti `BINANCE:BTCUSD`). `open`, `high`, `low`, dan `close` wajib berupa angka atau string angka; `volume` opsional. `time` atau `timestamp` opsional dan dapat berupa waktu yang dapat dibaca JavaScript atau epoch detik/milidetik. Candle terbaru disimpan terpisah per simbol di memori; data akan hilang saat proses dimulai ulang.

## Pengujian

```bash
npm test
```

Pengujian menggunakan test runner bawaan Node.js, tanpa dependency tambahan.

## Deployment ke Render

1. Push repositori ke GitHub dan buat **New > Blueprint** di Render, lalu pilih repositori ini. Render akan membaca konfigurasi `render.yaml`.
2. Di pengaturan environment service, isi `WEBHOOK_SECRET` dengan nilai rahasia yang kuat. Jangan commit nilainya.
3. Deploy. Render menjalankan `npm start` dan menggunakan `/health` untuk pemeriksaan kesehatan.
4. Atur URL webhook TradingView ke `https://<nama-service>.onrender.com/webhook`; sertakan secret dan field candle pada alert JSON seperti contoh di atas.

`render.yaml` memilih Node.js 22 dan membuat `WEBHOOK_SECRET` sebagai environment variable yang diisi saat deployment. Pada paket Render gratis, service dapat tidur saat tidak aktif. Penyimpanan data bersifat sementara dan tidak persisten antar-restart/deploy.
