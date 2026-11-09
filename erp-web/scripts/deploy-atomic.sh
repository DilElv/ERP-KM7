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
systemctl restart km7-erp
systemctl is-active km7-erp

rm -rf .next-prev
echo "[deploy] selesai."
