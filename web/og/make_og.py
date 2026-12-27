#!/usr/bin/env python3
"""
分享預覽圖（Open Graph）產生器 —— 在 Docker 建置網站的時候自動跑

做什麼：
  1. 每篇文章 / 筆記畫一張 1200x630 的蠟筆風卡片，上面寫標題
       → dist/share/posts/<id>.png、dist/share/notes/<id>.png
  2. 複製一份 read.html，在 <head> 裡加上這篇的 og:title / og:image 等標籤
       → dist/share/posts/<id>.html
     Caddy 看到 /read.html?c=posts&id=xxx 時，會改送這份（網址不變，所以閱讀頁照常運作）
  3. 其他頁面（首頁、朋友們…）加上預設的分享卡片 dist/share/site.png

為什麼要這樣：Discord、LINE、FB 抓預覽時不會跑 JavaScript，
所以標題、圖片一定要直接寫在 HTML 裡，而 read.html 本來是靠 JS 才知道是哪篇文章。

用法：python3 make_og.py <dist 資料夾> <site.json>
  site.json 是 assets/js/site.js 裡的 SITE 轉成 JSON（Dockerfile 用 node 轉）
本機試跑：見 web/og/README.md
"""
import glob
import html
import json
import math
import os
import random
import re
import sys
import zlib

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

SITE_URL = os.environ.get("SITE_URL", "https://guatw.net")
W, H = 1200, 630

# 跟網站一樣的蠟筆色（docs.css 的 :root）
PAPER = (255, 250, 240)
INK = (200, 64, 10)
INK2 = (138, 58, 20)
TEXT3 = (176, 116, 90)
CONE = (255, 138, 31)
SUN = (255, 221, 92)
WHITE = (255, 255, 255)

KIND = {"posts": "文章心得", "notes": "筆記"}


# ---------- 字型：找 Noto Sans CJK 的繁中（TC）那一個 ----------
def find_font(weight):
    paths = []
    for d in ("/usr/share/fonts", "/usr/local/share/fonts", os.path.expanduser("~/.local/share/fonts")):
        paths += glob.glob(os.path.join(d, "**", "NotoSansCJK-%s.ttc" % weight), recursive=True)
    if not paths:
        sys.exit("找不到字型 NotoSansCJK-%s.ttc（Alpine：apk add font-noto-cjk）" % weight)
    path = paths[0]
    for i in range(12):  # .ttc 裡面有日、韓、簡、繁…好幾個，挑名字有 TC 的
        try:
            f = ImageFont.truetype(path, 40, index=i)
        except OSError:
            break
        if " TC" in " ".join(f.getname()):
            return path, i
    return path, 0


BOLD = find_font("Bold")
REG = find_font("Regular")


def font(spec, size):
    return ImageFont.truetype(spec[0], size, index=spec[1])


# ---------- 蠟筆效果 ----------
def wobble_rect(x0, y0, x1, y1, r, amp, seed, step=10):
    """圓角矩形的外框，沿著邊加上慢慢起伏的抖動 → 手畫的歪歪形狀"""
    rnd = random.Random(seed)
    phases = [rnd.uniform(0, 6.28) for _ in range(4)]
    pts = []
    # 沿著圓角矩形走一圈
    w, h = x1 - x0, y1 - y0
    per = 2 * (w + h - 4 * r) + 2 * math.pi * r
    n = max(40, int(per / step))
    for i in range(n):
        s = per * i / n
        x, y = _rr_point(x0, y0, w, h, r, s)
        t = i / n * 2 * math.pi
        d = amp * (math.sin(3 * t + phases[0]) * .6 + math.sin(7 * t + phases[1]) * .3 + math.sin(13 * t + phases[2]) * .15)
        # 往外推一點點（從中心往外的方向）
        cx, cy = x0 + w / 2, y0 + h / 2
        vx, vy = x - cx, y - cy
        L = math.hypot(vx, vy) or 1
        pts.append((x + vx / L * d, y + vy / L * d))
    return pts


def _rr_point(x0, y0, w, h, r, s):
    segs = [
        ("line", (x0 + r, y0), (x0 + w - r, y0)),
        ("arc", (x0 + w - r, y0 + r), -90),
        ("line", (x0 + w, y0 + r), (x0 + w, y0 + h - r)),
        ("arc", (x0 + w - r, y0 + h - r), 0),
        ("line", (x0 + w - r, y0 + h), (x0 + r, y0 + h)),
        ("arc", (x0 + r, y0 + h - r), 90),
        ("line", (x0, y0 + h - r), (x0, y0 + r)),
        ("arc", (x0 + r, y0 + r), 180),
    ]
    for kind, a, b in segs:
        L = math.hypot(b[0] - a[0], b[1] - a[1]) if kind == "line" else math.pi * r / 2
        if s <= L:
            if kind == "line":
                t = s / L if L else 0
                return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
            ang = math.radians(b) + s / r
            return a[0] + r * math.cos(ang), a[1] + r * math.sin(ang)
        s -= L
    return x0 + r, y0


def crayon_stroke(img, pts, color, width, seed, strands=3):
    """沿著 pts 畫好幾條稍微錯開的線，再挖一點小洞 → 蠟筆線"""
    rnd = random.Random(seed)
    layer = Image.new("L", img.size, 0)
    d = ImageDraw.Draw(layer)
    for k in range(strands):
        jit = width * (0.0 if k == 0 else 0.45)
        ox, oy = rnd.uniform(-jit, jit), rnd.uniform(-jit, jit)
        p = [(x + ox + rnd.uniform(-.8, .8), y + oy + rnd.uniform(-.8, .8)) for x, y in pts]
        w = width if k == 0 else max(2, int(width * .45))
        d.line(p + [p[0]], fill=255 if k == 0 else 170, width=w, joint="curve")
    layer = ImageChops.multiply(layer, grain_mask(img.size, seed, holes=.18))
    img.paste(Image.new("RGB", img.size, color), (0, 0), layer)


def crayon_fill(img, pts, color, seed):
    """用 pts 圍起來的形狀塗滿顏色，加一點白色顆粒"""
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).polygon(pts, fill=255)
    mask = ImageChops.multiply(mask, grain_mask(img.size, seed + 1, holes=.08))
    img.paste(Image.new("RGB", img.size, color), (0, 0), mask)


_grain_cache = {}


def grain_mask(size, seed, holes):
    """大部分是白（畫得到），隨機有一些黑點（沒塗到的地方）"""
    key = (size, seed, holes)
    if key not in _grain_cache:
        noise = Image.effect_noise(size, 60).filter(ImageFilter.GaussianBlur(.6))
        cut = int(128 - 128 * (1 - holes * 2.2))  # holes 越大，挖掉越多
        _grain_cache[key] = noise.point(lambda v: 0 if v < cut else 255)
    return _grain_cache[key]


# ---------- 文字 ----------
def wrap(text, f, max_w):
    """中文一個字一個字斷行；英文單字盡量不拆"""
    tokens = re.findall(r"[A-Za-z0-9_.@#+\-]+|\s+|.", text)
    lines, cur = [], ""
    for tk in tokens:
        test = cur + tk
        if f.getlength(test) <= max_w or not cur:
            cur = test
        else:
            lines.append(cur.rstrip())
            cur = tk.lstrip()
    if cur.strip():
        lines.append(cur.rstrip())
    return lines


def fit_title(text, max_w, max_h, max_lines=3):
    """找最大的字：寬度要塞得下，而且全部行數疊起來不能超過 max_h（不然會壓到下面的字）"""
    for size in range(112, 47, -4):   # 短標題字大一點
        f = font(BOLD, size)
        lines = wrap(text, f, max_w)
        orphan = len(lines) > 1 and len(lines[-1].strip()) <= 2   # 最後一行只剩一兩個字很醜，換小一點
        if len(lines) <= max_lines and len(lines) * int(size * 1.22) <= max_h and not orphan:
            return f, lines
    f = font(BOLD, 48)
    lines = wrap(text, f, max_w)[:max_lines]
    lines[-1] = lines[-1][:-1] + "…"
    return f, lines


def ellipsis(text, f, max_w):
    if f.getlength(text) <= max_w:
        return text
    while text and f.getlength(text + "…") > max_w:
        text = text[:-1]
    return text + "…"


# ---------- 畫一張卡片 ----------
def draw_card(out, label, title, desc, mascot, logo, seed):
    rnd = random.Random(seed)
    img = Image.new("RGB", (W, H), PAPER)

    # 外框：整張卡片一圈蠟筆線
    frame = wobble_rect(30, 30, W - 30, H - 30, 46, 5, seed)
    crayon_stroke(img, frame, INK, 9, seed)

    # 左上角的小標籤（像貼紙，橘色）
    lf = font(BOLD, 30)
    lw = int(lf.getlength(label))
    pill = wobble_rect(84, 78, 84 + lw + 52, 78 + 58, 29, 3, seed + 3, step=6)
    crayon_fill(img, pill, CONE, seed + 4)
    crayon_stroke(img, pill, INK, 4, seed + 5, strands=2)
    d = ImageDraw.Draw(img)
    d.text((84 + 26, 78 + 29), label, font=lf, fill=WHITE, anchor="lm")

    # 標題：磚紅字 + 黃色影子（跟網站的大標題一樣）
    # 標題 + 說明放在「小標籤下面」到「網站名上面」這塊（y 160 ~ 480）的正中間
    TOP, BOTTOM = 160, 480
    desc_h = 60 if desc else 0
    tf, lines = fit_title(title, 690, BOTTOM - TOP - desc_h)
    lh = int(tf.size * 1.22)
    y = TOP + (BOTTOM - TOP - len(lines) * lh - desc_h) // 2
    for line in lines:
        d.text((90 + 5, y + 5), line, font=tf, fill=SUN)
        d.text((90, y), line, font=tf, fill=INK)
        y += lh

    # 說明（一行，太長就 …）
    if desc:
        df = font(REG, 34)
        d.text((92, y + 12), ellipsis(desc, df, 680), font=df, fill=INK2)

    # 左下：logo + 網站名
    if logo:
        lg = logo.resize((56, 56))
        img.paste(lg, (88, H - 118), lg)
    nf = font(BOLD, 30)
    d.text((158, H - 90), "青呱 GUA · " + SITE_URL.split("//")[-1], font=nf, fill=TEXT3, anchor="lm")

    # 右邊：三角錐吉祥物，歪一點
    if mascot:
        m = mascot.resize((330, 330)).rotate(rnd.uniform(-8, 4), resample=Image.BICUBIC, expand=True)
        img.paste(m, (W - m.width - 70, H - m.height - 60), m)

    os.makedirs(os.path.dirname(out), exist_ok=True)
    img.save(out, "PNG", optimize=True)


# ---------- HTML 標籤 ----------
def meta_tags(title, desc, url, image, kind="website"):
    e = lambda s: html.escape(s or "", quote=True)
    return "\n".join([
        '  <meta name="description" content="%s">' % e(desc),
        '  <meta property="og:type" content="%s">' % kind,
        '  <meta property="og:site_name" content="青呱 GUA">',
        '  <meta property="og:locale" content="zh_TW">',
        '  <meta property="og:title" content="%s">' % e(title),
        '  <meta property="og:description" content="%s">' % e(desc),
        '  <meta property="og:url" content="%s">' % e(url),
        '  <meta property="og:image" content="%s">' % e(image),
        '  <meta property="og:image:width" content="1200">',
        '  <meta property="og:image:height" content="630">',
        '  <meta name="twitter:card" content="summary_large_image">',
        '  <meta name="theme-color" content="#ff8a1f">',
    ])


def inject(page_html, tags, title=None):
    """把標籤塞進 <head>；已經有 og:title 的頁面就不動"""
    if 'property="og:title"' in page_html:
        return page_html
    # 頁面自己已經有 description 就用它的，不要重複
    if re.search(r'<meta\s+name="description"', page_html):
        tags = "\n".join(l for l in tags.split("\n") if 'name="description"' not in l)
    if title:
        page_html = re.sub(r"<title>.*?</title>", "<title>%s</title>" % html.escape(title), page_html, count=1, flags=re.S)
    return re.sub(r"(<meta charset=[^>]*>)", r"\1\n" + tags.replace("\\", "\\\\"), page_html, count=1)


def main():
    dist, site_json = sys.argv[1], sys.argv[2]
    site = json.load(open(site_json, encoding="utf-8"))
    name = site.get("title", "青呱 GUA")

    def load(p):
        try:
            return Image.open(os.path.join(dist, p.lstrip("/"))).convert("RGBA")
        except OSError:
            return None
    mascot = load("/images/trpd-480.webp")
    logo = load(site.get("logo", "/images/mark.png"))

    # 1. 每篇文章 / 筆記
    reader = open(os.path.join(dist, "read.html"), encoding="utf-8").read()
    n = 0
    for c, label in KIND.items():
        for i, it in enumerate(site.get(c, [])):
            pid = str(it.get("id", ""))
            if not re.fullmatch(r"[A-Za-z0-9_-]+", pid):
                print("跳過（id 只能用英數字、- 和 _）:", pid)
                continue
            title, desc = it.get("title", pid), it.get("desc", "")
            draw_card(os.path.join(dist, "share", c, pid + ".png"), label, title, desc, mascot, logo, seed=zlib.crc32(pid.encode()) & 0xffff)
            url = "%s/read.html?c=%s&id=%s" % (SITE_URL, c, pid)
            img = "%s/share/%s/%s.png" % (SITE_URL, c, pid)
            page = inject(reader, meta_tags(title, desc, url, img, "article"), "%s | %s" % (title, name))
            with open(os.path.join(dist, "share", c, pid + ".html"), "w", encoding="utf-8") as fh:
                fh.write(page)
            n += 1

    # 2. 預設卡片（首頁和其他頁面）
    draw_card(os.path.join(dist, "share", "site.png"), "guatw.net", "青呱 GUA 的窩",
              "高中生・廢物一枚・YouTube訂閱三位數", mascot, logo, seed=7)
    site_img = SITE_URL + "/share/site.png"
    for path in glob.glob(os.path.join(dist, "**", "*.html"), recursive=True):
        rel = os.path.relpath(path, dist).replace(os.sep, "/")
        if rel.startswith("share/"):
            continue
        page = open(path, encoding="utf-8").read()
        t = re.search(r"<title>(.*?)</title>", page, re.S)
        title = html.unescape(t.group(1).strip()) if t else name
        dm = re.search(r'<meta\s+name="description"\s+content="([^"]*)"', page)
        desc = html.unescape(dm.group(1)) if dm else "青呱 GUA 的個人網站"
        url = SITE_URL + "/" + (rel[:-len("index.html")] if rel.endswith("index.html") else rel)
        new = inject(page, meta_tags(title, desc, url, site_img))
        if new != page:
            with open(path, "w", encoding="utf-8") as fh:
                fh.write(new)

    print("分享卡片：%d 篇 + 1 張預設" % n)


if __name__ == "__main__":
    main()
