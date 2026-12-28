/* FretLab · dsp.js — 纯 JS 数字信号处理：节拍/速度检测、YIN 音高检测、波形包络 */
(function () {
  "use strict";
  var FL = (window.FretLab = window.FretLab || {});

  /* 把任意 AudioBuffer 折成单声道 Float32Array */
  function mono(buffer) {
    if (buffer.numberOfChannels === 1) return buffer.getChannelData(0);
    var a = buffer.getChannelData(0), b = buffer.getChannelData(1),
      n = Math.min(a.length, b.length), out = new Float32Array(n);
    for (var i = 0; i < n; i++) out[i] = (a[i] + b[i]) * 0.5;
    return out;
  }

  /* 波形峰值包络：返回 min/max 数组，长度 = buckets */
  function peaks(ch, buckets) {
    var out = new Float32Array(buckets * 2), n = ch.length, step = n / buckets;
    for (var k = 0; k < buckets; k++) {
      var s = Math.floor(k * step), e = Math.min(n, Math.floor((k + 1) * step)),
        lo = 1, hi = -1;
      for (var i = s; i < e; i += 3) { var v = ch[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
      if (lo > hi) { lo = hi = 0; }
      out[k * 2] = lo; out[k * 2 + 1] = hi;
    }
    return out;
  }

  /* onset 强度包络（50ms 一帧的 RMS 正差分） */
  function onset(ch, sr, hop) {
    hop = hop || Math.round(sr * 0.05);
    var env = [], prev = 0;
    for (var i = 0; i + hop <= ch.length; i += hop) {
      var s = 0;
      for (var j = i; j < i + hop; j += 2) s += ch[j] * ch[j];
      var rms = Math.sqrt(s / (hop / 2));
      env.push(Math.max(0, rms - prev)); prev = rms;
    }
    return { env: env, dt: hop / sr };
  }

  /* 自相关估 BPM：在 onset 包络上找最强周期，再用网格相位细化 */
  function detectBPM(ch, sr, opts) {
    opts = opts || {};
    var o = onset(ch, sr), e = o.env, dt = o.dt;
    if (e.length < 40) return { bpm: 120, confidence: 0, phase: 0 };
    var mean = 0, i;
    for (i = 0; i < e.length; i++) mean += e[i];
    mean /= e.length;
    var x = new Float32Array(e.length);
    for (i = 0; i < e.length; i++) x[i] = e[i] - mean;
    var minLag = Math.max(4, Math.round((60 / (opts.maxBpm || 200)) / dt)),
      maxLag = Math.min(Math.floor(e.length / 3), Math.round((60 / (opts.minBpm || 50)) / dt));
    var scores = [];
    for (var lag = minLag; lag <= maxLag; lag++) {
      var s = 0, n = e.length - lag;
      for (i = 0; i < n; i += 2) s += x[i] * x[i + lag];
      scores.push({ lag: lag, score: s / n });
    }
    scores.sort(function (a, b) { return b.score - a.score; });
    var best = scores[0], bpm = 60 / (best.lag * dt);
    /* 倍速/半速修正到常见区间 */
    while (bpm > (opts.maxBpm || 200)) bpm /= 2;
    while (bpm < (opts.minBpm || 50)) bpm *= 2;
    var spb = 60 / bpm, phase = 0, bestScore = -1;
    for (var ph = 0; ph < spb; ph += 0.02) {
      var acc = 0, cnt = 0, tt = ph;
      while (tt < e.length * dt && cnt < 400) {
        var idx = Math.round(tt / dt);
        if (idx < e.length) acc += e[idx];
        cnt++; tt = ph + cnt * spb;
      }
      if (cnt && acc / cnt > bestScore) { bestScore = acc / cnt; phase = ph; }
    }
    var confidence = best.score > 0 ? Math.min(1, bestScore / (mean + 1e-6) / 6) : 0;
    return { bpm: Math.round(bpm * 10) / 10, confidence: confidence, phase: phase, dt: dt, onset: o };
  }

  /* YIN 基频检测：对 ch[start..start+win] 做差分函数 + 累积均值归一化 + 抛物线插值 */
  function yin(ch, sr, start, win) {
    win = win || 4096;
    start = Math.max(0, Math.floor(start || 0));
    if (start + win >= ch.length) start = Math.max(0, ch.length - win - 1);
    var N = Math.min(win, ch.length - start), maxTau = Math.floor(N / 2), tau;
    if (maxTau < 32) return null;
    var d = new Float32Array(maxTau);
    for (tau = 1; tau < maxTau; tau++) {
      var s = 0, lim = N - tau;
      for (var j = 0; j < lim; j++) { var v = ch[start + j] - ch[start + j + tau]; s += v * v; }
      d[tau] = s;
    }
    var dn = new Float32Array(maxTau), acc = 0;
    dn[0] = 1;
    for (tau = 1; tau < maxTau; tau++) { acc += d[tau]; dn[tau] = d[tau] * tau / (acc || 1e-9); }
    var TH = 0.15, chosen = -1;
    for (tau = 2; tau < maxTau; tau++) {
      if (dn[tau] < TH) {
        while (tau + 1 < maxTau && dn[tau + 1] < dn[tau]) tau++;
        chosen = tau; break;
      }
    }
    if (chosen < 0) {
      var mn = 1e9, mi = -1;
      for (tau = 2; tau < maxTau; tau++) if (dn[tau] < mn) { mn = dn[tau]; mi = tau; }
      chosen = mi;
    }
    var clarity = 1 - dn[chosen];
    /* 能量过低的静音直接判无音 */
    var energy = 0;
    for (var q = 0; q < N; q += 4) energy += ch[start + q] * ch[start + q];
    energy = Math.sqrt(energy / (N / 4));
    if (energy < 0.006 || clarity < 0.35) return null;
    var better = chosen, a = dn[chosen - 1] || 1, b = dn[chosen], c = dn[chosen + 1] || 1;
    var denom = 2 * (2 * b - a - c);
    var shift = Math.abs(denom) > 1e-9 ? (c - a) / denom : 0;
    if (Math.abs(shift) < 1) better = chosen + shift;
    var hz = sr / better;
    if (hz < 60 || hz > 1400) return null;
    var midi = 69 + 12 * Math.log2(hz / 440);
    return { hz: hz, midi: midi, note: Math.round(midi), cents: Math.round((midi - Math.round(midi)) * 100), clarity: clarity, energy: energy };
  }

  /* 某个时间点（秒）的音高 */
  function pitchAt(ch, sr, sec, win) {
    var start = Math.floor(sec * sr - (win || 4096) / 2);
    return yin(ch, sr, start, win);
  }

  /* 按拍网格自动取音：返回 [{t, hz, midi, note, clarity}] */
  function pitchGrid(ch, sr, bpm, phase, t0, t1, beatsPerBar) {
    var spb = 60 / bpm, out = [], t = phase, guard = 0;
    while (t < t0 && t < 600) t += spb;
    while (t <= t1 && guard++ < 4000) {
      var p = pitchAt(ch, sr, t + Math.min(0.12, spb * 0.25), 4096);
      out.push({ t: t, beat: guard - 1, bar: Math.floor((guard - 1) / (beatsPerBar || 4)), hz: p ? p.hz : 0, midi: p ? p.midi : 0, note: p ? p.note : 0, clarity: p ? p.clarity : 0 });
      t += spb;
    }
    return out;
  }

  FL.dsp = { mono: mono, peaks: peaks, onset: onset, detectBPM: detectBPM, yin: yin, pitchAt: pitchAt, pitchGrid: pitchGrid };
})();
