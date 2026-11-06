#!/usr/bin/env bash
# Backup PostgreSQL KM7 harian. Jalankan di VPS sebagai root melalui cron.
# Contoh cron: 15 2 * * * /usr/local/sbin/backup-km7-postgres.sh
set -euo pipefail

DATABASE="${KM7_DATABASE:-km7_erp}"
BACKUP_DIR="${KM7_BACKUP_DIR:-/var/backups/km7-postgres}"
RETENTION_DAYS="${KM7_BACKUP_RETENTION_DAYS:-30}"
STAMP="$(date +%Y%m%d_%H%M%S)"
FILE="$BACKUP_DIR/${DATABASE}_${STAMP}.dump"

mkdir -p "$BACKUP_DIR"
chown postgres:postgres "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
umask 077

sudo -u postgres pg_dump \
  --format=custom \
  --no-owner \
  --no-privileges \
  --file="$FILE" \
  "$DATABASE"

sha256sum "$FILE" > "$FILE.sha256"
find "$BACKUP_DIR" -type f \( -name '*.dump' -o -name '*.dump.sha256' \) -mtime +"$RETENTION_DAYS" -delete

echo "[$(date -Is)] Backup sukses: $FILE"
