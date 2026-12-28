/* FretLab · app.js — 视图路由与全局初始化 */
(function () {
  "use strict";
  var FL = (window.FretLab = window.FretLab || {}), U = FL.util;
  var VIEWS = ["library", "playalong", "transcribe", "learn"], current = null;

  function help() { U.$("help").classList.add("show"); }

  function parseHash() {
    var h = location.hash.replace(/^#\/?/, "");
    var q = h.indexOf("?"), view = (q >= 0 ? h.slice(0, q) : h).split("&")[0] || "library";
    var params = {};
    if (q >= 0) h.slice(q + 1).split("&").forEach(function (kv) {
      var a = kv.split("="); params[decodeURIComponent(a[0])] = decodeURIComponent(a[1] || "");
    });
    var m = h.match(/[?&]t=([\d.]+)/); if (m) params.t = +m[1];
    return { view: VIEWS.indexOf(view) >= 0 ? view : "library", params: params };
  }

  function go(view, params, noHash) {
    if (VIEWS.indexOf(view) < 0) view = "library";
    params = params || {};
    if (current && FL.views[current] && FL.views[current].deactivate) FL.views[current].deactivate();
    current = view;
    U.$$(".view").forEach(function (s) { s.classList.toggle("active", s.id === "view-" + view); });
    U.$$("#nav button").forEach(function (b) { b.classList.toggle("on", b.dataset.go === view); });
    if (!noHash) {
      var q = Object.keys(params).filter(function (k) { return k !== "t"; }).map(function (k) { return k + "=" + encodeURIComponent(params[k]); });
      history.replaceState(null, "", "#/" + view + (q.length ? "?" + q.join("&") : "") + (params.t != null ? (q.length ? "&" : "?") + "t=" + params.t : ""));
    }
    if (FL.views[view] && FL.views[view].activate) FL.views[view].activate(params);
    window.scrollTo(0, 0);
  }

  function init() {
    Object.keys(FL.views).forEach(function (k) { if (FL.views[k].mount) FL.views[k].mount(); });
    U.$$("#nav button").forEach(function (b) { b.onclick = function () { go(b.dataset.go); }; });
    U.$$("[data-go]").forEach(function (b) { if (!b.closest("#nav")) b.onclick = function () { go(b.dataset.go); }; });
    U.$("helpBtn").onclick = help;
    U.$("helpClose").onclick = function () { U.$("help").classList.remove("show"); };
    U.$("help").onclick = function (e) { if (e.target === this) this.classList.remove("show"); };
    document.addEventListener("keydown", function (e) {
      if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.key === "Escape") { U.$("help").classList.remove("show"); return; }
      if (e.key === "?" || (e.key === "/" && e.shiftKey)) { help(); return; }
      var n = parseInt(e.key, 10);
      if (n >= 1 && n <= 4 && !e.ctrlKey && !e.altKey) { go(VIEWS[n - 1]); return; }
      if (FL.views[current] && FL.views[current].onKey) FL.views[current].onKey(e);
    });
    var proto = location.protocol === "file:" ? "本地文件 · 离线" : "本地服务 / Pages · 离线";
    U.$("modePill").textContent = proto;
    if (FL.store.isDegraded()) U.toast("当前环境 IndexedDB 受限，文件仅保存在内存中", "err");
    var p = parseHash();
    go(p.view, p.params, true);
    window.addEventListener("hashchange", function () { var q = parseHash(); if (q.view !== current) go(q.view, q.params, true); });
  }

  FL.app = { go: go, help: help, current: function () { return current; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
