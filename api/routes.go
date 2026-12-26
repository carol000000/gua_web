package main

import "net/http"

// newRouter 是「網址 → 處理函式」的對照表，所有路由都集中在這裡。
// Go 1.22 之後可以直接寫 "GET /path"、"POST /path/{id}"，不需要框架。
func newRouter() http.Handler {
	mux := http.NewServeMux()

	// 內部用：部署腳本靠它判斷新版本有沒有起來（Caddy 不會把它對外）
	mux.HandleFunc("GET /healthz", handleHealthz)

	// 第 1～2 課
	mux.HandleFunc("GET /api/hello", handleHello)
	mux.HandleFunc("GET /api/time", handleTime) // TODO(第 2 課)

	// 第 5 課：文章瀏覽數
	mux.HandleFunc("GET /api/views/{id}", handleGetViews) // TODO(第 5 課)
	mux.HandleFunc("POST /api/views/{id}", handleAddView) // TODO(第 5 課)

	// 第 6 課：留言板
	mux.HandleFunc("GET /api/guestbook", handleListMessages) // TODO(第 6 課)
	mux.HandleFunc("POST /api/guestbook", handlePostMessage) // TODO(第 6 課)

	// TODO(第 3 課)：用 middleware 把 mux 包起來，記錄每個請求花多久
	return mux
}
