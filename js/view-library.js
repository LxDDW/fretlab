/* FretLab · view-library.js — 曲库：项目导入、新建、编辑、导出、删除 */
(function () {
  "use strict";
  var FL = (window.FretLab = window.FretLab || {}), U = FL.util, ST = FL.store;
  var root, engine = null;

  function projects() {
    var builtin = FL.DEMO_PROJECT ? [Object.assign({}, FL.DEMO_PROJECT, { builtin: true, id: "demo" })] : [];
    return builtin.concat(ST.list());
  }

  function html() {
    return '' +
      '<div class="lib-wrap">' +
      '  <div class="lib-hero">' +
      '    <div class="hero-deco" aria-hidden="true"></div>' +
      '    <div class="hero-copy">' +
      '      <div class="hero-kicker">OPEN SOURCE · 100% LOCAL</div>' +
      '      <h1>把谱和伴奏放在一起，<em>然后跟着弹</em></h1>' +
      '      <p>FretLab 是一个完全在浏览器里运行的开源电吉他工作台：曲谱跟练 · 音频扒谱 · 技巧训练。所有文件只存在你自己的电脑上，不联网、不上传。</p>' +
      '      <div class="hero-badges">' +
      '        <span>🔒 <b>本地离线</b>　数据不出浏览器</span>' +
      '        <span>⚡ <b>零依赖</b>　无构建无后端</span>' +
      '        <span>📜 <b>MIT 开源</b>　GitHub Pages 免费托管</span>' +
      '      </div>' +
      '    </div>' +
      '    <div class="lib-actions">' +
      '      <button class="btn primary" id="libNew">＋ 新建项目</button>' +
      '      <button class="btn" id="libImport">📦 导入项目包</button>' +
      '      <input type="file" id="libZipIn" accept=".zip,.fretlab.zip" hidden>' +
      '    </div>' +
      '  </div>' +
      '  <div class="lib-quick">' +
      '    <button data-go="playalong" style="--q:linear-gradient(90deg,#ffbb6b,#ff9a3c);--qb:rgba(255,154,60,.15);--qc:rgba(255,154,60,.4)">' +
      '      <span class="q-ico">🎯</span><span class="q-body"><b>曲谱跟练</b><span>横向流动谱面 + 固定橙光标，精确指出该弹哪个音</span></span><span class="q-arrow">→</span></button>' +
      '    <button data-go="transcribe" style="--q:linear-gradient(90deg,#7ff0e0,#43d6c4);--qb:rgba(67,214,196,.13);--qc:rgba(67,214,196,.36)">' +
      '      <span class="q-ico">🎧</span><span class="q-body"><b>音频扒谱</b><span>导入音频 → 测速 → 变速慢放 → 辨认音高 → 打点记谱</span></span><span class="q-arrow">→</span></button>' +
      '    <button data-go="learn" style="--q:linear-gradient(90deg,#c0b6ff,#9b8cff);--qb:rgba(155,140,255,.14);--qc:rgba(155,140,255,.38)">' +
      '      <span class="q-ico">🎓</span><span class="q-body"><b>技巧训练</b><span>交互指板、音阶把位、技巧要点、节拍器与听力练习</span></span><span class="q-arrow">→</span></button>' +
      '  </div>' +
      '  <div class="sec-head"><h2>我的曲库</h2><span class="sub" id="libCount"></span></div>' +
      '  <div class="lib-grid" id="libGrid"></div>' +
      '  <div class="lib-note"><div class="note-ico">💡</div><div>' +
      '    <b>使用提示 · 关于谱面图片</b>' +
      '    <p>跟练视图使用「逐行 PNG」拼成连续谱带。Guitar Pro / MuseScore 导出的 PDF 可先用仓库里的 ' +
      '    <code>tools/pdf_to_rows.py</code> 转成逐行 PNG（见 docs/USER_GUIDE.md）；也可以直接用任意六线谱截图。' +
      '    每行的小节线位置可在新建/编辑项目里精确填写，橙框才能和实际小节对齐。' +
      '    <br>刚开始不确定怎么填？先点上面那首<b>内置示例曲</b>的「▶ 跟练」体验一遍，再照着它的参数建自己的项目。</p>' +
      '  </div></div>' +
      '</div>' +
      '<div class="modal" id="libModal"><div class="modal-box wide">' +
      '  <button class="modal-x" id="libModalX">✕</button><h2 id="libModalTitle">新建项目</h2>' +
      '  <div class="form" id="libForm"></div>' +
      '  <div class="form-foot"><button class="btn primary" id="libSave">保存项目</button><button class="btn" id="libCancel">取消</button></div>' +
      '</div></div>';
  }

  function cardHTML(p) {
    var bars = p.realBars || 0, rows = (p.rows || []).length;
    return '<div class="proj-card' + (p.builtin ? " builtin" : "") + '" data-id="' + p.id + '">' +
      '<div class="proj-top"><span class="badge">' + (p.builtin ? "内置示例" : "本地项目") + '</span>' +
      '<span class="pill">♩=' + (p.bpm || 120) + '</span></div>' +
      '<h3>' + U.esc(p.title) + '</h3>' +
      '<div class="proj-meta">' + U.esc(p.artist || "—") + ' · ' + rows + ' 行 / ' + bars + ' 小节 · ' + (p.beatsPerBar || 4) + '/4</div>' +
      '<div class="proj-desc">' + U.esc(p.note || (p.builtin ? "原创练习曲，用来体验跟练与校准流程" : "自定义练习项目")) + '</div>' +
      '<div class="proj-btns">' +
      '<button class="btn primary sm" data-act="play">▶ 跟练</button>' +
      '<button class="btn sm" data-act="edit">⚙ 参数</button>' +
      (p.builtin ? '' : '<button class="btn sm" data-act="export">⬇ 导出</button><button class="btn sm danger" data-act="del">🗑</button>') +
      '</div></div>';
  }

  function render() {
    var arr = projects();
    U.$("libGrid").innerHTML = arr.map(cardHTML).join("");
    U.$("libCount").textContent = arr.length + " 个项目 · 内置示例不计入浏览器存储";
    U.$$(".proj-btns .btn", U.$("libGrid")).forEach(function (b) {
      b.onclick = function () {
        var id = b.closest(".proj-card").dataset.id, act = b.dataset.act;
        if (act === "play") FL.app.go("playalong", { id: id });
        else if (act === "edit") openForm(ST.get(id));
        else if (act === "export") exportProject(ST.get(id));
        else if (act === "del") {
          if (confirm("确定删除这个项目？音频与谱图会一起从浏览器里移除（不可恢复）。")) {
            ST.remove(id).then(function () { render(); U.toast("已删除"); });
          }
        }
      };
    });
  }

  function exportProject(p) {
    if (!p) return;
    U.toast("正在打包…");
    ST.exportZip(p).then(function (blob) {
      U.download((p.title || "project").replace(/[\\/:*?"<>|]/g, "_") + ".fretlab.zip", blob);
      U.toast("已导出项目包，可直接分享给他人导入");
    }).catch(function (e) { U.toast("导出失败：" + e.message, "err"); });
  }

  /* ---------- 新建 / 编辑表单 ---------- */
  function formHTML(p) {
    p = p || {};
    var v = function (k, d) { return p[k] == null ? d : p[k]; };
    var lines = (p.rows || []).map(function (r) { return (r.lines || []).join(","); }).join("\n");
    return '' +
      '<div class="form-grid">' +
      '<label>曲名 <input type="text" id="fTitle" value="' + U.esc(v("title", "")) + '" placeholder="例：A 小调五声练习"></label>' +
      '<label>演奏者 / 备注 <input type="text" id="fArtist" value="' + U.esc(v("artist", "")) + '" placeholder="可选"></label>' +
      '<label>速度 BPM <input type="number" id="fBpm" value="' + v("bpm", 120) + '" min="30" max="260"></label>' +
      '<label>每小节拍数 <input type="number" id="fBpb" value="' + v("beatsPerBar", 4) + '" min="2" max="12"></label>' +
      '<label>总小节数 <input type="number" id="fBars" value="' + v("realBars", 8) + '" min="1" max="400"></label>' +
      '<label>起始偏移（前奏，秒） <input type="number" id="fOff" step="0.1" value="' + v("offset", 0) + '"></label>' +
      '<label>每行小节数 <input type="number" id="fRb" value="' + ((p.rows && p.rows[0] && p.rows[0].lines) ? p.rows[0].lines.length - 1 : 2) + '" min="1" max="8"></label>' +
      '<label>行图原始宽度 px <input type="number" id="fRowW" value="' + v("rowW", 1200) + '" min="200" max="4000"></label>' +
      '<label>行图原始高度 px <input type="number" id="fRowH" value="' + v("rowH", 200) + '" min="60" max="1200"></label>' +
      '<label>行间距 px <input type="number" id="fGap" value="' + v("gap", 36) + '" min="0" max="300"></label>' +
      '</div>' +
      '<label class="full">每行小节线位置（每行一行，逗号分隔的 px，首尾必须是 0 与行宽；留空则自动均分）' +
      '<textarea id="fLines" rows="4" placeholder="0,600,1200&#10;0,600,1200">' + U.esc(lines) + '</textarea></label>' +
      '<div class="form-grid files">' +
      '<label>伴奏音频 <input type="file" id="fAudio" accept="audio/*"></label>' +
      '<label>逐行谱图（可多选，按顺序） <input type="file" id="fRows" accept="image/*" multiple></label>' +
      '<label>整页谱图（可选，可多选） <input type="file" id="fPages" accept="image/*" multiple></label>' +
      '<label>说明 <input type="text" id="fNote" value="' + U.esc(v("note", "")) + '" placeholder="给自己看的备注"></label>' +
      '</div>' +
      '<p class="sub" id="fHint"></p>';
  }

  function openForm(p) {
    var modal = U.$("libModal");
    U.$("libModalTitle").textContent = p ? "编辑项目参数" : "新建项目";
    U.$("libForm").innerHTML = formHTML(p);
    modal.dataset.edit = p ? p.id : "";
    modal.classList.add("show");
    var existing = p ? (p.rows || []).length : 0;
    U.$("fHint").textContent = p
      ? ("已有 " + existing + " 张行图、" + (p.pages || []).length + " 张整页图；不重新选择文件时保持原样。")
      : "选择音频与逐行谱图后保存；行图按文件名顺序排列，建议命名为 row-01.png、row-02.png …";
    U.$("fRows").onchange = function () {
      U.$("fHint").textContent = "已选择 " + this.files.length + " 张行图（按文件名顺序）。";
    };
  }
  function closeForm() { U.$("libModal").classList.remove("show"); }

  function saveForm() {
    var id = U.$("libModal").dataset.edit, p = id ? ST.get(id) : null;
    var isNew = !p;
    if (isNew) p = { id: U.uuid(), builtin: false, created: Date.now() };
    p.title = U.$("fTitle").value.trim() || "未命名项目";
    p.artist = U.$("fArtist").value.trim();
    p.bpm = +U.$("fBpm").value || 120;
    p.beatsPerBar = U.clamp(+U.$("fBpb").value || 4, 2, 12);
    p.realBars = Math.max(1, +U.$("fBars").value || 8);
    p.offset = +U.$("fOff").value || 0;
    p.rowW = +U.$("fRowW").value || 1200;
    p.rowH = +U.$("fRowH").value || 200;
    p.gap = +U.$("fGap").value || 36;
    p.note = U.$("fNote").value.trim();
    var rb = U.clamp(+U.$("fRb").value || 2, 1, 8);
    var lineTxt = U.$("fLines").value.trim();
    var lineRows = lineTxt ? lineTxt.split(/\n+/).map(function (s) { return s.split(/[,，\s]+/).map(Number).filter(function (x) { return isFinite(x); }); }) : [];

    var audioF = U.$("fAudio").files[0], rowFs = Array.from(U.$("fRows").files).sort(function (a, b) { return a.name.localeCompare(b.name, "en", { numeric: true }); }),
      pageFs = Array.from(U.$("fPages").files).sort(function (a, b) { return a.name.localeCompare(b.name, "en", { numeric: true }); });
    var jobs = [], rowKeys = [], pageKeys = [];
    if (audioF) {
      var ak = ST.blobKey("audio"); p.audio = ak;
      jobs.push(ST.putBlob(ak.slice(5), audioF));
    }
    rowFs.forEach(function (f) { var k = ST.blobKey("png"); rowKeys.push(k); jobs.push(ST.putBlob(k.slice(5), f)); });
    pageFs.forEach(function (f) { var k = ST.blobKey("png"); pageKeys.push(k); jobs.push(ST.putBlob(k.slice(5), f)); });

    return Promise.all(jobs).then(function () {
      var rowImgs = rowFs.length ? rowKeys : (p.rows || []).map(function (r) { return r.img; });
      var pageImgs = pageFs.length ? pageKeys : (p.pages || []).map(function (r) { return r.img; });
      p.rows = rowImgs.map(function (img, i) {
        var L = lineRows[i] && lineRows[i].length >= 2 ? lineRows[i] : null;
        if (!L) { L = []; for (var j = 0; j <= rb; j++) L.push(Math.round(j * p.rowW / rb)); }
        L[0] = 0; L[L.length - 1] = p.rowW;
        return { img: img, lines: L, bars: L.length - 1, page: Math.floor(i / 4) + 1, sys: (i % 4) + 1, y0: 0 };
      });
      p.pages = pageImgs.map(function (img, i) { return { img: img, page: i + 1 }; });
      p.spatialBars = p.rows.reduce(function (a, r) { return a + r.bars; }, 0);
      p.segments = p.segments || [{ bar: 0, bpm: p.bpm }];
      if (!p.audio && !audioF) { U.toast("请先选择伴奏音频", "err"); return; }
      ST.save(p); closeForm(); render();
      U.toast(isNew ? "项目已创建，点「▶ 跟练」开始" : "参数已更新");
    }).catch(function (e) { U.toast("保存失败：" + e.message, "err"); });
  }

  function activate() { render(); }
  function deactivate() { closeForm(); }

  root = {
    html: html,
    activate: activate,
    deactivate: deactivate,
    mount: function () {
      U.$("view-library").innerHTML = html();
      U.$("libNew").onclick = function () { openForm(null); };
      U.$("libImport").onclick = function () { U.$("libZipIn").click(); };
      U.$("libZipIn").onchange = function () {
        var f = this.files[0]; if (!f) return;
        U.toast("正在导入…");
        ST.importZip(f).then(function (p) { render(); U.toast("已导入「" + p.title + "」"); })
          .catch(function (e) { U.toast("导入失败：" + e.message, "err"); });
        this.value = "";
      };
      U.$("libSave").onclick = saveForm;
      U.$("libCancel").onclick = closeForm;
      U.$("libModalX").onclick = closeForm;
      U.$("libModal").onclick = function (e) { if (e.target === this) closeForm(); };
      U.$$(".lib-quick [data-go]").forEach(function (b) { b.onclick = function () { FL.app.go(b.dataset.go); }; });
      render();
    }
  };
  FL.views = FL.views || {}; FL.views.library = root;
})();
