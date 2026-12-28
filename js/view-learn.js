/* FretLab · view-learn.js — 技巧训练：交互指板 / 音阶把位 / 技巧库 / 节拍器 / 听力练习 */
(function () {
  "use strict";
  var FL = (window.FretLab = window.FretLab || {}), U = FL.util, T = FL.theory, DATA = FL.data;
  var fb = null, curTech = 0, metTimer = null, metBpm = 60, metBeat = 0, metAcc = false, metOn = false;
  var earAnswer = 0, earScore = { right: 0, wrong: 0, streak: 0 }, earLevel = 1;

  function $(id) { return document.getElementById(id); }

  function html() {
    var roots = T.SHARP.map(function (n, i) { return '<option value="' + i + '"' + (i === 9 ? " selected" : "") + '>' + n + "</option>"; }).join("");
    var scales = Object.keys(T.SCALES).map(function (k) { return '<option value="' + k + '"' + (k === "minor_pent" ? " selected" : "") + ">" + T.SCALES[k].name + " / " + T.SCALES[k].en + "</option>"; }).join("");
    var boxes = T.BOXES.map(function (b, i) { return '<option value="' + i + '">' + b.name + " · " + b.range + "</option>"; }).join("");
    return '' +
      '<div class="ln-wrap">' +
      '  <aside class="ln-left">' +
      '    <div class="panel"><h3>学习路径</h3><div id="lnPaths"></div></div>' +
      '    <div class="panel"><h3>技巧库</h3>' +
      '      <div class="btnrow" id="lnFilter"><button class="btn on" data-lv="全部">全部</button><button class="btn" data-lv="基础">基础</button><button class="btn" data-lv="进阶">进阶</button></div>' +
      '      <div class="ln-list" id="lnList"></div>' +
      '    </div>' +
      '  </aside>' +
      '  <div class="ln-mid">' +
      '    <div class="panel"><h3>交互指板 <span class="sub">点击格子可试听</span></h3>' +
      '      <div class="ln-controls">' +
      '        <label>根音 <select id="lnRoot">' + roots + '</select></label>' +
      '        <label>音阶 <select id="lnScale">' + scales + '</select></label>' +
      '        <label>把位盒 <select id="lnBox"><option value="-1">全部显示</option>' + boxes + '</select></label>' +
      '        <label>品数 <select id="lnMax"><option>12</option><option selected>15</option><option>22</option></select></label>' +
      '      </div>' +
      '      <div class="fb-info" id="lnFbInfo"></div><div id="lnFb"></div>' +
      '      <p class="sub">橙色 = 根音 R；蓝色 = 音阶内音；描边圈 = 当前把位盒。把位盒按根音自动平移，串起来就是全指板音阶地图。</p>' +
      '    </div>' +
      '    <div class="panel" id="lnTechPanel"></div>' +
      '  </div>' +
      '  <aside class="ln-right">' +
      '    <div class="panel"><h3>节拍器 / 渐进加速</h3>' +
      '      <div class="ln-met-num"><b id="lnMetBpm">60</b><span>BPM</span></div>' +
      '      <input type="range" id="lnMetRange" min="40" max="220" step="1" value="60">' +
      '      <div class="btnrow"><button id="lnMetToggle" class="btn primary">▶ 开始</button><button class="btn" id="lnMetTap">Tap</button></div>' +
      '      <label class="chk"><input type="checkbox" id="lnMetAcc"> 每 4 小节自动 +5 BPM（渐进练习）</label>' +
      '      <div class="metdots" id="lnMetDots"><i></i><i></i><i></i><i></i></div>' +
      '      <p class="sub">练交替拨弦、推弦音准时都从 60 BPM 起步，能连续干净弹 3 遍再加 5。</p>' +
      '    </div>' +
      '    <div class="panel"><h3>听力小测 · 辨音名</h3>' +
      '      <div class="field"><span>难度</span><span><select id="lnEarLevel">' +
      DATA.EAR_LEVELS.map(function (l, i) { return '<option value="' + i + '"' + (i === 1 ? " selected" : "") + '>' + l.name + " · " + l.desc + "</option>"; }).join("") +
      '</select></span></div>' +
      '      <button class="btn primary full" id="lnEarPlay">🔊 播放一个音</button>' +
      '      <div class="ln-ear-btns" id="lnEarBtns">' + T.SHARP.map(function (n) { return '<button data-n="' + n + '">' + n + "</button>"; }).join("") + '</div>' +
      '      <p class="sub" id="lnEarMsg">点播放，然后选出你听到的音名。</p>' +
      '      <div class="ln-ear-score" id="lnEarScore">✅ 0　❌ 0　🔥 连击 0</div>' +
      '    </div>' +
      '    <div class="panel"><h3>常用指型</h3><div id="lnShapes"></div></div>' +
      '  </aside>' +
      '</div>';
  }

  function renderFb() {
    if (!fb) return;
    fb.set({
      root: +$("lnRoot").value, scale: $("lnScale").value,
      box: +$("lnBox").value, maxFret: +$("lnMax").value, showNotes: true
    });
  }

  function renderPaths() {
    $("lnPaths").innerHTML = DATA.PATHS.map(function (p) {
      return '<div class="ln-path"><b>' + p.name + '</b><span>' + p.weeks + '</span>' +
        '<p>' + p.goal + '</p><small>' + p.ids.map(function (id) {
          var t = DATA.TECHNIQUES.find(function (x) { return x.id === id; }); return t ? t.name : id;
        }).join(" · ") + "</small></div>";
    }).join("");
  }

  function renderList(lv) {
    var arr = DATA.TECHNIQUES.filter(function (t) { return lv === "全部" || t.level === lv; });
    $("lnList").innerHTML = arr.map(function (t) {
      var i = DATA.TECHNIQUES.indexOf(t);
      return '<button class="ln-item' + (i === curTech ? " on" : "") + '" data-i="' + i + '"><b>' + t.name + '</b>' +
        '<span>' + t.en + '</span><em>' + t.level + '</em></button>';
    }).join("");
    U.$$(".ln-item", $("lnList")).forEach(function (b) {
      b.onclick = function () { curTech = +b.dataset.i; renderList(document.querySelector("#lnFilter .on").dataset.lv); renderTech(); };
    });
  }
  function renderTech() {
    var t = DATA.TECHNIQUES[curTech];
    $("lnTechPanel").innerHTML = '<h3>' + t.name + ' <span class="pill">' + t.level + '</span> <span class="sub">' + t.en + ' · 记谱 ' + t.symbol + '</span></h3>' +
      '<p class="ln-desc">' + t.desc + '</p>' +
      '<div class="ln-tech-grid"><div><h4>练习要点</h4><ol>' + t.tips.map(function (x) { return "<li>" + x + "</li>"; }).join("") + '</ol>' +
      '<div class="ln-drill"><b>今日练习</b>　' + t.drill + '</div></div>' +
      '<div><h4>记谱示范</h4><pre class="ln-tab">' + U.esc(t.tab) + '</pre>' +
      '<p class="sub">六线谱从上到下是 1 弦(最细) → 6 弦(最粗)，数字是品位。</p></div></div>';
  }

  function renderShapes() {
    $("lnShapes").innerHTML = Object.keys(T.SHAPES).map(function (k) {
      var s = T.SHAPES[k];
      return '<div class="ln-shape"><b>' + s.name + '</b><code>' + s.frets.map(function (f) { return f === null ? "x" : f; }).join(" ") + '</code>' +
        '<p>' + s.hint + '</p></div>';
    }).join("");
  }

  /* ---------- 节拍器 ---------- */
  function metStep() {
    if (!metOn) return;
    var b = metBeat % 4;
    U.$$("#lnMetDots i").forEach(function (d, j) { d.classList.toggle("hit", j === b); });
    FL.audio.click(b === 0, 1);
    metBeat++;
    if (metAcc && metBeat % 16 === 0) { metBpm = Math.min(220, metBpm + 5); $("lnMetRange").value = metBpm; $("lnMetBpm").textContent = metBpm; }
    clearTimeout(metTimer);
    metTimer = setTimeout(metStep, 60000 / metBpm);
  }
  function metToggle() {
    metOn = !metOn;
    $("lnMetToggle").textContent = metOn ? "⏸ 停止" : "▶ 开始";
    $("lnMetToggle").classList.toggle("on", metOn);
    if (metOn) { FL.audio.ctx(); metBeat = 0; metStep(); }
    else { clearTimeout(metTimer); U.$$("#lnMetDots i").forEach(function (d) { d.classList.remove("hit"); }); }
  }

  /* ---------- 听力练习 ---------- */
  function earPlay() {
    var lv = DATA.EAR_LEVELS[earLevel], lo = lv.range[0], hi = lv.range[1];
    earAnswer = lo + Math.floor(Math.random() * (hi - lo + 1));
    FL.audio.pluck(T.freqOf(earAnswer), 1.2, 0.22);
    $("lnEarMsg").textContent = "已播放，选出音名（不需要区分八度）。";
  }
  function earGuess(n) {
    if (!earAnswer) { U.toast("先点「播放一个音」", "err"); return; }
    var right = T.midiToName(earAnswer) === n;
    if (right) { earScore.right++; earScore.streak++; }
    else { earScore.wrong++; earScore.streak = 0; }
    $("lnEarMsg").innerHTML = right
      ? '✅ 对了： <b>' + T.midiFull(earAnswer) + "</b>，再点播放继续。"
      : '❌ 是 <b>' + T.midiFull(earAnswer) + "</b>（" + T.midiToName(earAnswer) + "），再点播放继续。";
    $("lnEarScore").textContent = "✅ " + earScore.right + "　❌ " + earScore.wrong + "　🔥 连击 " + earScore.streak;
    earAnswer = 0;
  }

  function activate() { if (fb) renderFb(); }
  function deactivate() { if (metOn) metToggle(); }
  function onKey() {}

  var root = {
    html: html, activate: activate, deactivate: deactivate, onKey: onKey,
    mount: function () {
      $("view-learn").innerHTML = html();
      fb = FL.fretboard.render($("lnFb"), { root: 9, scale: "minor_pent", maxFret: 15, box: -1, showNotes: true });
      ["lnRoot", "lnScale", "lnBox", "lnMax"].forEach(function (id) { $(id).onchange = renderFb; });
      U.$$("#lnFilter button").forEach(function (b) {
        b.onclick = function () { U.$$("#lnFilter button").forEach(function (q) { q.classList.toggle("on", q === b); }); renderList(b.dataset.lv); };
      });
      renderPaths(); renderList("全部"); renderTech(); renderShapes();
      $("lnMetRange").oninput = function () { metBpm = +this.value; $("lnMetBpm").textContent = metBpm; };
      $("lnMetToggle").onclick = metToggle;
      $("lnMetAcc").onchange = function () { metAcc = this.checked; };
      var taps = [];
      $("lnMetTap").onclick = function () {
        var now = performance.now(); taps.push(now); if (taps.length > 5) taps.shift();
        if (taps.length >= 2) {
          var ds = []; for (var i = 1; i < taps.length; i++) ds.push(taps[i] - taps[i - 1]);
          var avg = ds.reduce(function (a, b) { return a + b; }, 0) / ds.length;
          metBpm = Math.round(U.clamp(60000 / avg, 40, 220));
          $("lnMetRange").value = metBpm; $("lnMetBpm").textContent = metBpm;
          U.toast("Tap 测得 " + metBpm + " BPM");
        }
      };
      $("lnEarLevel").onchange = function () { earLevel = +this.value; };
      $("lnEarPlay").onclick = earPlay;
      U.$$("#lnEarBtns button").forEach(function (b) { b.onclick = function () { earGuess(b.dataset.n); }; });
    }
  };
  FL.views = FL.views || {}; FL.views.learn = root;
})();
