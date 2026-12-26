# 第一次設定

依序做完一次就好。⏱ 大約 30–60 分鐘。

## 0. 安全觀念（先讀）

這套流程的信任關係：**能 push 到 `main` 的人，就等於能控制你家的伺服器**
（`deploy` 帳號在 docker 群組裡，權限幾乎等於 root）。所以：

- GitHub 帳號一定要開**兩步驟驗證（2FA）**。
- Tailscale 的 OAuth secret 只放在 GitHub 的 `production` environment 裡。
- Tailscale ACL 只允許 CI 連到伺服器的 SSH，連不到你家的其他裝置。
- 伺服器隔離有兩層：
  - **路由器**：伺服器的 port 是獨立網段，連不到你的電腦（[ROUTER.md](ROUTER.md)）
  - **伺服器防火牆**：容器連不到任何私有網段，也連不到伺服器本機（`gua-firewall`）

## 1. GitHub

1. 建立 repo（例如 `gua_web`），把這個資料夾 push 上去：

   ```bash
   git init -b main
   ```

   ```bash
   git add -A && git commit -m "init"
   ```

   ```bash
   git remote add origin git@github.com:<你的帳號>/gua_web.git && git push -u origin main
   ```

   第一次 push 會觸發部署，因為還沒設定好，**失敗是正常的**。

2. **Settings → Environments → New environment**，名稱填 `production`：
   - Deployment branches：選 **Selected branches**，加入 `main`
   - Environment secrets：
     - `TS_OAUTH_CLIENT_ID`（第 2 步拿到）
     - `TS_OAUTH_SECRET`（第 2 步拿到）
   - Environment variables：
     - `DEPLOY_HOST` = `gua-server`（伺服器的 Tailscale 名稱）

## 2. Tailscale

1. **Access controls** 頁面，把 policy 改成以下內容（或合併進你現有的）：

   ```jsonc
   {
     "tagOwners": {
       "tag:server": ["autogroup:admin"],
       "tag:ci":     ["autogroup:admin"]
     },
     "grants": [
       // 你自己的裝置（電腦、手機）可以連任何地方
       { "src": ["autogroup:member"], "dst": ["*"], "ip": ["*"] },
       // CI 只能連伺服器的 SSH，碰不到其他裝置
       { "src": ["tag:ci"], "dst": ["tag:server"], "ip": ["tcp:22"] }
     ],
     "ssh": [
       // 你自己 SSH 進伺服器（check = 要在瀏覽器再確認一次身分）
       { "action": "check",  "src": ["autogroup:member"], "dst": ["tag:server"], "users": ["autogroup:nonroot", "root"] },
       // CI 只能用 deploy 帳號登入
       { "action": "accept", "src": ["tag:ci"], "dst": ["tag:server"], "users": ["deploy"] }
     ]
   }
   ```

   ⚠️ 預設 policy 有一條「所有裝置互通」的規則，**一定要拿掉**，不然 CI 也能連到你家的所有裝置。

2. **Settings → Trust credentials（OAuth clients）→ Generate**：
   - Scope：**Auth Keys → Write**
   - Tags：`tag:ci`
   - 把 Client ID 和 Secret 存進 GitHub（第 1 步）。

## 3. 路由器隔離

照 [ROUTER.md](ROUTER.md) 設定 MikroTik。做完之後，伺服器的 IP 會變成 `192.168.99.x`。

## 3.5 伺服器

1. 安裝 Docker 和 Tailscale（依發行版而定）：
   - Debian / Ubuntu：https://docs.docker.com/engine/install/ ，以及 `curl -fsSL https://tailscale.com/install.sh | sh`
   - Arch：`pacman -S docker docker-compose tailscale && systemctl enable --now tailscaled`

2. 把整個 `deploy/` 資料夾複製到伺服器上（`server-setup.sh` 會用到同一個資料夾裡的防火牆檔案），用 root 執行：

   ```bash
   scp -r deploy <你的帳號>@192.168.99.20:~/gua_deploy
   ```

   ```bash
   cd ~/gua_deploy && sudo ./server-setup.sh
   ```

   這個腳本會建立 `deploy` 帳號、`/srv/gua_web` 目錄，並安裝容器防火牆 `gua-firewall`（開機和 Docker 重啟時都會自動套用）。

3. 加入 Tailscale：

   ```bash
   sudo tailscale up --ssh --advertise-tags=tag:server --hostname=gua-server
   ```

4. BIOS 打開「AC Power Recovery / 來電自動開機」，停電復電後才會自己開機。

## 4. 伺服器的設定檔

用 Tailscale SSH 連進伺服器，建立 `/srv/gua_web/.env`：

```bash
ssh deploy@gua-server
```

```bash
install -m 600 /dev/null /srv/gua_web/.env && nano /srv/gua_web/.env
```

內容參考 [`deploy/.env.example`](../deploy/.env.example)。第一階段先不接 Cloudflare，只要填這兩行：

```
IMAGE_PREFIX=ghcr.io/<你的帳號小寫>/gua_web
WEB_BIND=0.0.0.0:8080
```

## 5. GHCR 映像檔權限

GitHub 上的映像檔預設是**私有**的，伺服器拉不下來。二選一：

- **A（簡單）**：第一次 build 成功後，到 GitHub 個人頁 → **Packages** → `gua_web-web`、`gua_web-api` → Package settings → **Change visibility → Public**。
  前端反正是公開的網站，後端的映像檔裡也不應該放任何機密。
- **B**：在 GitHub 建一個只有 `read:packages` 權限的 classic token，在伺服器上用 deploy 帳號登入：

  ```bash
  docker login ghcr.io -u <你的帳號>
  ```

## 6. 第一次部署與測試

GitHub → **Actions → deploy → Run workflow**。全部變綠之後，從你的電腦打開：

- 透過 Tailscale：`http://gua-server:8080`
- 在家裡的區網：`http://192.168.99.20:8080`

看到「後端說：hello from placeholder api」就代表整條流程都通了。之後每次 push，重新整理這個網址就能看到新版本。

### 測試容器防火牆

在伺服器上執行（`/srv/gua_web` 只有 deploy 帳號能進去，要先切換）：

```bash
sudo -iu deploy
```

```bash
cd /srv/gua_web && alias dc='docker compose --env-file .env --env-file tags.env'
```

```bash
dc exec web wget -T5 -q -O /dev/null https://example.com && echo "外網：通 ✓"
```

```bash
dc exec web wget -T5 -q -O /dev/null http://192.168.99.1 || echo "路由器：擋住 ✓"
```

```bash
dc exec web wget -T5 -q -O /dev/null "http://$(tailscale ip -4):8080" || echo "伺服器本機：擋住 ✓"
```

三行都要出現 ✓。測完輸入 `exit` 回到自己的帳號（deploy 沒有 sudo 權限）。如果出了問題，可以用下面兩個指令檢查或暫時關掉防火牆：

```bash
sudo gua-firewall status
```

```bash
sudo systemctl stop gua-firewall
```

> 路由器**不要**設 port forwarding，8080 只開放給區網和 Tailscale。
> 注意：Docker 開的 port 會繞過 ufw/firewalld，所以不要以為防火牆擋得住。真正保護你的是「路由器沒有對外開 port」。

## 7. 接上 Cloudflare（測試完再做）

1. Cloudflare 後台 → **Zero Trust → Networks → Tunnels → Create a tunnel** → 選 **Cloudflared**。
2. 安裝方式選 Docker，複製指令裡 `--token` 後面那串 token。
3. **Public Hostname** 新增：
   - **先用測試網域**：`new.guatw.net` → Service `HTTP` → URL `web:8080`
   - 測試沒問題之後，再把 `guatw.net` 本身指過來（記得先刪除或停用原本 `guatw.net` 的 DNS 紀錄或 Pages 綁定）。
4. 在伺服器的 `/srv/gua_web/.env` 加上：

   ```
   COMPOSE_PROFILES=tunnel
   CF_TUNNEL_TOKEN=<剛剛的 token>
   WEB_BIND=127.0.0.1:8080
   ```

5. 執行 `/srv/gua_web/deploy.sh` 套用設定。

## （選用）8. 資料庫備份

1. Cloudflare → R2 → 建立 bucket（例如 `gua-web-backup`），再建立一組 API token（Object Read & Write，限定該 bucket）。
2. 在 `/srv/gua_web/.env` 的 `COMPOSE_PROFILES` 加上 `backup`（例如 `COMPOSE_PROFILES=tunnel,backup`），並填好 `LITESTREAM_*` 那幾行。
3. 執行 `/srv/gua_web/deploy.sh` 重新套用設定。
4. **一定要測試還原一次**：

   ```bash
   docker run --rm --env-file /srv/gua_web/.env -v /srv/gua_web/litestream.yml:/etc/litestream.yml:ro -v /tmp/restore:/out litestream/litestream:0.5 restore -o /out/app.db /data/app.db
   ```

另外，`api.env` 和 `.env` 本身也要另外備份一份（例如存在密碼管理器）。

## 9. 外部監控

在 https://uptimerobot.com 或 https://healthchecks.io 建一個免費的監控，盯著 `https://guatw.net`。
監控一定要放在**家裡以外**的地方，家裡斷網時才通知得到你。
