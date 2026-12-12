# Robot Statistics Lab · V0.2

机器人实验统计工作台。以实验问题为入口，通过 M1–M10 反向索引数学理论。独立项目，不修改或依赖 Mnemosyne 的运行时。

## 1. 启动（Windows）

安装 Python 3.10–3.13，解压项目，双击 `start_windows.bat`。首次启动需要 pip 下载依赖；之后可离线运行。或者在项目根目录执行：

```powershell
python -m pip install -r requirements.txt
python server.py
```

打开 http://127.0.0.1:8765 。不要直接双击 web/index.html：计算需要本地 Python API。默认只绑定回环地址，本项目不含公网认证、权限控制或部署配置。

Linux/macOS 可运行 `bash start.sh`，或使用同样的 Python 命令。

## 2. 已实现功能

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
- SVG 图表、MathJax 本地公式渲染、图谱拖动、缩放、搜索定位、折叠及节点详情、JSON 导出。

统计模块使用 NumPy/SciPy/statsmodels。数据示例包含原知识库中 ACT、SmolVLA 和 EMA 比较的公开于用户原仓库的计数。未将论文报告值当成全部复算真值；M7 的双侧尾部定义以及 M9 的近似区间以本项目明示实现为准。

## 3. 迁移原始数学知识库（需在有原仓库访问权限的电脑执行一次）

当前 ZIP/ Git bundle 包含人工构建的数学索引节点及原文 GitHub 链接，但**没有包含原私有仓库完整 Markdown/图片副本**。本地导入程序可以将仓库的 12 份 Markdown 及 `assets/`、`picture/` 视觉素材复制到新网站，生成 HTML 文档和细粒度章节索引，支持本地搜索和数学公式渲染。

如果原仓库已经克隆：

```powershell
python scripts/import_sources.py "D:\\your_path\\From_12_to_200_Demonstration_and_related_math_knowledge"
```

或者本机已有 GitHub 认证时（例如 Git Credential Manager），使用：

```powershell
python scripts/import_sources.py --clone
```

导入只读取源仓库，不会修改或向 GitHub 写入任何内容。不会保存 GitHub 认证信息。生成的 `web/sources/` 默认被 `.gitignore` 忽略，以免将私有知识库意外提交到公共仓库。如果希望在独立的私有仓库中保存完整内容，可在确认仓库私有性和权限后调整忽略规则。

导入后刷新知识库页面，显示本地阅读按钮和原文章节索引。导入程序保留 Markdown 原文，同时使用安全转义的 Markdown 渲染；原始 HTML 锚点等结构不保证完全保持。原文的部分跨文档链接仍指向 GitHub。原论文 TeX、PDF 全文和二进制图片的语义节点级拆解不属于本次自动迁移。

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

已验证 12 个 unittest 测试（包括 M1–M10 示例、边界计数、与 SciPy/statsmodels 交叉验证、原文导入 fixture）、真实本地 HTTP 静态页面和 10 个 API、图谱节点/关系/路线引用一致性。

浏览器测试（需 Playwright 和 Chromium，Linux 默认 `/usr/bin/chromium`，可通过 CHROMIUM 环境变量指定实际路径）：

```bash
python -m pip install playwright
python tests/browser_smoke.py
python tests/browser_smoke.py --http
```

默认浏览器测试用 Chromium 渲染真实前端、通过进程内桥接调用真实 Python 引擎；已检查全部 10 个方法、图表、MathJax、实时输入、决策树、节点跳转、图谱展开/折叠/缩放及知识库。环境限制 Chromium 直接访问 localhost，因此 `--http` 浏览器端到端模式在交付环境未通过（浏览器网络被管理员拦截），但独立 Python HTTP 测试通过。导入程序已使用测试样例验证；原私有仓库完整导入未执行。

验证示例：ACT OR≈3.89366，独立 SE≈0.17827，CR0 SE≈0.18741；SmolVLA X²≈9.92481，精确 p≈0.022342；ACT 整体 LRT p≈0.02866；EMA 配对 p=1、差值−2 pp；ACT 位置置换（20000 次，seed=42）p≈0.07320。

## 6. 项目结构

```
engine.py                  统计计算引擎
server.py                  本地 HTTP 服务
web/index.html             页面骨架
web/style.css              视觉设计
web/app.js                 交互、图表、知识图谱
web/data.js                方法、数学节点、关联关系、推理路径
web/vendor/                MathJax SVG bundle 及许可证
scripts/import_sources.py  原文/图片导入与章节索引
 tests/                    数值、HTTP、浏览器及迁移验证
```

## 7. 统计和产品边界

本版本适用于文档给出的二元成功/失败实验，不是覆盖所有统计模型的通用平台。GEE 仅独立工作相关与未校正 CR0；Wald/卡方/似然比的渐近推断需留意样本与区块数；M7 超限不自动进行模拟；M10 依赖区块内可交换性。未验证所有极端数据和所有原文公式、图像的渲染，正式论文/业务结论仍需要独立审查。52 节点为可扩展的人工初始索引，不是对全部原文的逐段语义拆分。没有公网部署或用户认证。
