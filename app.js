(function () {
  "use strict";
  var products = (window.PRODUCTS || []).slice();

  /* Malaysia time (UTC+8). Period advances every 2 calendar days from 1 Jan 2020. */
  var MY_OFFSET_MS = 8 * 60 * 60 * 1000;
  var EPOCH_DAYS = Math.floor(Date.UTC(2020, 0, 1) / 86400000);
  function malaysiaPeriod(nowMs) {
    var myDays = Math.floor((nowMs + MY_OFFSET_MS) / 86400000);
    return Math.floor((myDays - EPOCH_DAYS) / 2);
  }
  var period = malaysiaPeriod(Date.now());

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function seedFrom(tag, n) {
    var s = tag + ":" + n;
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function rawIndex(tag, p, n) {
    return Math.floor(mulberry32(seedFrom(tag, p))() * n);
  }

  /* Seeded pick for a period; never matches the previous period when n > 1. */
  function pickIndexForPeriod(period, n) {
    if (n <= 0) return 0;
    if (n === 1) return 0;
    var pick = rawIndex("dotd", 0, n);
    for (var p = 1; p <= period; p++) {
      var r = rawIndex("dotd", p, n);
      if (r === pick) {
        var r2 = Math.floor(mulberry32(seedFrom("dotd-alt", p))() * (n - 1));
        pick = r2 >= pick ? r2 + 1 : r2;
      } else {
        pick = r;
      }
    }
    return pick;
  }

  function seededShuffle(arr, period) {
    var rng = mulberry32(seedFrom("shuffle", period));
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  /* Grid and lightbox follow this shuffled order (overrides CATALOG_NEWEST_FIRST). */
  var list = seededShuffle(products.slice(), period);

  var grid = document.getElementById("grid");

  var frag = document.createDocumentFragment();
  list.forEach(function (p, i) {
    var li = document.createElement("li");
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tile";
    btn.setAttribute("aria-label", "View design " + p.code);
    btn.dataset.index = i;

    var media = document.createElement("div");
    media.className = "tile-media";
    var img = new Image();
    img.src = p.thumb; img.width = 600; img.height = 800;
    img.alt = "Design " + p.code;
    img.loading = "lazy"; img.decoding = "async";
    media.appendChild(img);
    if (p.isNew) {
      var b = document.createElement("span");
      b.className = "badge"; b.textContent = "NEW";
      media.appendChild(b);
    }
    var code = document.createElement("span");
    code.className = "tile-code"; code.textContent = p.code;
    btn.appendChild(media); btn.appendChild(code);
    li.appendChild(btn); frag.appendChild(li);
  });
  grid.appendChild(frag);

  /* lightbox */
  var lb = document.getElementById("lightbox");
  var lbImg = document.getElementById("lbImg");
  var lbCode = document.getElementById("lbCode");
  var lbPos = document.getElementById("lbPos");
  var cur = 0, lastFocus = null;

  function preload(i) {
    var n = (i + list.length) % list.length;
    var im = new Image(); im.src = list[n].img;
  }
  function show(i) {
    cur = (i + list.length) % list.length;
    var p = list[cur];
    lbImg.src = p.img; lbImg.alt = "Design " + p.code;
    lbCode.textContent = p.code;
    lbPos.textContent = (cur + 1) + " / " + list.length;
    preload(cur + 1); preload(cur - 1);
  }
  function open(i) {
    lastFocus = document.activeElement;
    show(i);
    lb.hidden = false;
    document.body.classList.add("lb-open");
    document.getElementById("lbClose").focus();
  }
  function close() {
    lb.hidden = true;
    document.body.classList.remove("lb-open");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  grid.addEventListener("click", function (e) {
    var t = e.target.closest(".tile");
    if (t) open(parseInt(t.dataset.index, 10));
  });
  document.getElementById("lbClose").addEventListener("click", close);
  document.getElementById("lbPrev").addEventListener("click", function () { show(cur - 1); });
  document.getElementById("lbNext").addEventListener("click", function () { show(cur + 1); });
  lb.addEventListener("click", function (e) {
    if (e.target === lb || e.target.id === "lbStage") close();
  });
  document.addEventListener("keydown", function (e) {
    if (lb.hidden) return;
    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft") show(cur - 1);
    else if (e.key === "ArrowRight") show(cur + 1);
  });

  /* swipe */
  var sx = null, sy = null;
  lb.addEventListener("touchstart", function (e) {
    if (e.touches.length !== 1) { sx = null; return; }
    sx = e.touches[0].clientX; sy = e.touches[0].clientY;
  }, { passive: true });
  lb.addEventListener("touchend", function (e) {
    if (sx === null) return;
    var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    sx = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) show(dx < 0 ? cur + 1 : cur - 1);
  }, { passive: true });

  /* Design of the Day */
  if (products.length) {
    var featuredSrcIndex = pickIndexForPeriod(period, products.length);
    var featured = products[featuredSrcIndex];
    var featuredListIndex = -1;
    for (var fi = 0; fi < list.length; fi++) {
      if (list[fi].code === featured.code) { featuredListIndex = fi; break; }
    }
    var dotdImg = document.getElementById("dotdImg");
    var dotdCode = document.getElementById("dotdCode");
    var dotdOpen = document.getElementById("dotdOpen");
    var dotdSection = document.getElementById("design-of-the-day");
    dotdImg.src = featured.img;
    dotdImg.alt = "Design " + featured.code;
    dotdCode.textContent = featured.code;
    dotdOpen.setAttribute("aria-label", "View design " + featured.code);
    dotdOpen.addEventListener("click", function () {
      if (featuredListIndex >= 0) open(featuredListIndex);
    });
    dotdSection.hidden = false;
  }
})();
