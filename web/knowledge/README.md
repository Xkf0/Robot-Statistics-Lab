# 内置数理统计知识库

本目录是 Robot Statistics Lab 的知识文档数据与渲染器，来源为用户提供的 `Mnemosyne-数理统计导出-20261210`（2026-12-10 导出）。

- `data/mathProblems.json`：74 条「数理统计」知识点，保留 `title` / `latexTitle` / `solutionText` / `latexSolutionText` / `latexSummary` / 图片字段 / `renderMode` 等原始字段。
- `images/`：记录引用的 410 张本地图片，文件名与 JSON 中的 `file` 字段一致。
- `renderer/mnemo-renderer.js`、`renderer/mnemo-renderer.css`：Mnemosyne 导出的最小渲染器，支持 LaTeX/Markdown、图片卡片、`mnemo-viz`、`chisquare`、`fisher-interactive` 等交互组件。
- `renderer/katex/`：KaTeX 0.16.11 自托管资源。
- `knowledge.css`：本站知识库列表/阅读器布局与少量样式适配。

页面通过 `web/app.js` 的 `loadKnowledgeData()` 读取 `data/mathProblems.json`，再调用 `window.mnemoRenderRecord(record)` 渲染单篇文档；不包含 Mnemosyne 的后端、登录、同步或复习调度代码。

更新知识库时，替换 `data/mathProblems.json` 和 `images/` 即可；如果字段或渲染语法变化，同步替换 `renderer/`。
