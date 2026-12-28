/* FretLab · audio.js — 播放引擎：变速不变调、A–B 循环、可定位时钟、节拍器 */
(function () {
  "use strict";
  var FL = (window.FretLab = window.FretLab || {});
  var U = FL.util;

  var sharedCtx = null;
  function ctx() {
    if (!sharedCtx) {
      try { sharedCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
    }
    if (sharedCtx.state === "suspended") sharedCtx.resume();
    return sharedCtx;
  }
  function click(strong, gain) {
    var c = ctx(); if (!c) return;
    var o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.type = "square"; o.frequency.value = strong ? 1400 : 950;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime((gain || 1) * (strong ? 0.22 : 0.12), t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.07);
  }
  /* 播放一个带衰减包络的音（听力练习 / 指板试听） */
  function pluck(hz, dur, gain) {
    var c = ctx(); if (!c) return;
    dur = dur || 0.9; gain = gain || 0.18;
    var o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.type = "triangle"; o2.type = "sine";
    o.frequency.value = hz; o2.frequency.value = hz * 2;
    var g2 = c.createGain(); g2.gain.value = 0.3; o2.connect(g2); g2.connect(g);
    o.connect(g); g.connect(c.destination);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t); o2.start(t); o.stop(t + dur + 0.02); o2.stop(t + dur + 0.02);
  }

  /* Engine：每个视图独立持有一个，避免互相抢播放 */
  function Engine() {
    this.el = document.createElement("audio");
    this.el.preload = "metadata";
    this.el.style.display = "none";
    document.body.appendChild(this.el);
    this.rate_ = 1; this.abA = null; this.abB = null; this.forceT = null; this.lastSeek = null;
    this.active = false; this.cb = null; this.lastBeat = -1;
    var self = this, el = this.el;
    el.addEventListener("play", function () {
      if (self.forceT !== null && Math.abs(el.currentTime - self.forceT) > 0.35) {
        try { el.currentTime = self.forceT; } catch (e) {}
      } else self.forceT = null;
      self.sync();
    });
    el.addEventListener("seeked", function () {
      /* headless / 未解码时 seek 会被回退到 0，此时恢复渲染时钟 */
      if (self.forceT !== null) {
        if (Math.abs(el.currentTime - self.forceT) < 0.35) { self.forceT = null; self.lastSeek = null; }
      } else if (self.lastSeek !== null && Math.abs(el.currentTime - self.lastSeek) > 0.35) {
        self.forceT = self.lastSeek;
      } else self.lastSeek = null;
    });
    el.addEventListener("loadedmetadata", function () {
      if (self.forceT !== null) {
        var q = self.forceT; self.forceT = null;
        try { el.currentTime = q; } catch (e) {}
        if (Math.abs(el.currentTime - q) > 0.35) self.forceT = q;
      }
      if (self.onmeta) self.onmeta();
    });
    this.sync();
    var loop = function () {
      if (!self.active) return;
      /* 音频真的在走时，以 currentTime 为准，丢弃渲染兜底时钟 */
      if (!el.paused && self.forceT !== null) { self.forceT = null; self.lastSeek = null; }
      var t = self.time();
      if (self.abA !== null && self.abB !== null && !el.paused) {
        if (t >= self.abB || t < self.abA - 0.45) { try { el.currentTime = self.abA; } catch (e) {} }
      }
      if (self.cb) self.cb(t);
      requestAnimationFrame(loop);
    };
    this._starter = function () { if (!self.active) { self.active = true; requestAnimationFrame(loop); } };
  }
  Engine.prototype.sync = function () {
    var el = this.el;
    el.playbackRate = this.rate_;
    el.preservesPitch = true; el.mozPreservesPitch = true; el.webkitPreservesPitch = true;
  };
  Engine.prototype.load = function (src) { this.forceT = null; this.el.src = src; this.el.load(); this.sync(); };
  Engine.prototype.activate = function () { this._starter(); };
  Engine.prototype.deactivate = function () { this.active = false; this.el.pause(); };
  Engine.prototype.play = function () { var p = this.el.play(); this._starter(); if (p && p.catch) p.catch(function () {}); };
  Engine.prototype.pause = function () { this.el.pause(); };
  Engine.prototype.toggle = function () { if (this.el.paused) this.play(); else this.pause(); };
  Engine.prototype.time = function () { return this.forceT !== null ? this.forceT : this.el.currentTime; };
  Engine.prototype.duration = function () {
    var d = this.el.duration;
    return (isFinite(d) && d > 0) ? d : (this.fallbackDur || 0);
  };
  Engine.prototype.seek = function (t) {
    t = U.clamp(t, 0, this.duration() || t);
    this.forceT = t; this.lastSeek = t;
    try { this.el.currentTime = t; } catch (e) {}
    if (Math.abs(this.el.currentTime - t) < 0.35) this.forceT = null;
    return t;
  };
  Engine.prototype.rate = function (v) { this.rate_ = U.clamp(v, 0.25, 1.6); this.sync(); return this.rate_; };
  Engine.prototype.volume = function (v) { this.el.volume = U.clamp(v, 0, 1); };
  Engine.prototype.loop = function (a, b) { this.abA = a; this.abB = b; };

  FL.audio = { Engine: Engine, ctx: ctx, click: click, pluck: pluck };
})();
