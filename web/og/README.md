# 分享預覽卡片

貼 guatw.net 的網址到 Discord、LINE、FB 時，會出現一張蠟筆風的卡片，上面寫著文章標題。

- **全自動**：在 `site.js` 新增文章或筆記，push 之後建置時就會幫它畫好卡片，不用自己做圖。
- 卡片放在 `/share/posts/<id>.png`、`/share/notes/<id>.png`；其他頁面共用 `/share/site.png`。
- 文章網址 `/read.html?c=posts&id=xxx` 會由 Caddy 改送 `/share/posts/xxx.html`（跟 read.html 一樣，只是多了預覽用的 `<meta>`）。

## 本機試跑（不用 Docker）

需要 Python + Pillow，和 Noto Sans CJK 字型（Arch：`pacman -S noto-fonts-cjk`）。

```bash
cd web
rm -rf /tmp/og && cp -a public /tmp/og
node -e "global.window={};require('/tmp/og/assets/js/site.js');process.stdout.write(JSON.stringify(window.SITE))" > /tmp/og-site.json
python3 og/make_og.py /tmp/og /tmp/og-site.json
```

圖會出現在 `/tmp/og/share/`。

## 改樣子

都在 `make_og.py` 的 `draw_card()`：顏色在最上面（跟 docs.css 一樣），字的大小在 `fit_title()`。

## 改了沒更新？

Discord、FB 會把預覽記住一陣子。FB 可以用 [Sharing Debugger](https://developers.facebook.com/tools/debug/) 叫它重抓；Discord 通常幾小時內會更新。
