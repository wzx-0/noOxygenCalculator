# GEMINI.md - Project Agent Guidelines

本文件为 Antigravity / Gemini Agent 专用约束入口，完整规则继承并执行 [AGENTS.md](./AGENTS.md)。

---

## 关键指令摘要 (Quick Reference)

1. **干活时边做边说**：动手前一句话说要做什么；之后不用每步都说，有新发现、换方向、卡住，或者连着干了四五步时再说一句，沉默不行。
2. **四端开发优先级（强制顺序）**：所有功能、修复与调整默认按 **① Web 端优先 (`src/` & `shared/`) → ② 同步 Mod (`oni-mod/`) → ③ 同步小程序手机端 (`src/components/mobile/` + `src/shell/` + `MiniApp.tsx`) → ④ 同步小程序 PC 端 (`PlannerShell.tsx` + `MiniApp.tsx` + `heybox-miniapp/vite.config.ts`)** 依次推进，并跑通 `npm run test:engine`、`npm run lint`、`npm run build`、Mod 测试/构建与 `npm run heybox:build`。
3. **单一数据源（SSOT V2）**：只改 `shared/catalog.json` 或 `public/icons/`，随后统一运行 `npm run export:catalog` 编译拆分运行包（`shared/runtime/*`、`icons-index.json`）与 11 组校验基线并同步全端；禁止手改任何下游派生/同步产物，禁止在 `heybox-miniapp/` 使用符号链接。
4. **本地反编译资产（默认优先查阅，排除 Git）**：核对游戏数值/机制默认查 `scratch/decomp_latest/`；补全或校验图标默认从 `scratch/ONI_Icons_Export/` 取原生图转制至 `public/icons/`（96×96 WebP）。两者均位于 `.gitignore` 的 `scratch/` 下，禁止提交。
5. **架构红线**：核电页面（`NuclearPowerModule` / `MobileNuclearView` / `nuclearCalc.ts`）保持独立页面，不并入通用模块工作台；非图谱模块统一从 `src/data/plants.ts` 读取植物数据，不直接引入 `wikiGraph.ts`。
6. **收尾汇报**：交付时按四端列出改动与验证状态；如有架构、契约或命令变更，同步更新相关说明文档。

> 详细规范、改动对照表与标准操作规程 (SOP) 见 [AGENTS.md](./AGENTS.md)。
