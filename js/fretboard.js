/* FretLab · fretboard.js — 可复用交互指板组件（扒谱 / 技巧训练共用） */
(function () {
  "use strict";
  var FL = (window.FretLab = window.FretLab || {}), T = FL.theory;

  function render(container, opts) {
    opts = opts || {};
    var state = {
      root: opts.root == null ? 9 : opts.root,
      scale: opts.scale || "minor_pent",
      maxFret: opts.maxFret == null ? 15 : opts.maxFret,
      box: opts.box == null ? -1 : opts.box,
      showNotes: opts.showNotes !== false,
      highlight: opts.highlight || [],
      onCell: opts.onCell || null
    };
    var hlKey = function (h) { return h.s + ":" + h.f; };

    function draw() {
      var board = T.fretboard(state.root, state.scale, state.maxFret);
      var box = state.box >= 0 ? T.BOXES[state.box] : null, boxSet = {};
      if (box) {
        var shift = ((state.root - 4 + 12) % 12) - 5;
        box.shape.forEach(function (p) {
          var f = p[1] + shift; if (f < 0) f += 12;
          if (f <= state.maxFret) boxSet[p[0] + ":" + f] = true;
        });
      }
      var hl = {}; state.highlight.forEach(function (h) { hl[hlKey(h)] = true; });

      var h = '<div class="fb" data-maxf="' + state.maxFret + '">';
      /* 品号刻度 */
      h += '<div class="fb-frets"><span class="fb-corner">弦 / 品</span>';
      for (var f = 0; f <= state.maxFret; f++) {
        var mark = [3, 5, 7, 9, 12, 15, 17, 19, 21, 24].indexOf(f) >= 0 ? " dot" : "";
        h += '<span class="fb-fn' + mark + '">' + (f === 0 ? "空" : f) + "</span>";
      }
      h += "</div>";
      for (var s = 0; s < 6; s++) {
        h += '<div class="fb-row" data-s="' + s + '"><span class="fb-sn">' + T.STRING_LABEL[s] + "</span>";
        for (var f2 = 0; f2 <= state.maxFret; f2++) {
          var c = board.rows[s][f2], cls = "fb-cell";
          if (c.inScale) cls += " ins";
          if (c.root) cls += " root";
          if (boxSet[s + ":" + f2]) cls += " boxc";
          if (hl[s + ":" + f2]) cls += " hl";
          h += '<span class="' + cls + '" data-s="' + s + '" data-f="' + f2 + '" data-m="' + c.midi +
            '" title="' + T.midiFull(c.midi) + (c.inScale ? " · " + c.degree : "") + '">' +
            (state.showNotes && (c.inScale || hl[s + ":" + f2]) ? (c.root ? "R" : c.name) : (c.inScale ? "" : "")) + "</span>";
        }
        h += "</div>";
      }
      h += "</div>";
      container.innerHTML = h;
      var info = container.parentNode && container.parentNode.querySelector(".fb-info");
      if (info) info.textContent = board.info.root + " " + board.info.name + " · " + board.info.notes.map(function (n) { return n.name; }).join(" ") + " · " + board.info.use;
      FL.util.$$(".fb-cell", container).forEach(function (el) {
        el.onclick = function () {
          var s = +el.dataset.s, f = +el.dataset.f;
          FL.audio.pluck(T.freqOf(T.fretMidi(s, f)), 0.8);
          if (state.onCell) state.onCell(s, f, T.fretMidi(s, f));
        };
      });
    }
    draw();
    return {
      set: function (o) { Object.assign(state, o || {}); draw(); },
      highlight: function (list) { state.highlight = list || []; draw(); },
      state: state
    };
  }

  FL.fretboard = { render: render };
})();
