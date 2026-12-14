# Atlas 新版网站：视觉验收与修复交接

## 1. 任务与当前进度

本任务是新版网站的视觉回归与修复，不是重新润色全部教材。仓库 Xkf0/Robot-Statistics-Lab，工作分支 `feature/knowledge-atlas-redesign`。不要擅自合并 main。

设计目标：浅色雾白与靛蓝，深色石墨与琥珀；知识树结合概念概览（A+C），树为主、图为辅；清楚区分本文引用其他文章（出向）与其他文章引用本文（入向），跨类关系不能被误读为树的父子关系。

### 本轮验收结果

截至本轮，74/74 篇均已完成浅色、深色桌面默认态与操作态的 AI 逐篇读图检查（非真人签字或全面统计学审稿）；长文使用分片截图逐段阅读。逐篇状态与依据见 `docs/atlas-visual-review-progress.json`。分批辅助记录在 `artifacts/review-01-10.json`、`artifacts/review-11-21.json`、`artifacts/review-74.json`；22–73 篇的详细记录保留于进度 JSON。

本轮另在本地浏览器对1–21、74篇的动态控件执行 DOM input/click 事件并核对反馈，不声称物理鼠标拖动；运行记录见 `artifacts/manual-live-checks.json`。第5、10、17、18篇是静态知识链，第21篇是静态双路线图，不含动态控件。22–73篇既有的逐篇人工检查依据保留在进度表。

浅、深主题 `knowledge_render.py` 自动渲染报告均为 74/74 passed；`browser_smoke.py --http` 的 M1–M10、树/图谱/文档内交叉引用导航、知识库更新回归均已通过。报告用于佐证加载和交互边界，不替代逐篇人工检查。

未发现需要本轮代码修复的视觉问题。此记录是本地验收结果；尚未提交验收记录。


## 2. 本地运行（在仓库根目录）

```bash
git fetch origin
git switch feature/knowledge-atlas-redesign
git pull --ff-only
python -m pip install -r requirements.txt
python -m pip install playwright
python -m playwright install chromium
python -m unittest discover -s tests -p 'test_*.py' -v
python tests/http_smoke.py
python tests/browser_smoke.py --http
python tests/knowledge_render.py --ids 1794931530735.7874
```

Linux 缺少依赖时运行 `python -m playwright install-deps chromium`；确保系统有中文字体（CI 使用 fonts-noto-cjk）。不要在有未提交修改时盲目切换分支或覆盖用户工作。

`tests/knowledge_render.py` 自启本地 HTTP 服务，1440×1000 Chromium，调用 selectKnowledge(id)，等待图片完成解码、SVG 和公式渲染；现支持 `--theme light|dark` 和 `--chromium <path>`，按主题将截图与 report.json 隔离保存。自动检查 KaTeX、图片、SVG、页面溢出、所有滑块最小/中间/最大/原始状态，并确认主题切换持久；390px 下单独检查横向溢出与滑块可见性，截图和判断以1440px桌面页面为主。交互 screenshot 位于 slider boundary 检查前，状态读数在 report 中保存。

全量：`python tests/knowledge_render.py --all`。增量：`python tests/knowledge_render.py --base <修复前SHA>`，共享代码变化会触发全量。指定多篇：`python tests/knowledge_render.py --ids ID1 ID2 ...`。以下命令输出剩余浅色待审编号与 ID：

```bash
python -c "import json; r=json.load(open('web/knowledge/data/editorial-progress.json',encoding='utf-8'))['records']; print('\n'.join(f'{i}: {x[\"id\"]} {x[\"title\"]}' for i,x in enumerate(r,1) if i>=22))"
```

为避免覆盖证据，每轮截图及时归档到按 commit/theme 编号的本地目录。CI 备选：使用 gh run download 49064827148 -n knowledge-render-screenshots -D artifacts/baseline（需 gh 登录）；新修复必须使用新提交的截图，不能用旧产物证明修复成功。CI workflow 支持 workflow_dispatch 输入空格分隔的 article_ids。

## 3. 如何实际读图

1. 按进度表的 ID 映射打开原始截图，禁止仅根据 CI、DOM 断言或图片存在就记为视觉通过。
2. 长图用 Pillow 按原始宽度切成高度约 1000–1600 px、相邻重叠 80–150 px 的切片，保留全部像素；文件名包含文章编号、主题、状态、切片序号。禁止仅缩小到一张无法阅读的缩略图。先看整图布局，再逐片实际查看，直到最后的引用区。
3. 默认态和交互态可以用 ImageChops.difference 比较（统一转 RGB，先检查尺寸）。相同则无需重复读图；不同则定位差异区域，连同上下文一起读图。尺寸不同必须分别检查或正确对齐，不能直接当作无差异。每篇所有切片及发生变化的区域都要覆盖。
4. 通过本地多模态读图工具直接查看截图，不要把图片列表或几百张切片交给用户验收。每批可取5–10篇，按上下文容量调整；一次执行连续多批，不必等待用户逐篇发送继续。上下文不足时将进度持久化，再由本地工作流继续。
5. 深色逐篇截图：扩展现有 knowledge_render.py，提供 theme 参数或双主题循环；进入 library 后用 #atlasTheme 切换并断言 html[data-theme=dark]，每次 selectKnowledge 后确认主题保持，分别保存默认及交互态，禁止覆盖浅色结果。额外检查390px移动端的长公式、宽表、树展开、引用区与交互控件。现有 browser_smoke 已覆盖部分整站深浅主题与移动端，但不足以证明全部正文。
6. 实际操作关键控件：滑块最小/中间/最大、多个独立参数、选项卡、链接和返回；检查 SVG、数值、标签同步且数学意义正确。交互检查不只看图形发生变化。

## 4. 视觉通过标准

- 公式：KaTeX/MathJax 无错误、原始 LaTeX 或 Markdown 泄漏；分式、矩阵、上下标、长推导可读，不被容器裁切。必要的局部横向滚动允许，但不能导致整页溢出或出现无意义滚动条。
- 正文：标题层级、编号、段落间距、强调、列表、代码块正常，无重复标题、空白异常、叠层或遮挡。用教材口吻；不要擅自改变已经验证的数学内容。
- 表格：表头、行列、边框、对比度、公式及对齐清楚；特别注意浅色细线和深色低对比度。
- 图片/流程图：无缺图、裁切、过小文字、节点重叠、箭头误连、旧编号；原生图替换旧图须保持原有信息和逻辑。
- 交互图：坐标轴、图例、标签、颜色、数值和控件状态正确，边界值无 NaN/Infinity 或图形越界。
- 关联：本文引用、引用本文严格区分方向，数量与列表一致，跨类关联不冒充父子节点，点击跳转到正确文章。
- 深浅主题：符合既定色彩方案，正文、表格、链接、SVG、公式及图片均清楚；重点检查硬编码白底/黑字和颜色继承。
- 整站：工作台 M1–M10、方法选择向导、知识树、概念概览、关系展开、图谱缩放和主题切换均检查 `artifacts/*.png`，结合实际浏览器操作。移动端无整页横向溢出，折叠树可用。

## 5. 修复、复验、提交

优先定位最小修改：文章自身错误修 `web/knowledge/data/mathProblems.json` 中对应记录的渲染字段（通常 latexSolutionText）；共享组件修 `web/knowledge/renderer/mnemo-renderer.js`、`web/atlas.css` 或相关样式；树和关系逻辑检查 `web/app.js`、`web/index.html`。保留原始学习记录与文章 ID，不重排全部 JSON，不删除有效内容。

每次修复后运行对应文章测试并重新截图、亲自读图确认问题消失；共享 CSS/renderer 修改需检查相关样式在全部文章及深浅主题中的影响。禁止为通过测试而隐藏溢出、关闭断言、删除图表或降低检查标准。检查 git diff，确保没有无关变更。按逻辑批次 commit，push 工作分支；不提交巨大的截图 ZIP 或缓存，不擅自合并 main。

## 6. 验收记录与结束条件

建议新增独立 `docs/atlas-visual-review-progress.md` 或 JSON，避免覆盖旧版教材的 editorial-progress.json（其中74/74属于上一轮任务）。每篇记录：序号、ID、标题、源提交、主题、截图状态及范围、交互检查、问题与修复 commit、复验截图位置、最终状态。状态区分未检查、部分检查、待修复、待复验、通过。分别统计浅色与深色进度；没有实际看完图或修复后未复验均不能标记通过。旧进度可继承但注明来源，抽查有疑问的旧记录。

完成任务意味着：全部74篇目标主题及交互已实际验收，发现的问题已修复且复验通过，整站回归通过，验收记录已提交。不要将下载、解压、切片、CI通过、开始运行等中间动作当成任务完成；不要每看一张截图就停下来汇报。仅在真实阻塞（权限、无法启动浏览器、需要用户决策）或完整批次完成时汇报，尽可能在同一执行过程中继续下一批。
