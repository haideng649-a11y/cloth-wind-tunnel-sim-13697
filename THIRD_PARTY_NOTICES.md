# 第三方组件与版权声明（THIRD_PARTY_NOTICES.md）

- **运行时第三方依赖数量**：`0`（参考成品 `reference/` 为 100% 原生零依赖 HTML / CSS / JavaScript，未引入任何第三方 JS 库、CSS 框架、外部字体、图标库或 CDN 资源）。
- **验证脚本运行依赖**：
  - `checks/*.mjs` 与 `scripts/generate_baseline.mjs` 仅使用 Node.js 内置标准库（`node:fs`、`node:path`、`node:crypto`、`node:module`、`node:url`、`node:os`、`node:child_process`），零外部 npm 包。
  - `checks/browser_e2e.py`（可选浏览器端到端检查）使用评测环境本地预装的 Python 3 与 Playwright Chromium（遵循 Apache-2.0 协议，未将任何第三方浏览器二进制文件打包入本仓库）。
- **第三方素材与专利声明**：本仓库不包含任何第三方版权图片、音视频、专有数据集或受限商业代码。
