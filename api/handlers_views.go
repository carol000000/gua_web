package main

import "net/http"

// 第 5 課：文章瀏覽數
//
// 前端（read.html）每次打開文章就 POST /api/views/{id}，
// 文章底下顯示 GET /api/views/{id} 拿到的數字。
//
// 資料表（第 5 課會教你在啟動時自動建立）：
//   CREATE TABLE IF NOT EXISTS views (
//     id    TEXT PRIMARY KEY,
//     count INTEGER NOT NULL DEFAULT 0
//   );

// handleGetViews 回傳 {"id":"my-yt","views":42}
func handleGetViews(w http.ResponseWriter, r *http.Request) {
	// TODO(第 5 課)：
	//   1. id := r.PathValue("id")
	//   2. 檢查 id 格式（只允許英數字和 -，避免亂七八糟的輸入）
	//   3. SELECT count FROM views WHERE id = ?   ← 一定要用 ?，不能自己拼字串（SQL injection）
	//   4. 查不到就當 0
	notImplemented(w)
}

// handleAddView 讓瀏覽數 +1，回傳新的數字
func handleAddView(w http.ResponseWriter, r *http.Request) {
	// TODO(第 5 課)：
	//   INSERT INTO views (id, count) VALUES (?, 1)
	//   ON CONFLICT(id) DO UPDATE SET count = count + 1
	//   RETURNING count
	notImplemented(w)
}
