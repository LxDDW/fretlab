/* FretLab · util.js — 通用小工具，零依赖 */
(function () {
  "use strict";
  var FL = (window.FretLab = window.FretLab || {});

  var $ = function (id) { return document.getElementById(id); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function fmt(s) {
    if (!isFinite(s) || s < 0) s = 0;
    var m = Math.floor(s / 60), x = s - m * 60;
    return m + ":" + (x < 10 ? "0" : "") + x.toFixed(1);
  }
  function fmtShort(s) {
    if (!isFinite(s) || s < 0) s = 0;
    var m = Math.floor(s / 60), x = Math.floor(s - m * 60);
    return m + ":" + (x < 10 ? "0" : "") + x;
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function uuid() {
    return "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function pad2(n) { return String(n).padStart(2, "0"); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* 轻量 toast */
  var toastTimer = null;
  function toast(msg, kind) {
    var el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = "toast"; }, 2600);
  }

  function download(name, data, mime) {
    var blob = data instanceof Blob ? data : new Blob([data], { type: mime || "application/octet-stream" });
    var url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
  }

  function readFile(file, as) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(fr.result); };
      fr.onerror = function () { rej(fr.error); };
      if (as === "text") fr.readAsText(file);
      else if (as === "buf") fr.readAsArrayBuffer(file);
      else fr.readAsDataURL(file);
    });
  }

  /* 极简 ZIP（store 模式，无压缩），用于导出/导入完整项目包 */
  function crc32(buf) {
    var c, table = crc32.t;
    if (!table) {
      table = crc32.t = new Uint32Array(256);
      for (var n = 0; n < 256; n++) {
        c = n;
        for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        table[n] = c >>> 0;
      }
    }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function zip(files) {
    /* files: [{name, data: Uint8Array}] */
    var parts = [], central = [], offset = 0;
    files.forEach(function (f) {
      var name = new TextEncoder().encode(f.name), data = f.data, crc = crc32(data);
      var lh = new Uint8Array(30 + name.length), lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true); lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true);
      lv.setUint16(26, name.length, true);
      lh.set(name, 30);
      parts.push(lh, data);
      var ch = new Uint8Array(46 + name.length), cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true); cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true); cv.setUint32(42, offset, true);
      ch.set(name, 46);
      central.push(ch);
      offset += lh.length + data.length;
    });
    var cdSize = central.reduce(function (a, b) { return a + b.length; }, 0);
    var end = new Uint8Array(22), ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true); ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [end]), { type: "application/zip" });
  }
  function unzip(buf) {
    /* 只解析 store 模式（本程序导出的包），返回 {name: Uint8Array} */
    var u = new Uint8Array(buf), v = new DataView(buf), out = {}, i = 0;
    while (i + 4 <= u.length && v.getUint32(i, true) === 0x04034b50) {
      var method = v.getUint16(i + 8, true), csize = v.getUint32(i + 18, true);
      var nlen = v.getUint16(i + 26, true), elen = v.getUint16(i + 28, true);
      var name = new TextDecoder().decode(u.subarray(i + 30, i + 30 + nlen));
      var start = i + 30 + nlen + elen;
      if (method === 0) out[name] = u.subarray(start, start + csize);
      i = start + csize;
    }
    return out;
  }

  FL.util = {
    $: $, $$: $$, fmt: fmt, fmtShort: fmtShort, clamp: clamp, uuid: uuid,
    pad2: pad2, esc: esc, toast: toast, download: download, readFile: readFile,
    zip: zip, unzip: unzip
  };
})();
