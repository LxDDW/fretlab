/* FretLab · store.js — IndexedDB 存音频/谱图 Blob，localStorage 存项目元数据 */
(function () {
  "use strict";
  var FL = (window.FretLab = window.FretLab || {});
  var U = FL.util;
  var DB_NAME = "fretlab", STORE = "blobs", LS_P = "fretlab.projects", LS_S = "fretlab.settings";
  var db = null, mem = {}, urlCache = {}, degraded = false;

  function open() {
    return new Promise(function (res) {
      if (db) return res(db);
      if (!window.indexedDB) { degraded = true; return res(null); }
      try {
        var req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = function () { req.result.createObjectStore(STORE); };
        req.onsuccess = function () { db = req.result; res(db); };
        req.onerror = function () { degraded = true; res(null); };
      } catch (e) { degraded = true; res(null); }
    });
  }
  function putBlob(key, blob) {
    mem[key] = blob;
    return open().then(function (d) {
      if (!d) return;
      return new Promise(function (res) {
        var tx = d.transaction(STORE, "readwrite");
        tx.objectStore(STORE).put(blob, key);
        tx.oncomplete = res; tx.onerror = res;
      });
    });
  }
  function getBlob(key) {
    if (mem[key]) return Promise.resolve(mem[key]);
    return open().then(function (d) {
      if (!d) return null;
      return new Promise(function (res) {
        var r = d.transaction(STORE, "readonly").objectStore(STORE).get(key);
        r.onsuccess = function () { res(r.result || null); };
        r.onerror = function () { res(null); };
      });
    });
  }
  function delBlob(key) {
    delete mem[key];
    if (urlCache[key]) { URL.revokeObjectURL(urlCache[key]); delete urlCache[key]; }
    return open().then(function (d) {
      if (!d) return;
      var tx = d.transaction(STORE, "readwrite"); tx.objectStore(STORE).delete(key);
    });
  }
  /* 生成（并缓存）objectURL；key 形如 "blob:audio_xxx" */
  function assetURL(src) {
    if (!src) return Promise.resolve("");
    if (src.indexOf("blob:") !== 0) return Promise.resolve(src); // 相对路径（内置示例）
    var key = src.slice(5);
    if (urlCache[key]) return Promise.resolve(urlCache[key]);
    return getBlob(key).then(function (b) {
      if (!b) return "";
      var u = URL.createObjectURL(b); urlCache[key] = u; return u;
    });
  }

  function list() {
    try { return JSON.parse(localStorage.getItem(LS_P) || "[]"); } catch (e) { return []; }
  }
  function write(arr) { try { localStorage.setItem(LS_P, JSON.stringify(arr)); } catch (e) {} }
  function get(id) { return list().find(function (p) { return p.id === id; }) || null; }
  function save(p) {
    var arr = list(), i = arr.findIndex(function (x) { return x.id === p.id; });
    if (i >= 0) arr[i] = p; else arr.unshift(p);
    write(arr); return p;
  }
  function remove(id) {
    var p = get(id); if (!p) return Promise.resolve();
    var keys = [];
    if (p.audio && p.audio.indexOf("blob:") === 0) keys.push(p.audio.slice(5));
    (p.rows || []).forEach(function (r) { if (r.img && r.img.indexOf("blob:") === 0) keys.push(r.img.slice(5)); });
    (p.pages || []).forEach(function (r) { if (r.img && r.img.indexOf("blob:") === 0) keys.push(r.img.slice(5)); });
    write(list().filter(function (x) { return x.id !== id; }));
    return Promise.all(keys.map(delBlob));
  }
  function settings() {
    try { return JSON.parse(localStorage.getItem(LS_S) || "{}"); } catch (e) { return {}; }
  }
  function saveSettings(o) { try { localStorage.setItem(LS_S, JSON.stringify(o)); } catch (e) {} }

  /* 把项目用到的 blob 资源收集成 {name, data} 供打包 */
  function collect(p) {
    var keys = [];
    if (p.audio && p.audio.indexOf("blob:") === 0) keys.push(p.audio.slice(5));
    (p.rows || []).forEach(function (r) { if (r.img && r.img.indexOf("blob:") === 0) keys.push(r.img.slice(5)); });
    (p.pages || []).forEach(function (r) { if (r.img && r.img.indexOf("blob:") === 0) keys.push(r.img.slice(5)); });
    return Promise.all(keys.map(function (k) {
      return getBlob(k).then(function (b) {
        if (!b) return null;
        return b.arrayBuffer().then(function (ab) { return { name: "assets/" + k, data: new Uint8Array(ab), key: k }; });
      });
    })).then(function (a) { return a.filter(Boolean); });
  }

  /* 导出 .fretlab.zip（本质是 zip，内含 project.json + assets/） */
  function exportZip(p) {
    return collect(p).then(function (assets) {
      var q = JSON.parse(JSON.stringify(p));
      function rewrite(s) { return s && s.indexOf("blob:") === 0 ? "assets/" + s.slice(5) : s; }
      q.audio = rewrite(q.audio);
      (q.rows || []).forEach(function (r) { r.img = rewrite(r.img); });
      (q.pages || []).forEach(function (r) { r.img = rewrite(r.img); });
      var files = [{ name: "project.json", data: new TextEncoder().encode(JSON.stringify(q, null, 2)) }];
      assets.forEach(function (a) { files.push({ name: a.name, data: a.data }); });
      return U.zip(files);
    });
  }

  /* 导入 .fretlab.zip / .zip，返回新项目 */
  function importZip(file) {
    return U.readFile(file, "buf").then(function (ab) {
      var entries = U.unzip(ab), pj = entries["project.json"];
      if (!pj) throw new Error("包里没有 project.json，不是 FretLab 项目包");
      var p = JSON.parse(new TextDecoder().decode(pj));
      p.id = U.uuid(); p.builtin = false;
      var tasks = [];
      Object.keys(entries).forEach(function (name) {
        if (name.indexOf("assets/") !== 0) return;
        var key = name.slice(7), mime = /\.png$/.test(key) ? "image/png" : (/\.jpe?g$/.test(key) ? "image/jpeg" : "audio/mpeg");
        tasks.push(putBlob(key, new Blob([entries[name]], { type: mime })));
      });
      function back(s) { return s && s.indexOf("assets/") === 0 ? "blob:" + s.slice(7) : s; }
      p.audio = back(p.audio);
      (p.rows || []).forEach(function (r) { r.img = back(r.img); });
      (p.pages || []).forEach(function (r) { r.img = back(r.img); });
      return Promise.all(tasks).then(function () { save(p); return p; });
    });
  }

  FL.store = {
    putBlob: putBlob, getBlob: getBlob, delBlob: delBlob, assetURL: assetURL,
    list: list, get: get, save: save, remove: remove,
    settings: settings, saveSettings: saveSettings,
    exportZip: exportZip, importZip: importZip,
    isDegraded: function () { return degraded; },
    blobKey: function (ext) { return "blob:f_" + U.uuid() + "." + ext; }
  };
})();
