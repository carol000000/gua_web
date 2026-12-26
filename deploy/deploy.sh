#!/usr/bin/env bash
# 在伺服器上執行的部署腳本（由 GitHub Actions 透過 Tailscale SSH 呼叫，也可以手動跑）
#
# 用法：
#   ./deploy.sh                      # 用目前版本重新套用設定（例如只改了 compose.yml）
#   ./deploy.sh web=<sha>            # 部署前端的某個版本
#   ./deploy.sh web=<sha> api=<sha>  # 同時部署
#   ./deploy.sh api=<舊的 sha>        # 手動 rollback 就是部署舊版本
#
# 流程：記下目前版本 → 換成新版本 → 健康檢查 → 失敗就自動退回原本的版本
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

TAGS=tags.env
log() { printf '\033[1;34m[deploy]\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m[deploy]\033[0m %s\n' "$*" >&2; exit 1; }

[[ -f .env ]] || die "找不到 .env，請先照 deploy/.env.example 建立"
IMAGE_PREFIX=$(sed -n 's/^IMAGE_PREFIX=//p' .env)
[[ -n $IMAGE_PREFIX ]] || die ".env 裡沒有設定 IMAGE_PREFIX"
if grep -Eq '^COMPOSE_PROFILES=.*\btunnel\b' .env; then
  grep -q '^CF_TUNNEL_TOKEN=.' .env || die "開了 tunnel，但 .env 裡沒有設定 CF_TUNNEL_TOKEN"
fi

touch "$TAGS"
compose() { docker compose --env-file .env --env-file "$TAGS" "$@"; }

set_tag() {
  local key=$1 val=$2
  if grep -q "^$key=" "$TAGS"; then
    sed -i "s|^$key=.*|$key=$val|" "$TAGS"
  else
    echo "$key=$val" >>"$TAGS"
  fi
}

# ---- 1. 解析參數，更新版本號（全部檢查通過才開始改） ----
for arg in "$@"; do
  [[ ${arg%%=*} =~ ^(web|api)$ ]] || die "不認識的服務：${arg%%=*}（只能是 web 或 api）"
  [[ ${arg#*=} =~ ^([0-9a-f]{7,40}|latest)$ ]] || die "版本格式不對：${arg#*=}"
done
cp "$TAGS" "$TAGS.prev"
for arg in "$@"; do
  svc=${arg%%=*}
  tag=${arg#*=}
  log "$svc → $tag"
  set_tag "${svc^^}_TAG" "$tag"
done

# ---- 2. 啟動（本機沒有的映像檔才會去 GHCR 拉） ----
healthy() {
  compose exec -T web wget -q -O /dev/null http://127.0.0.1:8080/ &&
    compose exec -T web wget -q -O /dev/null http://api:8080/healthz
}
wait_healthy() {
  for _ in $(seq 30); do
    healthy 2>/dev/null && return 0
    sleep 2
  done
  return 1
}

log "啟動容器"
compose up -d --pull missing --remove-orphans

# ---- 3. 健康檢查，失敗就退回 ----
log "健康檢查（最多 60 秒）"
if ! wait_healthy; then
  log "健康檢查失敗，最近的 log："
  compose logs --tail 30 web api || true
  log "退回上一個版本"
  cp "$TAGS.prev" "$TAGS"
  compose up -d --remove-orphans
  wait_healthy || log "⚠️ 連舊版本也起不來，請手動檢查"
  die "部署失敗，已退回上一個版本"
fi

# ---- 4. 清掉舊映像檔（每個服務保留最新 5 個版本，方便 rollback） ----
for svc in web api; do
  docker images "$IMAGE_PREFIX-$svc" --format '{{.Repository}}:{{.Tag}}' |
    grep -v ':latest$' | tail -n +6 | xargs -r docker rmi >/dev/null 2>&1 || true
done

log "✅ 部署完成"
cat "$TAGS"
