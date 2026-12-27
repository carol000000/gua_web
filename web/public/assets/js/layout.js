/*
 * 全站版型：自動產生 頂欄 / 側欄 / 本頁目錄 / 上下篇
 * 每個頁面只要：
 *   <script src="/assets/js/site.js"></script>
 *   <script src="/assets/js/layout.js"></script>
 *   <main class="doc"> ...內容... </main>
 */
(function () {
  "use strict";

  /* ---------- 換頁的載入動畫 ----------
     - 一開始就幫 <html> 加上 is-loading → CSS 會蓋一層紙 + 轉圈圈的蠟筆圈
     - 整頁（圖片、字型）載好就拿掉，最多等 2.5 秒
     - 點站內連結要離開時加上 is-leaving → 馬上出現轉圈圈，不會覺得卡住
     樣式在 docs.css 的「載入動畫」 */
  (function () {
    var root = document.documentElement;
    root.classList.add("is-loading");
    function done() { root.classList.remove("is-loading", "is-leaving"); }
    window.addEventListener("load", done);
    setTimeout(done, 2500);
    // 按「上一頁」回來時，瀏覽器可能直接拿出舊畫面，要記得把動畫關掉
    window.addEventListener("pageshow", function (e) { if (e.persisted) done(); });

    document.addEventListener("click", function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest && e.target.closest("a[href]");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      var url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;                         // 外部網站
      if (url.pathname === location.pathname && url.search === location.search) return;  // 同一頁的 #錨點
      if (/\.(pdf|png|jpe?g|webp|gif|zip)$/i.test(url.pathname)) return; // 直接開檔案
      root.classList.add("is-leaving");
    });
  })();

  var SITE = window.SITE || { title: "", nav: [] };
  var GUA = (window.GUA = {});

  /* ---------- 小工具 ---------- */
  GUA.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  GUA.readUrl = function (collection, id) {
    return "/read.html?c=" + collection + "&id=" + encodeURIComponent(id);
  };
  GUA.find = function (collection, id) {
    var list = SITE[collection] || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  };

  // 依 group 分組，保留第一次出現的順序
  GUA.grouped = function (list) {
    var groups = [], map = {};
    list.forEach(function (item) {
      var g = item.group || "";
      if (!map[g]) { map[g] = { name: g, items: [] }; groups.push(map[g]); }
      map[g].items.push(item);
    });
    return groups;
  };

  function keyOf(href) {
    var a = document.createElement("a");
    a.href = href;
    if (/\/read\.html$/.test(a.pathname)) {
      var p = new URLSearchParams(a.search);
      return "read:" + p.get("c") + ":" + p.get("id");
    }
    return a.pathname.replace(/index\.html$/, "");
  }
  var currentKey = keyOf(location.href);
  currentKey = (SITE.aliases || {})[currentKey] || currentKey;

  // 把 nav 攤平成一串，用來找「上一頁 / 下一頁」
  function flatten() {
    var out = [];
    SITE.nav.forEach(function (item) {
      out.push({ title: item.title, href: item.href });
      if (item.collection) {
        var raw = SITE[item.collection] || [];
        var hasGroups = raw.some(function (it) { return it.group; });
        GUA.grouped(hasGroups ? raw : GUA.sorted(item.collection)).forEach(function (g) {
          g.items.forEach(function (it) {
            out.push({ title: it.title, href: GUA.readUrl(item.collection, it.id) });
          });
        });
      }
      (item.children || []).forEach(function (c) { out.push({ title: c.title, href: c.href }); });
    });
    return out;
  }

  // 目前頁面屬於哪個大分類（頂欄高亮用）
  function sectionOf(item) {
    if (keyOf(item.href) === currentKey) return true;
    if (item.collection && currentKey.indexOf("read:" + item.collection + ":") === 0) return true;
    if (item.href !== "/" && currentKey.indexOf(item.href) === 0) return true;
    return (item.children || []).some(function (c) { return keyOf(c.href) === currentKey; });
  }

  function link(title, href, cls) {
    var active = keyOf(href) === currentKey;
    return '<a class="' + (cls || "") + (active ? " active" : "") + '" href="' + GUA.esc(href) + '"' +
      (active ? ' aria-current="page"' : "") + ">" + GUA.esc(title) + "</a>";
  }

  /* ---------- 頂欄 ---------- */
  function buildTopbar() {
    var links = SITE.nav.map(function (item) {
      var on = item.href === "/" ? currentKey === "/" : sectionOf(item);
      return '<a class="top-link' + (on ? " active" : "") + '" href="' + item.href + '">' + GUA.esc(item.title) + "</a>";
    }).join("");
    var bar = document.createElement("header");
    bar.className = "topbar";
    bar.innerHTML =
      '<button class="icon-btn menu-btn" type="button" aria-label="開啟選單">' +
        '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
      "</button>" +
      '<a class="brand" href="/"><img src="' + SITE.logo + '" alt="">' + GUA.esc(SITE.title) + "</a>" +
      '<nav class="top-links" aria-label="主要分類">' + links + "</nav>";
    return bar;
  }

  /* ---------- 側欄 ---------- */
  function buildSidebar() {
    var html = SITE.nav.map(function (item) {
      var s = '<div class="sb-group' + (sectionOf(item) ? " open" : "") + '">' + link(item.title, item.href, "sb-title");
      var sub = "";
      var c = item.collection;
      var isCur = function (it) { return currentKey === "read:" + c + ":" + it.id; };
      var li = function (it) { return "<li>" + link(it.title, GUA.readUrl(c, it.id), "sb-link") + "</li>"; };
      var all = c ? GUA.sorted(c) : [];
      if (c && all.some(function (it) { return it.group; })) {
        // 有分類（筆記）：每個分類可以收合，只展開目前這篇所在的分類
        GUA.grouped(SITE[c] || []).forEach(function (g) {
          var open = g.items.some(isCur);
          sub += '<li><details class="sb-fold"' + (open ? " open" : "") + "><summary>" +
            GUA.esc(g.name || "未分類") + '<span class="sb-count">' + g.items.length + "</span></summary><ul>" +
            g.items.map(li).join("") + "</ul></details></li>";
        });
      } else if (c) {
        // 沒分類（文章）：只列最新幾篇，太多就顯示「全部 N 篇」
        var limit = SITE.sidebarLimit || 5;
        var shown = all.slice(0, limit);
        var cur = all.filter(isCur)[0];
        if (cur && shown.indexOf(cur) < 0) shown.push(cur);
        sub += shown.map(li).join("");
        if (all.length > limit) {
          sub += '<li><a class="sb-link sb-more" href="' + item.href + '">全部 ' + all.length + " 篇 →</a></li>";
        }
      }
      (item.children || []).forEach(function (c) {
        sub += "<li>" + link(c.title, c.href, "sb-link") + "</li>";
      });
      if (sub) s += "<ul>" + sub + "</ul>";
      return s + "</div>";
    }).join("");
    var nav = document.createElement("nav");
    nav.className = "sidebar";
    nav.setAttribute("aria-label", "網站目錄");
    nav.innerHTML = html;
    return nav;
  }

  /* ---------- 本頁目錄 + 標題錨點 ---------- */
  function slug(text) {
    return text.trim().toLowerCase().replace(/[\s　]+/g, "-").replace(/[^\wÀ-￿-]/g, "") || "section";
  }

  var tocEl, spyHeadings = [];
  GUA.refresh = function () {
    var main = document.querySelector("main.doc");
    if (!main || !tocEl) return;
    var used = {};
    var heads = Array.prototype.slice.call(main.querySelectorAll("h2, h3")).filter(function (h) {
      return !h.closest(".no-toc");
    });
    heads.forEach(function (h) {
      if (!h.id) {
        var base = slug(h.textContent), id = base, n = 2;
        while (used[id] || document.getElementById(id)) id = base + "-" + n++;
        h.id = id;
      }
      used[h.id] = true;
      if (!h.querySelector(".anchor")) {
        var a = document.createElement("a");
        a.className = "anchor";
        a.href = "#" + h.id;
        a.setAttribute("aria-label", "連結到此段");
        a.textContent = "#";
        h.appendChild(a);
      }
    });
    spyHeadings = heads;
    if (heads.length < 2) {
      tocEl.hidden = true;
      return;
    }
    tocEl.hidden = false;
    tocEl.innerHTML = '<p class="toc-title">本頁目錄</p><ul>' + heads.map(function (h) {
      var text = h.textContent.replace(/#$/, "");
      return '<li class="toc-' + h.tagName.toLowerCase() + '"><a href="#' + encodeURIComponent(h.id) + '" data-id="' + GUA.esc(h.id) + '">' + GUA.esc(text) + "</a></li>";
    }).join("") + "</ul>";
    spy();
  };

  function spy() {
    if (!tocEl || tocEl.hidden) return;
    var cur = null;
    spyHeadings.forEach(function (h) {
      if (h.getBoundingClientRect().top < 110) cur = h.id;
    });
    if (!cur && spyHeadings[0]) cur = spyHeadings[0].id;
    Array.prototype.forEach.call(tocEl.querySelectorAll("a"), function (a) {
      a.classList.toggle("active", a.getAttribute("data-id") === cur);
    });
  }

  /* ---------- 上一頁 / 下一頁 ---------- */
  function buildPager() {
    var flat = flatten(), idx = -1;
    flat.forEach(function (f, i) { if (keyOf(f.href) === currentKey) idx = i; });
    var el = document.createElement("nav");
    el.className = "pager";
    el.setAttribute("aria-label", "上一頁與下一頁");
    if (idx < 0) return el;
    var prev = flat[idx - 1], next = flat[idx + 1];
    el.innerHTML =
      (prev ? '<a class="pager-prev" href="' + GUA.esc(prev.href) + '"><span>上一頁</span>' + GUA.esc(prev.title) + "</a>" : "<span></span>") +
      (next ? '<a class="pager-next" href="' + GUA.esc(next.href) + '"><span>下一頁</span>' + GUA.esc(next.title) + "</a>" : "<span></span>");
    return el;
  }

  // 依日期新到舊排序（日期一樣就照 site.js 裡的順序）
  GUA.sorted = function (collection) {
    return (SITE[collection] || [])
      .map(function (it, i) { return { it: it, i: i }; })
      // 置頂（pinned: true）的排最前面，其他依日期新到舊
      .sort(function (a, b) {
        return (b.it.pinned ? 1 : 0) - (a.it.pinned ? 1 : 0) ||
          String(b.it.date || "").localeCompare(String(a.it.date || "")) || a.i - b.i;
      })
      .map(function (x) { return x.it; });
  };

  /* ---------- 文章列表（文章心得 / 筆記）：搜尋 + 篩選 + 分頁 ---------- */
  GUA.renderList = function (target, collection, opts) {
    opts = opts || {};
    var el = typeof target === "string" ? document.querySelector(target) : target;
    if (!el) return;
    var all = GUA.sorted(collection);
    if (!all.length) {
      el.innerHTML = '<p class="empty">這裡還空空的，之後會慢慢補上。</p>';
      return;
    }
    var perPage = opts.perPage || SITE.perPage || 10;
    var byGroup = all.some(function (it) { return it.group; }); // 筆記用分類篩選，文章用標籤
    var filters = [];
    all.forEach(function (it) {
      (byGroup ? [it.group || "未分類"] : it.tags || []).forEach(function (f) {
        if (filters.indexOf(f) < 0) filters.push(f);
      });
    });

    // 狀態放在網址上（?q=&f=&page=），重新整理或上一頁都會保留
    var params = new URLSearchParams(location.search);
    var state = { q: params.get("q") || "", f: params.get("f") || "", page: parseInt(params.get("page"), 10) || 1 };
    if (filters.indexOf(state.f) < 0) state.f = "";

    el.innerHTML =
      '<div class="list-tools">' +
        '<input class="list-search" type="search" placeholder="搜尋標題或介紹…" aria-label="搜尋">' +
        (filters.length > 1
          ? '<div class="list-filters" role="group" aria-label="' + (byGroup ? "分類" : "標籤") + '">' +
              ['<button type="button" data-f="">全部</button>'].concat(filters.map(function (f) {
                return '<button type="button" data-f="' + GUA.esc(f) + '">' + GUA.esc(f) + "</button>";
              })).join("") + "</div>"
          : "") +
      "</div>" +
      '<p class="list-count"></p><ul class="entry-list"></ul><nav class="pagination" aria-label="分頁"></nav>';
    var input = el.querySelector(".list-search");
    var ul = el.querySelector(".entry-list");
    var count = el.querySelector(".list-count");
    var nav = el.querySelector(".pagination");
    input.value = state.q;

    function item(it) {
      var tags = (it.tags || []).map(function (t) { return '<span class="tag">' + GUA.esc(t) + "</span>"; }).join("");
      return '<li><a class="entry' + (it.cover ? " has-cover" : "") + '" href="' + GUA.readUrl(collection, it.id) + '">' +
        '<span class="entry-text">' +
          '<span class="entry-meta">' + (it.pinned ? '<span class="tag hot pin">置頂</span>' : "") + GUA.esc(it.date || "") + (it.group ? " · " + GUA.esc(it.group) : "") + "</span>" +
          '<span class="entry-title">' + GUA.esc(it.title) + "</span>" +
          (it.desc ? '<span class="entry-desc">' + GUA.esc(it.desc) + "</span>" : "") +
          (tags ? '<span class="entry-tags">' + tags + "</span>" : "") +
        "</span>" +
        // 有 cover 才顯示預覽圖
        (it.cover ? '<img class="entry-cover" src="' + GUA.esc(it.cover) + '" alt="" loading="lazy">' : "") +
        "</a></li>";
    }

    // 頁碼太多時中間用 … 省略
    function pageList(cur, total) {
      var out = [];
      for (var i = 1; i <= total; i++) {
        if (i === 1 || i === total || Math.abs(i - cur) <= 1) out.push(i);
        else if (out[out.length - 1] !== "…") out.push("…");
      }
      return out;
    }

    function render(scroll) {
      var q = state.q.trim().toLowerCase();
      var list = all.filter(function (it) {
        var fs = byGroup ? [it.group || "未分類"] : it.tags || [];
        if (state.f && fs.indexOf(state.f) < 0) return false;
        if (!q) return true;
        return [it.title, it.desc, (it.tags || []).join(" "), it.group].join(" ").toLowerCase().indexOf(q) >= 0;
      });
      var pages = Math.max(1, Math.ceil(list.length / perPage));
      state.page = Math.min(Math.max(1, state.page), pages);
      var start = (state.page - 1) * perPage;

      ul.innerHTML = list.slice(start, start + perPage).map(item).join("") ||
        '<li class="empty">找不到符合的' + (collection === "notes" ? "筆記" : "文章") + "。</li>";
      count.textContent = "共 " + list.length + " 篇" + (pages > 1 ? "・第 " + state.page + " / " + pages + " 頁" : "");
      Array.prototype.forEach.call(el.querySelectorAll(".list-filters button"), function (b) {
        b.setAttribute("aria-pressed", String(b.getAttribute("data-f") === state.f));
      });

      nav.innerHTML = pages > 1
        ? '<button type="button" data-p="' + (state.page - 1) + '"' + (state.page === 1 ? " disabled" : "") + ">← 上一頁</button>" +
          pageList(state.page, pages).map(function (p) {
            return p === "…" ? '<span class="gap">…</span>'
              : '<button type="button" data-p="' + p + '"' + (p === state.page ? ' aria-current="page"' : "") + ">" + p + "</button>";
          }).join("") +
          '<button type="button" data-p="' + (state.page + 1) + '"' + (state.page === pages ? " disabled" : "") + ">下一頁 →</button>"
        : "";

      var p = new URLSearchParams();
      if (state.q) p.set("q", state.q);
      if (state.f) p.set("f", state.f);
      if (state.page > 1) p.set("page", state.page);
      var qs = p.toString();
      history.replaceState(null, "", location.pathname + (qs ? "?" + qs : ""));
      if (scroll) el.scrollIntoView({ block: "start" });
    }

    input.addEventListener("input", function () { state.q = input.value; state.page = 1; render(); });
    el.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b || b.disabled) return;
      if (b.hasAttribute("data-f")) { state.f = b.getAttribute("data-f"); state.page = 1; render(); }
      else if (b.hasAttribute("data-p")) { state.page = Number(b.getAttribute("data-p")); render(true); }
    });
    render();
  };

  // 首頁「最近更新」：混合文章和筆記，依日期排序
  GUA.renderRecent = function (target, limit) {
    var el = document.querySelector(target);
    if (!el) return;
    var all = [];
    ["posts", "notes"].forEach(function (c) {
      (SITE[c] || []).forEach(function (it) { all.push({ it: it, c: c }); });
    });
    all.sort(function (a, b) { return String(b.it.date).localeCompare(String(a.it.date)); });
    all = all.slice(0, limit || 5);
    var label = { posts: "文章心得", notes: "筆記" };
    el.innerHTML = all.length
      ? '<ul class="recent">' + all.map(function (x) {
          return '<li><a href="' + GUA.readUrl(x.c, x.it.id) + '"><span class="recent-kind">' + label[x.c] +
            "</span>" + GUA.esc(x.it.title) + '<time>' + GUA.esc(x.it.date || "") + "</time></a></li>";
        }).join("") + "</ul>"
      : '<p class="empty">還沒有任何文章。</p>';
  };

  /* ---------- 暴雷 / 打碼：點一下才顯示 ---------- */
  document.addEventListener("click", function (e) {
    var sp = e.target.closest && e.target.closest(".spoiler:not(.revealed)");
    if (!sp) return;
    e.preventDefault();
    sp.classList.add("revealed");
    sp.removeAttribute("tabindex");
    sp.removeAttribute("role");
    sp.removeAttribute("aria-label");
  });
  document.addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target.classList && e.target.classList.contains("spoiler") &&
        !e.target.classList.contains("revealed")) {
      e.preventDefault();
      e.target.click();
    }
  });
  // 讓 .spoiler 可以用鍵盤操作
  GUA.prepareSpoilers = function (root) {
    Array.prototype.forEach.call((root || document).querySelectorAll(".spoiler:not(.revealed)"), function (sp) {
      if (sp.querySelector("img")) sp.classList.add("spoiler-img");
      sp.setAttribute("tabindex", "0");
      sp.setAttribute("role", "button");
      sp.setAttribute("aria-label", "暴雷內容，按一下顯示");
    });
  };

  /* ---------- 蠟筆濾鏡 ----------
     全站的手繪線條、色塊都用這幾個 SVG 濾鏡（CSS 裡寫 filter: url(#crayon)）。
     濾鏡一定要在同一個頁面裡，所以由這裡塞進每一頁。
     - crayon       色塊 + 外框：大範圍扭歪（亂）→ 邊緣抖動（細）→ 雜訊挖小洞（蠟筆感）
     - crayon2      第二筆外框：同樣做法、換一組亂數，疊上去像描了好幾次
     - crayon-line  線條用：只抖不大扭 */
  function addCrayonFilters() {
    if (document.getElementById("crayon")) return;
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.setAttribute("class", "crayon-defs");
    svg.innerHTML = [
      '<filter id="crayon" x="-15%" y="-15%" width="130%" height="130%">',
      '<feTurbulence type="fractalNoise" baseFrequency="0.013" numOctaves="2" seed="11" result="big"/>',
      '<feDisplacementMap in="SourceGraphic" in2="big" scale="16" result="shape"/>',
      '<feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="4" result="fine"/>',
      '<feDisplacementMap in="shape" in2="fine" scale="2.5" result="rough"/>',
      '<feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves="2" seed="9" result="dots"/>',
      '<feColorMatrix in="dots" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.6 1.7" result="mask"/>',
      '<feComposite in="rough" in2="mask" operator="in"/>',
      '</filter>',
      '<filter id="crayon2" x="-15%" y="-15%" width="130%" height="130%">',
      '<feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="23" result="big"/>',
      '<feDisplacementMap in="SourceGraphic" in2="big" scale="12" result="shape"/>',
      '<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="31" result="fine"/>',
      '<feDisplacementMap in="shape" in2="fine" scale="3" result="rough"/>',
      '<feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="17" result="dots"/>',
      '<feColorMatrix in="dots" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -3 2.1" result="mask"/>',
      '<feComposite in="rough" in2="mask" operator="in"/>',
      '</filter>',
      '<filter id="crayon-line" x="-5%" y="-60%" width="110%" height="220%">',
      '<feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="7" result="big"/>',
      '<feDisplacementMap in="SourceGraphic" in2="big" scale="6" result="shape"/>',
      '<feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="2" result="fine"/>',
      '<feDisplacementMap in="shape" in2="fine" scale="3" result="rough"/>',
      '<feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="2" seed="5" result="dots"/>',
      '<feColorMatrix in="dots" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.4 1.9" result="mask"/>',
      '<feComposite in="rough" in2="mask" operator="in"/>',
      '</filter>'
    ].join("");
    document.body.insertBefore(svg, document.body.firstChild);
  }

  /* ---------- 蠟筆尾巴 + 點擊噴開 ----------
     蓋一張透明 canvas 在整個畫面上：
     - 滑鼠移動 / 手指滑動：畫一條橘色蠟筆線，舊的地方慢慢變細、變淡、消失
     - 點一下 / 手指點一下：蠟筆往外噴開一圈短短的筆觸
     開了「減少動態效果」就不畫；canvas 不擋點擊（pointer-events: none） */
  function startCrayonTrail() {
    if (!window.matchMedia || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    var LIFE = 450;          // 尾巴的一個點活多久（毫秒）
    var WIDTH = 7;           // 尾巴最粗的地方幾 px
    var STRANDS = 4;         // 一筆由幾條細線組成（看起來毛毛的，像蠟筆）
    var SPLASH = 12;         // 點一下噴出幾筆
    var SPLASH_LIFE = 700;   // 噴出來的筆觸活多久（毫秒）

    var css = getComputedStyle(document.documentElement);
    function c(name, fallback) { return css.getPropertyValue(name).trim() || fallback; }
    var color = c("--cone", "#ff8a1f");
    var splashColors = [c("--cone", "#ff8a1f"), c("--brick", "#ff5b1f"), c("--sun", "#ffdd5c"), c("--ink", "#c8400a")];

    var cv = document.createElement("canvas");
    cv.className = "crayon-trail";
    cv.setAttribute("aria-hidden", "true");
    document.body.appendChild(cv);
    var ctx = cv.getContext("2d");
    var dpr = 1, pts = [], bits = [], running = false;

    function size() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = innerWidth * dpr;
      cv.height = innerHeight * dpr;
    }
    size();
    window.addEventListener("resize", size);

    function wake() { if (!running) { running = true; requestAnimationFrame(draw); } }

    // 尾巴加一個點：每個點先決定好每條細線偏多少，畫的時候才不會一直閃
    function addPoint(x, y) {
      var off = [];
      for (var k = 0; k < STRANDS; k++) off.push([(Math.random() - .5) * WIDTH * .9, (Math.random() - .5) * WIDTH * .9]);
      pts.push({ x: x, y: y, t: performance.now(), off: off });
      wake();
    }
    // 噴開：一圈往外飛的小筆觸，角度、速度、顏色、粗細都隨機
    function splash(x, y) {
      var now = performance.now();
      for (var i = 0; i < SPLASH; i++) {
        var ang = (i / SPLASH) * Math.PI * 2 + (Math.random() - .5) * .6;
        var speed = 14 + Math.random() * 24;               // 飛多遠（px）
        bits.push({
          x: x, y: y, ang: ang, dist: speed, t: now,
          w: 2 + Math.random() * 2.5,
          color: splashColors[Math.floor(Math.random() * splashColors.length)],
          wob: (Math.random() - .5) * .8                   // 飛的時候稍微彎
        });
      }
      wake();
    }

    // 滑鼠、觸控筆：用 pointermove
    window.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch") return;                // 手指交給下面的 touchmove
      addPoint(e.clientX, e.clientY);
    }, { passive: true });
    // 手指：用 touchmove（手指一滑，瀏覽器開始捲動後就收不到 pointermove 了）
    window.addEventListener("touchmove", function (e) {
      var t = e.touches[0];
      if (t) addPoint(t.clientX, t.clientY);
    }, { passive: true });
    window.addEventListener("touchend", function () { pts.push(null); }, { passive: true });
    document.addEventListener("mouseleave", function () { pts.push(null); });
    // 點一下（滑鼠、手指都算）
    window.addEventListener("pointerdown", function (e) { splash(e.clientX, e.clientY); }, { passive: true });

    function ease(t) { return 1 - Math.pow(1 - t, 3); }    // 一開始飛很快，後面慢下來

    function draw(now) {
      while (pts.length && (pts[0] === null || now - pts[0].t > LIFE)) pts.shift();
      bits = bits.filter(function (b) { return now - b.t < SPLASH_LIFE; });

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.lineCap = "round";

      // 尾巴
      ctx.strokeStyle = color;
      for (var i = 1; i < pts.length; i++) {
        var a = pts[i - 1], b = pts[i];
        if (!a || !b) continue;
        var life = 1 - (now - b.t) / LIFE;                // 1 = 剛畫的，0 = 快消失
        if (life <= 0) continue;
        for (var k = 0; k < STRANDS; k++) {
          ctx.globalAlpha = life * (k === 0 ? .9 : .45);
          ctx.lineWidth = Math.max(.6, WIDTH * life * (k === 0 ? .55 : .3));
          ctx.beginPath();
          ctx.moveTo(a.x + a.off[k][0] * life, a.y + a.off[k][1] * life);
          ctx.lineTo(b.x + b.off[k][0] * life, b.y + b.off[k][1] * life);
          ctx.stroke();
        }
      }

      // 噴開的筆觸：從「前一點」畫到「現在這點」，像一小段一小段蠟筆
      bits.forEach(function (b) {
        var p = (now - b.t) / SPLASH_LIFE;                // 0 → 1
        var d0 = b.dist * ease(Math.max(0, p - .25)) * .9, d1 = b.dist * ease(p);
        var a0 = b.ang + b.wob * p - b.wob * .25, a1 = b.ang + b.wob * p;
        ctx.globalAlpha = 1 - p * p;                       // 先很清楚，最後才淡掉
        ctx.strokeStyle = b.color;
        ctx.lineWidth = b.w * (1 - p * .6);
        ctx.beginPath();
        ctx.moveTo(b.x + Math.cos(a0) * d0, b.y + Math.sin(a0) * d0);
        ctx.lineTo(b.x + Math.cos(a1) * d1, b.y + Math.sin(a1) * d1);
        ctx.stroke();
        // 旁邊再一條細的，像蠟筆的毛邊
        ctx.lineWidth = b.w * .35;
        ctx.globalAlpha = (1 - p * p) * .5;
        ctx.beginPath();
        ctx.moveTo(b.x + Math.cos(a0 + .06) * d0, b.y + Math.sin(a0 + .06) * d0);
        ctx.lineTo(b.x + Math.cos(a1 + .06) * d1 * .92, b.y + Math.sin(a1 + .06) * d1 * .92);
        ctx.stroke();
      });

      ctx.globalAlpha = 1;
      if (pts.length || bits.length) requestAnimationFrame(draw);
      else { running = false; ctx.clearRect(0, 0, innerWidth, innerHeight); }
    }
  }

  /* ---------- 組裝 ---------- */
  function init() {
    addCrayonFilters();
    startCrayonTrail();
    var main = document.querySelector("main.doc");
    if (!main) return;
    var body = document.body;

    var topbar = buildTopbar();
    var sidebar = buildSidebar();
    var overlay = document.createElement("div");
    overlay.className = "overlay";

    var shell = document.createElement("div");
    shell.className = "shell";
    var page = document.createElement("div");
    page.className = "page";
    tocEl = document.createElement("aside");
    tocEl.className = "toc";
    tocEl.hidden = true;

    var footer = document.createElement("footer");
    footer.className = "site-footer";
    footer.innerHTML = "© " + new Date().getFullYear() + " " + GUA.esc(SITE.title) +
      (SITE.repo ? ' · <a href="' + SITE.repo + '" target="_blank" rel="noopener">GitHub</a>' : "");

    main.parentNode.insertBefore(shell, main);
    page.appendChild(main);
    page.appendChild(buildPager());
    page.appendChild(footer);
    shell.appendChild(sidebar);
    shell.appendChild(page);
    shell.appendChild(tocEl);
    body.insertBefore(overlay, shell);
    body.insertBefore(topbar, overlay);
    if (main.classList.contains("wide")) shell.classList.add("is-wide");

    // 手機版側欄
    function closeNav() { body.classList.remove("nav-open"); }
    topbar.querySelector(".menu-btn").addEventListener("click", function () {
      body.classList.toggle("nav-open");
    });
    overlay.addEventListener("click", closeNav);
    sidebar.addEventListener("click", function (e) { if (e.target.closest("a")) closeNav(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeNav(); });

    GUA.refresh();
    GUA.prepareSpoilers(main);
    var ticking = false;
    window.addEventListener("scroll", function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () { spy(); ticking = false; });
    }, { passive: true });

    // 有 #錨點 時，版型建好後再捲一次
    if (location.hash) {
      var t = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (t) t.scrollIntoView();
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
