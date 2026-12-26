package main

import (
	"fmt"
	"net/http"
)

// ---- 已經寫好的範例：看懂它們，再去寫下面的 TODO ----

// handleHealthz 回 200 + "ok"。
// w 是「要寫回去的回應」，r 是「收到的請求」。
func handleHealthz(w http.ResponseWriter, r *http.Request) {
	w.Write([]byte("ok"))
}

// handleHello 示範讀 query string：/api/hello?name=呱
func handleHello(w http.ResponseWriter, r *http.Request) {
	name := r.URL.Query().Get("name")
	if name == "" {
		name = "world"
	}
	fmt.Fprintf(w, "hello, %s!", name)
}

// ---- 輪到你了 ----

// handleTime 第 2 課：回傳 JSON，例如 {"now":"2026-12-26T17:00:00+08:00","unix":1798275600}
func handleTime(w http.ResponseWriter, r *http.Request) {
	// TODO(第 2 課)：
	//   1. 用 time.Now() 拿現在時間
	//   2. 設定 header：Content-Type: application/json
	//   3. 用 json.NewEncoder(w).Encode(...) 寫出去
	notImplemented(w)
}

// notImplemented 是預留位子用的：回 501，前端看到就知道「這個還沒做」
func notImplemented(w http.ResponseWriter) {
	http.Error(w, "not implemented yet 🐸", http.StatusNotImplemented)
}
