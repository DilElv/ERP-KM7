#!/usr/bin/env bash
# Jalankan sebagai root di server produksi setelah route cron ter-deploy.
set -euo pipefail

CRON_RUNNER=/usr/local/sbin/km7-erp-cron.sh

if ! grep -q 'monthly-closing' "$CRON_RUNNER"; then
  sed -i 's/sheets|health|maintenance)/sheets|health|maintenance|monthly-closing)/' "$CRON_RUNNER"
fi

# Semua pemanggilan cron harus menuju domain produksi yang aktif, bukan domain
# lama yang hanya melakukan redirect dan membuat curl --fail berhenti.
sed -i 's#https://kolu\.sixstarsacademy\.com#https://km7.bikinsaas.com#' "$CRON_RUNNER"

cat >/etc/systemd/system/km7-erp-monthly-closing.service <<'EOF'
[Unit]
Description=KM7 ERP monthly separate-ledger closing
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/km7-erp-cron.sh monthly-closing
EOF

cat >/etc/systemd/system/km7-erp-monthly-closing.timer <<'EOF'
[Unit]
Description=Close KM7 Kas Lapangan and Kas Parkir on the 28th at 23:59 WIB

[Timer]
OnCalendar=*-*-28 23:59:00 Asia/Jakarta
Persistent=true
AccuracySec=1s

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
systemctl enable --now km7-erp-monthly-closing.timer
systemctl list-timers --all km7-erp-monthly-closing.timer
