#!/usr/bin/env bash
# Deploy atomik: build ke .next-build dulu, baru tukar folder .next.
# Dengan cara ini aset CSS/JS versi lama tetap tersedia selama build,
# sehingga pengguna tidak pernah menerima halaman tanpa styling.
set -euo pipefail

cd /var/www/km7-erp

echo "[deploy] build ke .next-build ..."
rm -rf .next-build
NEXT_DIST_DIR=.next-build npm run build

echo "[deploy] tukar build ..."
if [ -d .next ]; then
  rm -rf .next-prev
  mv .next .next-prev
fi
mv .next-build .next

echo "[deploy] restart service ..."
if ! systemctl restart km7-erp || ! systemctl is-active --quiet km7-erp; then
  echo "[deploy] service gagal, pulihkan build sebelumnya ..." >&2
  mv .next .next-failed-"$(date +%Y%m%d%H%M%S)"
  if [ -d .next-prev ]; then
    mv .next-prev .next
    systemctl restart km7-erp
  fi
  exit 1
fi

echo "[deploy] service aktif; .next-prev dipertahankan untuk rollback. Jalankan smoke test sebelum menutup rilis."
