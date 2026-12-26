// 程式的入口：讀設定 → 建立路由 → 啟動 HTTP 伺服器。
// 課程請看 api/LEARN.md，每一課會告訴你要改哪個檔案的哪個 TODO。
package main

import (
	"log"
	"net/http"
	"os"
)

func main() {
	// 設定一律從環境變數讀（後端約定第 4 條）
	port := getenv("PORT", "8080")

	// TODO(第 5 課)：讀 DATABASE_PATH，打開 SQLite，把 db 傳給需要的 handler
	// dbPath := getenv("DATABASE_PATH", "app.db")

	srv := &http.Server{
		Addr:    ":" + port,
		Handler: newRouter(),
	}

	// TODO(第 4 課)：graceful shutdown
	// 現在收到 SIGTERM（部署換版本時）會直接結束，正在處理的請求會被切斷。
	// 提示：signal.NotifyContext、srv.Shutdown(ctx)
	log.Printf("listening on :%s", port)
	if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatal(err)
	}
}

// getenv 讀環境變數，沒有設定的話就用預設值
func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
