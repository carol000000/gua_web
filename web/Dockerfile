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
# 把 site.js 裡的 SITE（文章、筆記清單）轉成 JSON，給下一步產生分享卡片用
RUN node -e "global.window={};require('./dist/assets/js/site.js');process.stdout.write(JSON.stringify(window.SITE))" > site.json

# ---- 2. 產生分享預覽卡片（Discord / LINE / FB 貼網址時看到的圖） ----
# 做法寫在 og/make_og.py 最上面。這一步的東西（Python、字型）不會進到最後的 image
FROM python:3.13-alpine AS og
RUN apk add --no-cache font-noto-cjk \
 && pip install --no-cache-dir pillow==13.0.0
COPY og/make_og.py /make_og.py
COPY --from=build /src/dist /dist
COPY --from=build /src/site.json /site.json
RUN python3 /make_og.py /dist /site.json

# ---- 3. 用 Caddy 提供靜態檔，並把 /api/* 轉給後端 ----
FROM caddy:2.11-alpine
COPY Caddyfile /etc/caddy/Caddyfile
RUN caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
COPY --from=og /dist /srv
EXPOSE 8080
