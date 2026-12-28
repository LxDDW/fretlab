# 后续优化方向（Roadmap）

按「对练琴体验的收益 / 实现成本」排序。每条都写清楚**现在的问题、具体怎么做、改哪些文件、代价**，方便直接照着做 PR。

---

## P0 · 最值得先做的（体验短板最直接）

### 1. 自动扒谱升级为多音高 / AI 转录
- **现状**：`dsp.yin()` 是单音基频检测，遇到和弦、双音、失真、鼓点密集时结果不稳，只能当"参考"。
- **做法**（三档，可渐进）：
  1. 轻量：在 `dsp.js` 加**多音高候选**（YIN 差分函数的多个谷值 + 谐波抑制），把 `pitchAt` 返回改为候选列表，指板高亮多个位置；
  2. 中量：接入 **CREPE / Basic Pitch / MT3 的 ONNX → WebAssembly/WebGPU** 模型，作为可选模块 `js/ml-transcribe.js` 懒加载（约 20–80MB 权重，放 CDN 或 GitHub Release，不进主仓）；提供"AI 转录（需联网下载模型）"按钮，输出带时值/力度的音符序列；
  3. 完整：加**源分离**（Demucs 类）先分出吉他轨，再转录。
- **涉及**：`js/dsp.js`、`js/view-transcribe.js`、`js/data.js`（音符→指位映射策略）、新增 `js/ml-*`。
- **代价**：会打破"零依赖离线"这一条 → 必须做成**可选增强**，核心功能不依赖它。这是最重要的架构约束。

### 2. 谱面记谱能力：节奏时值、连音线、技巧符号
- **现状**：`drawTabRow()` 只画品位数字 + 拍点，没有八分/十六分时值、连音线、推弦 `b`、滑音 `/`、击勾弦 `h/p`、掌闷 `P.M.`；标记只按"一拍一音"落位。
- **做法**：把 `marks` 从 `{t, midi, s, f}` 扩展为 `{t, dur, midi, s, f, tech}`，`dur` 由相邻标记间隔推断（支持半拍/三连音）；`drawTabRow` 按 `dur` 画符干/符尾与连音线，技术符号渲染在数字旁；跟练引擎的橙框从"按拍等分"改为**按事件时间轴**定位（`stateAt` 增加 `eventIndex`）。
- **涉及**：`js/view-transcribe.js`、`js/view-playalong.js`、`js/data.js`。
- **收益**：直接决定"扒出来的谱能不能真的照着弹"，是闭环里最薄弱的一环。

### 3. 小节线可视化拖拽校准
- **现状**：小节线坐标靠 `pdf_to_rows.py` 检测或手填数字，错了只能回表单改文本，看不到即时效果。
- **做法**：在曲库编辑表单里加一个**行图预览 + 可拖动竖线**，实时显示坐标并写回 `lines[]`；跟练视图里加"校准模式"，直接拖动橙框边界微调当前小节线。
- **涉及**：`js/view-library.js`（表单）、`js/view-playalong.js`（可选校准层）、`css/app.css`。
- **代价**：低，纯前端交互，收益极高。

### 4. 项目备份 / 恢复与一键导出全部
- **现状**：数据在 IndexedDB，清浏览器缓存会丢；只能单项目导出。
- **做法**：曲库加「导出全部（多项目 zip）」与「从备份恢复」；用现有 `util.zip/unzip` 即可，加一个 `backup.json` 索引。
- **涉及**：`js/store.js`、`js/view-library.js`。

---

## P1 · 明显提升"跟得准"与工程完整度

### 5. 用 onset 对齐自动生成 tempo map（替代匀速假设）
- **现状**：`segments` 需手工填写，遇到 rubato、渐快、伴奏自由节奏就会越弹越偏。
- **做法**：`dsp.detectBPM` 已有 onset 包络，扩展为**逐窗测速 + 动态规划对齐**，产出 `(bar, bpm, t)` 曲线；`timeOfBar/barOfMusic` 改为对 tempo map 数值积分；校准面板可视化显示速度曲线并允许拖动锚点。
- **涉及**：`js/dsp.js`、`js/view-playalong.js`、`js/view-transcribe.js`。

### 6. MusicXML / Guitar Pro 导入 + 谱面导出
- **现状**：只吃 PNG 行图，丢掉了音符语义（音高、时值、指法）。
- **做法**：解析 MusicXML（浏览器 `DOMParser` 即可，零依赖）生成 `marks`/`events`，再复用 `drawTabRow` 渲染；`.gp/.gp5` 需第三方解析库，可作为可选工具脚本 `tools/gp_to_json.py`。导出侧加 PNG/PDF（用现有 canvas + `window.print` 或 jsPDF 可选）。
- **涉及**：新增 `js/import-musicxml.js`、`js/view-library.js`、`tools/`。
- **收益**：从"图片级跟练"迈向"音符级跟练"，橙框可直接指向语义音符。

### 7. 麦克风实时反馈（弹得对不对）
- **现状**：只能看谱跟弹，不知道自己弹没弹准。
- **做法**：`getUserMedia` → `AnalyserNode` → 复用 `dsp.yin()` 实时检测输入音高 → 与当前橙框期望音（若项目带音符语义）比对，绿/红反馈、音分偏差条、练习正确率统计。
- **涉及**：新增 `js/input-mic.js`、`js/view-playalong.js`、`js/view-learn.js`。
- **注意**：必须显式请求麦克风权限并说明仅本地处理、不录音不上传。

### 8. PWA 离线安装 + 移动端适配
- **现状**：`file://`/Pages 都能用，但没有安装到桌面/手机的 manifest 与 Service Worker；窄屏下三栏布局会挤。
- **做法**：加 `manifest.webmanifest` + 极简 `sw.js`（预缓存静态资源，注意不缓存用户 Blob）；CSS 增加 `<900px` 断点把侧栏改为抽屉/上下堆叠。
- **涉及**：`index.html`、`css/app.css`、新增 `manifest.webmanifest`/`sw.js`、`.github/workflows/deploy.yml`（确保 sw 被上传）。

### 9. 深链与分享
- **现状**：已支持 `#/playalong?id=demo&t=12.5`。
- **做法**：补 `#bar=`、`#bpm=`、`#rate=`、`#ab=a,b`；生成"复制链接到这一小节"按钮；公开仓库可配合 Pages 分享示例曲练段。
- **涉及**：`js/app.js`、`js/view-playalong.js`。

---

## P2 · 学习体系与工程化

### 10. 练习记录与进度曲线
按曲目记录每日练习时长、最慢→最快达成速度、A–B 循环次数、正确率；用 Canvas 画折线图，纯本地存储。
**涉及**：新增 `js/progress.js`、`js/view-learn.js`、`js/store.js`。

### 11. 测验与曲库管理
音阶/把位随机测验、听辨音程与和弦；曲库加标签、难度、收藏、搜索、排序。
**涉及**：`js/view-learn.js`、`js/view-library.js`、`js/data.js`。

### 12. 工程化
- **TypeScript + 模块化构建**：当前为了 `file://` 直开使用全局命名空间脚本，长期维护成本上升。可保留"无构建发布分支"，源码用 TS 编译到 `js/`（双轨）。
- **测试**：`dsp.detectBPM/yin`、`theory.fretboard`、`timeOfBar/barOfMusic` 适合 Vitest 单测；CI 里跑 `node --check` + 无头浏览器冒烟截图。
- **i18n**：文案抽到 `FL.i18n`，补英文界面（开源项目面向国际贡献者更友好）。
- **涉及**：`.github/workflows/`、`js/*`、`docs/`。

---

## 明确"暂不做"的权衡

| 想法 | 为什么先不做 |
| --- | --- |
| 后端 + 用户账号 + 云曲库 | 会引入服务器成本与隐私风险，违背"免费开源、数据只在本机"的初衷；如需同步，优先做**端到端加密的可选文件同步** |
| 内置大量流行曲谱/伴奏 | 版权风险，公开仓库会被 DMCA/下架；仓库只放程序生成的原创示例 |
| 强行把 AI 模型塞进主仓 | 几十 MB 权重 + WASM 会破坏"双击即用、离线零依赖"；必须做成可选懒加载增强 |
| 完整 DAW / 音源合成 | 范围失控，与"看谱 + 跟练 + 扒谱辅助"的定位不符 |

---

## 建议的实施顺序

```
3（拖拽校准） → 4（备份） → 2（节奏时值） → 6（MusicXML）
→ 5（tempo map） → 1（可选 AI 转录） → 7（麦克风反馈） → 8/9 → 10/11 → 12
```
前四项都是纯前端、无新依赖，能快速把"扒谱→跟练"闭环做扎实；之后再引入语义谱面与模型能力。
