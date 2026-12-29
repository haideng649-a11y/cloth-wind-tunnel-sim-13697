# 参考成品说明：可交互布料风洞实验台（reference/）

## 1. 零构建离线启动
本参考成品为**零第三方运行时依赖的原生 HTML / CSS / JavaScript**，无任何 CDN、外部字体、外部图片或构建步骤：
- **方式 A（推荐，直接双击）**：在任意现代浏览器中直接打开 `reference/index.html`（完整兼容 `file://` 协议，无 ES Module 跨域拦截）。
- **方式 B（本地静态服务）**：
  ```bash
  python3 -m http.server 8088 --directory reference
  # 浏览器访问 http://127.0.0.1:8088/index.html
  ```

## 2. 浏览器最低版本要求
- Chromium / Chrome `>= 105`、Edge `>= 105`、Firefox `>= 105`、Safari `>= 16`（需支持 Canvas 2D、Pointer Events、`prefers-reduced-motion`、`:focus-visible`、`Blob` 下载）。

## 3. 模块结构与算法取舍
- `js/scene.js`：统一场景几何、三种织物面料（丝绸/棉布/帆布）、四组风场预设与色盲安全色板；字段与 `inputs/*.json` 完全一致（由 `checks/coverage.mjs` 自动比对）。
- `js/physics.js`：纯仿真内核（可在 Node.js 与浏览器中无修改运行）：
  - **积分方案**：Verlet 位置积分 + 固定子步长 `dt = 1/120 s`，与 `requestAnimationFrame` 渲染帧率完全解耦；
  - **约束求解**：结构/剪切/弯曲三类距离约束迭代投影（默认 `16` 次，可调 `4–24` 次）；当滑杆调至高迭代区间（`iterations >= 12`）时同步启用 Provot (1995) 结构弹簧应变限制（确保全工况拉伸率 `< 5%`），调至低迭代区间（`iterations <= 8`）时关闭该限制以便课堂直观对比迭代不足引起的过拉伸现象；
  - **气动风力**：对每个网格三角形计算三维面法线投影压力 + 切向表面摩阻，并结合确定性空间波动项产生自然布料波纹；
  - **空间哈希碰撞**：`cellSize = 36 px` 宽相索引 + 精确球面/风洞底面投影与切向摩擦衰减；
  - **确定性**：内置 Mulberry32 固定种子（`seed = 13697`）PRNG，杜绝 `Math.random()`，重置后逐位复现。
- `js/renderer.js`：纯 Canvas 2D 渲染层，提供织物法向明暗与形变拉伸热力图双模式、气流矢量场、碰撞球体、钉点标记及实时双曲线仪表盘。
- `js/app.js`：事件绑定、鼠标/触摸/键盘交互、CSV 一键导出、无障碍与 `prefers-reduced-motion` 降级，以及只读/确定性测试接口 `window.__clothLab`。

## 4. 已知限制
- 为保持课堂单页流畅运行，本教学实验台暂不包含布料自碰撞（self-collision）与织物撕裂（tearing），面料参数为基于公开纺织力学量级合成的教学近似值。
- 为满足逐物理步 CSV 导出行数与步数严格相等的要求，`sim.history` 在单次实验内保留全部步进采样（课堂演示通常 600–7,200 步，内存占用 < 2 MB）；长时间连续运行建议在开启新一轮实验前点击「重置 (R)」清空历史缓冲。
