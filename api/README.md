# 後端約定

後端由你自己從零開始寫（這個資料夾目前只有 `Dockerfile` 和 `go.mod`）。
不管怎麼寫，只要遵守下面這幾條，部署流程就不用改。

> **還沒寫好之前，先不要 push `api/` 的改動。**
> 一 push 就會建置後端：沒有 `.go` 檔或測試沒過，建置會失敗（網站不受影響，只是 Actions 會變紅）；
> 建得起來但 `/healthz` 沒回 200，部署會自動 rollback 回舊版。

## 必須遵守

| # | 規則 | 為什麼 |
|---|---|---|
| 1 | 監聽環境變數 `PORT`（預設 `8080`） | Caddy 會把請求轉到 `api:8080` |
| 2 | `GET /healthz` 正常時回 **200** | 部署腳本用它判斷新版本有沒有起來，沒回 200 就會自動 rollback |
| 3 | 所有對外的 API 都放在 `/api/` 底下 | Caddy 只會把 `/api/*` 轉給後端，路徑**不會**去掉 `/api` 前綴 |
| 4 | 設定和機密從環境變數讀，不寫死在程式碼裡 | 機密放在伺服器的 `/srv/gua_web/api.env`，不會進 git |
| 5 | Log 直接印到 stdout / stderr | 用 `docker compose logs` 就看得到 |
| 6 | 只有 `/data` 可以寫入 | 容器的檔案系統是唯讀的，`/data` 是會保留的 volume |
| 7 | 必須能用 `CGO_ENABLED=0` 編譯 | 執行用的映像檔沒有 C 函式庫 |

## 已經提供的環境變數

| 變數 | 值 |
|---|---|
| `PORT` | `8080` |
| `DATABASE_PATH` | `/data/app.db` |
| `api.env` 裡的所有東西 | 你自己加的 |

## 建議做到（自己研究看看）

- **Graceful shutdown**：部署時 Docker 會送 `SIGTERM`，10 秒後強制砍掉。
  可以研究 `signal.NotifyContext` 和 `http.Server.Shutdown`，讓正在處理的請求做完再結束。
- **SQLite**：因為規則 7，要用純 Go 寫的 `modernc.org/sqlite`，不能用 `mattn/go-sqlite3`。
  連線之後執行 `PRAGMA journal_mode=WAL;`（Litestream 備份需要 WAL 模式）。
- **Migration**：程式啟動時自動建表或升級資料表結構，不要手動進伺服器改。
- **訪客的真實 IP**：讀 `X-Real-IP` header。這是 Caddy 算好再填進去的，訪客沒辦法假造；不要讀 `Cf-Connecting-Ip` 或 `X-Forwarded-For`。
- **測試**：`go test ./...` 寫在 Dockerfile 的 build 階段，測試沒過的話映像檔建不出來，也就不會部署。

## 本機跑

```bash
go run .
```

```bash
curl -i localhost:8080/healthz
```
