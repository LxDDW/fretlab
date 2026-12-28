/* FretLab · view-playalong.js — 通用曲谱跟练引擎（真实小节线对齐 / 按拍橙框 / 放大特写） */
(function () {
  "use strict";
  var FL = (window.FretLab = window.FretLab || {}), U = FL.util, ST = FL.store;
  var P = null, ROWS = [], N = 0, engine = null, scale = 1, headX = 0,
    scrollX = 0, targetX = 0, curRow = -1, curBarLabel = -1, dragging = false, mounted = false;
  var S = { rate: 1, zoom: 1, follow: true, view: "flow", loupe: true, metro: false, loopAll: false, abA: null, abB: null };
  var LOUPE_K = 2.2, LOUPE_W = 320, LOUPE_H = 240, LOUPE_PX = 100, LOUPE_CY = 120;
  var rowImgs = [], barLabels = [], navBtns = [], dots = [];

  function $(id) { return document.getElementById(id); }

  function html() {
    return '' +
      '<div class="pa-wrap">' +
      '  <div class="pa-main">' +
      '    <div id="paViewport">' +
      '      <div id="paFlow">' +
      '        <div id="paStrip"><div id="paRuler"></div></div>' +
      '        <div id="paBeatHi"></div><div id="paNextHi"></div>' +
      '        <div id="paLoupe"><div id="paLoupeBg"></div><div id="paLoupeLine"></div>' +
      '          <div id="paLoupeTag">🔍 现在弹这个（放大）</div><div id="paLoupeNow">橙线指着的数字 = 品位</div></div>' +
      '        <div id="paPlayhead"></div>' +
      '        <div id="paTip">橙色光标与高亮格精确指向 <b>此刻该弹的那一下</b>，格里的数字就是品位</div>' +
      '        <div id="paEmpty" class="pa-empty">还没有打开曲谱<br><small>去「📚 曲库」选一首，或先导入自己的谱与伴奏</small></div>' +
      '      </div>' +
      '      <div id="paPageView"><img id="paPageImg" alt="整页谱"><div id="paPageHi"></div></div>' +
      '    </div>' +   /* end #paViewport */
      '    <div class="transport">' +
      '        <button id="paPlay" class="btn primary">▶</button>' +
      '        <button id="paStop" class="btn" title="回到开头">⏹</button>' +
      '        <div class="tr-time"><b id="paCur">0:00.0</b><span> / </span><span id="paAll">0:00.0</span></div>' +
      '        <input type="range" id="paSeek" min="0" max="100" step="0.01" value="0">' +
      '        <div class="beatdots" id="paDots"><i></i><i></i><i></i><i></i></div>' +
      '        <span class="badge" id="paBpm">♩ = —</span>' +
      '        <span class="cur" id="paNow">▶ 弹橙框里的音</span>' +
      '      </div>' +
      '    <div class="pa-status"><span id="paTitle">未加载项目</span><span id="paLabel">—</span>' +
      '      <button class="btn sm" id="paHelp">❓ 快捷键</button></div>' +
      '  </div>' +
      '  <aside class="pa-side" id="paSide">' +
      '    <div class="panel"><h3>播放控制</h3>' +
      '      <div class="btnrow"><button class="btn" id="paView">📄 整页视图</button><button id="paFollow" class="btn on">🎯 自动跟随</button></div>' +
      '      <div class="btnrow"><button id="paLoupeBtn" class="btn on">🔍 放大特写</button><button class="btn" id="paFsBtn">⛶ 全屏</button></div>' +
      '      <div class="field"><span>变速（不变调）</span><span><input type="range" id="paRate" min="0.4" max="1.25" step="0.01" value="1"> <b id="paRateL">1.00×</b></span></div>' +
      '      <div class="btnrow raterow"><button class="btn" data-rate="0.5">0.5×</button><button class="btn" data-rate="0.65">0.65×</button><button class="btn" data-rate="0.75">0.75×</button><button class="btn" data-rate="0.85">0.85×</button><button data-rate="1" class="btn on">1×</button></div>' +
      '      <div class="field"><span>音量</span><span><input type="range" id="paVol" min="0" max="1" step="0.01" value="1"></span></div>' +
      '      <div class="field"><span>谱面缩放</span><span><button class="btn sm" id="paZoomOut">−</button> <button class="btn sm" id="paZoomIn">＋</button> <span class="sub">Ctrl+滚轮</span></span></div>' +
      '    </div>' +
      '    <div class="panel"><h3>循环练段</h3>' +
      '      <div class="btnrow"><button class="btn" id="paSetA">设 A</button><button class="btn" id="paSetB">设 B</button><button class="btn" id="paClearAB">清除</button></div>' +
      '      <div class="btnrow"><button class="btn" id="paLoopBar">↻ 当前小节</button><button class="btn" id="paLoopRow">↻ 当前行</button></div>' +
      '      <div class="btnrow"><button class="btn" id="paLoopAll">🔁 整曲循环</button><button class="btn" id="paMetro">🥁 节拍器响拍</button></div>' +
      '      <p class="sub" id="paAB">未设置循环区间</p>' +
      '    </div>' +
      '    <div class="panel"><h3>跳转</h3>' +
      '      <div class="btnrow"><button class="btn" id="paPrev">← 上一行</button><button class="btn" id="paNext">下一行 →</button></div>' +
      '      <div class="field"><span>跳到小节</span><span><input type="number" id="paBarIn" min="1" value="1"> <button class="btn sm" id="paBarGo">跳转</button></span></div>' +
      '      <div class="navgrid" id="paNav"></div>' +
      '    </div>' +
      '    <div class="panel"><h3>同步校准</h3>' +
      '      <div class="field"><span>起始偏移（秒）</span><span><input type="number" id="paOff" step="0.1" value="0"></span></div>' +
      '      <div class="btnrow"><button class="btn" id="paOffM">−0.5s</button><button class="btn" id="paOffP">+0.5s</button><button class="btn" id="paAlign">以此刻对齐当前小节</button></div>' +
      '      <p class="sub" id="paCal"></p>' +
      '    </div>' +
      '  </aside>' +
      '</div>';
  }

  /* ---------- 项目 → 内部结构 ---------- */
  function buildProject(p) {
    P = p;
    ROWS = (p.rows || []).map(function (r, i) {
      var L = (r.lines && r.lines.length >= 2) ? r.lines.slice() : null;
      var nb = r.bars || (L ? L.length - 1 : 2);
      if (!L) { L = []; for (var j = 0; j <= nb; j++) L.push(Math.round(j * p.rowW / nb)); }
      L[0] = 0; L[L.length - 1] = p.rowW;
      return { i: i, img: r.img, lines: L, nb: L.length - 1, page: r.page || 1, sys: r.sys || 1, y0: r.y0 || 0, x0: 0, w: 0, barStart: 0 };
    });
    N = ROWS.length;
    var acc = 0;
    ROWS.forEach(function (r) { r.barStart = acc; acc += r.nb; });
    P.spatialBars = acc;
    P.realBars = P.realBars || acc;
    P.segments = (P.segments && P.segments.length) ? P.segments : [{ bar: 0, bpm: P.bpm || 120 }];
    P.segments.sort(function (a, b) { return a.bar - b.bar; });
    if (P.segments[0].bar > 0) P.segments.unshift({ bar: 0, bpm: P.bpm || 120 });
    S = Object.assign({ rate: 1, zoom: 1, follow: true, view: "flow", loupe: true, metro: false, loopAll: false, abA: null, abB: null }, ST.settings()["pa_" + p.id] || {});
    save();
  }
  function save() { if (!P) return; var o = ST.settings(); o["pa_" + P.id] = S; ST.saveSettings(o); }

  /* ---------- 音乐时间 ↔ 小节 ---------- */
  function bpb() { return P.beatsPerBar || 4; }
  function barDur(bpm) { return bpb() * 60 / bpm; }
  function timeOfBar(b) {
    var seg = P.segments, t = 0;
    for (var i = 0; i < seg.length; i++) {
      var a = seg[i].bar, z = (i + 1 < seg.length) ? seg[i + 1].bar : Infinity;
      if (b <= a) break;
      t += (Math.min(b, z) - a) * barDur(seg[i].bpm);
      if (b <= z) break;
    }
    return t;
  }
  function barOfMusic(mt) {
    var seg = P.segments, t = 0;
    for (var i = 0; i < seg.length; i++) {
      var a = seg[i].bar, z = (i + 1 < seg.length) ? seg[i + 1].bar : Infinity, d = barDur(seg[i].bpm);
      if (mt <= t + (z - a) * d || z === Infinity) return a + (mt - t) / d;
      t += (z - a) * d;
    }
    return seg[seg.length - 1].bar + 1;
  }
  function bpmAtBar(b) {
    var cur = P.segments[0].bpm;
    for (var i = 0; i < P.segments.length; i++) if (b >= P.segments[i].bar) cur = P.segments[i].bpm;
    return cur;
  }
  function dur() { return engine.duration() || (P.offset + timeOfBar(P.realBars)); }
  function barAt(t) { return Math.max(0, Math.min(P.realBars, barOfMusic(t - P.offset))); }

  function locate(sb) {
    var r = ROWS.find(function (q) { return sb >= q.barStart && sb < q.barStart + q.nb; }) || ROWS[N - 1];
    var k = U.clamp(sb - r.barStart, 0, r.nb - 0.0001), j = Math.floor(k), f = k - j,
      a = r.lines[j], b = r.lines[j + 1];
    return { r: r, j: j, f: f, x: r.x0 + (a + f * (b - a)) / P.rowW * r.w };
  }
  function stateAt(t) {
    var barF = barAt(t), sb = U.clamp(barF * P.spatialBars / P.realBars, 0, P.spatialBars - 0.0001);
    return { barF: barF, sb: sb, L: locate(sb) };
  }

  /* ---------- 构建谱带 DOM ---------- */
  function buildStrip(urls, pageUrls) {
    var strip = $("paStrip"), ruler = $("paRuler");
    strip.querySelectorAll("img.pa-row").forEach(function (e) { e.remove(); });
    ruler.innerHTML = "";
    rowImgs = []; barLabels = [];
    ROWS.forEach(function (r, i) {
      var im = document.createElement("img");
      im.className = "pa-row"; im.src = urls[i]; im.alt = "第" + (i + 1) + "行";
      strip.appendChild(im); rowImgs.push(im);
    });
    ROWS.forEach(function (r, i) {
      for (var k = 0; k < r.nb; k++) {
        var sb = r.barStart + k, real = Math.round(sb * P.realBars / P.spatialBars) + 1;
        var d = document.createElement("div"); d.className = "bk"; d.dataset.sb = sb; ruler.appendChild(d);
        var l = document.createElement("div"); l.className = "bl"; l.dataset.sb = sb; l.textContent = real; ruler.appendChild(l); barLabels.push(l);
      }
      var rl = document.createElement("div"); rl.className = "rl"; rl.dataset.row = i;
      rl.textContent = "P" + r.page + " L" + r.sys; ruler.appendChild(rl);
    });
    var nav = $("paNav"); nav.innerHTML = ""; navBtns = [];
    ROWS.forEach(function (r, i) {
      var b = document.createElement("button"); b.textContent = i + 1;
      b.title = "第" + (i + 1) + "行（第" + r.page + "页 第" + r.sys + "行）";
      b.onclick = function () { goRow(i); }; nav.appendChild(b); navBtns.push(b);
    });
    dots = Array.prototype.slice.call($("paDots").children);
    $("paBarIn").max = P.realBars;
    $("paTitle").textContent = (P.title || "未命名") + " · " + N + " 行 / " + P.realBars + " 小节";
    $("paView").disabled = !pageUrls.length;
    if (!pageUrls.length && S.view === "page") S.view = "flow";
    return pageUrls;
  }

  /* ---------- 布局 ---------- */
  function layout() {
    if (!P || !N) return;
    var vp = $("paViewport"), fit = Math.max(0.55, Math.min(2.4, vp.clientHeight * 0.62 / P.rowH));
    scale = S.zoom * fit;
    var w = P.rowW * scale, h = P.rowH * scale, g = (P.gap || 36) * scale;
    var strip = $("paStrip");
    strip.style.gap = g + "px"; strip.style.height = h + "px";
    rowImgs.forEach(function (im) { im.style.width = w + "px"; im.style.height = h + "px"; });
    ROWS.forEach(function (r, i) { r.x0 = i * (P.rowW + P.gap) * scale; r.w = w; });
    $("paRuler").style.width = (N * (P.rowW + P.gap) - (P.gap || 36)) * scale + "px";
    U.$$(".bk,.bl,.rl", $("paRuler")).forEach(function (el) {
      if (el.dataset.sb !== undefined) {
        var sb = +el.dataset.sb, r = ROWS.find(function (q) { return sb >= q.barStart && sb < q.barStart + q.nb; }) || ROWS[N - 1];
        var j = sb - r.barStart, x = r.x0 + r.lines[j] / P.rowW * r.w, x2 = r.x0 + r.lines[j + 1] / P.rowW * r.w;
        el.style.left = x + "px";
        if (el.classList.contains("bk")) el.style.width = (x2 - x) + "px";
      } else if (el.dataset.row !== undefined) el.style.left = (ROWS[+el.dataset.row].x0 + 4) + "px";
    });
    $("paBeatHi").style.height = h + "px"; $("paNextHi").style.height = h + "px";
    headX = Math.round(vp.clientWidth * 0.30);
    $("paPlayhead").style.left = headX + "px";
    $("paLoupeLine").style.left = LOUPE_PX + "px";
    $("paPageImg").style.width = Math.min(vp.clientWidth * 0.9, vp.clientHeight * 0.92 * 595 / 842) + "px";
    followTo(engine.time(), true); updatePageHi();
  }

  function updatePageHi() {
    if (!P || !N) return;
    var st = stateAt(engine.time()), r = st.L.r, im = $("paPageImg"), ps = im.width / (P.pageW || 1547);
    var left = im.offsetLeft - im.width / 2, top = im.offsetTop - im.height / 2;
    $("paPageHi").style.left = left + "px"; $("paPageHi").style.width = im.width + "px";
    $("paPageHi").style.top = (top + r.y0 * ps) + "px";
    $("paPageHi").style.height = (P.rowH * ps) + "px";
  }

  function followTo(t, instant, applyTarget) {
    if (applyTarget === undefined) applyTarget = true;
    var st = stateAt(t);
    if (applyTarget) targetX = st.L.x - headX;
    if (instant) scrollX = targetX;
    var sb = Math.floor(st.sb);
    if (sb !== curBarLabel) { curBarLabel = sb; barLabels.forEach(function (l) { l.classList.toggle("cur", +l.dataset.sb === sb); }); }
    if (st.L.r.i !== curRow) {
      curRow = st.L.r.i;
      navBtns.forEach(function (b, j) { b.classList.toggle("cur", j === curRow); });
      if (S.view === "page" && P.pages && P.pages.length) {
        var pg = P.pages.find(function (q) { return q.page === st.L.r.page; }) || P.pages[0];
        ST.assetURL(pg.img).then(function (u) { $("paPageImg").src = u; setTimeout(updatePageHi, 90); });
      }
    }
  }

  function updateBeatBox(st) {
    var r = st.L.r, j = st.L.j, a = r.lines[j], b = r.lines[j + 1], bp = bpb();
    var bw = (b - a) / P.rowW * r.w, u = bw / bp;
    var beat = U.clamp(Math.floor(st.L.f * bp), 0, bp - 1);
    var left = r.x0 + (a + beat * (b - a) / bp) / P.rowW * r.w - scrollX;
    $("paBeatHi").style.left = left + "px"; $("paBeatHi").style.width = u + "px";
    $("paNextHi").style.left = (left + u) + "px"; $("paNextHi").style.width = u + "px";
  }
  function updateLoupe(st) {
    if (!S.loupe) return;
    /* 吸附到「当前拍格中心」，保证橙线一定穿过要弹的品位数字 */
    var r = st.L.r, j = st.L.j, a = r.lines[j], b = r.lines[j + 1], bp = bpb(),
      beat = U.clamp(Math.floor(st.L.f * bp), 0, bp - 1);
    var localX = a + (beat + 0.5) * (b - a) / bp, src = r.img;
    var bg = $("paLoupeBg");
    if (bg.dataset.src !== src) { bg.dataset.src = src; bg.style.backgroundImage = "url(" + src + ")"; }
    bg.style.backgroundSize = (P.rowW * LOUPE_K) + "px " + (P.rowH * LOUPE_K) + "px";
    bg.style.backgroundPosition = (LOUPE_PX - localX * LOUPE_K) + "px " + (LOUPE_H / 2 - LOUPE_CY * LOUPE_K) + "px";
  }

  /* ---------- 控制 ---------- */
  function setRate(v) {
    S.rate = engine.rate(U.clamp(v, 0.4, 1.25));
    $("paRate").value = S.rate; $("paRateL").textContent = S.rate.toFixed(2) + "×";
    U.$$("[data-rate]", $("paSide")).forEach(function (b) { b.classList.toggle("on", Math.abs(+b.dataset.rate - S.rate) < 0.001); });
    save();
  }
  function seekTo(t) { t = U.clamp(t, 0, dur()); engine.seek(t); followTo(t, true); }
  function goRow(i) { i = U.clamp(i, 0, N - 1); seekTo(P.offset + timeOfBar(ROWS[i].barStart * P.realBars / P.spatialBars)); if (engine.el.paused) engine.play(); }
  function goBar(n) { n = U.clamp(n, 1, P.realBars); seekTo(P.offset + timeOfBar(n - 1)); if (engine.el.paused) engine.play(); }
  function setView(v) {
    S.view = v;
    $("paFlow").style.display = v === "flow" ? "block" : "none";
    $("paPageView").style.display = v === "page" ? "block" : "none";
    $("paView").textContent = v === "flow" ? "📄 整页视图" : "🎯 跟弹视图";
    if (v === "page" && P.pages && P.pages.length) {
      var pg = P.pages.find(function (q) { return q.page === ROWS[Math.max(0, curRow)].page; }) || P.pages[0];
      ST.assetURL(pg.img).then(function (u) { $("paPageImg").src = u; setTimeout(updatePageHi, 90); });
    }
    layout(); save();
  }
  function setFollow(v) { S.follow = v; $("paFollow").classList.toggle("on", v); $("paFollow").textContent = v ? "🎯 自动跟随" : "✋ 手动翻谱"; save(); }
  function setLoupe(v) { S.loupe = v; $("paLoupe").classList.toggle("off", !v); $("paLoupeBtn").classList.toggle("on", v); save(); }
  function setZoom(v) { S.zoom = U.clamp(v, 0.5, 1.8); layout(); save(); }
  function abText() {
    var e = $("paAB");
    e.innerHTML = (S.abA === null && S.abB === null) ? "未设置循环区间"
      : "A <b>" + U.fmt(S.abA) + "</b> → B <b>" + (S.abB === null ? "未设" : U.fmt(S.abB)) + "</b>";
    engine.loop(S.abA, S.abB); save();
  }
  function setLoop(b0, b1) { S.abA = P.offset + timeOfBar(b0); S.abB = P.offset + timeOfBar(b1); abText(); seekTo(S.abA); if (engine.el.paused) engine.play(); }
  function updateCal() {
    var total = timeOfBar(P.realBars), end = P.offset + total;
    $("paOff").value = P.offset;
    $("paCal").innerHTML = "谱面覆盖 <b>" + U.fmt(P.offset) + " – " + U.fmt(end) + "</b>（" + U.fmt(total) + "）；伴奏全长 " + U.fmt(dur()) +
      "。速度段：" + P.segments.map(function (s) { return "第" + (s.bar + 1) + "小节起 ♩=" + s.bpm; }).join("、");
  }

  /* ---------- 主循环 ---------- */
  function tick(t) {
    if (!P || !N) return;
    if (!dragging) { $("paSeek").value = t; $("paCur").textContent = U.fmt(t); }
    followTo(t, false, S.follow);
    var st = stateAt(t), bar = Math.floor(st.barF), beat = Math.floor((st.barF - bar) * bpb()) + 1;
    $("paLabel").textContent = "第 " + Math.min(P.realBars, bar + 1) + " 小节 / " + P.realBars + "　·　第 " + Math.min(bpb(), beat) + " 拍　·　第 " + (st.L.r.i + 1) + " 行 / " + N;
    $("paBpm").textContent = "♩ = " + bpmAtBar(bar);
    $("paNow").textContent = "▶ 弹橙框里的音 · 第 " + Math.min(bpb(), beat) + " 拍";
    var beatIdx = Math.floor(st.barF * bpb()), last = window.__paBeat;
    if (t - P.offset >= 0 && t <= P.offset + timeOfBar(P.realBars)) {
      if (beatIdx !== last) {
        window.__paBeat = beatIdx;
        var b = ((beatIdx % bpb()) + bpb()) % bpb();
        dots.forEach(function (d, j) { d.classList.toggle("hit", j === b); });
        if (S.metro && !engine.el.paused) FL.audio.click(b === 0);
      }
    } else dots.forEach(function (d) { d.classList.remove("hit"); });
    scrollX += (targetX - scrollX) * 0.22;
    $("paStrip").style.transform = "translateY(-50%) translateX(" + (-scrollX) + "px)";
    updateBeatBox(st); updateLoupe(st);
  }

  /* ---------- 生命周期 ---------- */
  function loadProject(id) {
    var p = id === "demo" ? FL.DEMO_PROJECT : ST.get(id);
    if (!p || !(p.rows || []).length) {
      $("paEmpty").style.display = "block"; $("paTitle").textContent = "未加载项目"; return null;
    }
    $("paEmpty").style.display = "none";
    buildProject(p);
    var urls = Promise.all(ROWS.map(function (r) { return ST.assetURL(r.img); }));
    var pUrls = Promise.all((P.pages || []).map(function (q) { return ST.assetURL(q.img); }))
      .then(function (a) { (P.pages || []).forEach(function (q, i) { q.url = a[i]; }); return a; });
    return Promise.all([urls, pUrls]).then(function (res) {
      ROWS.forEach(function (r, i) { r.img = res[0][i]; });
      buildStrip(res[0], res[1]);
      $("paAll").textContent = U.fmt(dur());
      $("paSeek").max = dur();
      engine.fallbackDur = P.offset + timeOfBar(P.realBars);
      setRate(S.rate); setFollow(S.follow !== false); setLoupe(S.loupe !== false); setView(S.view || "flow");
      $("paLoopAll").classList.toggle("on", !!S.loopAll); engine.el.loop = !!S.loopAll;
      $("paMetro").classList.toggle("on", !!S.metro);
      abText(); updateCal(); layout(); setTimeout(layout, 350);
      return p;
    });
  }

  function activate(params) {
    if (!mounted) return;
    engine.activate();
    var id = (params && params.id) || (P && P.id) || (FL.DEMO_PROJECT ? "demo" : null);
    if (!id) return;
    var p = id === "demo" ? FL.DEMO_PROJECT : ST.get(id);
    if (!p) return;
    ST.assetURL(p.audio).then(function (u) {
      engine.load(u);
      var h = location.hash.match(/t=([\d.]+)/), wantT = h ? +h[1] : null;
      var promise = loadProject(id);
      if (promise) promise.then(function () {
        engine.onmeta = function () {
          $("paAll").textContent = U.fmt(dur()); $("paSeek").max = dur(); layout(); updateCal();
          if (wantT !== null) seekTo(wantT);
        };
        if (wantT !== null) {
          seekTo(wantT);
          /* 元数据较慢时补一次定位；用户已开始操作则不打断 */
          setTimeout(function () {
            if (engine.el.paused && Math.abs(engine.time() - wantT) > 0.4) seekTo(wantT);
          }, 600);
        }
      });
    });
  }
  function deactivate() { if (engine) engine.deactivate(); }

  function onKey(e) {
    if (!P) return;
    var k = e.key.toLowerCase();
    if (e.code === "Space") { e.preventDefault(); engine.toggle(); }
    else if (e.key === "ArrowLeft") seekTo(engine.time() - (e.shiftKey ? 1 : 5));
    else if (e.key === "ArrowRight") seekTo(engine.time() + (e.shiftKey ? 1 : 5));
    else if (e.key === "ArrowUp") { e.preventDefault(); setRate(S.rate + 0.05); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setRate(S.rate - 0.05); }
    else if (e.key === "[" || k === ",") goRow(curRow - 1);
    else if (e.key === "]" || k === ".") goRow(curRow + 1);
    else if (k === "c") $("paLoopBar").click();
    else if (k === "a") $("paSetA").click();
    else if (k === "b") $("paSetB").click();
    else if (k === "f") $("paFsBtn").click();
    else if (k === "v") setView(S.view === "flow" ? "page" : "flow");
  }

  var root = {
    html: html, activate: activate, deactivate: deactivate, onKey: onKey,
    mount: function () {
      $("view-playalong").innerHTML = html();
      engine = new FL.audio.Engine(); engine.cb = tick; engine.volume(1);
      var bind = function (id, fn) { $(id).onclick = fn; };
      bind("paPlay", function () { engine.toggle(); });
      bind("paStop", function () { engine.pause(); seekTo(0); });
      bind("paView", function () { setView(S.view === "flow" ? "page" : "flow"); });
      bind("paFollow", function () { setFollow(!S.follow); if (S.follow) followTo(engine.time(), false); });
      bind("paLoupeBtn", function () { setLoupe(!S.loupe); });
      bind("paFsBtn", function () { if (!document.fullscreenElement) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); else document.exitFullscreen && document.exitFullscreen(); });
      bind("paZoomIn", function () { setZoom(S.zoom + 0.1); });
      bind("paZoomOut", function () { setZoom(S.zoom - 0.1); });
      bind("paPrev", function () { goRow(curRow - 1); });
      bind("paNext", function () { goRow(curRow + 1); });
      bind("paBarGo", function () { goBar(+$("paBarIn").value); });
      $("paBarIn").onkeydown = function (e) { if (e.key === "Enter") goBar(+this.value); };
      bind("paSetA", function () { S.abA = engine.time(); if (S.abB !== null && S.abB <= S.abA) S.abB = null; abText(); });
      bind("paSetB", function () { S.abB = engine.time(); if (S.abA === null || S.abB <= S.abA) S.abA = Math.max(0, S.abB - 1); abText(); });
      bind("paClearAB", function () { S.abA = S.abB = null; abText(); });
      bind("paLoopBar", function () { var b = Math.floor(stateAt(engine.time()).barF); setLoop(b, b + 1); });
      bind("paLoopRow", function () { var r = ROWS[Math.max(0, curRow)]; setLoop(r.barStart * P.realBars / P.spatialBars, (r.barStart + r.nb) * P.realBars / P.spatialBars); });
      bind("paLoopAll", function () { S.loopAll = !S.loopAll; engine.el.loop = S.loopAll; $("paLoopAll").classList.toggle("on", S.loopAll); save(); });
      bind("paMetro", function () { S.metro = !S.metro; $("paMetro").classList.toggle("on", S.metro); save(); if (S.metro) FL.audio.ctx(); });
      $("paOff").onchange = function () { P.offset = +(+this.value || 0); updateCal(); save(); followTo(engine.time(), true); };
      bind("paOffM", function () { P.offset -= 0.5; updateCal(); save(); followTo(engine.time(), true); });
      bind("paOffP", function () { P.offset += 0.5; updateCal(); save(); followTo(engine.time(), true); });
      bind("paAlign", function () { var b = Math.floor(stateAt(engine.time()).barF); P.offset = engine.time() - timeOfBar(b); updateCal(); save(); followTo(engine.time(), true); });
      $("paRate").addEventListener("input", function () { setRate(+this.value); });
      U.$$("[data-rate]", $("paSide")).forEach(function (b) { b.onclick = function () { setRate(+b.dataset.rate); }; });
      $("paVol").oninput = function () { engine.volume(+this.value); };
      $("paSeek").addEventListener("pointerdown", function () { dragging = true; });
      $("paSeek").addEventListener("pointerup", function () { dragging = false; seekTo(+this.value); });
      window.addEventListener("pointerup", function () { if (dragging) { dragging = false; seekTo(+$("paSeek").value); } });
      $("paSeek").addEventListener("input", function () { if (dragging) { $("paCur").textContent = U.fmt(+this.value); followTo(+this.value, true); } });
      $("paViewport").addEventListener("wheel", function (e) {
        if (e.ctrlKey) { e.preventDefault(); setZoom(S.zoom + (e.deltaY < 0 ? 0.08 : -0.08)); }
        else if (S.view === "flow") {
          targetX = Math.max(-headX, targetX + e.deltaY * 1.4); scrollX = targetX; setFollow(false);
          $("paStrip").style.transform = "translateY(-50%) translateX(" + (-scrollX) + "px)"; e.preventDefault();
        }
      }, { passive: false });
      window.addEventListener("resize", function () { setTimeout(layout, 90); });
      bind("paHelp", function () { FL.app.help(); });
      mounted = true;
    },
    _audioSrc: ""
  };
  FL.views = FL.views || {}; FL.views.playalong = root;
})();
