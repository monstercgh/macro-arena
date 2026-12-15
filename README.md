# Macro Arena · 五维宏观交易员圆桌历史复盘实验室

一套零外部依赖的独立投研历史复盘与游戏化训练终端（支持本地 `node server.js` 与 **GitHub Pages 纯静态零后端部署**），覆盖移动端（375px–430px iPhone 吸底导航与触摸查数）与桌面端，用于训练宏观与大宗商品直觉、验证不同流派策略框架的边界与盲区。

## 核心机制
- **🎲 历史盲盒 + 期内路径体检 (MAE / MFE)**：从 5 年 × 4 品种（COMEX 黄金 / COMEX 铜 / COMEX 白银 / NYMEX WTI 原油）真实官方数据中抽取切片并遮蔽日期；开奖时除 4 周 / 6 周终局收益率外，同步计算 1–4 周最大不利回撤（MAE）、最大有利浮盈（MFE）及路径预警。
- **🚨 强制改判/证伪条件 (Anti-Lazy Guard)**：盲盒开奖与当下实战入账均需填写 ≥ 6 字可观测改判/证伪条件（内置 5 个手机端单手快捷芯片），并完整沉淀至战绩本、Markdown 导出及 **Astra 四维错因审计** AI 复盘包。
- **🏛️ 五维 MacroVoices 圆桌会诊**：`Ole Hansen (COT 筹码)` × `Joseph Wang (Fed H.4.1 / TIPS / SOFR 管道)` × `Darius Dale (42 Macro GIP)` × `CTA 趋势流` × `Greer & Donnelly (交易台战术)`。
- **🕰️ 5 年全景时间轴复盘**：261 周完整走势 + 一键遮蔽未来 + `+1周` 步进播放，逐周无前瞻同步刷新圆桌判词。
- **📡 当下实战区 & 📒 战绩与大神竞技场**：追踪当下押注浮盈、MAE/MFE 与 5 年同台胜率矩阵；支持 Markdown 导出与 JSON 跨设备备份/恢复。

## 模式一：本地 Node.js 运行（完整读写 `data/journal.json`）
1. 直接双击 `start.bat`（自动启动服务并打开 `http://127.0.0.1:3890`）；
2. 或在终端执行：
   ```powershell
   cd E:\Antigravity\macro-arena
   node server.js
   ```
3. 手动刷新最新官方数据（网页右上角也内置了一键刷新按钮）：
   ```powershell
   node scripts/fetch-data.js
   ```

## 模式二：纯前端静态打包与 GitHub Pages 部署（零后端运行）
1. 生成纯前端静态站点至 `docs/` 目录（零外部依赖，将 `analysts/*.js` 与 `StaticApiEngine` 打包为 `docs/static-engine.js`，战绩本持久化在浏览器 `localStorage` 并支持 JSON 备份同步）：
   ```bash
   node scripts/build-static.js
   ```
2. 在 GitHub 仓库 `Settings -> Pages` 中将 Build and deployment Source 设为 `Deploy from a branch`，Branch 选择 `main` / `/docs` 即可上线（支持子路径部署，如 `https://<user>.github.io/macro-arena/`）。
3. **自动周更工作流**：内置 `.github/workflows/update-data.yml`，每周六 `06:00 UTC`（CFTC 周五周报公布后）自动执行 `node scripts/fetch-data.js && node scripts/build-static.js` 并提交更新后的 `data/market_data.json` 与 `docs/`，也支持在 Actions 页面手动 `workflow_dispatch` 触发。

## 添加新大神
参考 `analysts/README.md`，在 `analysts/` 新增插件文件并在 `analysts/registry.js` 注册后，重新运行 `node scripts/build-static.js` 即可同步至静态版。
