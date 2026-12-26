# gua_web

青呱 GUA 的網站：自己手搓的前後端，跑在家裡的伺服器上，push 到 main 就會自動部署。

## 架構

```
                訪客
                 │ HTTPS
            Cloudflare（CDN、HTTPS、DDoS 防護）
                 │
   ┌─────────────┼──────── 家裡的伺服器（不開任何 port）──────────┐
   │       cloudflared（主動往外連的 Tunnel，之後再開）            │
   │             │                                                 │
   │        web：Caddy :8080                                       │
   │        ├── /api/*  ──→  api：你的 Go 後端 :8080               │
   │        └── 其他    ──→  靜態檔（web/public 或 npm build 產物）  │
   │                              │                                │
   │                        SQLite（/data/app.db）                  │
   │                              │（選用）                        │
   │                        litestream ──→ Cloudflare R2 備份      │
   └───────────────────────────────────────────────────────────────┘

部署：
  git push main → GitHub Actions 建映像檔 → GHCR
                → 加入 Tailscale（暫時的節點）→ SSH 到伺服器 → deploy.sh
```

## 資料夾

| 路徑 | 內容 | 誰寫 |
|---|---|---|
| `web/public/` | 前端網站（從 `carol000000/gua` 搬過來，保留了歷史） | **你** |
| `web/Caddyfile` | 路由：哪些路徑給前端、哪些給後端 | 已設好 |
| `api/` | Go 後端骨架，TODO 等你寫 | **你**，課程見 [api/LEARN.md](api/LEARN.md) |
| `deploy/` | 伺服器上的 compose 設定與部署腳本 | 已設好 |
| `.github/workflows/deploy.yml` | 自動部署流程 | 已設好 |
| `docs/SETUP.md` | 第一次設定的步驟 | — |

## 本機開發

**只看網站**（改文章、改 CSS 時用這個，最快）：

```bash
./preview.sh
```

打開 http://localhost:8000 ，改完檔案重新整理就好。
⚠️ 不要直接雙擊 HTML 檔：網站用的是 `/assets/...` 這種絕對路徑，用 `file://` 打開會找不到 CSS。

**整套一起跑**（跟正式環境一模一樣，只是沒有 Tunnel）：

```bash
docker compose -f deploy/compose.yml -f deploy/compose.local.yml up --build
```

打開 http://localhost:8080 ，改完程式碼後重跑上面的指令。

**只跑後端**（開發時比較快）：

```bash
cd api && go run .
```

```bash
curl localhost:8080/api/hello
```

## 部署

- **平常**：push 到 `main` 就好。只改 `web/` 只會重建前端，只改 `api/` 只會重建後端。
- **手動重新部署**：GitHub → Actions → deploy → Run workflow。
- **部署失敗**：`deploy.sh` 會自動退回上一個版本，GitHub Actions 會顯示紅色叉叉。
- **手動 rollback**：每個版本的 tag 就是 commit SHA。

  ```bash
  ssh deploy@gua-server /srv/gua_web/deploy.sh api=<舊的 commit sha>
  ```

- **看 log**：

  ```bash
  ssh deploy@gua-server 'cd /srv/gua_web && docker compose --env-file .env --env-file tags.env logs -f --tail 100'
  ```

## 目前階段

先不接 Cloudflare：部署到伺服器後，從區網或 Tailscale 用 `http://gua-server:8080` 測試。
測試沒問題後，再照 [docs/SETUP.md](docs/SETUP.md) 第 7 步接上 Cloudflare Tunnel。

## 第一次設定

照著 [docs/SETUP.md](docs/SETUP.md) 一步一步做。
