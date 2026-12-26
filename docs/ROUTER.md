# MikroTik L009：把伺服器隔離成獨立網段

目標：把伺服器插的那個 port 從區網拿出來，變成獨立的 `192.168.99.0/24` 網段。

```
小烏龜 ── ether1（WAN）MikroTik L009
            ├── bridge（區網 192.168.88.0/24）── 你的其他電腦
            └── ether2（伺服器網段 192.168.99.0/24）── 伺服器
```

| 方向 | 結果 |
|---|---|
| 你的電腦 → 伺服器 | ✓ 可以（測試網站、SSH） |
| 伺服器 → 網際網路 | ✓ 可以 |
| 伺服器 → 你的電腦 | ✕ 擋掉 |
| 伺服器 → 小烏龜、小烏龜 Wi-Fi 上的手機 | ✕ 擋掉 |
| 伺服器 → MikroTik 管理介面 | ✕ 擋掉 |

> 以下假設你用的是 L009 出廠的預設設定：區網是 `bridge`，WAN 是 `ether1`，網段 `192.168.88.0/24`。
> **伺服器插在 `ether2`**。

## 0. 先確認（不會改任何東西）

用 WinBox 或 SSH 連進 MikroTik，打開 **Terminal**，執行：

```
/interface bridge port print
/interface list member print
/ip address print
/ip firewall filter print
```

確認以下幾點：
- `ether2` 在 `bridge` 裡面
- `ether1` 在 `WAN` list 裡
- `192.168.99.0/24` 沒有被用掉
- `ip firewall filter` 裡有 `defconf` 開頭的規則

**任何一點不符合就先停下來，把輸出貼給我。**

## 1. 備份

```
/system backup save name=before-server-net
/export file=before-server-net
```

## 2. 開啟 Safe Mode，避免把自己鎖在外面

- **要從插在其他 port（ether3～ether8，不是 ether2）的電腦操作**
- WinBox：按左上角的 **Safe Mode**；Terminal：按 **Ctrl+X**

開了 Safe Mode 之後，如果連線中斷，所有修改都會自動復原。

## 3. 貼上設定

```
# --- 伺服器網段 ---
/interface bridge port remove [find interface=ether2]
/ip address add address=192.168.99.1/24 interface=ether2 comment="server-net"
/ip pool add name=server-pool ranges=192.168.99.20-192.168.99.20
/ip dhcp-server add name=server-dhcp interface=ether2 address-pool=server-pool lease-time=1d
/ip dhcp-server network add address=192.168.99.0/24 gateway=192.168.99.1 dns-server=1.1.1.1,1.0.0.1 comment="server-net"

# --- 標記伺服器介面 ---
/interface list add name=SERVER comment="server-net"
/interface list member add list=SERVER interface=ether2

# --- 私有網段清單 ---
/ip firewall address-list
add list=private address=10.0.0.0/8 comment="server-net"
add list=private address=172.16.0.0/12 comment="server-net"
add list=private address=192.168.0.0/16 comment="server-net"
add list=private address=100.64.0.0/10 comment="server-net"
add list=private address=169.254.0.0/16 comment="server-net"

# --- 防火牆 ---
# 第 0 條是動態的 fasttrack 計數規則，不能插在它前面，
# 所以改成插在「defconf 的第一條規則」前面。照順序貼，最後的順序才會對。
/ip firewall filter
add chain=input in-interface-list=SERVER protocol=udp dst-port=67 action=accept comment="server-net: DHCP" place-before=[find chain=input comment="defconf: accept established,related,untracked"]
add chain=input in-interface-list=SERVER protocol=icmp action=accept comment="server-net: allow ping router" place-before=[find chain=input comment="defconf: accept established,related,untracked"]
add chain=input in-interface-list=SERVER connection-state=new action=drop comment="server-net: block server to router" place-before=[find chain=input comment="defconf: accept established,related,untracked"]
add chain=forward in-interface-list=SERVER dst-address-list=private connection-state=new action=drop comment="server-net: block server to private nets" place-before=[find chain=forward comment="defconf: accept in ipsec policy"]
```

說明：
- 伺服器的 DNS 用 `1.1.1.1`，所以不需要連到路由器。
- 上網用的 NAT，出廠設定已經有 `masquerade out-interface-list=WAN`，會自動套用到新網段。
- 規則只擋「伺服器**主動**發起的新連線」，所以你的電腦連伺服器時，伺服器回傳的封包不受影響。

## 4. 讓伺服器拿到新的 IP

把伺服器的網路線拔掉再插回去（或在伺服器上重新取得 DHCP），然後在 MikroTik 上：

```
/ip dhcp-server lease print where server=server-dhcp
/ip dhcp-server lease make-static [find server=server-dhcp]
```

這樣伺服器的 IP（例如 `192.168.99.20`）就固定下來了。

## 5. 測試

在**伺服器**上：

```bash
ping -c2 1.1.1.1
```

```bash
curl -sI https://example.com | head -1
```

```bash
ping -c2 -W2 <你電腦的 IP>
```

```bash
curl -m5 -sI http://192.168.88.1 ; curl -m5 -sI http://192.168.1.1
```

| 指令 | 應該要 |
|---|---|
| `ping 1.1.1.1`、`curl example.com` | 成功 |
| ping 你的電腦 | **失敗** |
| curl MikroTik 管理頁（`192.168.88.1`）、小烏龜管理頁（通常是 `192.168.1.1`） | **失敗**（逾時） |

（ping 路由器本身會成功，這是正常的，因為規則有放行 ICMP。）

在**你的電腦**上：

```bash
ping -c2 192.168.99.20
```

```bash
ssh <你的帳號>@192.168.99.20
```

這兩個要**成功**。

全部符合，就再按一次 **Safe Mode**（或 Ctrl+X）把修改存下來。
⚠️ 如果沒有退出 Safe Mode 就直接關掉視窗，修改會被復原。

## 還原

```
/ip firewall filter remove [find comment~"server-net"]
/ip firewall address-list remove [find comment="server-net"]
/interface list member remove [find list=SERVER]
/interface list remove [find name=SERVER]
/ip dhcp-server network remove [find comment="server-net"]
/ip dhcp-server remove [find name=server-dhcp]
/ip pool remove [find name=server-pool]
/ip address remove [find comment="server-net"]
/interface bridge port add bridge=bridge interface=ether2
```

或者直接用 `/system backup load name=before-server-net` 載入備份。

## 關於 Tailscale

伺服器連不到你的電腦，Tailscale 會在雙方之間自己找路（你的電腦先發起連線就能打通）。
找不到路時會改走 DERP 中繼，部署一樣能用，只是慢一點。可以用 `tailscale ping debian` 確認。

## IPv6

`ether2` 沒有設定 IPv6，所以伺服器只會有 IPv4，不會被 IPv6 繞過。
可以用 `/ipv6 address print` 確認 `ether2` 上沒有公開的 IPv6 位址。
