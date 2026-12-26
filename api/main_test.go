package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

// 測試不用真的開伺服器：httptest 會假裝送一個請求進 router。
// 跑法：go test ./...       （push 時 Docker build 也會跑，沒過就不會部署）

func TestHealthz(t *testing.T) {
	rec := httptest.NewRecorder()
	newRouter().ServeHTTP(rec, httptest.NewRequest("GET", "/healthz", nil))

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
}

func TestHello(t *testing.T) {
	rec := httptest.NewRecorder()
	newRouter().ServeHTTP(rec, httptest.NewRequest("GET", "/api/hello?name=呱", nil))

	if got, want := rec.Body.String(), "hello, 呱!"; got != want {
		t.Fatalf("body = %q, want %q", got, want)
	}
}

// TODO(第 2 課)：寫完 handleTime 後，把 t.Skip 拿掉，補上檢查
func TestTime(t *testing.T) {
	t.Skip("第 2 課還沒做")
	// 提示：檢查 status 200、Content-Type 是 application/json、body 能 json.Unmarshal
}
