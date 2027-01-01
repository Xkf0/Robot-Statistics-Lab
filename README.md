# Robot Statistics Lab · V0.2

机器人实验统计工作台。以实验问题为入口，通过 M1–M10 反向索引数学理论。独立项目，不修改或依赖 Mnemosyne 的运行时。

## 1. 启动（Windows / macOS / Linux）

**Windows：** 安装标准 CPython 3.10–3.13（python.org 安装包，勾选 “Add python.exe to PATH”），解压项目，双击 `start_windows.bat`。启动器会自动选择可用的 Windows Python、创建 `.venv`、首次联网安装依赖，并在端口就绪后打开浏览器。MSYS2/Cygwin 自带的 Python 无法安装本项目的 NumPy/SciPy 二进制包，启动器会跳过；如果自动检测失败，请安装 python.org 版本后重试。也可以在项目根目录执行：

```powershell
python -m pip install -r requirements.txt
python server.py --open
```

打开 http://127.0.0.1:8765 。`--open` 表示服务就绪后自动打开浏览器；如果 8765 已被占用，可改用 `python server.py --port 8766 --open`。不要直接双击 web/index.html：计算需要本地 Python API。默认只绑定回环地址，本项目不含公网认证、权限控制或部署配置。

Linux/macOS 同样支持。macOS 可直接双击 `start_mac.command`（Finder 会在 Terminal 中运行；首次可能需在「系统设置 → 隐私与安全性」中允许），或在项目根目录执行：

```bash
bash start.sh
```

`start.sh` 会自动挑选 Python 3.9+（优先 `python3.13`…`python3`）、清理从 Windows 复制来的不兼容 `.venv`、创建 `.venv`、首次联网安装依赖，并在端口就绪后打开浏览器；参数原样转发，例如 `bash start.sh --port 8766`。Linux 无图形界面时浏览器打开会静默失败，服务本身照常运行，用 `curl` 或远程端口访问即可。

## 2. 已实现功能

首页按成功率估计、模型比较、训练趋势和实验稳定性分组。点击卡片选择具体方法，或通过「帮我选方法」逐步判断。右上角切换昼夜主题，选择保存在当前浏览器。场景和插画均为本地资源，系统开启减少动态效果时暂停悬浮动画。

工作台优先展示实验输入与分析结果，下方「相关概念与推导路径」可展开。窄屏通过「切换统计方法」切换工具。

在 M1–M10 的「实验数据」中选择「具身取放实验示例」，工作台会填入数据并刷新图表。示例下方标有原报告链接和分组口径。修改输入后可点「计算分析」，「恢复示例」恢复当前所选数据；选「原始教学示例」返回默认数据。

裁剪前后示范量相同。用 M9 比较三次全过的位置有无增减，用 M10 看这些位置是否重合。其余取放示例中，M4/M5 的两版本对照用 1、2 标记版本，赔率比表示版本差异，不能解释为训练量翻倍的效果。15 系列统一使用三版都测满的 46 点。

M9 取放示例统一按箭头后的版本减去箭头前的版本（A 为后，B 为前）。正值表示全过位置占比增加，负值表示减少。

知识库按原有六个数学分支排列。每篇文章只按主概念归入一个分支，可直接点标题，或搜索概念、文章标题及用途。工作台的「了解计算原理」只列出当前方法的相关文档。

Safari 缩小页面时，KaTeX 的占位行过小会导致分式和下括号错位。知识库样式将占位行高设为 2px。升级后若仍看到旧版排版，在 Safari 按 `⌥⌘R` 重新载入页面，再打开文章。

知识图谱默认展示文章引用星图。点标题阅读，点星标或选择搜索结果切换中心文章。点击「返回上一张星图」或使用浏览器后退可逐步返回。回到最初的星图时，页面隐藏「返回上一张星图」。互引文章共用一条双向线，移动端以文字标注方向。点击「查看概念图」切换到概念分类图。

- M1 Wilson 得分区间（90/95/99%），得分曲线、阈值、计数滑块。
- M2 独立两组 Fisher 双侧精确检验、固定边际超几何分布和概率排序尾部。
- M3 独立 Newcombe method 10 差值区间（无连续性校正）。
- M4 分组二项 Logistic 回归，预测变量 log2(示范数)，每翻倍赔率比及独立 Wald 区间。
- M5 独立工作相关的 GEE，按区块 ID 汇总得分，CR0 sandwich 与独立标准误对照。
- M6 Pearson 离散度。输入 `成功,总数` 表示单预算；或 `预算,成功,总数` 表示按预算分别拟合共同率、合并平方残差及自由度。
- M7 多组精确同质性：固定行分母和总成功数，按整张表的精确概率排序，整数权重枚举。最多 12 组、总样本 5000、300000 张可行表；超限给出明确提示，不暗中换方法。
- M8 预算作为类别基线，加入种子固定效应的嵌套二项似然比检验；也可事先指定某个种子与其余种子比较。
- M9 McNemar 精确二项检验、配对比例差；区间采用配对 Wald 教学近似（不宣称是精确区间）。
- M10 固定块总成功数，区块内均匀重排，T=ΣC_j²，Monte Carlo 加一修正，显示种子、次数、MC 标准误；仅支持相同位置集且每块每位置一次二元试验。单次演示是零模型模拟矩阵，不是论文的真实逐回合矩阵。
- 实验问题决策树、52 个唯一数学节点、95 条无重复知识关系、20 条反向推理链、43 个关系类型说明（部分关系仍为通用相关）。
- 内置 75 篇数理统计知识点（LaTeX 模式），含 74 篇 Mnemosyne 导出文章与 1 篇本地 M6/M10 图解。公式、表格、图片和交互演示均在站内渲染。
- SVG 图表、MathJax 本地公式渲染、图谱拖动、缩放、搜索定位、折叠及节点详情、JSON 导出。

统计模块使用 NumPy/SciPy/statsmodels。数据示例包含原知识库中 ACT、SmolVLA 和 EMA 比较的公开于用户原仓库的计数。未将论文报告值当成全部复算真值；M7 的双侧尾部定义以及 M9 的近似区间以本项目明示实现为准。

## 3. 内置数理统计知识库（无需访问 GitHub）

知识库直接读取 `web/knowledge/data/mathProblems.json`。搜索「偏科」可找到《M6 与 M10：两个模型都偏科，偏的是同一科吗？》，也可从 M6、M10 的「了解计算原理」进入。三张图均为本地资源。

原有 74 篇来自 Mnemosyne「数理统计」分类。默认运行 `scripts/export_mnemo_stats.py` 会保留现有目录 ID、本地图解及相关文章的回链。知识库渲染不依赖 Mnemosyne 后端。

原仓库 12 份 Markdown 的迁移脚本仍保留为独立工具：

```powershell
python scripts/import_sources.py "D:\your_path\From_12_to_200_Demonstration_and_related_math_knowledge"
```

该脚本用于额外的 Markdown/图片迁移，生成到 `web/sources/`（仍被 `.gitignore` 忽略）；当前知识库 UI 直接读取内置数据结构，不依赖它。

## 4. 独立 Git 仓库

本项目已在本地初始化 Git 并提交初始版本。若下载的是 bundle：

```bash
git clone robot-statistics-lab-v2.bundle Robot-Statistics-Lab
cd Robot-Statistics-Lab
```

创建一个空的**私有** GitHub 仓库 `Robot-Statistics-Lab` 后，按实际仓库地址执行：

```bash
git remote add origin https://github.com/YOUR_ACCOUNT/Robot-Statistics-Lab.git
git push -u origin main
```

没有创建远程仓库，没有向任何已有仓库推送。

## 5. 测试与验证

```bash
python -m unittest discover -s tests -p 'test_*.py' -v
python tests/http_smoke.py
```

已验证 19 个 unittest 测试（包括 M1–M10 示例、边界计数、与 SciPy/statsmodels 交叉验证、原文导入 fixture、75 篇知识库数据与 395 张图片完整性、全部 LaTeX 模式与知识树映射）、真实本地 HTTP 静态页面与 10 个 API、图谱节点/关系/路线引用一致性。

浏览器测试（需 Playwright 和 Chromium；脚本会自动搜索 Linux 的 `/usr/bin/chromium`、macOS 的 `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` 及 Windows 的默认 Chrome 安装路径，找不到时回退到 Playwright 自带的 Chromium，也可用 `CHROMIUM` 指定实际路径）：

```bash
python -m pip install playwright
python tests/browser_smoke.py
python tests/browser_smoke.py --http
```

默认浏览器测试用 Chromium 渲染真实前端、通过进程内桥接调用真实 Python 引擎；`--http` 会选择一个空闲端口启动真实本地服务。已检查全部 10 个方法、图表、MathJax、实时输入、决策树、节点跳转、图谱展开/折叠/缩放，以及 74 篇知识文档的列表、搜索、KaTeX 公式和交互演示；两个模式均通过。

验证示例：ACT OR≈3.89366，独立 SE≈0.17827，CR0 SE≈0.18741；SmolVLA X²≈9.92481，精确 p≈0.022342；ACT 整体 LRT p≈0.02866；EMA 配对 p=1、差值−2 pp；ACT 位置置换（20000 次，seed=42）p≈0.07320。

## 6. 项目结构

```
engine.py                  统计计算引擎
server.py                  本地 HTTP 服务
web/index.html             页面骨架
web/style.css              视觉设计
web/app.js                 交互、图表、知识图谱、知识库目录及文章用途说明
web/data.js                方法、数学节点、关联关系、推理路径
web/examples.js            具身取放逐点计数与各方法的示例输入
web/knowledge/             内置知识库：导出文章、本地图解、图片及渲染器
web/knowledge/knowledge.css 知识库列表/阅读器布局
web/vendor/                MathJax SVG bundle 及许可证
scripts/import_sources.py  原文/图片导入与章节索引
scripts/export_mnemo_stats.py 从 Mnemosyne 实时库重导出数理统计 JSON
scripts/start_windows.ps1  Windows 启动器：查找 Python、创建 .venv、安装依赖
start_windows.bat          Windows 双击入口
start.sh                   macOS/Linux 启动器：查找 Python 3.9+、重建不兼容 .venv、装依赖、开浏览器
start_mac.command          macOS 双击入口（Terminal）
tests/                    数值、HTTP、浏览器及迁移验证
```

文章用途说明随 `app.js` 一起更新，目录使用 `data.js` 中的原始概念归属。发布新版时同步更新 `web/index.html` 中变更脚本及样式的 `v` 参数。

## 7. 统计和产品边界

本版本适用于文档给出的二元成功/失败实验，不是覆盖所有统计模型的通用平台。GEE 仅独立工作相关与未校正 CR0；Wald/卡方/似然比的渐近推断需留意样本与区块数；M7 超限不自动进行模拟；M10 依赖区块内可交换性。未验证所有极端数据和所有原文公式、图像的渲染，正式论文/业务结论仍需要独立审查。52 节点为可扩展的人工初始索引；74 篇知识文档来自 Mnemosyne 导出，交互演示是解释原理的声明式零模型/示意图，不替代论文原始实验数据。没有公网部署或用户认证。
