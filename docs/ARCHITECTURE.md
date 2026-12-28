# 架构与实现说明

## 为什么是"单页 + 普通 script 标签"

目标是「双击 `index.html` 就能用，也能直接推 GitHub Pages」。因此：

- **不用 ES Modules / import**：`file://` 下模块加载会被 CORS 拦住。所有 JS 用普通 `<script src>` 顺序加载，挂到全局 `window.FretLab` 命名空间。
- **不用 fetch 读 JSON**：`file://` 下 `fetch` 同样受限，所以技巧库、示例项目配置都写成 `.js`（`FL.data` / `FL.DEMO_PROJECT`）。
- **不用打包器、不用 CDN、不用框架**：`index.html` + `css/app.css` + 12 个 `js/*.js` 即可运行；改完直接刷新，没有构建步骤。
- **二进制资源用相对路径**：音频、行图都是相对 URL，本地与 Pages 通用。用户导入的文件走 IndexedDB → `URL.createObjectURL`。

加载顺序（有依赖）：`util → theory → dsp → audio → store → data → demo/project.js → fretboard → view-* → app`。

## 模块职责

| 文件 | 职责 |
| --- | --- |
| `util.js` | DOM 快捷、时间格式化、toast、下载、FileReader Promise、**极简 ZIP**（store 模式，自写 CRC32 + 本地文件头/中央目录，无压缩库） |
| `theory.js` | 12 平均律音名 ↔ MIDI、标准调弦指板、9 种音阶/调式、5 个五声把位盒（绝对品位 + 按根音平移）、常用和弦指型 |
| `dsp.js` | 单声道折叠、波形峰值包络、50ms onset 强度包络、**自相关测 BPM**（含倍速/半速修正与相位网格搜索）、**YIN 基频检测**（差分函数 + 累积均值归一化 + 抛物线插值 + 静音/清晰度门限）、按拍网格批量取音 |
| `audio.js` | `Engine`：`<audio>` + `playbackRate` + `preservesPitch` 实现变速不变调；A–B 循环在 rAF 里检查；`forceT` 兜底（音频无法 seek 时仍可渲染谱面）；共享 `AudioContext` 提供节拍器 click 与带泛音的拨弦试听 |
| `store.js` | IndexedDB `blobs` 存音频/图片 Blob；localStorage 存项目数组与每项目设置；`assetURL()` 把 `blob:<key>` 解析成 objectURL；`.fretlab.zip` 导出/导入打包 |
| `fretboard.js` | 复用指板组件，支持根音/音阶/把位盒/高亮/点击回调 |
| `view-*.js` | 四个视图各自 `html() / mount() / activate() / deactivate() / onKey()` |
| `app.js` | hash 路由 `#/view?id=&t=`、视图互斥（切换时 `deactivate` 暂停音频）、全局快捷键 1–4 / ? / Esc |

## 核心算法：音乐时间 ↔ 谱面像素

跟练最难的是"让橙框精确落在真实小节线上"。链路如下：

```
audio.currentTime (t)
   ↓ 减去 offset，得到音乐时间 mt = t - offset
   ↓ barOfMusic(mt)：按 segments 分段积分得到「小数小节号」barF
       timeOfBar(b) = Σ 各段 (min(b, 段末) - 段首) × beatsPerBar × 60/bpm
   ↓ sb = barF × spatialBars / realBars
       spatialBars = 谱面上所有行的小节数之和（可能与真实小节数不同）
   ↓ locate(sb)：找到 sb 落在哪一行 r，用 r.lines[] 做分段线性插值
       r.lines[j] 是「该行第 j 条小节线在行图内的像素 x」
   ↓ x = r.x0 + 插值结果 / rowW × r.w
   ↓ 视口把这条长带平移 -scrollX，使 x 落在固定的 headX（视口宽 30%）
   ↓ 橙框：在当前小节 [lines[j], lines[j+1]] 内按 beatsPerBar 等分，取 floor(f×bpb) 那一格
```

关键点：
- **不用「每行均分」**，因为行首调号/拍号占位会让前几拍错位；`lines[]` 来自 `pdf_to_rows.py` 的小节线检测或用户手填。
- **spatialBars / realBars 分离**：谱面上的小节数（含反复记号、排版拆分）与音乐里的小节数不同时仍能线性映射。
- **多段速度**：`segments` 让 `barOfMusic`/`timeOfBar` 分段积分，光标、标尺、节拍器拍号统一由 `barF` 派生，变速不会跑偏。
- **放大特写**：`background-image` 指向当前行图，`background-size = rowW × 2.2`，`background-position` 按光标在行内的局部 x 反推，纯 CSS 无额外 canvas。

## 扒谱 → 跟练的数据闭环

```
File → decodeAudioData → mono Float32Array (ch, sr)
   ├→ peaks()          → 波形 Canvas
   ├→ detectBPM()      → bpm / phase → 节拍网格
   ├→ pitchAt()        → 实时当前音 + 指板高亮
   └→ pitchGrid()      → 逐拍识别结果 → marks[{t, midi, s, f}]
        ↓ drawTabRow()  canvas 画六线谱 → toBlob → IndexedDB
        ↓ 组装 project（rows[].lines 与绘图小节线严格一致）
        ↓ store.save() → app.go("playalong", {id}) → 跟练引擎
```
`drawTabRow` 与跟练引擎共用同一套 `lines` 坐标约定，保证自动生成的谱面不会错位。

## 存储模型

```
localStorage
  fretlab.projects  → [project, ...]      项目元数据（不含二进制）
  fretlab.settings  → {"pa_<id>": {...}} 每首曲子的播放/校准设置
IndexedDB "fretlab" / "blobs"
  "f_xxx.audio"     → 音频 Blob
  "f_xxx.png"       → 行图 / 整页图 Blob
```
`project.audio` 与 `rows[].img` 为 `blob:f_xxx.xxx`（用户导入）或相对路径（内置示例）。
导出 zip 时把 blob 写成 `assets/<key>` 并改写引用；导入时反向还原并写回 IndexedDB。

## 项目 JSON 字段

```jsonc
{
  "id": "p...", "title": "...", "artist": "...",
  "bpm": 90, "beatsPerBar": 4, "offset": 0,
  "realBars": 8, "spatialBars": 8,
  "rowW": 1200, "rowH": 200, "gap": 36, "pageW": 1200,
  "audio": "demo/audio.mp3",
  "rows": [{ "img": "demo/rows/row-01.png", "lines": [0,600,1200],
             "bars": 2, "page": 1, "sys": 1, "y0": 0 }],
  "pages": [], "segments": [{ "bar": 0, "bpm": 90 }],
  "note": "..."
}
```

## 验证方式

仓库无构建，验证靠静态检查 + 浏览器冒烟：
```bash
# JS 语法
for f in js/*.js demo/project.js; do node --check "$f"; done
# 本地服务
python -m http.server 8000
# 无头浏览器截图（可选）
chrome --headless=new --screenshot=shot.png "http://localhost:8000/#/playalong?id=demo&t=5"
```
