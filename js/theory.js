/* FretLab · theory.js — 乐理 / 指板 / 音阶，零依赖 */
(function () {
  "use strict";
  var FL = (window.FretLab = window.FretLab || {});

  var SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  var FLAT = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
  /* 标准调弦，索引 0=6弦(最粗 E2) … 5=1弦(最细 E4) */
  var TUNING = [40, 45, 50, 55, 59, 64];
  var STRING_LABEL = ["6 (E)", "5 (A)", "4 (D)", "3 (G)", "2 (B)", "1 (E)"];
  var STRING_NAME = ["E", "A", "D", "G", "B", "E"];

  function midiToName(m, flat) { return (flat ? FLAT : SHARP)[((m % 12) + 12) % 12]; }
  function midiFull(m, flat) { return midiToName(m, flat) + (Math.floor(m / 12) - 1); }
  function nameToMidi(n) {
    var i = SHARP.indexOf(n); if (i < 0) i = FLAT.indexOf(n);
    return i < 0 ? 60 : i + 60;
  }
  function fretMidi(s, f) { return TUNING[s] + f; }
  function freqOf(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function midiOfFreq(hz) { return 69 + 12 * Math.log2(hz / 440); }

  /* 某音高在指板上的所有可弹位置（返回按弦序） */
  function positionsForMidi(m, maxFret) {
    maxFret = maxFret || 24; var out = [];
    for (var s = 0; s < 6; s++) {
      var f = m - TUNING[s];
      if (f >= 0 && f <= maxFret) out.push({ s: s, f: f, midi: m });
    }
    return out;
  }

  var SCALES = {
    minor_pent: { name: "小调五声音阶", en: "Minor Pentatonic", steps: [0, 3, 5, 7, 10], degrees: ["1", "b3", "4", "5", "b7"], use: "摇滚 / 布鲁斯 solo 的第一选择" },
    major_pent: { name: "大调五声音阶", en: "Major Pentatonic", steps: [0, 2, 4, 7, 9], degrees: ["1", "2", "3", "5", "6"], use: "乡村、流行、甜美旋律" },
    blues: { name: "布鲁斯音阶", en: "Blues Scale", steps: [0, 3, 5, 6, 7, 10], degrees: ["1", "b3", "4", "b5", "5", "b7"], use: "加了 b5 '蓝调音'，布鲁斯味道的关键" },
    nat_minor: { name: "自然小调", en: "Natural Minor", steps: [0, 2, 3, 5, 7, 8, 10], degrees: ["1", "2", "b3", "4", "5", "b6", "b7"], use: "暗色、抒情，金属与古典常用" },
    major: { name: "大调音阶", en: "Major / Ionian", steps: [0, 2, 4, 5, 7, 9, 11], degrees: ["1", "2", "3", "4", "5", "6", "7"], use: "一切乐理的基准" },
    dorian: { name: "多利亚调式", en: "Dorian", steps: [0, 2, 3, 5, 7, 9, 10], degrees: ["1", "2", "b3", "4", "5", "6", "b7"], use: "小调但有明亮的大六度，fusion 常用" },
    mixolydian: { name: "混合利底亚", en: "Mixolydian", steps: [0, 2, 4, 5, 7, 9, 10], degrees: ["1", "2", "3", "4", "5", "6", "b7"], use: "属七和弦上的 solo 音阶" },
    harm_minor: { name: "和声小调", en: "Harmonic Minor", steps: [0, 2, 3, 5, 7, 8, 11], degrees: ["1", "2", "b3", "4", "5", "b6", "7"], use: "新古典金属、弗拉门戈味" },
    phrygian: { name: "弗里几亚", en: "Phrygian", steps: [0, 1, 3, 5, 7, 8, 10], degrees: ["1", "b2", "b3", "4", "5", "b6", "b7"], use: "西班牙 / 重金属的阴暗色彩" }
  };

  function scaleInfo(rootPc, id) {
    var sc = SCALES[id] || SCALES.minor_pent;
    return {
      id: id, name: sc.name, en: sc.en, use: sc.use, root: SHARP[rootPc],
      notes: sc.steps.map(function (st, i) {
        var pc = (rootPc + st) % 12;
        return { pc: pc, name: SHARP[pc], degree: sc.degrees[i], step: st };
      })
    };
  }

  /* 生成整块指板数据 */
  function fretboard(rootPc, scaleId, maxFret) {
    maxFret = maxFret == null ? 15 : maxFret;
    var info = scaleInfo(rootPc, scaleId), map = {};
    info.notes.forEach(function (n) { map[n.pc] = n; });
    var rows = [];
    for (var s = 0; s < 6; s++) {
      var cells = [];
      for (var f = 0; f <= maxFret; f++) {
        var m = fretMidi(s, f), pc = ((m % 12) + 12) % 12, hit = map[pc];
        cells.push({ s: s, f: f, midi: m, pc: pc, name: SHARP[pc], inScale: !!hit, degree: hit ? hit.degree : "", root: hit ? hit.step === 0 : false });
      }
      rows.push(cells);
    }
    return { info: info, rows: rows, maxFret: maxFret };
  }

  /* 五声音阶五个把位盒：以 A 小调五声为基准的「绝对品位」，[s=弦序, f=品位]
     其他根音按 6 弦根音品位差整体平移（见 fretboard.js 的 shift） */
  var BOXES = [
    { name: "第 1 把位", hint: "根音在 6 弦 5 品，最常用", range: "5–8 品", shape: [[0, 5], [0, 8], [1, 5], [1, 7], [2, 5], [2, 7], [3, 5], [3, 7], [4, 5], [4, 8], [5, 5], [5, 8]] },
    { name: "第 2 把位", hint: "根音在 1 弦，往上延伸", range: "7–10 品", shape: [[0, 8], [0, 10], [1, 7], [1, 10], [2, 7], [2, 10], [3, 7], [3, 9], [4, 8], [4, 10], [5, 8], [5, 10]] },
    { name: "第 3 把位", hint: "连接高把位的桥", range: "9–13 品", shape: [[0, 10], [0, 12], [1, 10], [1, 12], [2, 10], [2, 12], [3, 9], [3, 12], [4, 10], [4, 13], [5, 10], [5, 12]] },
    { name: "第 4 把位", hint: "高音区，适合推弦", range: "12–15 品", shape: [[0, 12], [0, 15], [1, 12], [1, 15], [2, 12], [2, 14], [3, 12], [3, 14], [4, 13], [4, 15], [5, 12], [5, 15]] },
    { name: "第 5 把位", hint: "回到低把位，闭合循环", range: "2–5 品", shape: [[0, 3], [0, 5], [1, 3], [1, 5], [2, 2], [2, 5], [3, 2], [3, 5], [4, 3], [4, 5], [5, 3], [5, 5]] }
  ];

  /* 和弦/常用指型（相对品位，s=弦序，x=不弹） */
  var SHAPES = {
    power: { name: "强力和弦 Power Chord", frets: [null, null, null, 0, 2, 0], shift: true, hint: "根音在 6/5 弦，可整体平移；摇滚节奏基石" },
    barre_E: { name: "E 型大横按", frets: [0, 2, 2, 1, 0, 0], shift: true, hint: "以 6 弦为根音的封闭和弦，平移即得任意大三和弦" },
    barre_Em: { name: "E 型小横按", frets: [0, 2, 2, 0, 0, 0], shift: true, hint: "把 E 型的 3 音降半音" },
    open_Am: { name: "开放 Am", frets: [null, 0, 2, 2, 1, 0], hint: "最基础的小三和弦" },
    open_C: { name: "开放 C", frets: [null, 3, 2, 0, 1, 0], hint: "开放和弦与横按的转换是初学第一关" },
    open_G: { name: "开放 G", frets: [3, 2, 0, 0, 0, 3], hint: "注意 6 弦与 1 弦的 3 品" }
  };

  FL.theory = {
    SHARP: SHARP, FLAT: FLAT, TUNING: TUNING, STRING_LABEL: STRING_LABEL, STRING_NAME: STRING_NAME,
    SCALES: SCALES, BOXES: BOXES, SHAPES: SHAPES,
    midiToName: midiToName, midiFull: midiFull, nameToMidi: nameToMidi,
    fretMidi: fretMidi, freqOf: freqOf, midiOfFreq: midiOfFreq,
    positionsForMidi: positionsForMidi, scaleInfo: scaleInfo, fretboard: fretboard
  };
})();
