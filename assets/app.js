/* ---------- عارض الصفحات: ملاءمة العرض + تكبير بإصبعين + سحب ---------- */
(function () {
  var MAX = 4;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function Viewer(port) {
    var stage = port.querySelector(".ink") || port.firstElementChild;
    if (!stage) return null;

    var s = 1, tx = 0, ty = 0;

    function apply() {
      stage.style.transform = "translate3d(" + tx + "px," + ty + "px,0) scale(" + s + ")";
      port.classList.toggle("is-zoomed", s > 1.01);
    }
    function limits() {
      var pw = port.clientWidth, ph = port.clientHeight;
      var w = stage.offsetWidth, h = stage.offsetHeight;
      return { minX: Math.min(0, pw - w * s), minY: Math.min(0, ph - h * s) };
    }
    function settle() {
      var l = limits();
      tx = clamp(tx, l.minX, 0);
      ty = clamp(ty, l.minY, 0);
    }
    function scaleTo(ns, ax, ay) {
      ns = clamp(ns, 1, MAX);
      if (typeof ax === "number") {
        var k = ns / s;
        tx = ax - k * (ax - tx);
        ty = ay - k * (ay - ty);
      }
      s = ns;
      if (s <= 1.001) { s = 1; tx = 0; ty = 0; }
      settle();
      apply();
    }
    function local(x, y) {
      var r = port.getBoundingClientRect();
      return { x: x - r.left, y: y - r.top };
    }
    function toFit() {
      s = 1; tx = 0; ty = 0;
      apply();
    }

    var t0 = null, lastTap = 0;

    function editing() {
      var cv = port.querySelector(".ink__canvas");
      return !!cv && getComputedStyle(cv).pointerEvents !== "none";
    }

    port.addEventListener("touchstart", function (e) {
      if (editing()) return;
      if (e.touches.length === 2) {
        var a = e.touches[0], b = e.touches[1];
        t0 = {
          d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1,
          s: s,
          m: local((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2)
        };
        port.classList.add("is-dragging");
      } else if (e.touches.length === 1 && s > 1.01) {
        t0 = { x: e.touches[0].clientX, y: e.touches[0].clientY, tx: tx, ty: ty };
        port.classList.add("is-dragging");
      } else if (e.touches.length === 1) {
        var now = Date.now();
        if (now - lastTap < 320) {
          var p = local(e.touches[0].clientX, e.touches[0].clientY);
          scaleTo(s > 1.01 ? 1 : 2.2, p.x, p.y);
          lastTap = 0;
        } else {
          lastTap = now;
        }
      }
    }, { passive: true });

    port.addEventListener("touchmove", function (e) {
      if (editing() || !t0) return;
      if (e.touches.length === 2 && t0.d) {
        e.preventDefault();
        var a = e.touches[0], b = e.touches[1];
        var d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1;
        var m = local((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
        tx += m.x - t0.m.x;
        ty += m.y - t0.m.y;
        t0.m = m;
        scaleTo(t0.s * (d / t0.d), m.x, m.y);
      } else if (e.touches.length === 1 && typeof t0.tx === "number") {
        e.preventDefault();
        tx = t0.tx + (e.touches[0].clientX - t0.x);
        ty = t0.ty + (e.touches[0].clientY - t0.y);
        settle();
        apply();
      }
    }, { passive: false });

    function end(e) {
      if (e && e.touches && e.touches.length) return;
      if (s < 1.08) toFit();
      t0 = null;
      port.classList.remove("is-dragging");
    }
    port.addEventListener("touchend", end);
    port.addEventListener("touchcancel", end);

    /* سفاري على iOS */
    port.addEventListener("gesturestart", function (e) {
      e.preventDefault();
      t0 = { d: 1, s: s, m: { x: port.clientWidth / 2, y: port.clientHeight / 2 } };
      port.classList.add("is-dragging");
    }, { passive: false });
    port.addEventListener("gesturechange", function (e) {
      e.preventDefault();
      if (!t0) return;
      scaleTo(t0.s * e.scale, t0.m.x, t0.m.y);
    }, { passive: false });
    port.addEventListener("gestureend", function (e) {
      e.preventDefault();
      end();
    }, { passive: false });

    port.addEventListener("dblclick", function (e) {
      var p = local(e.clientX, e.clientY);
      scaleTo(s > 1.01 ? 1 : 2.2, p.x, p.y);
    });

    return {
      reset: toFit,
      toggle: function () { scaleTo(s > 1.01 ? 1 : 2.2); },
      set: function (n) { scaleTo(n); },
      scale: function () { return s; }
    };
  }

  function find(sheet) {
    var p = sheet && sheet.querySelector ? sheet.querySelector(".zoomport") : null;
    return p && p.__zoom ? p.__zoom : null;
  }

  window.ZOOM = {
    mount: function (root) {
      Array.prototype.forEach.call(root.querySelectorAll(".zoomport"), function (p) {
        if (!p.__zoom) p.__zoom = Viewer(p);
      });
    },
    toggle: function (sheet) {
      var v = find(sheet);
      if (v) v.toggle();
    },
    set: function (sheet, n) {
      var v = find(sheet);
      if (v) v.set(n);
    },
    resetAll: function () {
      Array.prototype.forEach.call(document.querySelectorAll(".zoomport"), function (p) {
        if (p.__zoom) p.__zoom.reset();
      });
    }
  };
})();

  function viewBank() {
    if (!window.DIP_BANK) return bankLoading();
    var secs = window.DIP_BANK.sections;
    var totals = courseTotals();
    var totalExams = 0, totalQ = 0;

    var blocks = secs.map(function (s) {
      var appIdx = bankAppSectionByName(s.name);
      var pos = appIdx >= 0 ? totals.starts[appIdx] : 1;
      var rows = s.exams.map(function (e) {
        totalQ += e.count;
        totalExams += 1;
        var hw = bankExamKind(e) === "hw";
        return pfRow({
          kind: hw ? "hw" : "exam",
          href: "#/bank/" + e.id + "/1",
          title: e.name,
          btn: hw ? "فتح الواجب" : "أمتحن",
          icon: hw ? ICON_PEN : ICON_ASK,
          pct: bankPct(e)
        });
      }).join("");
      return '' +
        '<section class="pf-group">' +
          '<div class="pf-group__head">' +
            '<span class="pf-group__pos">(' + pos + '/' + totals.total + ')</span>' +
            '<span class="pf-group__name">' + esc(s.name) + '</span>' +
          '</div>' +
          '<div class="pf-list">' + rows + '</div>' +
        '</section>';
    }).join("");

    return '' +
      '<div class="stack">' +
        '<div class="page-head">' +
          '<p class="eyebrow">بنك الأسئلة</p>' +
          '<h1 class="page-title">كل سؤال في صفحة</h1>' +
          '<p class="page-sub">' + totalQ + ' سؤال في ' + totalExams + ' امتحان وواجب، بنفس ترتيب المنصة. اضغط على أي امتحان تبدأ منه.</p>' +
        '</div>' +
        '<div class="stats stats--3">' +
          '<div class="stat"><span class="stat__num">' + secs.length + '</span><span class="stat__label">أقسام</span></div>' +
          '<div class="stat"><span class="stat__num">' + totalExams + '</span><span class="stat__label">امتحان</span></div>' +
          '<div class="stat"><span class="stat__num">' + totalQ + '</span><span class="stat__label">سؤال</span></div>' +
        '</div>' +
        blocks +
        creditLine() +
      '</div>';
  }

(function () {
  "use strict";

  var DATA = window.DIP_DATA || { app: "الدكتور في الفيزياء", dedication: "", source: "", sections: [] };
  /* الفصول -> الأبواب: كل باب بيبقى سكشن داخلي */
  (function buildSections() {
    if (DATA.chapters && DATA.chapters.length) {
      var flat = [];
      DATA.chapters.forEach(function (ch) {
        (ch.units || []).forEach(function (u) {
          flat.push({ name: u.name, chapter: ch.name, items: u.items || [], lectures: u.lectures || 0 });
        });
      });
      DATA.sections = flat;
    }
    if (!DATA.sections) DATA.sections = [];
  })();

  function unitIndexByName(name) {
    for (var i = 0; i < DATA.sections.length; i++) {
      if (String(DATA.sections[i].name) === String(name)) return i;
    }
    return -1;
  }

  var appEl = document.getElementById("app");
  var backEl = document.getElementById("back");
  var backLabel = document.getElementById("back-label");
  var SOURCE = DATA.source || "";

  var ICON_PLAY = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 5.2v13.6L19 12z"/></svg>';
  var ICON_LINK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4l-8.5 8.5"/><path d="M18.5 14.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1h4.5"/></svg>';
  var ICON_CHEVRON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';
  var ICON_CLOCK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.8"/></svg>';
  var ICON_PDF = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7z"/><path d="M14 3v4h4"/><path d="M9 13h6"/><path d="M9 17h4"/></svg>';
  var ICON_PEN = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l4.5-1 9-9a2.1 2.1 0 0 0-3-3l-9 9z"/><path d="M13.5 5.5l3 3"/></svg>';
  var ICON_ASK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.3 2.4c-.6.2-.9.8-.9 1.4v.3"/><path d="M12 17h.01"/></svg>';
  var ICON_DOWNLOAD = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="M7.5 10.5L12 15l4.5-4.5"/><path d="M5 19h14"/></svg>';

  var ICON_UP = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>';
  var ICON_CHECK = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5"/></svg>';

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtDur(sec) {
    var s = parseInt(sec, 10);
    if (!isFinite(s) || s <= 0) return "";
    if (s < 60) return "أقل من دقيقة";
    var m = Math.round(s / 60);
    if (m === 1) return "دقيقة واحدة";
    if (m === 2) return "دقيقتين";
    if (m < 60) return m + " دقيقة";
    var h = Math.floor(m / 60);
    var r = m % 60;
    var hours = h === 1 ? "ساعة" : (h === 2 ? "ساعتين" : h + " ساعات");
    return r ? hours + " و" + r + " دقيقة" : hours;
  }

  function counts(section) {
    var v = 0, p = 0, sec = 0, ex = 0;
    section.items.forEach(function (it) {
      if (it.type === "video") { v++; sec += (parseInt(it.sec, 10) || 0); }
      else if (it.type === "pdf") p++;
      else if (it.type === "exam") ex++;
    });
    return { videos: v, pdfs: p, sec: sec, exams: ex };
  }

  function fmtTotal(sec) {
    var s = parseInt(sec, 10) || 0;
    if (!s) return "";
    if (s < 3600) return fmtDur(s);
    return Math.round(s / 3600) + " ساعة";
  }

  function metaLine(section) {
    var c = counts(section);
    var parts = [];
    if (c.videos) parts.push(c.videos + (c.videos === 1 ? " فيديو" : " فيديو"));
    if (c.pdfs) parts.push(c.pdfs + (c.pdfs === 1 ? " ورقة PDF" : " أوراق PDF"));
    if (c.exams) parts.push(c.exams + (c.exams === 1 ? " امتحان" : " امتحانات"));
    if (c.sec) parts.push(fmtTotal(c.sec));
    return parts.join(" · ");
  }

  function findSection(idx) { return DATA.sections[idx] || null; }

  function findItem(kind, key) {
    for (var i = 0; i < DATA.sections.length; i++) {
      var s = DATA.sections[i];
      for (var j = 0; j < s.items.length; j++) {
        var it = s.items[j];
        if (kind === "video" && it.type === "video" && it.id === key) return { section: s, index: i, item: it };
        if (kind === "pdf" && it.type === "pdf" && it.slug === key) return { section: s, index: i, item: it };
      }
    }
    return null;
  }

  function watchUrl(id) { return "https://www.youtube.com/watch?v=" + encodeURIComponent(id); }
  function embedUrl(id) {
    return "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(id) +
      "?rel=0&modestbranding=1&playsinline=1&color=white";
  }
  function pageScript(it, n) { return "assets/pdfs/" + it.slug + "-p-" + n + ".js?v=" + (window.DIP_VER || 1); }

  var scriptCache = {};

  function loadScript(src, cb) {
    if (scriptCache[src]) { cb(true); return; }
    var s = document.createElement("script");
    s.src = src; s.async = true;
    s.onload = function () { scriptCache[src] = true; cb(true); };
    s.onerror = function () { cb(false); };
    document.head.appendChild(s);
  }

  function pageData(slug, n) {
    var g = window.DIP_PAGES || {};
    return g[slug + "|" + n] || g[slug + "|-" + n] || null;
  }

  function hydratePdf(it) {
    var holders = appEl.querySelectorAll("[data-pdfpage]");
    Array.prototype.forEach.call(holders, function (h) {
      var n = h.getAttribute("data-pdfpage");
      var img = h.querySelector("img");
      var data = pageData(it.slug, n);
      function show() {
        data = pageData(it.slug, n);
        if (data && img) { img.src = data; img.hidden = false; h.classList.add("is-ready"); }
        else { h.classList.add("is-failed"); var l = h.querySelector(".sheet__loading"); if (l) l.textContent = "الصفحة مش بتحمّل — جرّب تحديث الصفحة"; }
      }
      if (data) { show(); return; }
      loadScript(pageScript(it, n), show);
    });
  }

  function sourceChip() {
    return SOURCE ? '<span class="chip">' + esc(SOURCE) + '</span>' : "";
  }

  function creditLine() {
    return SOURCE ? '<p class="credit">' + esc(SOURCE) + '</p>' : "";
  }

  function itemHref(it) {
    return it.type === "video" ? "#/v/" + encodeURIComponent(it.id) : "#/p/" + encodeURIComponent(it.slug);
  }

  function itemTitle(it) { return it.type === "video" ? it.title : it.name; }

  function kindLabel(it) {
    if (it.type === "video") return "";
    return it.kind === "essay" ? "ورقة أسئلة مقالية" : "ملاحظات المحاضرة";
  }

  /* ---------- views ---------- */

  function viewHome() {
    var totalV = 0, totalP = 0, totalL = 0;
    DATA.sections.forEach(function (s) {
      var c = counts(s);
      totalV += c.videos; totalP += c.pdfs; totalL += (s.lectures || 0);
    });
    var qs = 0;
    DATA.sections.forEach(function (s) {
      var b = bankSectionByName(s.name);
      if (b) b.exams.forEach(function (e) { qs += (e.count || 0); });
    });

    var chapters = (DATA.chapters && DATA.chapters.length)
      ? DATA.chapters
      : [{ name: "", units: DATA.sections }];

    var gi = 0;
    var blocks = chapters.map(function (ch) {
      var units = ch.units || [];
      var rows = units.map(function (u) {
        var idx = gi++; if (idx < 0 || idx >= DATA.sections.length) idx = unitIndexByName(u.name);
        var sec = idx >= 0 ? DATA.sections[idx] : { items: [] };
        var c = counts(sec);
        var meta = [];
        if (sec.lectures) meta.push(sec.lectures + " محاضرة");
        if (c.videos) meta.push(c.videos + " فيديو");
        if (c.pdfs) meta.push(c.pdfs + " ورقة");
        if (c.exams) meta.push(c.exams + " امتحان");
        var b = bankSectionByName(u.name);
        if (b && b.exams.length) meta.push(b.exams.length + " امتحان");
        if (!meta.length) meta.push("لسه فاضي");
        return '' +
          '<a class="home-sec" href="#/s/' + idx + '">' +
            '<span class="home-sec__body">' +
              '<span class="home-sec__name">' + esc(u.name) + '</span>' +
              '<span class="home-sec__meta">' + esc(meta.join(" · ")) + '</span>' +
            '</span>' +
            '<span class="home-sec__chev">' + ICON_UP + '</span>' +
          '</a>';
      }).join("");

      var empty = units.length ? "" :
        '<p class="chapter__empty">' + esc(ch.note || "المحتوى هيظهر هنا أول ما ينزل.") + '</p>';

      return '' +
        '<section class="chapter">' +
          '<h2 class="chapter__name">' + esc(ch.name) + '</h2>' +
          (units.length ? '<div class="chapter__units">' + rows + '</div>' : empty) +
        '</section>';
    }).join("");

    var totalEx = 0;
    DATA.sections.forEach(function (s) { totalEx += counts(s).exams; });
    var stats = [];
    if (totalL) stats.push(totalL + " محاضرة");
    if (totalV) stats.push(totalV + " فيديو");
    if (totalEx) stats.push(totalEx + " امتحان");
    if (totalP) stats.push(totalP + " ورقة PDF");
    if (qs) stats.push(qs + " سؤال");

    return '' +
      '<div class="home">' +
        '<section class="home-hero">' +
          '<h1 class="home-hero__title">' + esc(DATA.app) + '</h1>' +
          '<p class="home-hero__body">' + esc(DATA.dedication || "") + '</p>' +
        '</section>' +
        '<div class="home-body">' +
          '<h2 class="home-h">الأبواب <span class="home-h__count">' + esc(stats.join(" · ")) + '</span></h2>' +
          '<div class="home-secs">' + blocks + '</div>' +
          '<a class="bank-cta" href="https://www.doctorinphysics.com/my-exams/homeworks" target="_blank" rel="noopener noreferrer">' +
            '<span class="bank-cta__icon">' + ICON_ASK + '</span>' +
            '<span class="bank-cta__body">' +
              '<span class="bank-cta__title">نتائج واجباتي</span>' +
              '<span class="bank-cta__meta">بتفتح على المنصة بحسابك</span>' +
            '</span>' +
            '<span class="section-card__chevron">' + ICON_CHEVRON + '</span>' +
          '</a>' +
          '<a class="bank-cta" href="#/b">' +
            '<span class="bank-cta__icon">' + ICON_ASK + '</span>' +
            '<span class="bank-cta__body">' +
              '<span class="bank-cta__title">بنك الأسئلة</span>' +
              '<span class="bank-cta__meta">16,654 سؤال · سؤال في صفحة مع إظهار الإجابة</span>' +
            '</span>' +
            '<span class="section-card__chevron">' + ICON_CHEVRON + '</span>' +
          '</a>' +
          creditLine() +
        '</div>' +
      '</div>';
  }

  function wireHome() {
    var btn = document.getElementById("home-more");
    if (!btn || btn.__wired) return;
    btn.__wired = true;
    btn.addEventListener("click", function () {
      var extras = document.querySelectorAll(".home-inc__row--extra");
      var open = extras.length && !extras[0].hidden;
      Array.prototype.forEach.call(extras, function (el) { el.hidden = open; });
      btn.textContent = open ? "عرض المزيد" : "عرض أقل";
    });
  }

  function bankSectionByName(name) {
    var secs = (window.DIP_BANK && window.DIP_BANK.sections) || [];
    var n = String(name || "").trim();
    for (var i = 0; i < secs.length; i++) {
      if (String(secs[i].name).trim() === n) return secs[i];
    }
    return null;
  }

  function bankAppSectionByName(name) {
    for (var i = 0; i < DATA.sections.length; i++) {
      if (String(DATA.sections[i].name).trim() === String(name || "").trim()) return i;
    }
    return -1;
  }

  function seenKey(i, it) {
    return "dip.seen." + i + "." + (it.type === "video" ? it.id : it.slug);
  }
  function isSeen(i, it) {
    try { return localStorage.getItem(seenKey(i, it)) === "1"; } catch (e) { return false; }
  }
  function markSeen(i, it) {
    if (!it) return;
    try { localStorage.setItem(seenKey(i, it), "1"); } catch (e) {}
  }
  function itemPct(i, it) { return isSeen(i, it) ? 100 : 0; }

  function courseTotals() {
    var total = 0, starts = [];
    for (var i = 0; i < DATA.sections.length; i++) {
      starts.push(total + 1);
      var n = DATA.sections[i].items.length;
      var b = bankSectionByName(DATA.sections[i].name);
      if (b) n += b.exams.length;
      total += n;
    }
    return { total: total, starts: starts };
  }

  function bankPct(e) {
    var st = {};
    try { st = JSON.parse(localStorage.getItem("dip.bank." + e.id) || "null") || {}; } catch (err) {}
    if (st.done) return 100;
    var total = e.count || 0, answered = 0;
    if (st.a) { for (var k in st.a) { if (st.a[k] != null) answered++; } }
    return total ? Math.round(answered / total * 100) : 0;
  }

  function pfRow(o) {
    var pct = o.pct || 0;
    return '' +
      '<div class="pf-item pf-item--' + o.kind + '">' +
        '<a class="pf-row" href="' + o.href + '"' + (o.target ? ' target="' + o.target + '" rel="noopener noreferrer"' : '') + '>' +
          '<span class="pf-row__icon">' + o.icon + '</span>' +
          '<span class="pf-row__title">' + esc(o.title) + '</span>' +
          '<span class="pf-row__btn">' + o.btn + '</span>' +
        '</a>' +
        '<span class="pf-bar"><span class="pf-bar__fill" style="width:' + pct + '%"></span></span>' +
      '</div>';
  }

  function bankExamKind(e) {
    return /^\s*واجب/.test(e.name || "") ? "hw" : "exam";
  }

  function bankExamRow(e, i) {
    var st = {};
    try { st = JSON.parse(localStorage.getItem("dip.bank." + e.id) || "null") || {}; } catch (err) {}
    var kind = bankExamKind(e);
    var badge = st.done ? '<span class="bank-exam__done">تمت المحاولة</span>' : '';
    return '' +
      '<a class="bank-exam bank-exam--' + kind + '" href="#/bank/' + e.id + '/1">' +
        '<span class="bank-exam__icon">' + (kind === "hw" ? ICON_PEN : ICON_ASK) + '</span>' +
        '<span class="bank-exam__body">' +
          '<span class="bank-exam__title">' + esc(e.name) + '</span>' +
          '<span class="bank-exam__meta"><span class="bank-exam__kind">' + (kind === "hw" ? "واجب" : "امتحان") + '</span>' + e.count + ' سؤال' + badge + '</span>' +
        '</span>' +
        '<span class="bank-exam__go">' + (kind === "hw" ? "فتح الواجب" : "أمتحن") + '</span>' +
      '</a>';
  }

  function viewSection(idx) {
    var s = findSection(idx);
    if (!s) return viewNotFound();

    var bsec = bankSectionByName(s.name);
    var totals = courseTotals();
    var entries = [];

    s.items.forEach(function (it, i) {
      var isVideo = it.type === "video";
      var isExam = it.type === "exam";
      entries.push({
        o: typeof it.o === "number" ? it.o : 9000 + i,
        html: pfRow({
          kind: isExam ? "exam" : (isVideo ? "video" : "pdf"),
          href: isExam ? (it.ext || "#") : itemHref(it),
          target: isExam ? "_blank" : "",
          title: isExam ? it.title : (isVideo ? it.title : it.name),
          btn: isExam ? "على المنصة" : (isVideo ? "مشاهدة" : "فتح"),
          icon: isExam ? ICON_ASK : (isVideo ? ICON_PLAY : ICON_PDF),
          pct: isExam ? 0 : itemPct(idx, it)
        })
      });
    });

    if (bsec) {
      bsec.exams.forEach(function (e, i) {
        var hw = bankExamKind(e) === "hw";
        entries.push({
          o: typeof e.o === "number" ? e.o : 9000 + i,
          html: pfRow({
            kind: hw ? "hw" : "exam",
            href: "#/bank/" + e.id + "/1",
            title: e.name,
            btn: hw ? "فتح الواجب" : "أمتحن",
            icon: hw ? ICON_PEN : ICON_ASK,
            pct: bankPct(e)
          })
        });
      });
    }

    entries.sort(function (a, b) { return a.o - b.o; });
    var rows = entries.map(function (en) { return en.html; }).join("");

    var meta = metaLine(s);
    if (bsec && bsec.exams.length) meta += " · " + bsec.exams.length + " امتحان";

    if (!rows) {
      return '' +
        '<div class="stack">' +
          (s.chapter ? '<p class="eyebrow">' + esc(s.chapter) + '</p>' : '') +
          '<h1 class="pf-h1">' + esc(s.name) + '</h1>' +
          '<div class="empty">' +
            '<p>الباب ده لسه مفيش فيه محاضرات.</p>' +
            '<p class="empty__note">هيظهر هنا أول ما المحاضرات والملفات تنزل.</p>' +
            '<p><a class="btn btn--primary" href="#/">رجوع للفصول</a></p>' +
          '</div>' +
        '</div>';
    }

    return '' +
      '<div class="stack">' +
        (s.chapter ? '<p class="eyebrow">' + esc(s.chapter) + '</p>' : '') +
        '<h1 class="pf-h1">' + esc(s.name) + '</h1>' +
        '<p class="pf-listhead">الدروس</p>' +
        '<section class="pf-hero">' +
          '<span class="pf-hero__dot" aria-hidden="true"></span>' +
          '<div class="pf-hero__top">' +
            '<span class="pf-hero__pos">(' + (totals.starts[idx] || 1) + '/' + totals.total + ')</span>' +
            '<span class="pf-hero__here">انت هنا</span>' +
          '</div>' +
          '<h1 class="pf-hero__title">' + esc(s.name) + '</h1>' +
          '<p class="pf-hero__meta">' + esc(meta) + '</p>' +
        '</section>' +
        '<div class="pf-list">' + rows + '</div>' +
        creditLine() +
      '</div>';
  }

  function viewVideo(id) {
    var hit = findItem("video", id);
    if (!hit) return viewNotFound();
    markSeen(hit.index, hit.item);

    var v = hit.item;
    var back = "#/s/" + hit.index;
    var rest = hit.section.items.filter(function (x) { return !(x.type === "video" && x.id === v.id); });
    var restRows = rest.map(function (x) {
      return '' +
        '<a class="mini-row" href="' + itemHref(x) + '">' +
          '<span class="mini-row__icon">' + (x.type === "video" ? ICON_PLAY : ICON_PDF) + '</span>' +
          '<span class="mini-row__title">' + esc(itemTitle(x)) + '</span>' +
          '<span class="mini-row__dur">' + esc(x.type === "video" ? fmtDur(x.sec) : "PDF") + '</span>' +
        '</a>';
    }).join("");

    var playerBox;
    if (v.embed) {
      playerBox = '<div class="player">' +
          '<video controls playsinline preload="metadata" src="' + esc(v.embed) + '"></video>' +
        '</div>';
    } else if (v.ext) {
      playerBox = '' +
        '<div class="player player--ext">' +
          '<div class="player__fallback">' +
            '<p class="player__lead">الفيديو ده بيتشغّل بمشغّل المنصة بجلسة حسابك، والعلامة المائية بتاعة المنصة زي ما هي.</p>' +
            '<a class="btn btn--onDark" href="' + esc(v.ext) + '" target="_blank" rel="noopener noreferrer">' + ICON_PLAY + '<span>شغّل المحاضرة على المنصة</span></a>' +
          '</div>' +
        '</div>' +
        '<p class="player-hint">هيفتح في تاب جديد على المنصة بنفس حسابك — مفيش تسجيل دخول جوه التطبيق.</p>';
    } else {
      playerBox = '<div class="player player--ext">' +
          '<div class="player__fallback">' +
            '<p>الفيديو ده محمي وبيتشغّل من منصة الدكتور في الفيزياء.</p>' +
            '<a class="btn btn--onDark" href="#/">' + ICON_LINK + '<span>رجوع</span></a>' +
          '</div>' +
        '</div>';
    }

    return '' +
      '<div class="stack">' +
        playerBox +
        '<div class="player-meta">' +
          '<h1 class="player-meta__title">' + esc(v.title) + '</h1>' +
          '<div class="video-card__meta">' + ICON_CLOCK + '<span>' + esc(fmtDur(v.sec) || "فيديو") + '</span>' +
            '<span>·</span><span>' + esc(hit.section.name) + '</span>' + sourceChip() + '</div>' +
          '<div class="player-meta__actions">' +
            '<a class="btn btn--primary" href="' + back + '">' + ICON_CHEVRON + '<span>رجوع للقائمة</span></a>' +
            (v.ext ? '<a class="btn btn--ghost" href="' + esc(v.ext) + '" target="_blank" rel="noopener noreferrer">' + ICON_LINK + '<span>فتح على المنصة</span></a>' : '') +
          '</div>' +
        '</div>' +
        (rest.length ? '<section class="mini"><div class="mini__head"><h2>باقي القسم</h2><span>' + rest.length + ' عنصر</span></div><div class="mini-list">' + restRows + '</div></section>' : '') +
      '</div>';
  }

  function viewPdf(slug) {
    var seenHit = findItem("pdf", slug);
    if (seenHit) markSeen(seenHit.index, seenHit.item);
    var hit = findItem("pdf", slug);
    if (!hit) return viewNotFound();

    var it = hit.item;
    var isEssay = it.kind === "essay";
    
    var pages = [];
    for (var n = 1; n <= it.pages; n++) {
      pages.push('' +
        '<figure class="sheet" data-pdfpage="' + n + '">' +
          '<div class="sheet__loading">بيتم تحميل الصفحة…</div>' +
          '<div class="zoomport">' +
            '<div class="ink">' +
              '<img alt="صفحة ' + n + ' من ' + esc(it.name) + '" hidden>' +
              '<canvas class="ink__canvas"></canvas>' +
            '</div>' +
          '</div>' +
          '<figcaption><span>صفحة ' + n + ' من ' + it.pages + '</span></figcaption>' +
        '</figure>');
    }

    var rest = hit.section.items.filter(function (x) { return !(x.type === "pdf" && x.slug === it.slug); });
    var restRows = rest.map(function (x) {
      return '' +
        '<a class="mini-row" href="' + itemHref(x) + '">' +
          '<span class="mini-row__icon">' + (x.type === "video" ? ICON_PLAY : ICON_PDF) + '</span>' +
          '<span class="mini-row__title">' + esc(itemTitle(x)) + '</span>' +
          '<span class="mini-row__dur">' + esc(x.type === "video" ? fmtDur(x.sec) : "PDF") + '</span>' +
        '</a>';
    }).join("");

    return '' +
      '<div class="stack">' +
        '<div class="page-head">' +
          '<p class="eyebrow">' + esc(kindLabel(it)) + '</p>' +
          '<h1 class="page-title">' + esc(it.name) + '</h1>' +
          '<p class="page-sub">' + esc(it.file) + '</p>' +
          '<div class="video-card__meta">' + ICON_PDF + '<span>' + it.pages + ' صفحة</span>' +
            '<span>·</span><span>' + esc(hit.section.name) + '</span>' + sourceChip() + '</div>' +
        '</div>' +
        '<div class="credit-card">' +
          (SOURCE ? '<p><strong>' + esc(SOURCE) + '</strong></p>' : '') +
          (isEssay
            ? '<p>دي ورقة أسئلة مقالية. اكتب أو ارسم على الصفحة نفسها بالقلم أو بإيدك، والشغل بيتحفظ لوحده.</p>' +
              '<p class="credit-card__note">بدون مفتاح إجابة — الملف نسخة طلبة.</p>'
            : '<p>ملاحظات المحاضرة زي ما هي على المنصة.</p>') +
        '</div>' +
        '<div class="sheets">' + pages.join("") + '</div>' +
        (rest.length ? '<section class="mini"><div class="mini__head"><h2>باقي القسم</h2><span>' + rest.length + ' عنصر</span></div><div class="mini-list">' + restRows + '</div></section>' : '') +
      '</div>';
  }

  function viewNotFound() {
    return '' +
      '<div class="stack">' +
        '<div class="empty">' +
          '<p>الصفحة دي مش موجودة.</p>' +
          '<p><a class="btn btn--primary" href="#/">الرجوع للرئيسية</a></p>' +
        '</div>' +
      '</div>';
  }

  /* ---------- answers ---------- */

  function store() {
    try { return window.localStorage; } catch (e) { return null; }
  }

  function restoreAnswers() {
    var st = store();
    if (!st) return;
    var boxes = appEl.querySelectorAll("textarea[data-key]");
    for (var i = 0; i < boxes.length; i++) {
      var v = st.getItem(boxes[i].getAttribute("data-key"));
      if (v != null) boxes[i].value = v;
    }
  }

  appEl.addEventListener("input", function (e) {
    var t = e.target;
    if (!t || t.tagName !== "TEXTAREA" || !t.getAttribute("data-key")) return;
    var st = store();
    if (st) st.setItem(t.getAttribute("data-key"), t.value);
  });

  appEl.addEventListener("click", function (e) {
    var t = e.target;
    if (!t || !t.getAttribute || !t.getAttribute("data-clear")) return;
    var key = t.getAttribute("data-clear");
    var st = store();
    if (st) st.removeItem(key);
    var box = appEl.querySelector('textarea[data-key="' + key.replace(/"/g, '\\"') + '"]');
    if (box) { box.value = ""; box.focus(); }
  });

  /* ---------- router ---------- */

  function setBack(href, label) {
    if (!backEl) return;
    if (href) {
      backEl.hidden = false;
      backEl.setAttribute("href", href);
      if (backLabel) backLabel.textContent = label;
    } else {
      backEl.hidden = true;
    }
  }


  /* ---------- بنك الأسئلة ---------- */

  function bankLoading(label) {
    return '<div class="stack"><div class="bank-loading"><span class="bank-spin" aria-hidden="true"></span><span>بيتم تحميل ' + esc(label || 'بنك الأسئلة') + '…</span></div></div>';
  }

  function bankLoad(src, cb) {
    var el = document.createElement("script");
    el.src = src;
    el.onload = function () { cb(null); };
    el.onerror = function () { cb(new Error("load")); };
    document.head.appendChild(el);
  }

  function bankFindExam(id) {
    var secs = (window.DIP_BANK && window.DIP_BANK.sections) || [];
    for (var i = 0; i < secs.length; i++) {
      for (var j = 0; j < secs[i].exams.length; j++) {
        if (String(secs[i].exams[j].id) === String(id)) return { sec: secs[i], exam: secs[i].exams[j], pos: j };
      }
    }
    return null;
  }

  function viewBank() {
    if (!window.DIP_BANK) return bankLoading();
    var secs = window.DIP_BANK.sections;
    var totalExams = 0, totalQ = 0;
    var blocks = secs.map(function (s) {
      totalExams += s.exams.length;
      var rows = s.exams.map(function (e, i) {
        totalQ += e.count;
        return bankExamRow(e, i);
      }).join("");
      return '' +
        '<section class="bank-sec">' +
          '<div class="section-label"><h2>' + esc(s.name) + '</h2><span>' + s.exams.length + ' امتحان</span></div>' +
          '<div class="bank-list">' + rows + '</div>' +
        '</section>';
    }).join("");

    return '' +
      '<div class="stack">' +
        '<div class="page-head">' +
          '<p class="eyebrow">بنك الأسئلة</p>' +
          '<h1 class="page-title">كل سؤال في صفحة</h1>' +
          '<p class="page-sub">' + totalQ + ' سؤال في ' + totalExams + ' امتحان وواجب، بنفس ترتيب المنصة. اضغط على أي امتحان تبدأ منه.</p>' +
        '</div>' +
        '<div class="stats stats--3">' +
          '<div class="stat"><span class="stat__num">' + secs.length + '</span><span class="stat__label">أقسام</span></div>' +
          '<div class="stat"><span class="stat__num">' + totalExams + '</span><span class="stat__label">امتحان</span></div>' +
          '<div class="stat"><span class="stat__num">' + totalQ + '</span><span class="stat__label">سؤال</span></div>' +
        '</div>' +
        blocks +
        creditLine() +
      '</div>';
  }

  var OPT_LETTERS = ["أ", "ب", "ج", "د"];

  function bankKey(id) { return "dip.bank." + id; }

  function bankState(id) {
    try {
      var v = JSON.parse(localStorage.getItem(bankKey(id)) || "null");
      return v && typeof v === "object" ? v : {};
    } catch (e) { return {}; }
  }

  function bankSave(id, st) {
    try { localStorage.setItem(bankKey(id), JSON.stringify(st)); } catch (e) {}
  }

  function bankExamData(id) {
    if (!window.DIP_BANK) return null;
    var hit = bankFindExam(id);
    if (!hit) return null;
    var secData = window.DIP_BANK_SEC && window.DIP_BANK_SEC[hit.sec.index];
    if (!secData) return null;
    for (var i = 0; i < secData.length; i++) {
      if (String(secData[i].id) === String(id)) return { hit: hit, ex: secData[i] };
    }
    return null;
  }

  function bankAnswered(st, total) {
    var c = 0;
    for (var i = 0; i < total; i++) { if (st.a && st.a[i] != null) c++; }
    return c;
  }

  function bankTally(ex, st) {
    var right = 0, wrong = 0, skipped = 0;
    for (var i = 0; i < ex.qs.length; i++) {
      var a = st.a ? st.a[i] : null;
      if (a == null) { skipped++; continue; }
      if (String(ex.qs[i].opts[a]) === String(ex.qs[i].correct)) right++; else wrong++;
    }
    return { right: right, wrong: wrong, skipped: skipped, total: ex.qs.length };
  }

  function bankFig(q, n) {
    if (!q.img) return "";
    return '<figure class="bank-fig"><img src="' + esc(q.img) + '" alt="رسمة السؤال ' + n + '" loading="lazy" decoding="async"></figure>';
  }

  function bankOpts(q, picked, reveal) {
    var rows = q.opts.map(function (o, k) {
      var cls = "bank-opt";
      var mark = "";
      if (reveal) {
        var isRight = String(o) === String(q.correct);
        var isPicked = picked === k;
        if (isRight) { cls += " is-correct"; mark = '<span class="bank-opt__mark">الإجابة الصحيحة</span>'; }
        else if (isPicked) { cls += " is-wrong"; mark = '<span class="bank-opt__mark">اختيارك</span>'; }
      } else if (picked === k) {
        cls += " is-picked";
      }
      return '' +
        '<tr class="' + cls + '" data-opt="' + k + '">' +
          '<td class="bank-opt__letter">' + (OPT_LETTERS[k] || (k + 1)) + '</td>' +
          '<td class="bank-opt__text">' + esc(o) + mark + '</td>' +
        '</tr>';
    }).join("");
    return '<table class="bank-opts"><tbody>' + rows + '</tbody></table>';
  }

  function bankNav(id, n, total) {
    var prev = n > 1 ? '<a class="bank-nav__btn" href="#/bank/' + id + '/' + (n - 1) + '">السؤال السابق</a>' : '<span class="bank-nav__btn is-off">السؤال السابق</span>';
    var next = n < total ? '<a class="bank-nav__btn" href="#/bank/' + id + '/' + (n + 1) + '">السؤال التالي</a>' : '<span class="bank-nav__btn is-off">السؤال التالي</span>';
    return '<nav class="bank-nav">' + prev + '<span class="bank-nav__pos">' + n + ' / ' + total + '</span>' + next + '</nav>';
  }

  function viewQuiz(id, nStr) {
    if (!window.DIP_BANK) return bankLoading();
    var d = bankExamData(id);
    if (!d) return viewNotFound();
    var ex = d.ex, total = ex.qs.length;
    var st = bankState(id);
    if (st.done) { location.hash = "#/bank/" + id + "/result"; return bankLoading("النتيجة"); }

    var n = parseInt(nStr || "1", 10);
    if (!n || n < 1) n = 1;
    if (n > total) n = total;
    var q = ex.qs[n - 1];
    var picked = st.a && st.a[n - 1] != null ? st.a[n - 1] : null;
    var answered = bankAnswered(st, total);
    var pct = Math.round(answered / total * 100);

    var submitLabel = answered === total
      ? 'تسليم الاختبار · ' + answered + ' / ' + total
      : 'لسه فاضل ' + (total - answered) + ' سؤال';
    var submitCls = answered === total ? 'bank-submit' : 'bank-submit is-off';

    return '' +
      '<div class="stack">' +
        '<div class="page-head">' +
          '<p class="eyebrow">' + esc(d.hit.sec.name) + '</p>' +
          '<h1 class="page-title">' + esc(ex.name) + '</h1>' +
          '<p class="page-sub">' + total + ' سؤال' + sourceChip() + '</p>' +
        '</div>' +
        '<div class="bank-progress" aria-label="التقدم">' +
          '<div class="bank-progress__bar"><span style="width:' + pct + '%"></span></div>' +
          '<span class="bank-progress__text">' + answered + ' / ' + total + ' اتجاوب</span>' +
        '</div>' +
        '<article class="bank-q">' +
          '<div class="bank-q__head"><span class="bank-q__num">' + n + '</span><span class="bank-q__of">من ' + total + '</span></div>' +
          '<p class="bank-q__text">' + esc(q.text) + '</p>' +
          bankFig(q, n) +
          bankOpts(q, picked, false) +
        '</article>' +
        bankNav(id, n, total) +
        '<button type="button" class="' + submitCls + '" data-submit="1">' + submitLabel + '</button>' +
        creditLine() +
      '</div>';
  }

  function viewQuestionReview(id, nStr) {
    var d = bankExamData(id);
    if (!d) return viewNotFound();
    var ex = d.ex, total = ex.qs.length;
    var st = bankState(id);
    var n = parseInt(nStr || "1", 10);
    if (!n || n < 1) n = 1;
    if (n > total) n = total;
    var q = ex.qs[n - 1];
    var picked = st.a && st.a[n - 1] != null ? st.a[n - 1] : null;
    var ok = picked != null && String(q.opts[picked]) === String(q.correct);

    return '' +
      '<div class="stack">' +
        '<div class="page-head">' +
          '<p class="eyebrow">' + esc(d.hit.sec.name) + '</p>' +
          '<h1 class="page-title">' + esc(ex.name) + '</h1>' +
          '<p class="page-sub">مراجعة سؤال ' + n + ' من ' + total + sourceChip() + '</p>' +
        '</div>' +
        '<article class="bank-q">' +
          '<div class="bank-q__head"><span class="bank-q__num">' + n + '</span>' +
            '<span class="bank-q__of ' + (picked == null ? 'bank-q__of--none' : (ok ? 'bank-q__of--ok' : 'bank-q__of--bad')) + '">' + (picked == null ? 'بدون إجابة' : (ok ? 'إجابة صحيحة' : 'إجابة غلط')) + '</span></div>' +
          '<p class="bank-q__text">' + esc(q.text) + '</p>' +
          bankFig(q, n) +
          bankOpts(q, picked, true) +
          (q.note ? '<div class="bank-answer"><p class="bank-answer__label">شرح المنصة</p><p class="bank-answer__note">' + esc(q.note) + '</p></div>' : '') +
        '</article>' +
        bankNav(id, n, total) +
        '<a class="bank-btn" href="#/bank/' + id + '/review">كل المراجعة</a>' +
        creditLine() +
      '</div>';
  }

  function viewResult(id) {
    if (!window.DIP_BANK) return bankLoading();
    var d = bankExamData(id);
    if (!d) return viewNotFound();
    var ex = d.ex, st = bankState(id);
    if (!st.done) { location.hash = "#/bank/" + id + "/1"; return bankLoading("الاختبار"); }
    var t = bankTally(ex, st);
    var pct = Math.round(t.right / t.total * 100);

    return '' +
      '<div class="stack">' +
        '<div class="page-head">' +
          '<p class="eyebrow">النتيجة</p>' +
          '<h1 class="page-title">' + esc(ex.name) + '</h1>' +
          '<p class="page-sub">' + esc(d.hit.sec.name) + '</p>' +
          (SOURCE ? '<p class="page-sub page-sub--chip">' + sourceChip() + '</p>' : '') +
        '</div>' +
        '<div class="bank-result">' +
          '<div class="bank-score"><span class="bank-score__num">' + t.right + '</span><span class="bank-score__of">/ ' + t.total + '</span></div>' +
          '<p class="bank-score__pct">' + pct + '%</p>' +
        '</div>' +
        '<div class="stats stats--3">' +
          '<div class="stat"><span class="stat__num">' + t.right + '</span><span class="stat__label">صح</span></div>' +
          '<div class="stat"><span class="stat__num">' + t.wrong + '</span><span class="stat__label">غلط</span></div>' +
          '<div class="stat"><span class="stat__num">' + t.skipped + '</span><span class="stat__label">بدون إجابة</span></div>' +
        '</div>' +
        '<a class="bank-btn bank-btn--primary" href="#/bank/' + id + '/review">مراجعة الإجابات</a>' +
        '<button type="button" class="bank-btn" data-retry="1">إعادة الاختبار</button>' +
        creditLine() +
      '</div>';
  }

  function viewReview(id) {
    if (!window.DIP_BANK) return bankLoading();
    var d = bankExamData(id);
    if (!d) return viewNotFound();
    var ex = d.ex, st = bankState(id);
    if (!st.done) { location.hash = "#/bank/" + id + "/1"; return bankLoading("الاختبار"); }
    var t = bankTally(ex, st);

    var cards = ex.qs.map(function (q, i) {
      var picked = st.a && st.a[i] != null ? st.a[i] : null;
      var ok = picked != null && String(q.opts[picked]) === String(q.correct);
      return '' +
        '<article class="bank-q bank-q--review">' +
          '<div class="bank-q__head"><span class="bank-q__num">' + (i + 1) + '</span>' +
            '<span class="bank-q__of ' + (picked == null ? 'bank-q__of--none' : (ok ? 'bank-q__of--ok' : 'bank-q__of--bad')) + '">' + (picked == null ? 'بدون إجابة' : (ok ? 'صح' : 'غلط')) + '</span></div>' +
          '<p class="bank-q__text">' + esc(q.text) + '</p>' +
          bankFig(q, i + 1) +
          bankOpts(q, picked, true) +
          (q.note ? '<div class="bank-answer"><p class="bank-answer__label">شرح المنصة</p><p class="bank-answer__note">' + esc(q.note) + '</p></div>' : '') +
        '</article>';
    }).join("");

    return '' +
      '<div class="stack">' +
        '<div class="page-head">' +
          '<p class="eyebrow">مراجعة</p>' +
          '<h1 class="page-title">' + esc(ex.name) + '</h1>' +
          '<p class="page-sub">' + t.right + ' صح · ' + t.wrong + ' غلط · ' + t.skipped + ' بدون إجابة</p>' +
          (SOURCE ? '<p class="page-sub page-sub--chip">' + sourceChip() + '</p>' : '') +
        '</div>' +
        '<a class="bank-btn" href="#/bank/' + id + '/result">النتيجة</a>' +
        cards +
        creditLine() +
      '</div>';
  }

  function viewExam(id, sub) {
    if (!window.DIP_BANK) return bankLoading();
    if (sub === "result") return viewResult(id);
    if (sub === "review") return viewReview(id);
    var st = bankState(id);
    if (st.done) return viewQuestionReview(id, sub);
    return viewQuiz(id, sub);
  }

  function wireBank() {
    var id = (location.hash || "").replace(/^#\/?/, "").split("/")[1];

    var retry = appEl.querySelector("[data-retry]");
    if (retry) {
      retry.addEventListener("click", function () {
        try { localStorage.removeItem(bankKey(id)); } catch (e) {}
        location.hash = "#/bank/" + id + "/1";
        route();
      });
      return;
    }

    var submit = appEl.querySelector("[data-submit]");
    if (submit) {
      submit.addEventListener("click", function () {
        var d = bankExamData(id);
        if (!d) return;
        var st = bankState(id);
        if (bankAnswered(st, d.ex.qs.length) < d.ex.qs.length) return;
        st.done = new Date().toISOString();
        bankSave(id, st);
        location.hash = "#/bank/" + id + "/result";
      });
    }

    var rows = appEl.querySelectorAll(".bank-opt[data-opt]");
    Array.prototype.forEach.call(rows, function (row) {
      row.addEventListener("click", function () {
        var d = bankExamData(id);
        if (!d) return;
        var st = bankState(id);
        if (st.done) return;
        var parts = (location.hash || "").replace(/^#\/?/, "").split("/");
        var n = parseInt(parts[2] || "1", 10) || 1;
        if (!st.a) st.a = {};
        st.a[n - 1] = parseInt(row.getAttribute("data-opt"), 10);
        bankSave(id, st);

        var all = appEl.querySelectorAll(".bank-opt");
        Array.prototype.forEach.call(all, function (r) { r.classList.remove("is-picked"); });
        row.classList.add("is-picked");

        var total = d.ex.qs.length;
        var answered = bankAnswered(st, total);
        var bar = appEl.querySelector(".bank-progress__bar span");
        if (bar) bar.style.width = Math.round(answered / total * 100) + "%";
        var txt = appEl.querySelector(".bank-progress__text");
        if (txt) txt.textContent = answered + " / " + total + " اتجاوب";
        var sb = appEl.querySelector("[data-submit]");
        if (sb) {
          var full = answered === total;
          sb.className = "bank-submit" + (full ? "" : " is-off");
          sb.textContent = full ? "تسليم الاختبار · " + answered + " / " + total : "لسه فاضل " + (total - answered) + " سؤال";
        }
      });
    });
  }

  /* ---------- بنك الأسئلة (صور المنصة) ---------- */
  function bankBooks() {
    var secs = (window.DIP_BANK && window.DIP_BANK.sections) || [];
    return secs.filter(function (s) { return s && s.id != null; });
  }
  function bankBook(id) {
    var secs = bankBooks();
    for (var i = 0; i < secs.length; i++) if (String(secs[i].id) === String(id)) return secs[i];
    return null;
  }
  function viewBankBooks() {
    var books = bankBooks();
    var total = 0;
    books.forEach(function (b) { total += (b.count || 0); });
    var rows = books.map(function (b) {
      var ready = (b.file || (b.questions && b.questions.length));
      return '<a class="home-sec" href="' + (ready ? '#/q/' + b.id + '/1' : '#/b') + '">' +
        '<span class="home-sec__body"><span class="home-sec__name">' + esc(b.name) + '</span>' +
        '<span class="home-sec__meta">' + (b.count || 0) + ' سؤال' + (ready ? '' : ' · قيد التجهيز') + '</span></span>' +
        '<span class="home-sec__chev">' + ICON_UP + '</span></a>';
    }).join("");
    return '<div class="stack"><p class="eyebrow">بنك الأسئلة</p><h1 class="pf-h1">الكتب</h1>' +
      '<p class="pf-listhead">' + total + ' سؤال</p>' +
      '<a class="btn btn--brand ex-wide" href="#/exam">تدريب من البنك (صح/غلط بنفسك)</a>' +
      '<div class="pf-list">' + rows + '</div>' + creditLine() + '</div>';
  }
  function bankQs(id) {
    var g = (window.DIP_BANK_Q || {})[String(id)];
    if (g) return g;
    var b = bankBook(id);
    return (b && b.questions) || null;
  }
  function viewBankQ(id, nStr) {
    var b = bankBook(id);
    if (!b) return viewNotFound();
    var qs = bankQs(id) || [];
    if (!qs.length) return viewNotFound();
    var n = Math.max(1, Math.min(parseInt(nStr, 10) || 1, qs.length));
    var q = qs[n - 1];
    var pct = Math.round(n / qs.length * 100);
    var ans = "";
    if (q.at) ans += '<p class="bank-ans__text">' + esc(q.at) + '</p>';
    if (q.ai) ans += '<img class="bank-ans__img" src="' + esc(q.ai) + '" alt="إجابة السؤال" loading="lazy">';
    if (q.au) ans += '<audio class="bank-ans__audio" controls preload="none" src="' + esc(q.au) + '"></audio>';
    if (!ans) ans = '<p class="bank-ans__text">مفيش إجابة محفوظة للسؤال ده على المنصة.</p>';
    var prev = n > 1 ? '<a class="bank-nav__btn" href="#/q/' + id + '/' + (n - 1) + '">السؤال السابق</a>' : '<span class="bank-nav__btn is-off">السؤال السابق</span>';
    var next = n < qs.length ? '<a class="bank-nav__btn" href="#/q/' + id + '/' + (n + 1) + '">السؤال التالي</a>' : '<span class="bank-nav__btn is-off">السؤال التالي</span>';
    return '<div class="stack">' +
      '<p class="eyebrow">' + esc(b.name) + '</p>' +
      '<div class="bank-prog"><span class="bank-prog__bar"><span style="width:' + pct + '%"></span></span><span class="bank-prog__n">' + n + ' / ' + qs.length + '</span></div>' +
      '<div class="bank-q' + (q.img ? '' : ' is-missing') + '">' + (q.img ? '<img class="bank-q__img" src="' + esc(q.img) + '" alt="السؤال ' + n + '" loading="eager" onerror="this.parentNode.classList.add(\'is-missing\')">' : '') + '<p class="bank-q__missing">الصورة مش متاحة على المنصة للسؤال ده</p></div>' +
      '<button class="bank-btn bank-btn--primary" id="bank-reveal" type="button">إظهار الإجابة</button>' +
      '<div class="bank-ans" id="bank-ans" hidden>' + ans + '</div>' +
      '<div class="bank-nav">' + prev + next + '</div>' +
      '</div>';
  }

  function route() {
    var hash = (location.hash || "").replace(/^#\/?/, "");
    var parts = hash.split("/").filter(Boolean);
    var html, title, backHref = null, backText = "رجوع";

    if (parts[0] === "s" && parts[1] != null) {
      var idx = parseInt(parts[1], 10);
      var sec = findSection(idx);
      html = viewSection(idx);
      title = sec ? sec.name + " — " + DATA.app : DATA.app;
      backHref = "#/";
      backText = "الرجوع للكورس";
    } else if (parts[0] === "v" && parts[1]) {
      var hit = findItem("video", decodeURIComponent(parts[1]));
      html = viewVideo(decodeURIComponent(parts[1]));
      title = hit ? hit.item.title + " — " + DATA.app : DATA.app;
      backHref = hit ? "#/s/" + hit.index : "#/";
      backText = "القائمة";
    } else if (parts[0] === "bank") {
      if (parts[1]) {
        var bh = bankFindExam(parts[1]);
        var bAppIdx = bh ? bankAppSectionByName(bh.sec.name) : -1;
        html = viewExam(parts[1], parts[2]);
        title = bh ? bh.exam.name + " — " + DATA.app : DATA.app;
        backHref = bAppIdx >= 0 ? "#/s/" + bAppIdx : "#/";
        backText = bh ? bh.sec.name : "الأقسام";
      } else {
        html = viewBank();
        title = "بنك الأسئلة — " + DATA.app;
        backHref = "#/";
        backText = "الرئيسية";
      }
    } else if (parts[0] === "b") {
      html = viewBankBooks();
      title = "بنك الأسئلة — " + DATA.app;
      backHref = "#/";
      backText = "الرئيسية";
    } else if (parts[0] === "q" && parts[1]) {
      var bk = bankBook(parts[1]);
      html = viewBankQ(parts[1], parts[2]);
      title = bk ? bk.name + " — " + DATA.app : DATA.app;
      backHref = "#/b";
      backText = "الكتب";
    } else if (parts[0] === "p" && parts[1]) {
      var ph = findItem("pdf", decodeURIComponent(parts[1]));
      html = viewPdf(decodeURIComponent(parts[1]));
      title = ph ? ph.item.name + " — " + DATA.app : DATA.app;
      backHref = ph ? "#/s/" + ph.index : "#/";
      backText = "القائمة";
    } else if ((parts[0] === "wrong" || parts[0] === "trainings" || parts[0] === "notes") && window.DIP_EXAM) {
      html = window.DIP_EXAM.viewExtra(parts[0]);
      title = (parts[0] === "wrong" ? "الأسئلة الخاطئة" : parts[0] === "trainings" ? "تدريباتي" : "المذكرات") + " — " + DATA.app;
      backHref = "#/";
      backText = "الرئيسية";
    } else if (parts[0] === "exam" && window.DIP_EXAM) {
      html = window.DIP_EXAM.view(parts[1]);
      title = "تدريب — " + DATA.app;
      backHref = "#/b";
      backText = "بنك الأسئلة";
    } else {
      html = viewHome();
      title = DATA.app;
    }

    if (window.INK && !(parts[0] === "p" && parts[1])) window.INK.unmount();
    if (window.ZOOM) window.ZOOM.resetAll();
    appEl.innerHTML = html;
    if (parts[0] === "q") {
      var rb = document.getElementById("bank-reveal"), ab = document.getElementById("bank-ans");
      if (rb && ab) rb.addEventListener("click", function () {
        ab.hidden = !ab.hidden;
        rb.textContent = ab.hidden ? "إظهار الإجابة" : "إخفاء الإجابة";
      });
    }
    if (parts[0] === "exam" && window.DIP_EXAM) window.DIP_EXAM.mount(appEl);
    if (window.DIP_EXAM && (parts[0] === "wrong" || parts[0] === "trainings" || parts[0] === "notes")) window.DIP_EXAM.mountExtra(parts[0], appEl);
    restoreAnswers();
    if (parts[0] === "p" && parts[1]) {
      var ph2 = findItem("pdf", decodeURIComponent(parts[1]));
      if (ph2) { hydratePdf(ph2.item); if (window.INK) window.INK.mount(ph2.item.slug, appEl); if (window.ZOOM) window.ZOOM.mount(appEl); }
    }
    appEl.classList.remove("route-enter");
    void appEl.offsetWidth;
    appEl.classList.add("route-enter");

    document.body.classList.toggle("route-plain", !parts[0] || parts[0] === "s" || (parts[0] === "bank" && !parts[1]));
    document.body.classList.toggle("route-home", !parts[0]);
    document.title = title;
    setBack(backHref, backText);
    window.scrollTo(0, 0);

    if (!parts[0]) {
      if (!window.DIP_BANK) bankLoad("assets/bank.js?v=69", function () { route(); });
      else wireHome();
    } else if (parts[0] === "s") {
      if (!window.DIP_BANK) bankLoad("assets/bank.js?v=69", function () { route(); });
    } else if (parts[0] === "b" || parts[0] === "q") {
      if (!window.DIP_BANK) bankLoad("assets/bank.js?v=69", function () { route(); });
      else if (parts[0] === "q" && parts[1] && !bankQs(parts[1])) {
        bankLoad("assets/bank-" + parts[1] + ".js?v=" + (window.DIP_VER || 1), function () { route(); });
      }
    } else if (parts[0] === "bank") {
      var bh2 = parts[1] ? bankFindExam(parts[1]) : null;
      var needIndex = !window.DIP_BANK;
      var needSec = parts[1] && bh2 && !(window.DIP_BANK_SEC && window.DIP_BANK_SEC[bh2.sec.index]);
      if (needIndex || needSec) {
        var after = function () { route(); };
        if (needIndex) {
          bankLoad("assets/bank.js?v=69", function () {
            var h3 = parts[1] ? bankFindExam(parts[1]) : null;
            if (h3) bankLoad("assets/bank-" + h3.sec.index + ".js?v=29", after); else after();
          });
        } else {
          bankLoad("assets/bank-" + bh2.sec.index + ".js?v=29", after);
        }
      } else {
        wireBank();
      }
    }
  }

  /* ---------- الوضع الليلي ---------- */
  var THEME_KEY = "dip.theme";
  var ICON_MOON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.6 6.6 0 0 0 9.8 9.8z"/></svg>';
  var ICON_SUN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>';
  function applyTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    var b = document.getElementById("theme-toggle");
    if (b) {
      b.innerHTML = t === "dark" ? ICON_SUN : ICON_MOON;
      b.setAttribute("aria-label", t === "dark" ? "الوضع النهاري" : "الوضع الليلي");
      b.setAttribute("aria-pressed", t === "dark" ? "true" : "false");
    }
  }
  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
    var sysDark = !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    applyTheme(saved || (sysDark ? "dark" : "light"));
    var b = document.getElementById("theme-toggle");
    if (b && !b.__wired) {
      b.__wired = true;
      b.addEventListener("click", function () {
        var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
        try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
        applyTheme(next);
      });
    }
  }
  initTheme();

  window.addEventListener("hashchange", route);
  route();
})();
