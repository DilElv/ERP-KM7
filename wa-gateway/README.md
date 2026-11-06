# KM7 WA Gateway (Baileys)

Gateway WhatsApp **gratis** (tanpa Meta Cloud API) untuk KM7 Minisoccer ERP.
Menjaga koneksi WhatsApp Web lewat library [Baileys](https://github.com/WhiskeySockets/Baileys),
lalu membuka HTTP API kecil yang dipakai aplikasi Next.js untuk mengirim
**kode OTP login**, notifikasi, dan memproses chat pelanggan masuk.

```
Next.js  ──POST /send──▶  wa-gateway (proses Node)  ──▶  WhatsApp
              (Bearer token)
```

> ⚠️ **Penting:** Baileys adalah library **tidak resmi**. Meta bisa memblokir nomor
> yang dipakai. **Gunakan nomor WhatsApp cadangan**, bukan nomor utama bisnis.
> Untuk penggunaan resmi & aman, pakai mode `WA_PROVIDER=cloud-api` (berbayar).

---

## Cara menjalankan

### 1. Install dependency (sekali saja)

```bash
cd wa-gateway
npm install
```

### 2. Jalankan gateway

```bash
npm start
```

Terminal akan menampilkan **QR code**.

### 3. Scan QR

Di HP yang memakai nomor WA cadangan:

> **WhatsApp → Setelan → Perangkat Tertaut → Tautkan Perangkat →** scan QR

Setelah berhasil, terminal menampilkan:

```
[wa-gateway] Terhubung ke WhatsApp sebagai 62812xxxxxxx:5@s.whatsapp.net
```

Sesi disimpan di folder `auth_state/` — **tidak perlu scan ulang** setiap kali
gateway dijalankan. Jika nomor logout dari Perangkat Tertaut, gateway otomatis
menghapus sesi lama dan menerbitkan QR baru; cukup refresh `/qr.svg` lalu scan.

### 4. Arahkan aplikasi ke gateway

Di `.env` aplikasi utama:

```env
WA_PROVIDER="baileys"
WA_BAILEYS_URL="http://localhost:8787"
WA_BAILEYS_TOKEN="km7-dev-gateway-token"
```

Lalu **restart** `npm run dev`. OTP login sekarang dikirim ke WhatsApp sungguhan.

---

## HTTP API

| Method | Rute      | Keterangan                                         |
| ------ | --------- | -------------------------------------------------- |
| GET    | `/status` | `{ connected, connectedAt, me, hasQr, lastError }` |
| GET    | `/qr`     | `{ qr }` — string QR (bila belum terhubung)        |
| GET    | `/qr.svg` | QR yang bisa dipindai di browser lokal              |
| POST   | `/send`   | `{ to, message }` → kirim pesan teks               |

`/send` memerlukan header:

```
Authorization: Bearer km7-dev-gateway-token
```

Contoh uji manual:

```bash
curl http://localhost:8787/status
curl -X POST http://localhost:8787/send \
  -H "Authorization: Bearer km7-dev-gateway-token" \
  -H "Content-Type: application/json" \
  -d "{\"to\":\"6281234567890\",\"message\":\"Tes dari KM7\"}"
```

---

## Konfigurasi (environment)

| Variabel            | Default                     | Keterangan                          |
| ------------------- | --------------------------- | ----------------------------------- |
| `GATEWAY_PORT`      | `8787`                      | Port HTTP gateway                   |
| `GATEWAY_TOKEN`     | `km7-dev-gateway-token`     | Token bearer. **Ganti di produksi.** |
| `GATEWAY_AUTH_DIR`  | `./auth_state`              | Lokasi penyimpanan sesi WhatsApp    |
| `WA_ERP_INBOUND_URL` | `http://127.0.0.1:3000/api/v1/wa/inbound` | Endpoint ERP lokal untuk auto-reply chat masuk |

---

## Perintah lain

```bash
npm run logout   # hapus sesi (untuk ganti nomor / scan ulang)
```

---

## Troubleshooting

| Gejala | Penyebab & solusi |
| ------ | ----------------- |
| `Gateway belum terhubung. Scan QR dulu.` | Belum scan QR, atau sesi logout. Jalankan gateway, scan QR. |
| QR terus muncul berganti-ganti | Scan terlalu lama. Ulangi, scan QR terbaru. |
| `Koneksi tertutup (code=401)` | Sesi logout dari HP. Gateway otomatis menghapus sesi dan membuat QR baru; refresh `/qr.svg`, lalu scan ulang. |
| Aplikasi bilang `Gagal menghubungi gateway` | Gateway belum jalan, atau `WA_BAILEYS_URL` salah. |
| Nomor diblokir WhatsApp | Risiko Baileys. Pakai nomor cadangan; untuk resmi gunakan `cloud-api`. |

---

## Menjalankan permanen (opsional)

Untuk produksi, jalankan gateway dengan process manager agar hidup terus:

```bash
npm install -g pm2
pm2 start index.mjs --name km7-wa-gateway
pm2 save
pm2 startup
```
