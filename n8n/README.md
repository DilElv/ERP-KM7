# n8n lokal — KM7

Folder ini adalah aplikasi n8n yang terpisah dari ERP dan WhatsApp gateway.
Versi dipatok ke `1.104.2`, kompatibel dengan Node.js 20 yang digunakan mesin
ini. Script start memakai Node 24 dari nvm khusus untuk n8n, sehingga Node 20
global tetap bisa dipakai ERP/proyek lain. Jangan menggantinya dengan n8n 2.x
sebelum Node.js dinaikkan ke versi 24 secara global.

## Install (sekali saja)

```powershell
cd "D:\PROJECTS\ERP KM7\n8n"
$env:Path = "$env:APPDATA\nvm\v24.13.1;$env:Path"
npm install --legacy-peer-deps --no-audit --no-fund
```

## Jalankan

```powershell
npm start
```

Buka `http://localhost:5678`, buat akun owner n8n, lalu ikuti panduan workflow
Google Sheets di `../docs/n8n-google-sheets.md`.

Data workflow dan credential Google disimpan di `n8n/data/` dan sengaja tidak
masuk Git. Backup folder tersebut bila workflow sudah dipakai.
