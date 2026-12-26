#!/usr/bin/env bash
# 伺服器第一次設定（用 root 跑一次就好）。
# 執行前請先裝好 Docker 和 Tailscale，詳見 docs/SETUP.md
set -euo pipefail

APP_DIR=/srv/gua_web
DEPLOY_USER=deploy

[[ $EUID -eq 0 ]] || { echo "請用 root 執行：sudo $0"; exit 1; }
command -v docker >/dev/null || { echo "請先安裝 Docker"; exit 1; }
command -v tailscale >/dev/null || { echo "請先安裝 Tailscale"; exit 1; }

# 1. 專門用來部署的帳號（不能用密碼登入，只能透過 Tailscale SSH）
if ! id "$DEPLOY_USER" >/dev/null 2>&1; then
  useradd --create-home --shell /bin/bash "$DEPLOY_USER"
  passwd -l "$DEPLOY_USER"
fi
usermod -aG docker "$DEPLOY_USER"

# 2. 部署目錄
install -d -o "$DEPLOY_USER" -g "$DEPLOY_USER" -m 750 "$APP_DIR"

# 3. 開機自動啟動 Docker（容器設定了 restart: unless-stopped，會跟著起來）
systemctl enable --now docker

# 4. 容器防火牆：容器被打穿也碰不到家裡區網（腳本和 service 要跟這個檔案放在同一個資料夾）
HERE=$(dirname "$(readlink -f "$0")")
install -m 755 "$HERE/server-firewall.sh" /usr/local/sbin/gua-firewall
install -m 644 "$HERE/gua-firewall.service" /etc/systemd/system/gua-firewall.service
systemctl daemon-reload
systemctl enable --now gua-firewall.service
systemctl restart gua-firewall.service

cat <<MSG

✅ 完成。接下來：
  1. 加入 Tailscale 並開啟 Tailscale SSH（要先在後台設好 ACL 的 tag:server）：
       tailscale up --ssh --advertise-tags=tag:server --hostname=gua-server
  2. 建立設定檔（內容參考 deploy/.env.example）：
       sudo -u $DEPLOY_USER install -m 600 /dev/null $APP_DIR/.env
       sudo -u $DEPLOY_USER \$EDITOR $APP_DIR/.env
  3. push 到 main，GitHub Actions 就會自動部署
  4. 第一次部署完，照 docs/SETUP.md 第 6 步測試防火牆有沒有擋住
MSG
