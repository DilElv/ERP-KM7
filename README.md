# KM7 Workspace

Workspace ini memisahkan proses yang berjalan sendiri agar dependency dan
deploy tidak tercampur.

| Folder | Fungsi | Port lokal |
| --- | --- | --- |
| `erp-web/` | Aplikasi utama booking, admin, HRIS, keuangan (Next.js) | `3000` |
| `wa-gateway/` | Pengirim WhatsApp Baileys | `8787` |
| `n8n/` | Otomasi dan sinkronisasi Google Sheets | `5678` |
| `docs/` | PRD, ERD, flow sistem, panduan integrasi | — |

## Menjalankan lokal

### Sekaligus (direkomendasikan di VS Code)

Tekan `Ctrl+Shift+P` → pilih **Tasks: Run Task** → pilih:

```text
KM7: Jalankan Semua
```

VS Code akan membuka tiga terminal terpisah untuk n8n, Baileys, dan ERP.

Alternatif dari PowerShell pada folder root workspace:

```powershell
.\start-km7.ps1
```

Perintah ini membuka tiga jendela PowerShell agar log masing-masing layanan
tetap terlihat.

### Satu per satu

Jalankan pada terminal terpisah:

```powershell
cd "D:\PROJECTS\ERP KM7\erp-web"; npm run dev:fast
cd "D:\PROJECTS\ERP KM7\wa-gateway"; npm start
cd "D:\PROJECTS\ERP KM7\n8n"; npm start
```

Dokumentasi utama: `docs/FLOW_SISTEM.md`, `docs/ERD.md`, dan
`docs/n8n-google-sheets.md`.
