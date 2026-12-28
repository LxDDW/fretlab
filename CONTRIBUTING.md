# 贡献指南

## 原则

1. **不破坏"零依赖、无构建、离线可用、`file://` 双击可开"这条底线**。任何新增能力如果必须联网或引第三方库，请做成**可选增强**（懒加载、明确按钮、失败可降级），核心四个视图不能因此失效。
2. 不引入框架、打包器、CDN 脚本；JS 用 ES5+/ES2015 语法配普通 `<script src>`，挂到 `window.FretLab`。
3. 不向仓库提交受版权保护的曲谱或音频；示例资源请用 `tools/make_demo.py` 生成。
4. 用户数据只留本机浏览器，不要加任何上报/遥测。

## 可以贡献什么

- `js/data.js`：补充技巧条目、音阶、练习法、学习路径（最容易上手的 PR）
- `tools/pdf_to_rows.py`：改进不同排版 PDF 的谱行/小节线检测
- `docs/ROADMAP.md` 里任意一条（建议先开 issue 讨论方案）
- 修复浏览器兼容性、快捷键、样式、文案与英文界面
- 新增示例曲（必须原创、程序生成，附生成脚本）

## 本地开发

```bash
git clone https://github.com/<you>/fretlab.git
cd fretlab
python -m http.server 8000        # 打开 http://localhost:8000
```
无 npm install、无构建。改完刷新即可。

提交前自检：
```bash
for f in js/*.js demo/project.js; do node --check "$f"; done   # JS 语法
python tools/make_demo.py                                       # 示例资源可复现
```
再用无头浏览器冒烟四个视图：
```bash
chrome --headless=new --disable-gpu --no-sandbox --window-size=1440,900 \
  --virtual-time-budget=5000 --screenshot=shot.png \
  "http://localhost:8000/#/playalong?id=demo&t=5"
```

## 代码风格

- 2 空格缩进，字符串统一用双引号，语句带分号；原生 DOM API，不用链式库。
- 每个视图模块导出 `{ html, mount, activate, deactivate, onKey }`，由 `app.js` 统一路由；切换视图时 `deactivate()` 必须暂停自己的音频引擎。
- 新增常量数据放 `js/data.js` 或 `js/theory.js`，不要散落在视图里。
- 注释说明"为什么"，而不是"做了什么"。

## 提交 PR

描述里说明：改了哪个模块、如何验证、是否影响离线/零依赖约束。涉及 UI 的请附截图。
