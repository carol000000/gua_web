#!/usr/bin/env bash
# 伺服器防火牆：就算容器被打穿，也碰不到家裡的區網、Tailscale 和伺服器本身。
#
#   容器 → 網際網路      ✓
#   容器 → 同網路的容器  ✓（Caddy → api）
#   容器 → 私有網段      ✕（家裡區網、小烏龜、Tailscale 100.64/10）
#   容器 → 伺服器本機    ✕（SSH、路由器管理頁之類）
#   外面 → 容器開的 port ✓（不受影響）
#
# 由 gua-firewall.service 在開機和 Docker 重啟後自動執行。
# 用法：gua-firewall [apply|remove|status]
set -euo pipefail

CHAIN=GUA-FW
BRIDGES=(br-+ docker0)  # br-+ = compose 建立的網路，docker0 = 預設網路
PRIVATE_NETS=(10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 100.64.0.0/10 169.254.0.0/16)

ipt() { iptables -w "$@"; }

remove() {
  for br in "${BRIDGES[@]}"; do
    while ipt -C DOCKER-USER -i "$br" ! -o "$br" -j $CHAIN 2>/dev/null; do
      ipt -D DOCKER-USER -i "$br" ! -o "$br" -j $CHAIN
    done
    while ipt -C INPUT -i "$br" -j $CHAIN-IN 2>/dev/null; do
      ipt -D INPUT -i "$br" -j $CHAIN-IN
    done
  done
  for c in $CHAIN $CHAIN-IN; do
    ipt -F $c 2>/dev/null || true
    ipt -X $c 2>/dev/null || true
  done
}

apply() {
  ipt -nL DOCKER-USER >/dev/null 2>&1 || {
    echo "找不到 DOCKER-USER 鏈：Docker 還沒啟動，或是用了 nftables 後端" >&2
    exit 1
  }
  remove

  # 容器往外連（經過 FORWARD）
  ipt -N $CHAIN
  ipt -A $CHAIN -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN
  for net in "${PRIVATE_NETS[@]}"; do
    ipt -A $CHAIN -d "$net" -j DROP
  done
  ipt -A $CHAIN -j RETURN

  # 容器連伺服器本機（經過 INPUT）
  ipt -N $CHAIN-IN
  ipt -A $CHAIN-IN -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN
  ipt -A $CHAIN-IN -j DROP

  for br in "${BRIDGES[@]}"; do
    # ! -o：同一個網路裡容器互連不走這條
    ipt -I DOCKER-USER -i "$br" ! -o "$br" -j $CHAIN
    ipt -I INPUT -i "$br" -j $CHAIN-IN
  done
  echo "gua-firewall: 已套用"
}

status() {
  ipt -nvL DOCKER-USER
  ipt -nvL $CHAIN 2>/dev/null || echo "（$CHAIN 不存在）"
  ipt -nvL $CHAIN-IN 2>/dev/null || echo "（$CHAIN-IN 不存在）"
}

[[ $EUID -eq 0 ]] || { echo "請用 root 執行" >&2; exit 1; }
case "${1:-apply}" in
  apply) apply ;;
  remove) remove; echo "gua-firewall: 已移除" ;;
  status) status ;;
  *) echo "用法：$0 [apply|remove|status]" >&2; exit 1 ;;
esac
