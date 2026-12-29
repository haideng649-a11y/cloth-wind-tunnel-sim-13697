# 可交互布料风洞实验台（Cloth Wind-Tunnel Simulation Lab · Order #13697）

- **任务编号与场景**：ClawHunt `#13697` · `B1 Visual Coding · 物理与工程仿真 · 布料模拟 · 专家`
- **选题一句话**：一面旗帜/窗帘布料在可调风速、风向与重力下真实飘动，支持丝绸/棉布/帆布物理参数对照、拖拽布角、钉住/解除任意点、放置与拖动空间哈希碰撞球、形变拉伸热力着色、实时机械能与形变曲线及确定性 CSV 实验记录导出。
- **运行方式**：零第三方运行时依赖，纯原生 HTML/CSS/JS，双击 `reference/index.html`（`file://` 离线即跑）或本地静态服务均可无报错运行。

## 目录结构（四部分齐全 + 验证证据）

```text
cloth-wind-tunnel-sim-13697/
├── README.md                    # 本说明文档与复验指南
├── LICENSES.md                  # 逐文件来源与 MIT/CC0 授权（覆盖 AI 训练与改写）
├── SOURCES.md                   # 算法原理与教学参数来源说明
├── THIRD_PARTY_NOTICES.md       # 零第三方运行时依赖声明
├── versions.txt                 # 运行环境、Node LTS 与双架构离线清单
├── brief/                       # [部分 1] 原始需求（三轮真实委托演进 + 变更单 + 需求映射）
├── inputs/                      # [部分 2] 输入素材（面料/风场/色板 JSON、场景规格、SVG 线框、基线 CSV）
├── reference/                   # [部分 3] 可运行参考成品（零依赖离线 HTML/CSS/JS + 构建说明）
├── rubric/                      # [部分 4] 三栏二元可判定评分表 RUBRIC.md + 确定性基线哈希
├── checks/                      # 独立只读自动化判分脚本（E01–E06 + 6 故障变体杀伤 + 浏览器 E2E）
├── scripts/                     # 基线可重生成脚本与一键全量复验脚本
├── evidence/                    # 实跑日志与对照截图
└── audit/                       # 合规扫描脚本与冻结 SHA256 清单
```

## 快速启动与一键离线复验

### 1. 打开参考成品
- **零构建双击**：直接用 Chrome / Edge / Firefox / Safari 打开 `reference/index.html`。
- **本地静态服务**：
  ```bash
  python3 -m http.server 8088 --directory reference
  ```

### 2. 独立复验（全离线、零外部 npm 依赖）
```bash
# 逐项运行 E01–E06 及反作弊变体测试
node checks/structure.mjs
node checks/coverage.mjs
node checks/metrics.mjs
node checks/licenses.mjs
node checks/independence.mjs
node checks/mutants.mjs
node scripts/generate_baseline.mjs --check

# 离线无头浏览器（file:// + http:// + 交互 + 无障碍 + 截图）
python3 checks/browser_e2e.py

# 合规零隐私/零外链扫描
python3 audit/check_compliance.py

# 或一键执行全部验证
bash scripts/run_all_checks.sh
```

## 与原题 5 条验收标准 1:1 映射
1. **四部分齐全一目录** → `E01` (`node checks/structure.mjs`)
2. **干净环境启动、逐条对应、可交付** → `E02` (`python3 checks/browser_e2e.py`) + `E03` (`node checks/coverage.mjs`)
3. **Rubric 视觉/功能/定量可判定** → `rubric/RUBRIC.md` + `E04` (`node checks/metrics.mjs`) + `node checks/mutants.mjs`
4. **来源与授权覆盖训练并允许改写** → `E05` (`node checks/licenses.mjs`) + `LICENSES.md` + `audit/check_compliance.py`
5. **指定场景题型、不重复** → `E06` (`node checks/independence.mjs`)
