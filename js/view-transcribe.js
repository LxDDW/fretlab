/* FretLab · view-transcribe.js — 音频扒谱工作台：测速 / 变速慢放 / 音高辨认 / 打点记谱 / 生成跟练项目 */
(function () {
  "use strict";
  var FL = (window.FretLab = window.FretLab || {}), U = FL.util, T = FL.theory, D = FL.dsp, ST = FL.store;
  var engine = null, ch = null, sr = 44100, file = null, buf = null, peaks = null;
  var bpm = 120, phase = 0, bpb = 4, conf = 0, marks = [], results = [], fb = null;
  var mounted = false, lastPitchT = -1, waveW = 1000, waveH = 190, abA = null, abB = null, dragging = false;
  var ROW_W = 1200, ROW_H = 200, BARS_PER_ROW = 2;

  function $(id) { return document.getElementById(id); }

  function html() {
    return '' +
      '<div class="tr-wrap">' +
      '  <div class="tr-left">' +
      '    <div class="tr-drop" id="trDrop"><b>🎧 把音频拖到这里，或点击选择</b><span>支持 mp3 / wav / m4a / ogg · 文件只在本地解码，不上传</span>' +
      '      <input type="file" id="trFile" accept="audio/*" hidden></div>' +
      '    <div class="tr-wavebox"><canvas id="trWave" width="1000" height="190"></canvas>' +
      '      <div class="tr-wave-tip" id="trWaveTip">导入音频后显示波形与节拍网格 · 点击波形定位 · Shift+点击设 A/B</div></div>' +
      '    <div class="transport">' +
      '      <button id="trPlay" class="btn primary">▶</button><button id="trStop" class="btn">⏹</button>' +
      '      <div class="tr-time"><b id="trCur">0:00.0</b><span> / </span><span id="trAll">0:00.0</span></div>' +
      '      <input type="range" id="trSeek" min="0" max="100" step="0.01" value="0">' +
      '      <span class="badge" id="trNow">当前音 —</span>' +
      '    </div>' +
      '    <div class="tr-fb"><div class="fb-info" id="trFbInfo">指板：点击任意格子试听并打点记谱</div><div id="trFb"></div></div>' +
      '  </div>' +
      '  <aside class="tr-side">' +
      '    <div class="panel"><h3>节拍与速度</h3>' +
      '      <div class="btnrow"><button id="trAuto" class="btn primary">🔎 自动测速</button><button class="btn" id="trGridBtn">画节拍网格</button></div>' +
      '      <div class="field"><span>BPM</span><span><input type="number" id="trBpm" value="120" min="30" max="260" step="0.1"></span></div>' +
      '      <div class="field"><span>第一拍相位（秒）</span><span><input type="number" id="trPhase" value="0" step="0.01"></span></div>' +
      '      <div class="field"><span>每小节拍数</span><span><input type="number" id="trBpb" value="4" min="2" max="12"></span></div>' +
      '      <p class="sub" id="trBpmInfo">导入音频后点「自动测速」；不准就手动改 BPM 和相位。</p>' +
      '    </div>' +
      '    <div class="panel"><h3>慢放与循环</h3>' +
      '      <div class="field"><span>变速（不变调）</span><span><input type="range" id="trRate" min="0.25" max="1" step="0.01" value="1"> <b id="trRateL">1.00×</b></span></div>' +
      '      <div class="btnrow raterow"><button class="btn" data-trate="0.35">0.35×</button><button class="btn" data-trate="0.5">0.5×</button><button class="btn" data-trate="0.65">0.65×</button><button class="btn" data-trate="0.8">0.8×</button><button data-trate="1" class="btn on">1×</button></div>' +
      '      <div class="btnrow"><button class="btn" id="trSetA">设 A</button><button class="btn" id="trSetB">设 B</button><button class="btn" id="trClearAB">清除 AB</button></div>' +
      '      <div class="btnrow"><button class="btn" id="trLoopPhrase">↻ 循环当前 2 小节</button></div>' +
      '      <p class="sub">降速练习时，音高不变、节拍网格不变，只是整体变慢。Shift+点击波形可快速设 A/B。</p>' +
      '    </div>' +
      '    <div class="panel"><h3>音高辨认</h3>' +
      '      <div class="tr-big" id="trBig">—</div>' +
      '      <div class="btnrow"><button id="trAnalyze" class="btn primary">✨ 识别当前区间的逐拍音高</button></div>' +
      '      <p class="sub">用 YIN 基频算法按节拍网格逐拍取音；单音旋律效果最好，和弦/失真强时会不稳定，可当作"参考"再人工修正。</p>' +
      '      <div class="tr-results" id="trResults"></div>' +
      '    </div>' +
      '    <div class="panel"><h3>打点记谱 → 曲谱跟练</h3>' +
      '      <div class="btnrow"><button class="btn" id="trAdopt">采纳识别结果</button><button class="btn" id="trClearMarks">清空标记</button></div>' +
      '      <div class="tr-marks" id="trMarks"></div>' +
      '      <div class="field"><span>曲名</span><span><input type="text" id="trTitle" value="我的扒谱"></span></div>' +
      '      <div class="btnrow"><button id="trMake" class="btn primary">🎯 生成谱面并保存到曲库</button></div>' +
      '      <p class="sub">把打点结果自动画成六线谱行图，连同音频打包成一个新项目，直接可以进「曲谱跟练」跟着弹。</p>' +
      '    </div>' +
      '  </aside>' +
      '</div>';
  }

  /* ---------- 波形 ---------- */
  function drawWave() {
    var c = $("trWave"), g = c.getContext("2d");
    waveW = c.clientWidth || 1000; c.width = waveW; c.height = waveH;
    g.fillStyle = "#111826"; g.fillRect(0, 0, waveW, waveH);
    if (!ch) {
      g.fillStyle = "#5c6880"; g.font = "13px sans-serif"; g.textAlign = "center";
      g.fillText("等待音频…", waveW / 2, waveH / 2); return;
    }
    var n = peaks.length / 2, mid = waveH / 2;
    /* 节拍网格 */
    var spb = 60 / bpm, dur = ch.length / sr;
    g.strokeStyle = "rgba(120,140,180,.18)"; g.lineWidth = 1;
    for (var t = phase, k = 0; t < dur && k < 2000; t += spb, k++) {
      var x = t / dur * waveW;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, waveH); g.stroke();
    }
    /* A-B 区间 */
    if (abA !== null && abB !== null) {
      g.fillStyle = "rgba(255,154,60,.12)";
      g.fillRect(abA / dur * waveW, 0, (abB - abA) / dur * waveW, waveH);
    }
    /* 波形 */
    g.fillStyle = "#4e7fb5";
    for (var i = 0; i < n; i++) {
      var x2 = i / n * waveW, lo = peaks[i * 2], hi = peaks[i * 2 + 1];
      var y1 = mid - hi * mid * 0.92, y2 = mid - lo * mid * 0.92;
      g.fillRect(x2, y1, Math.max(1, waveW / n), Math.max(1, y2 - y1));
    }
    /* 标记 */
    g.fillStyle = "#ff9a3c";
    marks.forEach(function (m) { var x = m.t / dur * waveW; g.fillRect(x - 1, 0, 2, waveH); });
    /* 播放头 */
    var px = engine.time() / dur * waveW;
    g.fillStyle = "#ff9a3c"; g.fillRect(px - 1.5, 0, 3, waveH);
    g.fillStyle = "rgba(255,154,60,.85)"; g.beginPath(); g.moveTo(px - 6, 0); g.lineTo(px + 6, 0); g.lineTo(px, 8); g.fill();
  }

  /* ---------- 音高显示 ---------- */
  function showPitch(p) {
    var big = $("trBig"), now = $("trNow");
    if (!p) { big.textContent = "—"; now.textContent = "当前音 —"; if (fb) fb.highlight([]); return; }
    var name = T.midiFull(p.note), cents = p.cents;
    var centTxt = cents === 0 ? "准" : (cents > 0 ? "+" : "") + cents + "音分";
    big.innerHTML = "<b>" + name + "</b><small>" + p.hz.toFixed(1) + " Hz · " + centTxt + " · 清晰度 " + Math.round(p.clarity * 100) + "%</small>";
    now.textContent = "当前音 " + name;
    var pos = T.positionsForMidi(p.note, 15);
    if (fb) fb.highlight(pos);
  }

  function tick(t) {
    if (!ch) return;
    if (!dragging) { $("trSeek").value = t; $("trCur").textContent = U.fmt(t); }
    if (t - lastPitchT > 0.13 || t < lastPitchT) {
      lastPitchT = t;
      showPitch(D.pitchAt(ch, sr, t, 2048));
    }
    drawWave();
  }

  /* ---------- 载入音频 ---------- */
  function loadFile(f) {
    if (!f) return;
    U.toast("正在解码音频…");
    file = f;
    U.readFile(f, "buf").then(function (ab) {
      var c = FL.audio.ctx(); if (!c) throw new Error("浏览器不支持 Web Audio");
      return new Promise(function (res, rej) {
        var p = c.decodeAudioData(ab.slice(0), res, rej);
        if (p && p.then) p.then(res, rej);
      });
    }).then(function (b) {
      buf = b; ch = D.mono(b); sr = b.sampleRate;
      peaks = D.peaks(ch, 1600);
      engine.load(URL.createObjectURL(file)); engine.fallbackDur = ch.length / sr;
      $("trAll").textContent = U.fmt(ch.length / sr); $("trSeek").max = ch.length / sr;
      $("trFile").value = "";
      $("trDrop").classList.add("loaded");
      $("trDrop").querySelector("b").textContent = "🎵 " + f.name;
      $("trWaveTip").textContent = "点击波形定位 · Shift+点击设 A/B · 橙色细线为打点标记";
      detect(); drawWave(); U.toast("已载入 " + f.name + "，正在自动测速");
    }).catch(function (e) { U.toast("解码失败：" + e.message, "err"); });
  }

  function detect() {
    if (!ch) return;
    U.toast("正在测速…");
    setTimeout(function () {
      var r = D.detectBPM(ch, sr, { minBpm: 50, maxBpm: 200 });
      bpm = r.bpm; phase = r.phase; conf = r.confidence; bpb = +$("trBpb").value || 4;
      $("trBpm").value = bpm; $("trPhase").value = phase.toFixed(2);
      $("trBpmInfo").innerHTML = "自动测得 <b>♩ = " + bpm + "</b>，置信度 " + Math.round(conf * 100) + "%，第一拍在 " + phase.toFixed(2) +
        " 秒。感觉不对就手动改 BPM / 相位，再点「画节拍网格」核对。";
      drawWave(); U.toast("测得 " + bpm + " BPM");
    }, 30);
  }

  /* ---------- 区间分析 ---------- */
  function analyze() {
    if (!ch) { U.toast("请先导入音频", "err"); return; }
    var dur = ch.length / sr;
    var t0 = abA !== null ? abA : Math.max(0, engine.time() - 2);
    var t1 = abB !== null ? abB : Math.min(dur, t0 + 16);
    if (t1 - t0 > 45) t1 = t0 + 45;
    U.toast("正在逐拍辨认音高…");
    var out = [], spb = 60 / bpm, t = phase, guard = 0;
    while (t < t0 && guard++ < 5000) t += spb;
    var jobs = [];
    while (t <= t1 && guard++ < 5000) {
      (function (tt, idx) { jobs.push({ t: tt, idx: idx }); })(t, guard); t += spb;
    }
    var i = 0, acc = [];
    function chunk() {
      var end = Math.min(i + 16, jobs.length);
      for (; i < end; i++) {
        var j = jobs[i], p = D.pitchAt(ch, sr, j.t + Math.min(0.12, spb * 0.28), 2048);
        acc.push({ t: j.t, note: p ? p.note : 0, hz: p ? p.hz : 0, clarity: p ? p.clarity : 0 });
      }
      if (i < jobs.length) { setTimeout(chunk, 0); return; }
      results = acc;
      $("trResults").innerHTML = '<div class="tr-rhead"><span>时间 / 拍</span><span>音</span><span>清晰度</span><span></span></div>' +
        results.map(function (r, k) {
          if (!r.note) return '<div class="tr-rrow dim"><span>' + U.fmt(r.t) + " · 拍" + (k + 1) + '</span><span>—</span><span>—</span><span></span></div>';
          var pos = T.positionsForMidi(r.note, 15), pf = pickPos(r.note);
          return '<div class="tr-rrow" data-k="' + k + '"><span>' + U.fmt(r.t) + " · 拍" + (k + 1) + '</span>' +
            '<span><b>' + T.midiFull(r.note) + '</b> <small>' + (pf ? "第" + (6 - pf.s) + "弦 " + pf.f + "品" : "") + "</small></span>" +
            '<span>' + Math.round(r.clarity * 100) + '%</span><span><button class="btn sm" data-one="' + k + '">打点</button></span></div>';
        }).join("");
      U.$$("[data-one]", $("trResults")).forEach(function (b) { b.onclick = function () { addMark(results[+b.dataset.one]); }; });
      U.toast("辨认完成：找到 " + results.filter(function (r) { return r.note; }).length + " 个音");
    }
    chunk();
  }

  function pickPos(midi) {
    var ps = T.positionsForMidi(midi, 15).filter(function (p) { return p.f <= 12; });
    if (!ps.length) return null;
    ps.sort(function (a, b) { return a.f - b.f || b.s - a.s; });
    return ps[0];
  }

  /* ---------- 打点标记 ---------- */
  function addMark(r, s, f) {
    if (!r) return;
    var midi = r.note || r.midi;
    if (!midi) { U.toast("这个位置没有识别到音", "err"); return; }
    var pos = (s != null) ? { s: s, f: f } : pickPos(midi);
    if (!pos) { U.toast("该音超出指板范围", "err"); return; }
    var t = r.t != null ? r.t : engine.time();
    marks.push({ t: t, midi: midi, s: pos.s, f: pos.f });
    marks.sort(function (a, b) { return a.t - b.t; });
    renderMarks(); U.toast("已打点 " + T.midiFull(midi));
  }
  function renderMarks() {
    $("trMarks").innerHTML = marks.length ? marks.map(function (m, i) {
      return '<div class="tr-mark" data-i="' + i + '"><span>' + U.fmt(m.t) + '</span><b>' + T.midiFull(m.midi) + '</b>' +
        '<small>第' + (6 - m.s) + '弦 ' + m.f + '品</small><button class="btn sm" data-del="' + i + '">✕</button></div>';
    }).join("") : '<p class="sub">还没有标记。点指板格子手动打点，或「采纳识别结果」批量导入。</p>';
    U.$$("[data-del]", $("trMarks")).forEach(function (b) {
      b.onclick = function () { marks.splice(+b.dataset.del, 1); renderMarks(); };
    });
    U.$$(".tr-mark", $("trMarks")).forEach(function (d) {
      d.onclick = function (e) {
        if (e.target.dataset.del !== undefined) return;
        var m = marks[+d.dataset.i]; FL.audio.pluck(T.freqOf(m.midi), 0.7); engine.seek(m.t);
      };
    });
  }
  function adoptAll() {
    if (!results.length) { U.toast("请先「识别当前区间」", "err"); return; }
    var n = 0;
    results.forEach(function (r) { if (r.note) { addMark(r); n++; } });
    U.toast("采纳了 " + n + " 个音");
  }

  /* ---------- 由打点结果画六线谱行图 ---------- */
  function drawTabRow(group, barBase, maxBar) {
    var c = document.createElement("canvas"); c.width = ROW_W; c.height = ROW_H;
    var g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, ROW_W, ROW_H);
    var left = 92, right = 24, usable = ROW_W - left - right, bw = usable / BARS_PER_ROW;
    var y0 = 66, dy = 15;
    /* 六条线：从上到下 1弦(e) → 6弦(E)，索引 5→0 */
    g.strokeStyle = "#2b3038"; g.lineWidth = 1.4;
    for (var i = 0; i < 6; i++) {
      var y = y0 + i * dy;
      g.beginPath(); g.moveTo(left, y); g.lineTo(ROW_W - right, y); g.stroke();
    }
    /* 弦名 */
    g.fillStyle = "#6a7382"; g.font = "13px sans-serif"; g.textAlign = "right";
    for (var s = 0; s < 6; s++) g.fillText(T.STRING_NAME[5 - s], left - 12, y0 + s * dy + 4);
    /* 小节线 + 小节号 */
    g.strokeStyle = "#2b3038"; g.lineWidth = 1.6;
    for (var b = 0; b <= BARS_PER_ROW; b++) {
      var x = left + b * bw;
      g.beginPath(); g.moveTo(x, y0 - 3); g.lineTo(x, y0 + 5 * dy + 3); g.stroke();
    }
    g.fillStyle = "#8a93a2"; g.font = "12px sans-serif"; g.textAlign = "left";
    for (var b2 = 0; b2 < BARS_PER_ROW; b2++) {
      if (barBase + b2 < maxBar) g.fillText("小节 " + (barBase + b2 + 1), left + b2 * bw + 6, 34);
    }
    g.fillStyle = "#8a93a2"; g.textAlign = "left"; g.fillText("♩ = " + Math.round(bpm) + " · FretLab 扒谱", left, 52);
    /* 拍号数字（品位） */
    var spb = 60 / bpm;
    group.forEach(function (m) {
      var rel = (m.t - phase) / spb;
      var beat = rel - Math.floor(rel / bpb) * bpb;
      var barIdx = Math.floor(rel / bpb) - barBase;
      if (barIdx < 0 || barIdx >= BARS_PER_ROW) return;
      var x = left + barIdx * bw + (beat + 0.5) / bpb * bw;
      var y = y0 + (5 - m.s) * dy;
      g.fillStyle = "#fff"; g.fillRect(x - 11, y - 9, 22, 18);
      g.fillStyle = "#161a20"; g.font = "bold 15px sans-serif"; g.textAlign = "center";
      g.fillText(String(m.f), x, y + 5);
      /* 拍点小竖线 */
      g.strokeStyle = "rgba(0,0,0,.13)"; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y0 + 5 * dy + 6); g.lineTo(x, y0 + 5 * dy + 11); g.stroke();
    });
    /* 行底提示 */
    g.fillStyle = "#aab1bd"; g.font = "11px sans-serif"; g.textAlign = "right";
    g.fillText("P" + (Math.floor(barBase / BARS_PER_ROW) + 1) + " L1", ROW_W - right, ROW_H - 12);
    return c;
  }

  function makeProject() {
    if (!marks.length) { U.toast("先打点几个音再生成", "err"); return; }
    if (!file) { U.toast("缺少音频文件", "err"); return; }
    var spb = 60 / bpm;
    var maxBeat = Math.max.apply(null, marks.map(function (m) { return (m.t - phase) / spb; }));
    var realBars = Math.max(1, Math.ceil((maxBeat + 1) / bpb));
    var rowsCount = Math.ceil(realBars / BARS_PER_ROW);
    var lines = []; for (var j = 0; j <= BARS_PER_ROW; j++) lines.push(Math.round(j * (ROW_W - 92 - 24) / BARS_PER_ROW) + 92);
    lines[0] = 0; lines[BARS_PER_ROW] = ROW_W;

    var jobs = [], rowImgs = [];
    for (var i = 0; i < rowsCount; i++) {
      (function (k) {
        var c = drawTabRow(marks, k * BARS_PER_ROW, realBars);
        jobs.push(new Promise(function (res) {
          c.toBlob(function (bl) {
            var key = ST.blobKey("png"); ST.putBlob(key.slice(5), bl).then(function () { rowImgs[k] = key; res(); });
          }, "image/png");
        }));
      })(i);
    }
    var akey = ST.blobKey("audio");
    jobs.push(ST.putBlob(akey.slice(5), file));

    U.toast("正在生成谱面…");
    Promise.all(jobs).then(function () {
      var p = {
        id: U.uuid(), builtin: false, created: Date.now(),
        title: $("trTitle").value.trim() || "我的扒谱", artist: "FretLab 音频扒谱",
        bpm: Math.round(bpm * 10) / 10, beatsPerBar: bpb, offset: 0,
        realBars: realBars, spatialBars: rowsCount * BARS_PER_ROW,
        rowW: ROW_W, rowH: ROW_H, gap: 36, pageW: ROW_W,
        audio: akey,
        rows: rowImgs.map(function (img, k) { return { img: img, lines: lines.slice(), bars: BARS_PER_ROW, page: k + 1, sys: 1, y0: 0 }; }),
        pages: [], segments: [{ bar: 0, bpm: Math.round(bpm * 10) / 10 }],
        note: "由音频扒谱打点自动生成 · " + marks.length + " 个音 · " + file.name
      };
      ST.save(p);
      U.toast("已保存到曲库，正在打开跟练");
      FL.app.go("playalong", { id: p.id });
    }).catch(function (e) { U.toast("生成失败：" + e.message, "err"); });
  }

  /* ---------- 生命周期 ---------- */
  function activate() { if (engine) { engine.activate(); setTimeout(drawWave, 60); } }
  function deactivate() { if (engine) engine.deactivate(); }
  function onKey(e) {
    if (!ch) return;
    if (e.code === "Space") { e.preventDefault(); engine.toggle(); }
    else if (e.key === "ArrowLeft") engine.seek(engine.time() - (e.shiftKey ? 1 : 5));
    else if (e.key === "ArrowRight") engine.seek(engine.time() + (e.shiftKey ? 1 : 5));
  }

  var root = {
    html: html, activate: activate, deactivate: deactivate, onKey: onKey,
    mount: function () {
      $("view-transcribe").innerHTML = html();
      engine = new FL.audio.Engine(); engine.cb = tick;
      fb = FL.fretboard.render($("trFb"), {
        root: 9, scale: "minor_pent", maxFret: 15, showNotes: true,
        onCell: function (s, f, midi) { addMark({ t: engine.time(), midi: midi }, s, f); }
      });
      var drop = $("trDrop"), fin = $("trFile");
      drop.onclick = function () { fin.click(); };
      fin.onchange = function () { loadFile(this.files[0]); };
      ["dragenter", "dragover"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); }); });
      ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); }); });
      drop.addEventListener("drop", function (e) { if (e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]); });
      $("trAuto").onclick = detect;
      $("trGridBtn").onclick = function () { bpm = +$("trBpm").value || 120; phase = +$("trPhase").value || 0; bpb = +$("trBpb").value || 4; drawWave(); U.toast("已按 " + bpm + " BPM 重画网格"); };
      $("trBpm").onchange = $("trPhase").onchange = $("trBpb").onchange = function () { $("trGridBtn").click(); };
      $("trPlay").onclick = function () { engine.toggle(); };
      $("trStop").onclick = function () { engine.pause(); engine.seek(0); };
      $("trRate").oninput = function () { var v = engine.rate(+this.value); $("trRateL").textContent = v.toFixed(2) + "×"; U.$$("[data-trate]").forEach(function (b) { b.classList.toggle("on", Math.abs(+b.dataset.trate - v) < 0.001); }); };
      U.$$("[data-trate]").forEach(function (b) { b.onclick = function () { var v = engine.rate(+b.dataset.trate); $("trRate").value = v; $("trRateL").textContent = v.toFixed(2) + "×"; U.$$("[data-trate]").forEach(function (q) { q.classList.toggle("on", q === b); }); }; });
      function abUpdate() { engine.loop(abA, abB); $("trClearAB").disabled = abA === null && abB === null; }
      $("trSetA").onclick = function () { abA = engine.time(); if (abB !== null && abB <= abA) abB = null; abUpdate(); drawWave(); };
      $("trSetB").onclick = function () { abB = engine.time(); if (abA === null || abB <= abA) abA = Math.max(0, abB - 1); abUpdate(); drawWave(); };
      $("trClearAB").onclick = function () { abA = abB = null; abUpdate(); drawWave(); };
      $("trLoopPhrase").onclick = function () {
        var spb = 60 / bpm, barLen = spb * bpb * 2;
        var barIdx = Math.max(0, Math.floor((engine.time() - phase) / (spb * bpb)));
        abA = phase + Math.floor(barIdx / 2) * 2 * spb * bpb; abB = Math.min(ch ? ch.length / sr : abA + barLen, abA + barLen);
        abUpdate(); engine.seek(abA); if (engine.el.paused) engine.play(); drawWave();
      };
      $("trWave").onclick = function (e) {
        if (!ch) return;
        var r = this.getBoundingClientRect(), t = (e.clientX - r.left) / r.width * (ch.length / sr);
        if (e.shiftKey) { if (abA === null || (abB !== null)) { abA = t; abB = null; } else { abB = t; if (abB <= abA) { var q = abA; abA = abB; abB = q; } } abUpdate(); }
        else engine.seek(t);
        drawWave();
      };
      $("trSeek").addEventListener("pointerdown", function () { dragging = true; });
      $("trSeek").addEventListener("pointerup", function () { dragging = false; engine.seek(+this.value); });
      window.addEventListener("pointerup", function () { if (dragging) { dragging = false; engine.seek(+$("trSeek").value); } });
      $("trAnalyze").onclick = analyze;
      $("trAdopt").onclick = adoptAll;
      $("trClearMarks").onclick = function () { marks = []; renderMarks(); };
      $("trMake").onclick = makeProject;
      window.addEventListener("resize", function () { setTimeout(drawWave, 80); });
      renderMarks(); drawWave(); mounted = true;
    }
  };
  FL.views = FL.views || {}; FL.views.transcribe = root;
})();
