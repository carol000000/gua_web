# ---- 1. 建置前端 ----
# 有 package.json（例如之後改用 Astro）→ 跑 npm run build，輸出到 dist/
# 沒有 package.json（純手寫 HTML）→ 直接把 public/ 當成網站內容
FROM node:24-alpine AS build
WORKDIR /src
COPY . .
RUN if [ -f package.json ]; then \
      npm ci && npm run build; \
    else \
      rm -rf dist && cp -a public dist; \
    fi

# ---- 2. 用 Caddy 提供靜態檔，並把 /api/* 轉給後端 ----
FROM caddy:2.11-alpine
COPY Caddyfile /etc/caddy/Caddyfile
RUN caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
COPY --from=build /src/dist /srv
EXPOSE 8080
