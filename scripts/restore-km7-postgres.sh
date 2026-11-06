#!/usr/bin/env bash
# PULIHKAN database KM7 dari backup custom format. Gunakan hanya saat darurat.
# Contoh: /usr/local/sbin/restore-km7-postgres.sh /var/backups/km7-postgres/km7_erp_YYYYMMDD_HHMMSS.dump
set -euo pipefail

FILE="${1:?Masukkan path file backup .dump}"
DATABASE="${KM7_DATABASE:-km7_erp}"

test -f "$FILE"
if test -f "$FILE.sha256"; then
  (cd "$(dirname "$FILE")" && sha256sum -c "$(basename "$FILE").sha256")
fi

echo "PERINGATAN: database $DATABASE akan ditimpa dari $FILE"
read -r -p "Ketik RESTORE untuk melanjutkan: " CONFIRM
test "$CONFIRM" = "RESTORE"

sudo -u postgres pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$DATABASE" "$FILE"
echo "Restore selesai."
