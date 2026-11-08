#!/usr/bin/env bash
# Pemanggil aman endpoint cron KM7 ERP. Salin ke /usr/local/sbin/ dan chmod 700.
set -euo pipefail

TASK="${1:?task wajib: sheets | health | maintenance}"
case "$TASK" in
  sheets|health|maintenance) ;;
  *) echo "Task tidak valid: $TASK" >&2; exit 2 ;;
esac

ENV_FILE="/var/www/km7-erp/.env"
BASE_URL="${KM7_ERP_URL:-https://kolu.sixstarsacademy.com}"

if [[ ! -r "$ENV_FILE" ]]; then
  echo "Tidak dapat membaca $ENV_FILE" >&2
  exit 1
fi

# Shellcheck tidak dipakai karena file .env bukan skrip shell bebas; ambil nilai
# hanya dari key yang diperlukan dan buang tanda kutip pembungkus.
read_env() {
  local key="$1"
  local value
  value="$(grep -m1 "^${key}=" "$ENV_FILE" | cut -d= -f2- || true)"
  value="${value%\"}"; value="${value#\"}"
  value="${value%\'}"; value="${value#\'}"
  printf '%s' "$value"
}

SECRET="$(read_env CRON_SECRET)"
if [[ -z "$SECRET" ]]; then SECRET="$(read_env ADMIN_API_KEY)"; fi
if [[ -z "$SECRET" ]]; then
  echo "CRON_SECRET/ADMIN_API_KEY kosong; cron dibatalkan." >&2
  exit 1
fi

curl --fail --silent --show-error --max-time 45 \
  -H "x-cron-secret: ${SECRET}" \
  "${BASE_URL}/api/v1/cron/${TASK}" >/dev/null
