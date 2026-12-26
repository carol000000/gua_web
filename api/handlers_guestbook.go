package main

import "net/http"

// 第 6 課：留言板
//
// 資料表：
//   CREATE TABLE IF NOT EXISTS messages (
//     id         INTEGER PRIMARY KEY AUTOINCREMENT,
//     name       TEXT NOT NULL,
//     body       TEXT NOT NULL,
//     created_at TEXT NOT NULL DEFAULT (datetime('now'))
//   );

// handleListMessages 回傳最新 50 則留言（JSON 陣列）
func handleListMessages(w http.ResponseWriter, r *http.Request) {
	// TODO(第 6 課)
	notImplemented(w)
}

// handlePostMessage 收 {"name":"...","body":"..."}，存進資料庫
func handlePostMessage(w http.ResponseWriter, r *http.Request) {
	// TODO(第 6 課)：
	//   1. http.MaxBytesReader 限制請求大小（不然有人可以塞 1GB 進來）
	//   2. json.NewDecoder(r.Body).Decode(&msg)
	//   3. 檢查：名字 1～20 字、內容 1～500 字（用 utf8.RuneCountInString，中文一個字才算 1）
	//   4. INSERT，成功回 201 Created
	//   5. 進階：同一個 IP 一分鐘只能留一次（IP 從 X-Real-IP header 拿，Caddy 填好的，訪客沒辦法假造）
	notImplemented(w)
}
