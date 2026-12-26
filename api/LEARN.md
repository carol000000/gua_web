# 手搓 Go 後端：從 hello 到留言板

每一課都對應程式碼裡的 `TODO(第 N 課)`。做法：**先讀懂概念 → 自己寫 → 跑測試 → push 上線**。
卡住的話先看「提示」，再不行就問（問「為什麼」比要答案學得多）。

```
api/
├── main.go               入口：讀設定、啟動伺服器         （第 4、5 課）
├── routes.go             網址 → 函式 的對照表              （第 3 課）
├── handlers_basic.go     hello、healthz（範例）、time      （第 1、2 課）
├── handlers_views.go     文章瀏覽數                        （第 5 課）
├── handlers_guestbook.go 留言板                            （第 6 課）
└── main_test.go          測試
```

## 每次寫完都這樣檢查

```bash
cd api
```

```bash
go vet ./... && go test ./...
```

```bash
go run .
```

另開一個終端機：

```bash
curl -i localhost:8080/api/hello
```

`-i` 會連 status code 和 header 一起印出來，debug 很好用。

---

## 第 1 課：看懂 handler

讀 [handlers_basic.go](handlers_basic.go) 裡的 `handleHello` 和 [routes.go](routes.go)。

**概念**

- 一個 **handler** 就是 `func(w http.ResponseWriter, r *http.Request)`
  - `r`：瀏覽器送來的請求（網址、header、body）
  - `w`：你要寫回去的東西
- `routes.go` 裡的 `mux.HandleFunc("GET /api/hello", handleHello)` 意思是：「GET 這個網址時，呼叫這個函式」

**練習**

新增 `GET /api/hello/{name}`，讓 `/api/hello/呱` 回 `hello, 呱!`。

- 提示：路徑裡的 `{name}` 用 `r.PathValue("name")` 拿
- 在 `main_test.go` 仿照 `TestHello` 補一個測試

---

## 第 2 課：回傳 JSON

前端 JavaScript 最好讀的格式是 JSON。完成 `handleTime`。

**概念：struct + json tag**

```go
type person struct {
	Name string `json:"name"` // 輸出成 "name"，不是 "Name"
	Age  int    `json:"age"`
}
// json.NewEncoder(w).Encode(person{Name: "呱", Age: 17})
// → {"name":"呱","age":17}
```

- Go 的欄位要**大寫開頭**才會被 json 輸出（小寫 = 私有）
- 要在寫 body **之前**設定 header：`w.Header().Set("Content-Type", "application/json")`

**練習**

1. 完成 `handleTime`，回傳 `{"now":"...","unix":...}`
   - 提示：`time.Now().Format(time.RFC3339)`、`time.Now().Unix()`
2. 你會發現每個 JSON handler 都要寫同樣三行 → 自己寫一個小工具 `writeJSON(w, status, v)`
3. 把 `TestTime` 的 `t.Skip` 拿掉，補上檢查

---

## 第 3 課：middleware（中介層）

想知道每個請求花多久？不用改每個 handler，而是把整個 router 「包起來」。

**概念**

```go
func logging(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// ← 請求進來之前做的事
		next.ServeHTTP(w, r) // 交給真正的 handler
		// ← 處理完之後做的事
	})
}
```

**練習**

1. 寫 `logging`，印出 `GET /api/hello 0.12ms`（提示：`time.Now()`、`time.Since(start)`）
2. 在 `routes.go` 最後改成 `return logging(mux)`
3. 進階：也印出 status code。`http.ResponseWriter` 不會告訴你寫了什麼 status，
   要自己做一個 struct 包住它、記下 `WriteHeader` 收到的數字。

印出來的 log 在伺服器上用 `docker compose logs api` 看得到。

---

## 第 4 課：graceful shutdown（優雅關機）

部署新版本時，Docker 會送 `SIGTERM` 給舊的程式，10 秒後強制砍掉。
現在的程式收到就直接死掉，正在處理的請求會被切斷。

**概念**

```
收到 SIGTERM → 不再接新請求 → 等手上的請求做完（最多幾秒）→ 結束
```

**練習**（改 `main.go`）

1. `ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)`
2. 把 `srv.ListenAndServe()` 放進 **goroutine**（`go func() { ... }()`）
3. 主程式等 `<-ctx.Done()`
4. 呼叫 `srv.Shutdown(...)`，給它一個 5 秒 timeout 的 context

**測試**：`go run .` 之後按 Ctrl+C，應該要看到你印的「shutting down…」而不是直接消失。

---

## 第 5 課：SQLite 資料庫 + 文章瀏覽數

### 5-1 安裝 driver

```bash
go get modernc.org/sqlite
```

一定要用這個（純 Go），不能用 `mattn/go-sqlite3`（需要 C 編譯器，Docker 裡編不過）。

### 5-2 handler 怎麼拿到 db？

現在的 handler 是普通函式，拿不到資料庫。常見做法：做一個 struct 裝「整個 app 共用的東西」，
handler 改成它的 **method**：

```go
type app struct {
	db *sql.DB
}

func (a *app) handleGetViews(w http.ResponseWriter, r *http.Request) {
	// 這裡可以用 a.db 了
}
```

`routes.go` 的 `newRouter()` 就要改成 `newRouter(a *app)`，註冊時寫 `a.handleGetViews`。

### 5-3 打開資料庫（改 `main.go`）

```go
db, err := sql.Open("sqlite", dbPath)
```

打開之後馬上執行這幾句設定：

| SQL | 為什麼 |
|---|---|
| `PRAGMA journal_mode=WAL;` | 讀寫可以同時進行；Litestream 備份也需要 |
| `PRAGMA busy_timeout=5000;` | 資料庫忙的時候等 5 秒，而不是直接報錯 |
| `CREATE TABLE IF NOT EXISTS views (...)` | 第一次啟動自動建表（表格在 `handlers_views.go` 的註解裡） |

> 本機開發時 `DATABASE_PATH` 沒設定，會在 `api/` 底下產生 `app.db`（已經在 `.gitignore` 裡）。
> 伺服器上是 `/data/app.db`，存在 Docker volume，重新部署不會不見。

### 5-4 完成 handler

照 `handlers_views.go` 裡的 TODO。重點：

- **永遠用 `?` 傳參數**：`db.QueryRow("... WHERE id = ?", id)`
  ❌ 絕對不要 `"... WHERE id = '" + id + "'"`，那就是 SQL injection
- 查不到資料時 `Scan` 會回 `sql.ErrNoRows`，這時當作 0
- `id` 先檢查格式：只允許 `a-z A-Z 0-9 -`，最長 100 字

### 5-5 測試

```bash
curl -X POST localhost:8080/api/views/my-yt
```

```bash
curl localhost:8080/api/views/my-yt
```

自動化測試：用 `sql.Open("sqlite", ":memory:")` 開一個只存在記憶體的資料庫，每個測試都是乾淨的。

### 5-6 接到網站上

在 `web/public/assets/js/reader.js` 載入文章後：

```js
fetch("/api/views/" + id, { method: "POST" })
  .then(r => r.json())
  .then(d => { /* 把 d.views 顯示在文章底下 */ });
```

> 本機用 `go run .` 測前端會遇到「前端和後端不同 port」的問題。
> 最簡單：用 `docker compose -f deploy/compose.yml -f deploy/compose.local.yml up --build` 整套跑，
> 或直接 push 到伺服器上測。

---

## 第 6 課：留言板

把前面學的全部用上：JSON 輸入、驗證、資料庫、安全。照 `handlers_guestbook.go` 的 TODO。

**一定要注意的安全問題**

| 問題 | 怎麼防 |
|---|---|
| 有人送 1GB 的請求 | `r.Body = http.MaxBytesReader(w, r.Body, 4096)`（Caddy 已經擋掉 1MB 以上的，但留言只需要幾 KB，後端要再限制得更小） |
| 名字或內容是空的、超長 | 檢查長度（中文用 `utf8.RuneCountInString`） |
| SQL injection | 用 `?` |
| **XSS**：留言內容是 `<script>...` | **前端**顯示時用 `textContent`，絕對不要用 `innerHTML` |
| 洗版 | 同一個 IP 一分鐘只能留一則（IP 讀 `X-Real-IP` header） |

**HTTP status code 要回對**

| 情況 | status |
|---|---|
| 成功新增 | `201 Created` |
| 格式錯誤、驗證沒過 | `400 Bad Request` |
| 留太快 | `429 Too Many Requests` |
| 伺服器出錯（資料庫壞了） | `500`（細節只印在 log，**不要**回給使用者） |

---

## 上線

```bash
git add -A && git commit -m "第 N 課：..." && git push
```

到 https://github.com/carol000000/gua_web/actions 看進度。
`go test` 沒過的話 build 會失敗，**不會**部署壞掉的版本。

看伺服器上的 log：

```bash
ssh gua@gua-server
```

```bash
sudo -iu deploy
```

```bash
cd /srv/gua_web && docker compose --env-file .env --env-file tags.env logs -f api
```

（`/srv/gua_web` 只有 deploy 帳號能進去，所以要先切換帳號。）

## 之後可以挑戰

- 友站申請表單（`friends/` 頁面）→ 用 Discord webhook 通知你（URL 放在伺服器的 `api.env`）
- 簡單的管理後台：看留言、刪留言（要做登入！）
- 把第 3 課的 log 改成 `log/slog`，輸出 JSON 格式
