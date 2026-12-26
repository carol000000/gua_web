# ---- 1. 編譯 ----
FROM golang:1.27-alpine AS build
WORKDIR /src
# 先只複製 go.mod / go.sum 下載套件，程式碼沒改套件時可以吃快取
COPY go.mod go.sum* ./
RUN go mod download
COPY . .
# CGO_ENABLED=0：編出完全靜態的 binary（所以 SQLite 要用純 Go 的 modernc.org/sqlite）
RUN go vet ./... && go test ./... \
 && CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/api . \
 && mkdir -p /out/data

# ---- 2. 執行：distroless 裡面沒有 shell，只有你的程式 ----
FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/api /api
# /data 是資料庫目錄，交給 nonroot（uid 65532）擁有
COPY --from=build --chown=65532:65532 /out/data /data
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/api"]
