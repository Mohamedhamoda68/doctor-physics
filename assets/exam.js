/* محرك التدريب — من بيانات بنك الأسئلة المحلية فقط، بدون أي نداء للمنصة */
(function () {
  "use strict";

  var KEY_STATE = "dip.exam.state";
  var KEY_HIST = "dip.exam.results";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function books() {
    var b = window.DIP_BANK && (window.DIP_BANK.sections || window.DIP_BANK.books);
    return b || [];
  }
  function book(id) {
    var b = books();
    for (var i = 0; i < b.length; i++) if (String(b[i].id) === String(id)) return b[i];
    return null;
  }
  function qsOf(id) {
    var all = window.DIP_BANK_Q || {};
    return all[String(id)] || null;
  }
  function ensureBank(cb) {
    if (window.DIP_BANK) return cb();
    var s = document.createElement("script");
    s.src = "assets/bank.js?v=" + (window.DIP_VER || 1);
    s.onload = function () { cb(); };
    document.head.appendChild(s);
  }
  function loadBook(id, cb) {
    if (qsOf(id)) return cb();
    var s = document.createElement("script");
    s.src = "assets/bank-" + id + ".js?v=" + (window.DIP_VER || 1);
    s.onload = function () { cb(); };
    s.onerror = function () { cb(new Error("load")); };
    document.head.appendChild(s);
  }
  function getState() {
    try { return JSON.parse(localStorage.getItem(KEY_STATE) || "null"); } catch (e) { return null; }
  }
  function setState(st) { localStorage.setItem(KEY_STATE, JSON.stringify(st)); }
  function clearState() { localStorage.removeItem(KEY_STATE); }
  function history() {
    try { return JSON.parse(localStorage.getItem(KEY_HIST) || "[]"); } catch (e) { return []; }
  }
  function pushHistory(row) {
    var h = history();
    h.unshift(row);
    localStorage.setItem(KEY_HIST, JSON.stringify(h.slice(0, 20)));
  }
  function scanQ(root) {
    if (!root) return;
    root.querySelectorAll(".bank-q").forEach(function (d) {
      var im = d.querySelector(".bank-q__img");
      if (!im) { d.classList.add("is-missing"); return; }
      im.addEventListener("error", function () { d.classList.add("is-missing"); });
      im.addEventListener("load", function () { d.classList.remove("is-missing"); });
      if (im.complete && im.naturalWidth === 0) d.classList.add("is-missing");
    });
  }

  function rerender() {
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }
  var KEY_SKIP = "dip.exam.skipNoImg";
  function skipNoImg() { var v = localStorage.getItem(KEY_SKIP); return v === null ? true : v === "1"; }
  function setSkipNoImg(v) { localStorage.setItem(KEY_SKIP, v ? "1" : "0"); }
  function countNoImg(qs) { var n = 0; for (var i = 0; i < (qs ? qs.length : 0); i++) if (!qs[i].img) n++; return n; }

  function fmt(sec) {
    sec = Math.max(0, Math.round(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }
  function answerBlock(q, hidden) {
    var out = "";
    if (q.at) out += '<p class="ex-ans__txt">' + esc(q.at) + "</p>";
    if (q.ai) out += '<img class="ex-ans__img" src="' + esc(q.ai) + '" alt="إجابة السؤال" loading="lazy">';
    if (q.au) out += '<audio class="ex-ans__audio" controls preload="none" src="' + esc(q.au) + '"></audio>';
    if (!out) out = '<p class="ex-ans__txt">المنصة مش راجعة إجابة للسؤال ده.</p>';
    return '<div class="ex-ans" id="ex-ans"' + (hidden ? " hidden" : "") + ">" +
      '<p class="ex-ans__head">الإجابة الرسمية</p>' + out + "</div>";
  }

  /* ---------- إعداد التدريب ---------- */
  function viewSetup() {
    var b = books();
    var opts = b.map(function (x) {
      return '<option value="' + esc(x.id) + '">' + esc(x.name) + " — " + (x.count || 0) + " سؤال</option>";
    }).join("");
    var h = history();
    var last = h.length ? '<div class="ex-last"><p class="ex-last__h">آخر تدريب</p><p class="ex-last__row">' +
      esc(h[0].bookName) + " · " + h[0].right + "/" + h[0].total + " صح · " + esc(h[0].date) + "</p></div>" : "";
    return '<div class="stack">' +
      '<p class="eyebrow">تدريب</p><h1 class="pf-h1">تدريب جديد</h1>' +
      '<p class="pf-listhead">الأسئلة من بنك المنصة المحمّل جوه التطبيق — مفيش أي اتصال بالمنصة ولا استهلاك لمحاولاتك</p>' +
      '<div class="ex-card">' +
      '<label class="ex-lab" for="ex-book">الكتاب</label>' +
      '<select id="ex-book" class="ex-sel">' + opts + "</select>" +
      '<p class="ex-avail" id="ex-avail">بيتم حساب أسئلة الكتاب…</p>' +
      '<label class="ex-check"><input type="checkbox" id="ex-skip"' + (skipNoImg() ? " checked" : "") + '> <span>استبعد الأسئلة اللي من غير صورة</span></label>' +
      '<p class="ex-lab">عدد الأسئلة</p><div class="ex-chips" id="ex-count">' +
      [5, 10, 20, 30].map(function (n, i) {
        return '<button type="button" class="ex-chip' + (i === 1 ? " is-on" : "") + '" data-n="' + n + '">' + n + "</button>";
      }).join("") + "</div>" +
      '<p class="ex-lab">الوقت</p><div class="ex-chips" id="ex-time">' +
      [[0, "بدون وقت"], [10, "10 دقايق"], [20, "20 دقيقة"], [30, "30 دقيقة"]].map(function (t, i) {
        return '<button type="button" class="ex-chip' + (i === 0 ? " is-on" : "") + '" data-t="' + t[0] + '">' + t[1] + "</button>";
      }).join("") + "</div>" +
      '<p class="ex-note">طريقة التصحيح: بعد كل سؤال بتظهر الإجابة الرسمية من المنصة، وأنت بتحدد إجابتك صح ولا غلط. مفيش اختيارات في البنك، فالتصحيح الآلي مش ممكن.</p>' +
      '<button type="button" class="btn btn--primary ex-start" id="ex-start">ابدأ التدريب</button>' +
      "</div>" + last + "</div>";
  }

  /* ---------- تشغيل التدريب ---------- */
  function viewRun() {
    var st = getState();
    if (!st || !st.ids || !st.ids.length) {
      return '<div class="stack"><p class="eyebrow">تدريب</p><h1 class="pf-h1">مفيش تدريب شغّال</h1>' +
        '<p class="pf-listhead">ابدأ تدريب جديد من بنك الأسئلة.</p>' +
        '<a class="btn btn--primary ex-start" href="#/exam">تدريب جديد</a></div>';
    }
    var qs = qsOf(st.book);
    if (!qs) {
      return '<div class="stack"><p class="eyebrow">تدريب</p><h1 class="pf-h1">بيتم تحميل الأسئلة…</h1></div>';
    }
    var i = st.idx || 0;
    var q = qs[st.ids[i]];
    var pct = Math.round((i / st.ids.length) * 100);
    var img = q && q.img
      ? '<img class="bank-q__img" src="' + esc(q.img) + '" alt="السؤال ' + (i + 1) + '" loading="lazy">'
      : '<p class="bank-q__missing">الصورة مش متاحة على المنصة للسؤال ده</p>';
    return '<div class="stack ex-run">' +
      '<div class="ex-head"><span class="ex-pos" id="ex-pos">سؤال ' + (i + 1) + " من " + st.ids.length + "</span>" +
      '<span class="ex-timer" id="ex-timer">' + (st.minutes ? fmt(st.left) : "بدون وقت") + "</span></div>" +
      '<div class="bank-prog"><div class="bank-prog__bar"><span style="width:' + pct + '%"></span></div>' +
      '<span class="bank-prog__n">' + (i + 1) + "/" + st.ids.length + "</span></div>" +
      '<div class="bank-q' + (/<img/.test(img) ? "" : " is-missing") + '">' + img + "</div>" +
      '<button type="button" class="btn btn--primary ex-wide" id="ex-reveal">إظهار الإجابة</button>' +
      answerBlock(q || {}, true) +
      '<div class="ex-mark" id="ex-mark" hidden>' +
      '<button type="button" class="ex-mk ex-mk--ok" data-m="right">إجابتي صح</button>' +
      '<button type="button" class="ex-mk ex-mk--no" data-m="wrong">إجابتي غلط</button>' +
      "</div>" +
      '<a class="ex-quit" id="ex-quit" href="#/exam">إنهاء التدريب</a>' +
      "</div>";
  }

  /* ---------- النتيجة ---------- */
  function viewResult() {
    var st = getState();
    if (!st || !st.done) {
      return '<div class="stack"><p class="eyebrow">تدريب</p><h1 class="pf-h1">مفيش نتيجة</h1>' +
        '<a class="btn btn--primary ex-start" href="#/exam">تدريب جديد</a></div>';
    }
    var total = st.ids.length;
    var right = 0, wrong = 0;
    st.marks.forEach(function (m) { if (m === "right") right++; else if (m === "wrong") wrong++; });
    var skipped = total - right - wrong;
    var pct = total ? Math.round((right / total) * 100) : 0;
    var b = book(st.book);
    return '<div class="stack">' +
      '<p class="eyebrow">نتيجة التدريب</p><h1 class="pf-h1">' + right + " من " + total + "</h1>" +
      '<p class="pf-listhead">' + esc(st.bookName || (b ? b.name : "")) + " · نسبة " + pct + "%</p>" +
      '<div class="ex-score">' +
      '<div class="ex-score__cell"><b>' + right + '</b><span>صح</span></div>' +
      '<div class="ex-score__cell"><b>' + wrong + '</b><span>غلط</span></div>' +
      '<div class="ex-score__cell"><b>' + skipped + '</b><span>مش متجاوب</span></div>' +
      '<div class="ex-score__cell"><b>' + (st.minutes ? fmt(st.spent) : "—") + "</b><span>الوقت</span></div>" +
      "</div>" +
      (wrong ? '<a class="btn btn--primary ex-wide" href="#/exam/review">مراجعة الأسئلة الغلط (' + wrong + ")</a>" : "") +
      '<a class="btn ex-wide" href="#/exam">تدريب جديد</a>' +
      '<button type="button" class="ex-quit" id="ex-clear">مسح نتيجة التدريب</button>' +
      "</div>";
  }

  /* ---------- مراجعة الغلط ---------- */
  function viewReview() {
    var st = getState();
    if (!st || !st.done) return viewResult();
    var qs = qsOf(st.book);
    if (!qs) return '<div class="stack"><p class="eyebrow">مراجعة</p><h1 class="pf-h1">بيتم تحميل الأسئلة…</h1></div>';
    var rows = st.ids.map(function (qid, i) {
      if (st.marks[i] !== "wrong") return "";
      var q = qs[qid] || {};
      var img = q.img ? '<img class="bank-q__img" src="' + esc(q.img) + '" alt="السؤال ' + (i + 1) + '" loading="lazy">'
        : '<p class="bank-q__missing">الصورة مش متاحة على المنصة للسؤال ده</p>';
      return '<div class="ex-rev"><p class="ex-rev__h">سؤال ' + (i + 1) + "</p>" +
        '<div class="bank-q' + (/<img/.test(img) ? "" : " is-missing") + '">' + img + "</div>" + answerBlock(q, false) + "</div>";
    }).join("");
    return '<div class="stack"><p class="eyebrow">مراجعة</p><h1 class="pf-h1">الأسئلة اللي غلطت فيها</h1>' +
      rows + '<a class="btn ex-wide" href="#/exam/result">رجوع للنتيجة</a></div>';
  }

  function view(sub) {
    if (sub === "run") return viewRun();
    if (sub === "result") return viewResult();
    if (sub === "review") return viewReview();
    return viewSetup();
  }

  /* ---------- الأحداث ---------- */
  function chipGroup(root, attr, cb) {
    if (!root) return;
    root.addEventListener("click", function (e) {
      var btn = e.target.closest(".ex-chip");
      if (!btn) return;
      Array.prototype.forEach.call(root.querySelectorAll(".ex-chip"), function (b) { b.classList.remove("is-on"); });
      btn.classList.add("is-on");
      cb(btn.getAttribute(attr));
    });
  }

  function start(bookId, count, minutes) {
    loadBook(bookId, function (err) {
      var qs = qsOf(bookId);
      if (err || !qs || !qs.length) {
        alert("مش قادر أحمّل أسئلة الكتاب ده. جرّب كتاب تاني.");
        return;
      }
      var skip = skipNoImg();
      var pool = [];
      for (var i = 0; i < qs.length; i++) { if (skip && !qs[i].img) continue; pool.push(i); }
      if (!pool.length) {
        alert("كل أسئلة الكتاب ده من غير صور. شيل علامة «استبعد الأسئلة اللي من غير صورة» أو اختار كتاب تاني.");
        return;
      }
      for (var j = pool.length - 1; j > 0; j--) {
        var k = Math.floor(Math.random() * (j + 1));
        var t = pool[j]; pool[j] = pool[k]; pool[k] = t;
      }
      var ids = pool.slice(0, Math.min(count, pool.length));
      var bkName = (book(bookId) || {}).name || "";
      setState({
        bookName: bkName,
        book: String(bookId),
        ids: ids,
        idx: 0,
        marks: new Array(ids.length).fill(null),
        minutes: minutes,
        left: minutes * 60,
        spent: 0,
        done: false,
        startedAt: Date.now()
      });
      location.hash = "#/exam/run";
      rerender();
    });
  }

  function mount(appEl) {
    var hash = (location.hash || "").replace(/^#\/?/, "").split("/");
    var sub = hash[1];
    var st0 = getState();
    if (sub && st0 && st0.ids && !qsOf(st0.book)) {
      loadBook(st0.book, function () { rerender(); });
    }

    if (sub === "run") {
      var st = getState();
      if (st && st.ids && !qsOf(st.book)) {
        loadBook(st.book, function () { rerender(); });
      }
      var rev = appEl.querySelector("#ex-reveal");
      var ans = appEl.querySelector("#ex-ans");
      var mark = appEl.querySelector("#ex-mark");
      if (rev) rev.addEventListener("click", function () {
        if (ans) ans.hidden = false;
        if (mark) mark.hidden = false;
        rev.hidden = true;
      });
      if (mark) mark.addEventListener("click", function (e) {
        var b = e.target.closest(".ex-mk");
        if (!b) return;
        var s = getState();
        if (!s) return;
        var _m = b.getAttribute("data-m");
        s.marks[s.idx] = _m;
        if (_m === "wrong") addWrong(s.book, s.ids[s.idx]); else dropWrong(s.book, s.ids[s.idx]);
        s.idx = s.idx + 1;
        if (s.idx >= s.ids.length) {
          s.done = true;
          s.spent = s.minutes ? s.minutes * 60 - s.left : Math.round((Date.now() - s.startedAt) / 1000);
          setState(s);
          var bk = book(s.book);
          var right = s.marks.filter(function (m) { return m === "right"; }).length;
          pushHistory({
            book: s.book, bookName: bk ? bk.name : "", right: right, total: s.ids.length,
            date: new Date().toLocaleDateString("ar-EG")
          });
          location.hash = "#/exam/result";
          rerender();
        } else {
          setState(s);
          rerender();
        }
      });
      var quit = appEl.querySelector("#ex-quit");
      if (quit) quit.addEventListener("click", function (e) {
        if (!confirm("تسيب التدريب ده؟")) { e.preventDefault(); return; }
        clearState();
      });
      if (st && st.minutes && !st.done && !window.__dipExamTimer) {
        window.__dipExamTimer = setInterval(function () {
          var s = getState();
          if (!s || s.done) { clearInterval(window.__dipExamTimer); window.__dipExamTimer = null; return; }
          s.left = Math.max(0, s.left - 1);
          setState(s);
          var el = document.getElementById("ex-timer");
          if (el) el.textContent = fmt(s.left);
          if (s.left <= 0) {
            clearInterval(window.__dipExamTimer); window.__dipExamTimer = null;
            s.done = true;
            s.spent = s.minutes * 60;
            setState(s);
            var bk = book(s.book);
            var right = s.marks.filter(function (m) { return m === "right"; }).length;
            pushHistory({ book: s.book, bookName: bk ? bk.name : "", right: right, total: s.ids.length, date: new Date().toLocaleDateString("ar-EG") });
            location.hash = "#/exam/result";
            rerender();
          }
        }, 1000);
      }
      return;
    }

    if (window.__dipExamTimer) { clearInterval(window.__dipExamTimer); window.__dipExamTimer = null; }

    if (!sub) {
      if (!window.DIP_BANK) { ensureBank(function () { rerender(); }); return; }
      var sel = appEl.querySelector("#ex-book");
      var count = 10, minutes = 0;
      chipGroup(appEl.querySelector("#ex-count"), "data-n", function (v) { count = parseInt(v, 10) || 10; });
      chipGroup(appEl.querySelector("#ex-time"), "data-t", function (v) { minutes = parseInt(v, 10) || 0; });
      var availEl = appEl.querySelector("#ex-avail");
      var skipEl = appEl.querySelector("#ex-skip");
      var refreshAvail = function () {
        var bid = sel ? sel.value : (books()[0] && books()[0].id);
        if (!bid) { if (availEl) availEl.textContent = "مفيش كتب متاحة."; return; }
        var qs = qsOf(bid);
        if (!qs) {
          if (availEl) availEl.textContent = "بيتم تحميل أسئلة الكتاب…";
          loadBook(bid, function () { refreshAvail(); });
          return;
        }
        var noimg = countNoImg(qs);
        var usable = (skipEl && skipEl.checked) ? qs.length - noimg : qs.length;
        if (availEl) {
          availEl.textContent = "المتاح في الكتاب ده: " + qs.length + " سؤال، منهم " + noimg +
            " من غير صورة — التدريب بيستخدم " + usable;
        }
      };
      if (sel) sel.addEventListener("change", refreshAvail);
      if (skipEl) skipEl.addEventListener("change", function () { setSkipNoImg(skipEl.checked); refreshAvail(); });
      refreshAvail();
      var btn = appEl.querySelector("#ex-start");
      if (btn) btn.addEventListener("click", function () {
        var id = sel ? sel.value : (books()[0] && books()[0].id);
        if (!id) { alert("مفيش كتب متاحة."); return; }
        btn.disabled = true;
        btn.textContent = "بيتم تجهيز الأسئلة…";
        start(id, count, minutes);
      });
      return;
    }

    if (sub === "result") {
      var clr = appEl.querySelector("#ex-clear");
      if (clr) clr.addEventListener("click", function () {
        if (!confirm("تمسح نتيجة التدريب دي؟")) return;
        clearState();
        location.hash = "#/exam";
        rerender();
      });
    }
  }


  /* ---------- الأسئلة الخاطئة / تدريباتي / المذكرات ---------- */
  var KEY_WRONG = "dip.wrong", KEY_NOTES = "dip.notes";
  function readJSON(k, d) {
    try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; }
  }
  function wrongs() { return readJSON(KEY_WRONG, []); }
  function saveWrongs(w) { localStorage.setItem(KEY_WRONG, JSON.stringify(w.slice(0, 300))); }
  function addWrong(b, q) {
    var w = wrongs(), hit = -1;
    for (var i = 0; i < w.length; i++) if (String(w[i].b) === String(b) && w[i].q === q) hit = i;
    if (hit < 0) w.unshift({ b: String(b), q: q, ts: Date.now() });
    else { w[hit].ts = Date.now(); w[hit].n = (w[hit].n || 1) + 1; }
    saveWrongs(w);
  }
  function dropWrong(b, q) {
    saveWrongs(wrongs().filter(function (x) { return !(String(x.b) === String(b) && x.q === q); }));
  }

  function viewWrong() {
    var w = wrongs();
    if (w.length && !window.DIP_BANK) { ensureBank(function () { rerender(); }); }
    if (!w.length) {
      return '<div class="stack"><p class="eyebrow">الأسئلة الخاطئة</p><h1 class="pf-h1">مفيش أسئلة غلط</h1>' +
        '<p class="pf-listhead">كل سؤال تغلط فيه في التدريب بيتجمع هنا تلقائيًا.</p>' +
        '<a class="btn btn--primary ex-wide" href="#/exam">ابدأ تدريب</a></div>';
    }
    var byBook = {}, order = [];
    w.forEach(function (x) {
      if (!byBook[x.b]) { byBook[x.b] = []; order.push(x.b); }
      byBook[x.b].push(x);
    });
    var out = '<div class="stack"><p class="eyebrow">الأسئلة الخاطئة</p><h1 class="pf-h1">' + w.length + ' سؤال</h1>' +
      '<p class="pf-listhead">بيتجمع تلقائيًا من كل تدريب عملته ومحفوظ في المتصفح</p>';
    order.forEach(function (bid) {
      var bk = book(bid), qs = qsOf(bid);
      out += '<p class="ex-rev__h">' + esc(bk ? bk.name : bid) + " — " + byBook[bid].length + "</p>";
      byBook[bid].forEach(function (x) {
        var q = qs ? qs[x.q] : null;
        var img = q && q.img
          ? '<img class="bank-q__img" src="' + esc(q.img) + '" alt="السؤال" loading="lazy">'
          : '<p class="bank-q__missing">' + (qs ? "الصورة مش متاحة على المنصة للسؤال ده" : "بيتم التحميل…") + "</p>";
        out += '<div class="ex-rev"><div class="bank-q">' + img + "</div>" + (q ? answerBlock(q, false) : "") +
          '<button type="button" class="ex-quit" data-drop="' + esc(x.b) + ":" + x.q + '">شيله من القائمة</button></div>';
      });
    });
    return out + "</div>";
  }

  function viewTrainings() {
    var h = history();
    if (!h.length) {
      return '<div class="stack"><p class="eyebrow">تدريباتي</p><h1 class="pf-h1">مفيش تدريبات لسه</h1>' +
        '<p class="pf-listhead">كل تدريب تخلصه بيتسجل هنا بنتيجته.</p>' +
        '<a class="btn btn--primary ex-wide" href="#/exam">ابدأ تدريب</a></div>';
    }
    var rows = h.map(function (r) {
      var pct = r.total ? Math.round((r.right / r.total) * 100) : 0;
      return '<div class="ex-row"><span class="ex-row__b">' + esc(r.bookName) + "</span>" +
        '<span class="ex-row__s">' + r.right + "/" + r.total + " · " + pct + "%</span>" +
        '<span class="ex-row__d">' + esc(r.date) + "</span></div>";
    }).join("");
    return '<div class="stack"><p class="eyebrow">تدريباتي</p><h1 class="pf-h1">' + h.length + ' تدريب</h1>' +
      '<p class="pf-listhead">نتايج التدريبات اللي عملتها جوه التطبيق</p>' +
      '<div class="ex-list">' + rows + "</div>" +
      '<button type="button" class="ex-quit" id="tr-clear">مسح السجل</button>' +
      '<a class="btn btn--primary ex-wide" href="#/exam">تدريب جديد</a></div>';
  }

  function notesMap() { return readJSON(KEY_NOTES, {}); }

  function viewNotes() {
    var d = window.DIP_DATA || {}, chs = d.chapters || [];
    var opts = [];
    chs.forEach(function (c, ci) {
      (c.units || []).forEach(function (u, ui) {
        opts.push([ci + "-" + ui, (c.name || "") + " — " + (u.name || "")]);
      });
    });
    if (!opts.length) return '<div class="stack"><p class="eyebrow">المذكرات</p><h1 class="pf-h1">مفيش محاضرات</h1></div>';
    var sel = localStorage.getItem("dip.notes.sel");
    var found = opts.some(function (o) { return o[0] === sel; });
    if (!found) sel = opts[0][0];
    var m = notesMap();
    var txt = m[sel] || "";
    var count = Object.keys(m).filter(function (k) { return (m[k] || "").trim(); }).length;
    return '<div class="stack"><p class="eyebrow">المذكرات</p><h1 class="pf-h1">مذكراتي</h1>' +
      '<p class="pf-listhead">' + count + ' محاضرة فيها ملاحظات — بتتحفظ في المتصفح على جهازك</p>' +
      '<div class="ex-card"><select id="nt-sel" class="ex-sel">' +
      opts.map(function (o) {
        return '<option value="' + esc(o[0]) + '"' + (o[0] === sel ? " selected" : "") + ">" + esc(o[1]) + "</option>";
      }).join("") + "</select>" +
      '<textarea id="nt-txt" class="ex-note-input" rows="10" placeholder="اكتب ملاحظاتك على المحاضرة…">' + esc(txt) + "</textarea>" +
      '<p class="ex-saved" id="nt-saved"></p></div></div>';
  }

  function viewExtra(name) {
    if (name === "wrong") return viewWrong();
    if (name === "trainings") return viewTrainings();
    if (name === "notes") return viewNotes();
    return "";
  }

  function mountExtra(name, appEl) {
    if (name === "wrong") {
      var w = wrongs(), seen = {};
      w.forEach(function (x) {
        if (!seen[x.b] && !qsOf(x.b)) { seen[x.b] = 1; loadBook(x.b, function () { rerender(); }); }
      });
      appEl.querySelectorAll("[data-drop]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var p = btn.getAttribute("data-drop").split(":");
          dropWrong(p[0], parseInt(p[1], 10));
          rerender();
        });
      });
      return;
    }
    if (name === "trainings") {
      var clr = appEl.querySelector("#tr-clear");
      if (clr) clr.addEventListener("click", function () {
        if (!confirm("تمسح سجل التدريبات كله؟")) return;
        localStorage.removeItem("dip.exam.results");
        rerender();
      });
      return;
    }
    if (name === "notes") {
      var sel = appEl.querySelector("#nt-sel"), ta = appEl.querySelector("#nt-txt"), saved = appEl.querySelector("#nt-saved");
      if (sel) sel.addEventListener("change", function () {
        localStorage.setItem("dip.notes.sel", sel.value);
        rerender();
      });
      if (ta) {
        var t = null;
        ta.addEventListener("input", function () {
          clearTimeout(t);
          t = setTimeout(function () {
            var m = notesMap();
            m[sel ? sel.value : ""] = ta.value;
            localStorage.setItem(KEY_NOTES, JSON.stringify(m));
            if (saved) { saved.textContent = "اتحفظ ✓"; }
            var lh = appEl.querySelector(".pf-listhead");
            if (lh) {
              var mm = notesMap();
              var c = Object.keys(mm).filter(function (k) { return (mm[k] || "").trim(); }).length;
              lh.textContent = c + " محاضرة فيها ملاحظات — بتتحفظ في المتصفح على جهازك";
            }
          }, 400);
        });
      }
    }
  }

  window.DIP_EXAM = { view: view, history: history, viewExtra: viewExtra,
    mount: function (a) { mount(a); scanQ(a); },
    mountExtra: function (n, a) { mountExtra(n, a); scanQ(a); } };
  if (/^#\/(exam|wrong|trainings|notes)/.test(location.hash || "")) {
    setTimeout(function () { window.dispatchEvent(new HashChangeEvent("hashchange")); }, 0);
  }
})();
