# 内置数理统计知识库

本目录是 Robot Statistics Lab 的知识文档数据与渲染器。数据由 `scripts/export_mnemo_stats.py` 从 Mnemosyne 实时数据 `export_work/xiefan_live.json` 的「数理统计」分类重新导出（2026-12-12），保留站点已整理的 74 个 record ID。

- `data/mathProblems.json`：74 条「数理统计」知识点，全部为 LaTeX 模式（`renderMode` / `titleRenderMode` / `answerRenderMode` 均为 `latex`），且都有非空 `latexSolutionText`。原始 `title` / `solutionText` / 图片字段等仍保留。
- `images/`：记录引用的 410 张本地图片，文件名与 JSON 中的 `file` 字段一致。
- `renderer/mnemo-renderer.js`、`renderer/mnemo-renderer.css`：Mnemosyne 导出的最小渲染器，支持 LaTeX/Markdown、图片卡片、`mnemo-viz`、`chisquare`、`fisher-interactive` 等交互组件。
- `renderer/katex/`：KaTeX 0.16.11 自托管资源。
- `knowledge.css`：本站知识库列表/阅读器布局与少量样式适配。

页面通过 `web/app.js` 的 `loadKnowledgeData()` 读取 `data/mathProblems.json`，再调用 `window.mnemoRenderRecord(record)` 渲染单篇文档；不包含 Mnemosyne 的后端、登录、同步或复习调度代码。

Mnemosyne 实时分类共有 79 条记录；这里只导出站点 `web/data.js` 已建立知识树映射的 74 个 ID。未纳入的 5 条是 3 条同题 Banach 草稿和 2 条尚未归类的记录，避免把重复草稿混进知识树。需要扩充时，先补齐 `knowledgeBindings` 再运行：

```powershell
python scripts/export_mnemo_stats.py --source "C:\Users\lijua\Desktop\VocabularyLearningWebsite\export_work\xiefan_live.json"
```

如果字段或渲染语法变化，同步替换 `renderer/`。
