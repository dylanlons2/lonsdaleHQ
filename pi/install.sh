#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SERVICE_PATH="/etc/systemd/system/lonsdalehq.service"
RUN_USER="$(id -un)"

cd "$ROOT"
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

sudo tee "$SERVICE_PATH" >/dev/null <<EOF
[Unit]
Description=LonsdaleHQ family booking site
After=network.target

[Service]
User=$RUN_USER
WorkingDirectory=$ROOT
Environment=HOST=0.0.0.0
Environment=PORT=5000
ExecStart=$ROOT/.venv/bin/python $ROOT/app.py
Restart=on-failure

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now lonsdalehq.service
sudo systemctl --no-pager --full status lonsdalehq.service

echo
echo "Open http://$(hostname -I | awk '{print $1}'):5000 on the home Wi-Fi."
