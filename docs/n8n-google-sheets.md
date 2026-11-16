# Panduan: n8n → Google Sheets (Sinkronisasi Keuangan KM7)

Dokumen ini menjelaskan cara menyambungkan **KM7 ERP** ke **Google Sheets**
lewat **n8n**, sehingga setiap transaksi (booking lunas & pendapatan parkir)
otomatis tercatat di spreadsheet.

> **Tanpa n8n pun aplikasi tetap jalan.** Semua data tersimpan di PostgreSQL.
> Webhook hanya jalur *sinkronisasi* ke spreadsheet. Kalau URL belum diisi,
> sistem mencatatnya sebagai **mode mock** (tidak error).

---

## 1. Bentuk data yang dikirim KM7

KM7 mengirim `POST` (JSON) ke webhook n8n Anda:

Untuk webhook `SHEETS_SYNC`, payload juga membawa `summaries[]` per tanggal dan buku kas. Workflow produksi menulis ringkasan di tab buku kas masing-masing (`Kas Lapangan` atau `Kas Parkir`) dengan `JENIS=RINGKASAN` dan ID `SUMMARY:<ledgerId>:<date>`. Gunakan upsert berdasarkan `ID` agar laporan sementara diperbarui dan diganti snapshot final saat tutup buku. Baris transaksi juga memakai upsert berdasarkan ID transaksi untuk mencegah duplikasi saat retry.

Kolom tambahan setelah sembilan kolom transaksi: `PENDAPATAN`, `PENGELUARAN`, `PENDAPATAN_BERSIH`, `TRANSFER_MASUK`, `TRANSFER_KELUAR`, `SALDO_AKHIR`, `DITUTUP_PADA`. Pendapatan bersih selalu pendapatan dikurangi pengeluaran; transfer dicatat terpisah. Filter `JENIS` ketika menjumlahkan transaksi agar baris ringkasan tidak ikut terhitung.

Skrip `erp-web/scripts/update-n8n-cash-workflow.mjs` memperbarui export workflow produksi yang sudah ada tanpa mengganti referensi kredensial. Backup workflow dan pastikan header kolom tersedia sebelum import dan aktivasi.

```json
{
  "event": "SHEETS_SYNC",
  "summaries": [{
    "date": "2026-11-16",
    "ledgerId": "KAS_LAPANGAN",
    "sheetTab": "Kas Lapangan",
    "status": "SEMENTARA",
    "income": 1760000,
    "expense": 250000,
    "netIncome": 1510000,
    "transferIn": 0,
    "transferOut": 0,
    "closingBalance": null,
    "closedAt": null
  }]
}
```

Saat admin menutup buku, event `CASH_LEDGER_SUMMARY` dikirim ke webhook buku kas yang sama dengan `status: "FINAL"`, nilai pendapatan/pengeluaran snapshot, `netIncome`, saldo akhir, dan waktu tutup. Node n8n harus meng-upsert ringkasan berdasarkan tanggal+buku kas. Jika webhook produksi belum melakukan upsert ini, deploy ERP saja belum membuat tab ringkasan otomatis; workflow tersebut perlu memakai mapping ini.

**A. Booking lunas**

```json
{
  "event": "BOOKING_PAID",
  "timestamp": "2026-10-17T12:00:00.000Z",
  "data": {
    "bookingCode": "KM7-20261017-A1921",
    "fieldName": "Lapangan A",
    "bookingDate": "2026-10-17",
    "startHour": 19,
    "endHour": 21,
    "customerName": "Budi Santoso",
    "customerPhone": "6281234567890",
    "paymentMethod": "QRIS (Xendit)",
    "totalAmount": 640000,
    "paidAt": "2026-10-17T12:00:00.000Z"
  }
}
```

**B. Pendapatan eksternal (parkir / lainnya)**

```json
{
  "event": "EXTERNAL_REVENUE_RECORDED",
  "timestamp": "2026-10-17T12:00:00.000Z",
  "data": {
    "transactionId": "3f1a...",
    "type": "PARKING",
    "amount": 150000,
    "description": "Parkir Pagi",
    "reportedByPhone": "6281234567890",
    "reportedAt": "2026-10-17T12:00:00.000Z"
  }
}
```

Perilaku pengiriman:
- **Timeout 8 detik**, **retry 3×** (jeda 0,5 s lalu 1,5 s).
- **Tidak pernah membatalkan transaksi** — kalau n8n mati, data tetap masuk database.
- Setiap percobaan dicatat di tabel `integration_logs` dan bisa dilihat di
  **Dashboard Admin → tab Keuangan → Riwayat Sinkronisasi n8n**.

---

## 2. Siapkan Google Sheets

1. Buat 1 spreadsheet, misal **"KM7 — Master Keuangan"**.
2. Buat 2 sheet (tab) dengan header persis seperti ini:

**Sheet `Transaksi Booking`**

| Tanggal | Kode Booking | Lapangan | Jam Mulai | Jam Selesai | Pelanggan | No. WA | Metode | Nominal | Dibayar Pada |
| ------- | ------------ | -------- | --------- | ----------- | --------- | ------ | ------ | ------- | ------------ |

**Sheet `Pendapatan Eksternal`**

| Tanggal | ID | Jenis | Keterangan | Nominal | Dilaporkan Oleh | Waktu Lapor |
| ------- | -- | ----- | ---------- | ------- | --------------- | ----------- |

3. Catat **Spreadsheet ID**-nya (bagian di antara `/d/` dan `/edit` pada URL).

---

## 3. Buat workflow di n8n

### Langkah 1 — Node **Webhook** (pemicu)

| Setelan  | Nilai                          |
| -------- | ------------------------------ |
| Method   | `POST`                         |
| Path     | `km7-booking-paid`             |
| Response | *Respond immediately*          |

> Buat juga webhook kedua dengan path `km7-external-revenue` — atau satu
> webhook dengan node **Switch** (lihat Langkah 2b).

Setelah disimpan, klik **Test URL / Production URL**. Contoh hasil:

```
http://localhost:5678/webhook/km7-booking-paid
```

> ⚠️ Untuk dipakai aplikasi, gunakan **Production URL**
> (`/webhook/...`, bukan `/webhook-test/...`). URL `test` hanya hidup saat
> Anda menekan "Test workflow".

### Langkah 2a — Node **Google Sheets** (untuk booking)

| Setelan      | Nilai                                                          |
| ------------ | -------------------------------------------------------------- |
| Resource     | *Sheet Within Document*                                        |
| Operation    | *Append or Update Row*                                         |
| Document     | spreadsheets pilih **KM7 — Master Keuangan**                    |
| Sheet        | `Transaksi Booking`                                            |
| Mapping      | *Define below* (lihat tabel di bawah)                          |

Nilai tiap kolom (pakai *Expression*):

| Kolom        | Expression                          |
| ------------ | ----------------------------------- |
| Tanggal      | `{{ $json.data.bookingDate }}`      |
| Kode Booking | `{{ $json.data.bookingCode }}`      |
| Lapangan     | `{{ $json.data.fieldName }}`        |
| Jam Mulai    | `{{ $json.data.startHour }}`        |
| Jam Selesai  | `{{ $json.data.endHour }}`          |
| Pelanggan    | `{{ $json.data.customerName }}`     |
| No. WA       | `{{ $json.data.customerPhone }}`    |
| Metode       | `{{ $json.data.paymentMethod }}`    |
| Nominal      | `{{ $json.data.totalAmount }}`      |
| Dibayar Pada | `{{ $json.data.paidAt }}`           |

### Langkah 2b — Node **Switch** (opsional, bila hanya 1 webhook)

Kalau memakai satu webhook untuk dua jenis event, tambahkan node **Switch**:

| Output | Kondisi                                |
| ------ | -------------------------------------- |
| 0      | `{{ $json.event }}` **equals** `BOOKING_PAID` |
| 1      | `{{ $json.event }}` **equals** `EXTERNAL_REVENUE_RECORDED` |

Lalu sambungkan ke dua node **Google Sheets** (sheet yang sesuai).

### Langkah 3 — Node Google Sheets (untuk pendapatan eksternal)

| Kolom            | Expression                        |
| ---------------- | --------------------------------- |
| Tanggal          | `{{ $json.data.reportedAt }}`     |
| ID               | `{{ $json.data.transactionId }}`  |
| Jenis            | `{{ $json.data.type }}`           |
| Keterangan       | `{{ $json.data.description }}`    |
| Nominal          | `{{ $json.data.amount }}`         |
| Dilaporkan Oleh  | `{{ $json.data.reportedByPhone }}`|
| Waktu Lapor      | `{{ $json.data.reportedAt }}`     |

### Langkah 4 — Simpan & aktifkan

Klik **Save**, lalu aktifkan workflow (toggle **Active** di kanan atas).

---

## 4. Hubungkan ke aplikasi

Isi `erp-web/.env`:

```env
N8N_WEBHOOK_BOOKING_PAID="http://localhost:5678/webhook/km7-booking-paid"
N8N_WEBHOOK_EXTERNAL_REVENUE="http://localhost:5678/webhook/km7-external-revenue"
```

Restart ERP dari folder `erp-web` dengan `npm run dev`. Lalu uji dari aplikasi:

> **Dashboard Admin → tab Keuangan → tombol `Uji Webhook`**

Hasilnya muncul di panel *Riwayat Sinkronisasi n8n*:
- ✅ `Terkirim ke n8n (HTTP 200) pada percobaan ke-1` → berhasil
- ❌ `Gagal menghubungi n8n: fetch failed` → n8n belum jalan / URL salah

Kalau berhasil, cek Google Sheets — barisnya sudah bertambah.

---

## 5. Troubleshooting

| Gejala | Penyebab & solusi |
| ------ | ----------------- |
| Status `n8n belum dikonfigurasi (mode mock)` | `N8N_WEBHOOK_*` masih kosong di `.env`. |
| `Gagal menghubungi n8n: fetch failed` | n8n belum jalan, atau URL salah/port salah. |
| `n8n menolak (HTTP 404)` | Memakai **Test URL** (`/webhook-test/`) atau workflow belum **Active**. |
| `n8n menolak (HTTP 500)` | Node Google Sheets gagal — cek nama sheet/kolom & kredensial Google. |
| `Timeout setelah 8000 ms` | n8n terlalu lama merespons (Google Sheets node menggantung). |
| Data tidak muncul di Sheets | Nama tab harus **persis** (`Transaksi Booking`). Perhatikan huruf besar/kecil. |

---

## 6. Sinkronisasi batch ledger + pengeluaran (tombol **Sinkron Sheets**)

Selain dua webhook real-time di atas, aplikasi memiliki satu alur batch yang
mengirim seluruh baris keuangan yang belum tersinkron, termasuk pengeluaran.
Ini adalah alur yang dipakai tombol **Sinkron Sheets** pada Dashboard Admin.

### 6.1 Webhook n8n lokal

1. Install n8n sekali saja, lalu jalankan dari folder `n8n`:

   ```powershell
   cd "D:\PROJECTS\ERP KM7\n8n"
   npm install
   npm start
   ```

   Buka `http://localhost:5678`, lalu buat akun pemilik n8n lokal.

2. Buat workflow baru, tambahkan node **Webhook** dengan setelan:

   | Setelan | Nilai |
   | --- | --- |
   | Method | `POST` |
   | Path | `km7-sheets` |
   | Response | `Using Respond to Webhook Node` |

3. Tambahkan node **Code** setelah Webhook (mode: **Run Once for All Items**),
   lalu isi JavaScript berikut:

   ```js
   return $input.all().flatMap(({ json }) =>
     (json.body?.rows ?? []).map((row) => ({ json: row }))
   );
   ```

   Webhook n8n menyimpan payload HTTP di dalam `body`, sehingga array yang
   dikirim ERP berada di `body.rows`. Node Code mengubah setiap baris menjadi
   satu item yang siap ditulis ke Google Sheets.

4. Buat satu spreadsheet Google, misalnya **KM7 — Arus Kas**, dengan satu tab
   bernama `Arus Kas`. Header yang disarankan:

   | ID | Jenis | Tanggal | Kategori | Deskripsi | Nominal | Sumber | Metode | Status |
   | --- | --- | --- | --- | --- | --- | --- | --- | --- |

5. Tambahkan node **Google Sheets → Append Row** setelah Code.
   Autentikasi Google dilakukan di node ini melalui **Create new credential →
   Sign in with Google**. Pilih spreadsheet dan tab `Arus Kas`. Mapping setiap
   kolom:

   | Kolom | Expression n8n |
   | --- | --- |
   | ID | `{{ $json.id }}` |
   | Jenis | `{{ $json.kind }}` |
   | Tanggal | `{{ $json.tanggal }}` |
   | Kategori | `{{ $json.kategori }}` |
   | Deskripsi | `{{ $json.deskripsi }}` |
   | Nominal | `{{ $json.nominal }}` |
   | Sumber | `{{ $json.sumber }}` |
   | Metode | `{{ $json.metode }}` |
   | Status | `{{ $json.status }}` |

   Nominal pengeluaran dari aplikasi sudah **negatif**; jangan dikalikan minus
   lagi di n8n.

6. Hubungkan node Google Sheets ke satu node **Respond to Webhook**:

   | Setelan | Nilai |
   | --- | --- |
   | Respond With | `JSON` |
   | Response Body | `{ "ok": true }` |
   | Response Code | `200` |

7. Simpan, lalu aktifkan workflow. Gunakan **Production URL**:

   ```
   http://localhost:5678/webhook/km7-sheets
   ```

   URL ini sudah disiapkan di `erp-web/.env` sebagai `N8N_WEBHOOK_SHEETS`.
   Setelah setiap perubahan environment, restart ERP.

### 6.2 Payload batch

```json
{
  "event": "SHEETS_SYNC",
  "timestamp": "2026-10-28T10:00:00.000Z",
  "rows": [
    {
      "id": "uuid-transaksi",
      "kind": "REVENUE",
      "tanggal": "2026-10-28",
      "kategori": "BOOKING_LAPANGAN",
      "deskripsi": "Booking KM7-...",
      "nominal": 320000,
      "sumber": "WEB",
      "metode": "QRIS",
      "status": "PAID"
    },
    {
      "id": "uuid-pengeluaran",
      "kind": "EXPENSE",
      "tanggal": "2026-10-28",
      "kategori": "EXPENSE_OPERASIONAL",
      "deskripsi": "Pembelian perlengkapan",
      "nominal": -150000,
      "sumber": "Admin KM7",
      "metode": "TUNAI",
      "status": "VERIFIED"
    }
  ]
}
```

KM7 baru menandai baris sebagai tersinkron (`syncedToSheets = true`) bila n8n
membalas HTTP 2xx. Bila n8n/Google Sheets gagal, data tidak hilang dan tombol
Sinkron Sheets dapat ditekan ulang.

> **Penting:** sebelum klik tombol Sinkron Sheets untuk pertama kali, pastikan
> workflow sudah aktif dan Google Sheets benar-benar menerima baris. Jika n8n
> membalas 200 tetapi workflow tidak menulis ke Sheets, aplikasi tetap menganggap
> baris sudah terkirim.

---

## 7. Alternatif tanpa n8n

Kalau tidak mau memasang n8n, gunakan **Import CSV/Excel** di aplikasi:

> **Dashboard Admin → tab Keuangan → tombol `CSV` / `Excel`**

File hasil unduhan bisa di-import manual ke Google Sheets
(`File → Import → Upload`).
