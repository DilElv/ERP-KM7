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

## QA dan staging

```powershell
cd "D:\PROJECTS\ERP KM7\erp-web"
npm run typecheck
npm run lint
npm test          # unit test
npm run build
```

E2E bersifat opt-in dan membutuhkan `E2E_BASE_URL` serta akun QA. Uji yang
menulis data (CMS publish/rollback dan clock-in/out) wajib memakai staging:

```powershell
$env:E2E_BASE_URL="http://127.0.0.1:3189"
$env:E2E_ADMIN_EMAIL="..."
$env:E2E_ADMIN_PASSWORD="..."
$env:E2E_EMPLOYEE_EMAIL="..."
$env:E2E_EMPLOYEE_PASSWORD="..."
$env:E2E_ALLOW_MUTATIONS="true"
$env:E2E_ALLOW_PAYMENT_MUTATIONS="true"
npm run test:e2e
```

`E2E_ALLOW_PAYMENT_MUTATIONS=true` menjalankan uji booking manual, verifikasi
DP, pelunasan, dan reversal ledger. Uji ini hanya untuk staging dan wajib
dibersihkan setelahnya.

Staging berjalan sebagai service `km7-erp-staging` di `127.0.0.1:3189` dengan
database `km7_erp_staging` terpisah. Akses dari laptop memakai SSH tunnel
`ssh -N -L 3189:127.0.0.1:3189 root@203.194.115.231`. Jangan arahkan
`E2E_ALLOW_MUTATIONS=true` ke produksi. Detail ada di
`docs/STAGING_AND_OFFSITE.md` dan `docs/CMS_FINALIZATION_QA.md`.
