/*
  首頁動畫
  ------------------------------------------------------------
  做法：每一格（.h-page）跳到畫面上時，JS 幫它加上 .in；
  真正怎麼轉、怎麼動都寫在 home.css 裡，想改動畫 → 改 CSS 就好。

  - 滑到最後一格 #menu 時，頂欄的選單才出現（body.menu-on）
  - 使用者開了「減少動態效果」→ CSS 那邊全部直接顯示，不轉
*/
(function () {
  var ICON = {
    "/friends/": '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
    "/posts/": '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
    "/notes/": '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4z"/><path d="M5 17a3 3 0 0 1 3-3h11M9 8h6"/>',
    "/other/": '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>'
  };
  var DESC = {
    "/friends/": "歡迎來加友站",
    "/posts/": "想到什麼寫什麼。",
    "/notes/": "記錄",
    "/other/": "漫畫、插圖、等小東西。"
  };
  var esc = GUA.esc;
  var nav = (SITE.nav || []).filter(function (it) { return it.href !== "/"; });

  /* ---------- 選單：從 site.js 的 nav 產生 ---------- */
  document.getElementById("hbLinks").innerHTML = nav.map(function (it) {
    return '<a href="' + it.href + '">' + esc(it.title) + "</a>";
  }).join("");

  document.getElementById("menuGrid").innerHTML = nav.map(function (it, i) {
    return '<div class="h-door" data-r="door" style="--d:' + i + '">' +
      '<a class="h-door-main" href="' + it.href + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON[it.href] || ICON["/other/"]) + "</svg>" +
        '<span class="h-door-title">' + esc(it.title) + "</span>" +
        '<span class="h-door-desc">' + esc(DESC[it.href] || "") + "</span>" +
      "</a>" +
    "</div>";
  }).join("");

  /* ---------- 三條線：畫面往左推，右邊滑出選單 ---------- */
  var burger = document.getElementById("burger");
  var drop = document.getElementById("drop");
  var shade = document.getElementById("shade");
  var all = SITE.nav || [];
  drop.innerHTML = all.map(function (it, i) {
    var icon = it.href === "/"
      ? '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'
      : (ICON[it.href] || ICON["/other/"]);
    return '<a href="' + it.href + '" style="--k:' + i + '"' + (it.href === "/" ? ' class="here"' : "") + ">" +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icon + "</svg>" +
      esc(it.title) + "</a>";
  }).join("") +
    '<button class="hb-btn hb-burger side-close" type="button" aria-label="關閉選單"><span></span><span></span><span></span></button>' +
    '<p class="side-hint">往右滑或按 Esc 回去</p>';
  drop.querySelector(".side-close").addEventListener("click", function () { setDrop(false); burger.focus(); });

  function isOpen() { return document.body.classList.contains("drop-open"); }
  function setDrop(open) {
    document.body.classList.toggle("drop-open", open);
    drop.inert = !open;                     // 關著的時候 Tab 鍵不會跑進去
    burger.setAttribute("aria-expanded", open);
    burger.setAttribute("aria-label", open ? "關閉選單" : "開啟選單");
    if (open) setTimeout(function () { drop.querySelector("a").focus({ preventScroll: true }); }, 300);
  }
  burger.addEventListener("click", function () { setDrop(!isOpen()); });
  shade.addEventListener("click", function () { setDrop(false); });     // 點左邊的畫面 → 回來
  drop.addEventListener("click", function (e) { if (e.target.closest("a")) setDrop(false); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && isOpen()) { setDrop(false); burger.focus(); }
  });

  // 手指往右滑 → 關起來（滑的時候選單會跟著手指走）
  var sx = 0, sy = 0, dx = 0, dragging = false;
  document.addEventListener("touchstart", function (e) {
    if (!isOpen()) return;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; dx = 0; dragging = false;
  }, { passive: true });
  document.addEventListener("touchmove", function (e) {
    if (!isOpen()) return;
    var x = e.touches[0].clientX - sx, y = e.touches[0].clientY - sy;
    if (!dragging && Math.abs(x) > 10 && Math.abs(x) > Math.abs(y)) {
      dragging = true;
      document.body.classList.add("dragging");
    }
    if (!dragging) return;
    e.preventDefault();                     // 拖選單的時候不要順便捲動頁面
    dx = Math.max(0, x);
    document.body.style.setProperty("--drag", dx + "px");
  }, { passive: false });
  document.addEventListener("touchend", function () {
    if (!dragging) return;
    dragging = false;
    document.body.classList.remove("dragging");
    document.body.style.removeProperty("--drag");
    if (dx > 60) setDrop(false);            // 拖超過 60px 就關，不然彈回去
  });

  /* ---------- 一格一格的動畫 ---------- */
  // 某一格出現在畫面上 → 加上 .in，CSS 就會把裡面的 [data-r] 轉進來
  // 離開時拿掉 .in，下次滑回來會再播一次
  var body = document.body;
  var pages = [].slice.call(document.querySelectorAll(".h-page"));

  // 同一格裡的東西依序出現：第 0 個、第 1 個…（CSS 用 --d 算延遲）
  pages.forEach(function (pg) {
    pg.querySelectorAll("[data-r]").forEach(function (el, i) { el.style.setProperty("--d", i); });
  });

  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        // 注意：isIntersecting 只要露出一點點就是 true，所以要自己看露出幾 %
        // （用「佔了畫面幾 %」來算，這樣比畫面還高的格子也判斷得出來）
        var shown = e.intersectionRect.height >= window.innerHeight * 0.45;
        e.target.classList.toggle("in", shown);
        // 選單：到最後一格才出現，出現後就不再收起來
        if (shown && e.target.id === "menu") body.classList.add("menu-on");
      });
    }, { threshold: [0, 0.2, 0.35, 0.45, 0.55, 0.7, 0.85, 1] });
    pages.forEach(function (pg) { io.observe(pg); });
    body.classList.add("js");
  }

  /* ---------- 滑鼠滾輪 / 鍵盤：一次只跳一格 ----------
     手機的手指滑動交給 CSS scroll-snap 就很順；
     但電腦的滾輪、觸控板一次可能滑很多，所以自己接手：滾一下 = 下一格 */
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var busyUntil = 0, lastWheel = 0;

  function current() {
    // 離畫面頂端最近的那一格
    var best = 0, min = Infinity;
    pages.forEach(function (pg, i) {
      var d = Math.abs(pg.getBoundingClientRect().top);
      if (d < min) { min = d; best = i; }
    });
    return best;
  }
  function go(step) {
    var i = Math.max(0, Math.min(pages.length - 1, current() + step));
    pages[i].scrollIntoView({ behavior: reduce.matches ? "auto" : "smooth" });
    busyUntil = Date.now() + 750;
  }

  window.addEventListener("wheel", function (e) {
    if (reduce.matches || e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;   // ctrl+滾輪 = 縮放
    e.preventDefault();
    if (isOpen()) { setDrop(false); return; }   // 選單開著時，滾一下先收起來
    var now = Date.now(), quiet = now - lastWheel > 180;
    lastWheel = now;
    // 正在跳格中，或觸控板慣性還在滑（事件一直來）→ 不理它
    if (now < busyUntil || (!quiet && now < busyUntil + 400)) return;
    if (Math.abs(e.deltaY) < 4) return;
    go(e.deltaY > 0 ? 1 : -1);
  }, { passive: false });

  window.addEventListener("keydown", function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || isOpen()) return;
    var k = e.key, step = 0;
    if (k === "ArrowDown" || k === "PageDown" || (k === " " && !e.shiftKey)) step = 1;
    else if (k === "ArrowUp" || k === "PageUp" || (k === " " && e.shiftKey)) step = -1;
    else if (k === "Home") step = -pages.length;
    else if (k === "End") step = pages.length;
    if (!step) return;
    e.preventDefault();
    if (Date.now() >= busyUntil) go(step);
  });

  // 用 Tab 鍵跳到某一格時，那一格要馬上顯示，不然焦點會落在看不見的東西上
  document.addEventListener("focusin", function (e) {
    var pg = e.target.closest && e.target.closest(".h-page");
    if (pg) pg.classList.add("in");
    if (pg && pg.id === "menu") body.classList.add("menu-on");
  });
})();
