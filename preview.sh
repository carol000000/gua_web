#!/usr/bin/env bash
# 本機預覽網站：./preview.sh  → 打開 http://localhost:8000
#
# 為什麼不能直接雙擊 HTML？
#   網站用的是 /assets/css/docs.css 這種「從網站根目錄開始」的路徑，
#   用 file:// 打開時，瀏覽器會去你電腦的 / 底下找，當然找不到 → 沒有 CSS。
#   所以要開一個小伺服器，把 web/public 當成網站根目錄。
#
# 跟正式網站的差別：沒有 Caddy（舊網址轉址、404 頁、CSP 都不會生效），也沒有後端 /api。
# 要連後端一起測：docker compose -f deploy/compose.yml -f deploy/compose.local.yml up --build
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
PORT="${1:-8000}"
echo "👉 http://localhost:$PORT   （Ctrl+C 結束）"
exec python3 -m http.server "$PORT" --bind 127.0.0.1 --directory web/public
