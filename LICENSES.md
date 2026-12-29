# 素材来源与授权声明（LICENSES.md）

## 总授权条款（覆盖 AI 模型训练、评测与改写加工）
本仓库内全部代码文件采用 **MIT License**，全部文档、配置数据、矢量图、合成基线 CSV 及自动化生成的验证日志与对照截图采用 **CC0-1.0 Universal** 授权。作者明确授予客户及下游使用方永久、免版税、全球范围的权利：**完整覆盖 AI 模型训练与评测，并允许自由复制、分发、改写加工与衍生构建**。

本仓库**不包含**任何真实生产数据、有效凭证、个人隐私信息（PII）或无权对外交付的第三方内容。

## 逐文件来源与授权登记表

| 文件路径 | 来源说明 | 许可证 | 训练/评测/改写授权 |
| :--- | :--- | :--- | :--- |
| `README.md` | 本任务原创撰写 | CC0-1.0 | 允许（全覆盖） |
| `LICENSES.md` | 本任务原创撰写 | CC0-1.0 | 允许（全覆盖） |
| `SOURCES.md` | 本任务原创撰写 | CC0-1.0 | 允许（全覆盖） |
| `THIRD_PARTY_NOTICES.md` | 本任务原创撰写 | CC0-1.0 | 允许（全覆盖） |
| `versions.txt` | 本任务原创环境说明 | CC0-1.0 | 允许（全覆盖） |
| `brief/README.md` | 本任务原创脱敏委托总览 | CC0-1.0 | 允许（全覆盖） |
| `brief/round1_initial_brief.md` | 本任务原创第 1 轮委托书 | CC0-1.0 | 允许（全覆盖） |
| `brief/round2_change_order.md` | 本任务原创第 2 轮变更单 | CC0-1.0 | 允许（全覆盖） |
| `brief/round3_change_order.md` | 本任务原创第 3 轮变更单 | CC0-1.0 | 允许（全覆盖） |
| `brief/requirements_map.json` | 本任务原创需求映射表 | CC0-1.0 | 允许（全覆盖） |
| `inputs/materials.json` | 公开纺织力学量级合成教学近似参数 | CC0-1.0 | 允许（全覆盖） |
| `inputs/wind.json` | 本任务原创参数化风场剖面 | CC0-1.0 | 允许（全覆盖） |
| `inputs/palette.json` | 基于公开 Okabe-Ito 色盲安全原则自配色板 | CC0-1.0 | 允许（全覆盖） |
| `inputs/scene.md` | 本任务原创物理与几何规格 | CC0-1.0 | 允许（全覆盖） |
| `inputs/wireframe.svg` | 本任务原创自绘 SVG 界面线框图 | CC0-1.0 | 允许（全覆盖） |
| `inputs/reference.csv` | 由 `scripts/generate_baseline.mjs` 确定性合成 | CC0-1.0 | 允许（全覆盖） |
| `reference/README.md` | 本任务原创参考成品说明 | CC0-1.0 | 允许（全覆盖） |
| `reference/index.html` | 本任务原创零依赖 HTML | MIT | 允许（全覆盖） |
| `reference/styles.css` | 本任务原创零依赖样式表 | MIT | 允许（全覆盖） |
| `reference/js/scene.js` | 本任务原创场景与预设数据模块 | MIT | 允许（全覆盖） |
| `reference/js/physics.js` | 本任务原创 Verlet 布料物理与碰撞内核 | MIT | 允许（全覆盖） |
| `reference/js/renderer.js` | 本任务原创 Canvas 2D 与曲线渲染器 | MIT | 允许（全覆盖） |
| `reference/js/app.js` | 本任务原创交互控制器与导出模块 | MIT | 允许（全覆盖） |
| `rubric/RUBRIC.md` | 独立盲写三栏二元可判定评分表 | CC0-1.0 | 允许（全覆盖） |
| `rubric/baseline_hashes.json` | 由 `scripts/generate_baseline.mjs` 确定性合成 | CC0-1.0 | 允许（全覆盖） |
| `checks/structure.mjs` | 本任务原创结构完整性检查脚本 | MIT | 允许（全覆盖） |
| `checks/coverage.mjs` | 本任务原创需求覆盖与数据一致性检查脚本 | MIT | 允许（全覆盖） |
| `checks/metrics.mjs` | 独立盲写物理定量门槛判分脚本 | MIT | 允许（全覆盖） |
| `checks/licenses.mjs` | 本任务原创授权登记检查脚本 | MIT | 允许（全覆盖） |
| `checks/independence.mjs` | 本任务原创场景独立性与跨单哈希去重检查脚本 | MIT | 允许（全覆盖） |
| `checks/mutants.mjs` | 独立盲写 6 故障变体反作弊杀伤脚本 | MIT | 允许（全覆盖） |
| `checks/browser_e2e.py` | 本任务原创离线无头浏览器端到端检查脚本 | MIT | 允许（全覆盖） |
| `scripts/generate_baseline.mjs` | 本任务原创基线确定性重生成脚本 | MIT | 允许（全覆盖） |
| `scripts/freeze_audit_index.mjs` | 本任务原创证据与全量文件 SHA256 冻结脚本 | MIT | 允许（全覆盖） |
| `scripts/run_all_checks.sh` | 本任务原创一键全量复验入口脚本 | MIT | 允许（全覆盖） |
| `audit/check_compliance.py` | 本任务原创合规与零隐私扫描脚本 | MIT | 允许（全覆盖） |
| `audit/index.json` | 由 `scripts/freeze_audit_index.mjs` 生成的全仓 SHA256 清单 | CC0-1.0 | 允许（全覆盖） |
| `evidence/E01_structure.log` | 本任务自检脚本实跑输出日志 | CC0-1.0 | 允许（全覆盖） |
| `evidence/E02_browser_e2e.log` | 本任务离线浏览器端到端实跑输出日志 | CC0-1.0 | 允许（全覆盖） |
| `evidence/E03_coverage.log` | 本任务需求覆盖率与数据一致性实跑输出日志 | CC0-1.0 | 允许（全覆盖） |
| `evidence/E04_metrics.log` | 本任务物理定量门槛实跑输出日志 | CC0-1.0 | 允许（全覆盖） |
| `evidence/E05_licenses.log` | 本任务授权登记自检实跑输出日志 | CC0-1.0 | 允许（全覆盖） |
| `evidence/E06_independence.log` | 本任务独立去重自检实跑输出日志 | CC0-1.0 | 允许（全覆盖） |
| `evidence/baseline_parity.log` | 本任务基线确定性重生成校验日志 | CC0-1.0 | 允许（全覆盖） |
| `evidence/mutants.log` | 本任务 6 故障变体杀伤验证日志 | CC0-1.0 | 允许（全覆盖） |
| `evidence/compliance.log` | 本任务合规与零隐私扫描日志 | CC0-1.0 | 允许（全覆盖） |
| `evidence/screenshots/V01.png` | `checks/browser_e2e.py --capture` 实拍 V01 对照截图 | CC0-1.0 | 允许（全覆盖） |
| `evidence/screenshots/V02.png` | `checks/browser_e2e.py --capture` 实拍 V02 对照截图 | CC0-1.0 | 允许（全覆盖） |
| `evidence/screenshots/V03.png` | `checks/browser_e2e.py --capture` 实拍 V03 对照截图 | CC0-1.0 | 允许（全覆盖） |
| `evidence/screenshots/V04.png` | `checks/browser_e2e.py --capture` 实拍 V04 移动端全页截图 | CC0-1.0 | 允许（全覆盖） |
| `evidence/screenshots/V05.png` | `checks/browser_e2e.py --capture` 实拍 V05 热力图与键盘焦点截图 | CC0-1.0 | 允许（全覆盖） |
