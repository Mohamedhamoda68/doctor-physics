/* الدكتور في الفيزياء — طبقة الكتابة فوق صفحات الـPDF */
(function () {
  "use strict";

  var PREFS_KEY = "dip.ink.prefs.v2";
  var prefs = { tool: "pen", color: "#c62828", width: 4, penOnly: false, zoom: 1, editing: false };
  var COLORS = ["#c62828", "#1565c0", "#2e7d32", "#f9a825", "#6a1b9a", "#111111"];
  var WIDTHS = [2, 4, 7];
  var HI_ALPHA = 0.3;
  var state = null;

  function loadPrefs() {
    try {
      var p = JSON.parse(localStorage.getItem(PREFS_KEY) || "null");
      if (p) { for (var k in prefs) { if (p[k] !== undefined) prefs[k] = p[k]; } }
    } catch (e) {}
  }
  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) {}
  }
  loadPrefs();
  prefs.editing = false;
  if (["pen", "hi", "text", "eraser"].indexOf(prefs.tool) < 0) prefs.tool = "pen";

  function ikey(slug, n) { return "dip.ink." + slug + ".p" + n; }
  function loadItems(slug, n) {
    try {
      var v = JSON.parse(localStorage.getItem(ikey(slug, n)) || "[]");
      return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
  }
  function saveItems(pg) {
    try { localStorage.setItem(ikey(state.slug, pg.n), JSON.stringify(pg.items)); } catch (e) {}
  }

  function drawItem(ctx, it, W, H) {
    if (it.t === "s") {
      ctx.save();
      ctx.globalAlpha = it.h ? HI_ALPHA : 1;
      ctx.strokeStyle = it.c;
      ctx.lineWidth = Math.max(1.2, it.w * W / 1000);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      var p = it.p;
      for (var i = 0; i < p.length; i++) {
        var x = p[i][0] * W, y = p[i][1] * H;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      if (p.length === 1) { ctx.lineTo(p[0][0] * W + 0.6, p[0][1] * H + 0.6); }
      ctx.stroke();
      ctx.restore();
    } else if (it.t === "x") {
      ctx.save();
      ctx.fillStyle = it.c;
      ctx.direction = "rtl";
      ctx.textAlign = "right";
      var fs = Math.max(10, it.s * H / 1000);
      ctx.font = "600 " + fs + "px Cairo, system-ui, Tahoma, sans-serif";
      var lines = String(it.v).split("\n");
      for (var k = 0; k < lines.length; k++) {
        ctx.fillText(lines[k], it.x * W, it.y * H + k * fs * 1.55);
      }
      ctx.restore();
    }
  }

  function drawAll(pg) {
    var ctx = pg.ctx;
    ctx.clearRect(0, 0, pg.W, pg.H);
    for (var i = 0; i < pg.items.length; i++) drawItem(ctx, pg.items[i], pg.W, pg.H);
  }

  function snapshot(pg) {
    pg.undo.push(JSON.stringify(pg.items));
    if (pg.undo.length > 40) pg.undo.shift();
    pg.redo.length = 0;
    syncButtons();
  }

  function pos(pg, e) {
    var r = pg.canvas.getBoundingClientRect();
    var x = (e.clientX - r.left) / Math.max(1, r.width);
    var y = (e.clientY - r.top) / Math.max(1, r.height);
    return [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))];
  }

  function segDist(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1;
    if (dx === 0 && dy === 0) return Math.hypot(px - x1, py - y1);
    var t = ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy);
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function hit(pg, pt, radius) {
    var W = pg.W, H = pg.H;
    var x = pt[0] * W, y = pt[1] * H;
    var rx = radius * W / 1000;
    for (var i = pg.items.length - 1; i >= 0; i--) {
      var it = pg.items[i];
      if (it.t === "s") {
        var tol = Math.max(rx, it.w * W / 2000) + 4;
        for (var j = 1; j < it.p.length; j++) {
          if (segDist(x, y, it.p[j - 1][0] * W, it.p[j - 1][1] * H, it.p[j][0] * W, it.p[j][1] * H) <= tol) return i;
        }
        if (it.p.length === 1 && Math.hypot(x - it.p[0][0] * W, y - it.p[0][1] * H) <= tol) return i;
      } else if (it.t === "x") {
        var fs = Math.max(10, it.s * H / 1000);
        var lines = String(it.v).split("\n");
        var wmax = 0;
        for (var k = 0; k < lines.length; k++) wmax = Math.max(wmax, lines[k].length * fs * 0.55);
        var top = it.y * H - fs;
        var bot = it.y * H + lines.length * fs * 1.55;
        if (x >= it.x * W - wmax && x <= it.x * W && y >= top && y <= bot) return i;
      }
    }
    return -1;
  }

  /* ---------- toolbar ---------- */

  var bar = null, shell = null, toggle = null, menu = null;

  function row() {
    var d = document.createElement("div");
    d.className = "ink-bar__row";
    return d;
  }

  function btn(label, title, on, handler) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "ink-btn" + (on ? " is-on" : "");
    b.title = title || label;
    b.innerHTML = label;
    b.addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      handler();
    });
    return b;
  }

  function menuItem(label, handler) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "ink-menu__item";
    b.textContent = label;
    b.addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      if (menu) menu.hidden = true;
      handler();
    });
    return b;
  }

  function buildBar(root) {
    shell = document.createElement("div");
    shell.className = "ink-shell";

    toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "ink-toggle";
    toggle.setAttribute("data-act", "toggle-edit");
    toggle.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L20 8l-4-4L4 16z"/></svg><span>تحرير الصفحة</span>';
    toggle.addEventListener("click", function (ev) {
      ev.preventDefault();
      prefs.editing = !prefs.editing;
      savePrefs();
      refresh();
    });

    bar = document.createElement("div");
    bar.className = "ink-bar";

    var r1 = row();
    [["pen", "قلم"], ["hi", "هايلايتر"], ["text", "نص"], ["eraser", "ممحاة"]].forEach(function (d) {
      var b = btn(d[1], d[1], prefs.tool === d[0], function () {
        prefs.tool = d[0];
        prefs.editing = true;
        savePrefs();
        refresh();
      });
      b.setAttribute("data-tool", d[0]);
      r1.appendChild(b);
    });

    var penOnlyB = btn("قلم فقط", "يتجاهل لمسة الإصبع تمامًا", prefs.penOnly, function () {
      prefs.penOnly = !prefs.penOnly;
      savePrefs();
      refresh();
    });
    penOnlyB.setAttribute("data-act", "penonly");
    r1.appendChild(penOnlyB);

    var moreB = btn("⋯", "أدوات تانية", false, function () {
      if (menu) menu.hidden = !menu.hidden;
    });
    moreB.setAttribute("data-act", "more");
    moreB.setAttribute("aria-haspopup", "true");
    r1.appendChild(moreB);

    var r2 = row();
    r2.className = "ink-bar__row ink-bar__row--colors";
    COLORS.forEach(function (c) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "ink-swatch" + (prefs.color === c ? " is-on" : "");
      b.style.background = c;
      b.title = "لون";
      b.setAttribute("data-color", c);
      b.addEventListener("click", function (ev) {
        ev.preventDefault();
        prefs.color = c;
        savePrefs();
        refresh();
      });
      r2.appendChild(b);
    });
    var sep = document.createElement("span");
    sep.className = "ink-sep";
    r2.appendChild(sep);
    WIDTHS.forEach(function (w) {
      var b = btn('<span class="ink-dot" style="width:' + (w + 3) + 'px;height:' + (w + 3) + 'px"></span>', "سُمك الخط", prefs.width === w, function () {
        prefs.width = w;
        savePrefs();
        refresh();
      });
      b.setAttribute("data-width", String(w));
      r2.appendChild(b);
    });

    menu = document.createElement("div");
    menu.className = "ink-menu";
    menu.hidden = true;
    menu.appendChild(menuItem("تراجع", undo));
    menu.appendChild(menuItem("إعادة", redo));
    menu.appendChild(menuItem("تكبير الصفحة", function () {
      var pg = state && state.pages[state.active];
      if (window.ZOOM && pg && pg.sheet) { window.ZOOM.toggle(pg.sheet); return; }
      prefs.zoom = prefs.zoom >= 2 ? 1 : (prefs.zoom >= 1.5 ? 2 : 1.5);
      savePrefs();
      refresh();
    }));
    menu.appendChild(menuItem("تنزيل الصفحة PNG", exportPng));
    menu.appendChild(menuItem("طباعة / حفظ PDF", function () { window.print(); }));
    menu.appendChild(menuItem("مسح كتابة الصفحة", function () {
      var pg = state && state.pages[state.active];
      if (!pg || !pg.items.length) return;
      snapshot(pg);
      pg.items = [];
      saveItems(pg);
      drawAll(pg);
    }));
    menu.appendChild(menuItem("إيقاف التحرير", function () {
      prefs.editing = false;
      savePrefs();
      refresh();
    }));

    bar.appendChild(r1);
    bar.appendChild(r2);
    bar.appendChild(menu);
    shell.appendChild(toggle);
    shell.appendChild(bar);
    root.insertBefore(shell, root.firstChild);

    document.addEventListener("click", function (ev) {
      if (!menu || menu.hidden) return;
      if (bar && bar.contains(ev.target)) return;
      menu.hidden = true;
    });
  }

  function syncButtons() {
    if (!bar || !state) return;
    var pg = state.pages[state.active];
    var u = bar.querySelector('[data-act="undo"]');
    var r = bar.querySelector('[data-act="redo"]');
    if (u) u.classList.toggle("is-on", !!(pg && pg.undo.length));
    if (r) r.classList.toggle("is-on", !!(pg && pg.redo.length));
  }

  function refresh() {
    if (!bar) return;
    if (shell) shell.classList.toggle("is-editing", !!prefs.editing);
    bar.hidden = !prefs.editing;
    if (toggle) {
      toggle.classList.toggle("is-on", !!prefs.editing);
      var lab = toggle.querySelector("span");
      if (lab) lab.textContent = prefs.editing ? "إيقاف التحرير" : "تحرير الصفحة";
    }
    Array.prototype.forEach.call(bar.querySelectorAll("[data-tool]"), function (b) {
      b.classList.toggle("is-on", b.getAttribute("data-tool") === prefs.tool);
    });
    Array.prototype.forEach.call(bar.querySelectorAll("[data-color]"), function (b) {
      b.classList.toggle("is-on", b.getAttribute("data-color") === prefs.color);
    });
    Array.prototype.forEach.call(bar.querySelectorAll("[data-width]"), function (b) {
      b.classList.toggle("is-on", parseInt(b.getAttribute("data-width"), 10) === prefs.width);
    });
    var po = bar.querySelector('[data-act="penonly"]');
    if (po) po.classList.toggle("is-on", prefs.penOnly);

    if (!state) return;
    state.pages.forEach(function (pg) {
      var draw = prefs.editing && prefs.tool !== "off";
      pg.canvas.style.pointerEvents = draw ? "auto" : "none";
      pg.canvas.style.touchAction = draw ? "none" : "auto";
      pg.canvas.style.cursor = draw ? (prefs.tool === "eraser" ? "cell" : "crosshair") : "auto";
      pg.wrap.style.width = "100%";
    });
    syncButtons();
  }

  function undo() {
    var pg = state.pages[state.active];
    if (!pg || !pg.undo.length) return;
    pg.redo.push(JSON.stringify(pg.items));
    pg.items = JSON.parse(pg.undo.pop());
    saveItems(pg); drawAll(pg); syncButtons();
  }

  function redo() {
    var pg = state.pages[state.active];
    if (!pg || !pg.redo.length) return;
    pg.undo.push(JSON.stringify(pg.items));
    pg.items = JSON.parse(pg.redo.pop());
    saveItems(pg); drawAll(pg); syncButtons();
  }

  /* ---------- text tool ---------- */

  function startText(pg, e) {
    var pt = pos(pg, e);
    var existing = hit(pg, pt, 26);
    var item = null;
    if (existing >= 0 && pg.items[existing].t === "x") {
      item = pg.items[existing];
    } else {
      item = { t: "x", x: pt[0], y: pt[1], v: "", c: prefs.color, s: 26 };
      pg.items.push(item);
    }
    var ta = document.createElement("textarea");
    ta.className = "ink-text";
    ta.value = item.v;
    ta.dir = "rtl";
    ta.style.left = (item.x * 100) + "%";
    ta.style.top = (item.y * 100) + "%";
    pg.wrap.appendChild(ta);
    ta.focus();
    var done = false;
    function commit() {
      if (done) return;
      done = true;
      item.v = ta.value.replace(/\s+$/, "");
      if (!item.v) {
        var i = pg.items.indexOf(item);
        if (i >= 0) pg.items.splice(i, 1);
      } else {
        snapshot(pg);
      }
      saveItems(pg);
      drawAll(pg);
      ta.remove();
    }
    ta.addEventListener("blur", commit);
    ta.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") { ta.value = ""; ta.blur(); }
      if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) ta.blur();
    });
  }

  /* ---------- export ---------- */

  function exportPng() {
    var pg = state.pages[state.active];
    if (!pg || !pg.img || !pg.img.naturalWidth) return;
    var c = document.createElement("canvas");
    c.width = pg.W; c.height = pg.H;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(pg.img, 0, 0, c.width, c.height);
    for (var i = 0; i < pg.items.length; i++) drawItem(ctx, pg.items[i], pg.W, pg.H);
    var a = document.createElement("a");
    a.download = state.slug + "-p" + pg.n + ".png";
    a.href = c.toDataURL("image/png");
    a.click();
  }

  /* ---------- wiring ---------- */

  function attach(pg) {
    var cv = pg.canvas;
    var cur = null, drawing = false, erasing = false;

    cv.addEventListener("pointerdown", function (e) {
      if (!prefs.editing || prefs.tool === "off") return;
      if (prefs.penOnly && e.pointerType !== "pen") return;
      if (prefs.tool === "text") { e.preventDefault(); startText(pg, e); return; }
      e.preventDefault();
      state.active = pg.n - 1;
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      var pt = pos(pg, e);
      if (prefs.tool === "eraser") {
        erasing = true; snapshot(pg);
        var i = hit(pg, pt, 14);
        if (i >= 0) { pg.items.splice(i, 1); saveItems(pg); drawAll(pg); }
        return;
      }
      drawing = true;
      snapshot(pg);
      cur = { t: "s", h: prefs.tool === "hi", c: prefs.color, w: prefs.width, p: [pt] };
      pg.items.push(cur);
      drawAll(pg);
    }, { passive: false });

    cv.addEventListener("pointermove", function (e) {
      if (!drawing && !erasing) return;
      if (prefs.penOnly && e.pointerType !== "pen") return;
      var events = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
      if (!events || !events.length) events = [e];
      if (erasing) {
        for (var k = 0; k < events.length; k++) {
          var i = hit(pg, pos(pg, events[k]), 14);
          if (i >= 0) { pg.items.splice(i, 1); }
        }
        saveItems(pg); drawAll(pg);
        return;
      }
      for (var j = 0; j < events.length; j++) cur.p.push(pos(pg, events[j]));
      drawAll(pg);
    }, { passive: false });

    function end(e) {
      if (!drawing && !erasing) return;
      drawing = false; erasing = false;
      cur = null;
      saveItems(pg);
      syncButtons();
    }
    cv.addEventListener("pointerup", end);
    cv.addEventListener("pointercancel", end);
    cv.addEventListener("pointerleave", function (e) {
      if (cv.hasPointerCapture && cv.hasPointerCapture(e.pointerId)) return;
      end(e);
    });
  }

  function setupPage(sheet, slug, n) {
    var img = sheet.querySelector("img");
    var canvas = sheet.querySelector(".ink__canvas");
    var wrap = sheet.querySelector(".ink");
    if (!img || !canvas || !wrap) return null;
    var pg = {
      n: n, sheet: sheet, img: img, canvas: canvas, wrap: wrap,
      ctx: canvas.getContext("2d"), items: loadItems(slug, n),
      undo: [], redo: [], W: 1000, H: 1400
    };
    function size() {
      var w = img.naturalWidth || 1000, h = img.naturalHeight || 1400;
      pg.W = w; pg.H = h;
      canvas.width = w; canvas.height = h;
      drawAll(pg);
    }
    if (img.complete && img.naturalWidth) size();
    else img.addEventListener("load", size);
    attach(pg);
    return pg;
  }

  window.INK = {
    mount: function (slug, root) {
      var sheets = root.querySelectorAll("[data-pdfpage]");
      if (!sheets.length) return;
      var pages = [];
      Array.prototype.forEach.call(sheets, function (sh, idx) {
        var pg = setupPage(sh, slug, parseInt(sh.getAttribute("data-pdfpage"), 10) || (idx + 1));
        if (pg) pages.push(pg);
      });
      state = { slug: slug, pages: pages, active: 0 };
      buildBar(root);
      refresh();
    },
    unmount: function () { state = null; bar = null; }
  };
})();
