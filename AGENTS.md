# AGENTS.md - 项目 AI 开发准则与多端协同 SOP

本文件是《缺氧 ONI 模块产出规划器》仓库的**唯一权威 AI 开发准则**。所有在本仓库工作的 AI Agent（包括 Antigravity / Gemini、Claude、Cursor、Codex 等）均须严格遵守。

---

## 1. 仓库四端架构总览

本仓库采用**单一权威数据源（SSOT）+ 多端复用/同步**架构，同时维护 4 种运行形态：

| 端 / 形态 | 核心代码位置 | 定位与技术栈 | 构建 / 校验命令 |
| --- | --- | --- | --- |
| **① Web 端（主开发端）** | `src/`、`public/`、`index.html` | React 19 + TypeScript + Vite + Tailwind CSS；**所有功能与修复的第一落地点** | `npm run lint` / `npm run build` |
| **② 游戏内独立 Mod** | `oni-mod/OniModulePlannerMod/`、`oni-mod/OniModulePlannerMod.Tests/` | C# (`net48`) + Harmony + PLib.UI + ILRepack 单包；独立引擎与 UI，消费 `shared/catalog.json` | `dotnet run --project oni-mod/OniModulePlannerMod.Tests/OniModulePlannerMod.Tests.csproj`<br>`dotnet build oni-mod/OniModulePlannerMod/OniModulePlannerMod.csproj -c Release` |
| **③ 小黑盒小程序 · 手机端** | `src/components/mobile/*` + `heybox-miniapp/src/MiniApp.tsx` (`platformMode === 'mobile'`) | `@heybox/hb-sdk`（Android / iOS / OHOS）；复用 `@oni-src` 逻辑与 `MobileWorkspace` 移动端工作台 | `npm run heybox:build` |
| **④ 小黑盒小程序 · PC 端** | `heybox-miniapp/src/MiniApp.tsx` (`platformMode === 'desktop'`) + `src/components/*` | `@heybox/hb-sdk`（Windows / macOS）；复用 `@oni-src` 桌面组件，结合 `heyboxBridge` 宿主能力 | `npm run heybox:build` |
| **共享数据契约（SSOT）** | `shared/catalog.json`、`shared/icons-manifest.json`、`shared/parity-fixtures.json` | 全端配方、百科、实体图标清单与双端数值校验基线 | `npm run export:catalog` |

> **关键代码复用关系**：
> - `heybox-miniapp` 通过 `vite.config.ts` 的 `@oni-src` 别名直接引用根目录 `src/`；同时通过 `scripts/sync-catalog-and-icons.ts` 将 `shared/*.json` 与 `public/icons/` 以**实文件复制（零符号链接）**的方式同步到 `heybox-miniapp/src/shared-data/` 与 `heybox-miniapp/public/icons/`。
> - `heybox-miniapp/src/MiniApp.tsx` 与根目录 `src/App.tsx` 均作为薄宿主入口，复用统一的 `src/shell/`（`colonyState.ts`、`usePlannerController.ts`、`PlannerShell.tsx`）管理状态、持久化防抖与懒加载布局；修改顶层状态、互通字段或业务组件 props 时，统一在 `src/shell/` 落地并同步核对两端宿主适配器。

---

## 2. 核心开发优先级与四端同步顺序（强制执行）

除用户明确指定“只改某一端”外，所有需求开发、Bug 修复、数值调整、交互优化均须严格按以下 **4 + 1 阶段** 依次推进，**禁止跳过 Web 端直接改下游端，也禁止改完 Web 端后遗漏下游同步**：

### 阶段 1：优先修复与调整 Web 端（`src/` & `shared/`）
1. **先行落地与验证**：所有新功能、Bug 修复、计算公式改动、UI/交互改进与数据契约变更，优先在根目录 Web 端完成实现与验证。
2. **SSOT 数据同步**：
   - 凡涉及实体、配方、DLC、工业革命、图谱关系或实体图标（`public/icons/`）的修改，必须修改唯一数据源 `shared/catalog.json`（或图标源文件），并执行：
     ```powershell
     npm run export:catalog
     ```
   - 该命令会自动刷新 `shared/icons-manifest.json`、`shared/parity-fixtures.json`，并将数据和图标实文件同步至 `heybox-miniapp/` 与 `oni-mod/workshop/OniModulePlanner/data/catalog.json`。
3. **Web 端门禁**：本阶段完成后必须通过：
   ```powershell
   npm run lint
   npm run build
   ```

### 阶段 2：同步到游戏内 C# Mod（`oni-mod/`）
1. **代码与契约对齐**：
   - 若本次变更涉及**计算公式、配比规则、数据字段、JSON 导入导出格式（`ONI-U60-Planner-1.1`）或核心功能逻辑**，同步更新 `oni-mod/OniModulePlannerMod/` 下对应的 `Models/`、`Engine/`、`Services/`、`UI/`。
   - 若仅涉及静态目录/配方数据，确认 `npm run export:catalog` 已将最新 `catalog.json` 同步到 `oni-mod/workshop/OniModulePlanner/data/catalog.json`。
   - 若改动仅为纯 Web/CSS 视觉样式且 Mod 端无对应项，在汇报中明确说明“Mod 端不涉及”即可。
2. **Mod 端门禁**：凡触及 `shared/catalog.json`、`src/utils/*` 计算引擎或 `oni-mod/` 代码，必须通过：
   ```powershell
   dotnet run --project oni-mod/OniModulePlannerMod.Tests/OniModulePlannerMod.Tests.csproj
   dotnet build oni-mod/OniModulePlannerMod/OniModulePlannerMod.csproj -c Release
   ```
   确保双端数值一致性测试误差 `< 0.02` 且 Release 单包编译通过。

### 阶段 3：同步到小黑盒小程序 · 手机端（`src/components/mobile/` + `MiniApp.tsx` 移动端路径）
1. **移动端组件同步**：
   - 检查 `src/components/mobile/MobileWorkspace.tsx` 及 6 个移动端视图（`MobileWikiGraphView.tsx`、`MobileProductionView.tsx`、`MobileRanchingView.tsx`、`MobileGeyserView.tsx`、`MobileColonyLedgerView.tsx`、`MobileReferenceView.tsx`），确保 Web 端新增的功能、状态、筛选项、Bug 修复在移动端同样生效，不出现“桌面端修了、手机端还坏着或缺失入口”。
   - 核对 `heybox-miniapp/src/MiniApp.tsx` 传入 `MobileWorkspace` 的 props 与 `SavedColonyState` 字段，确保与 `src/App.tsx` 一致。
2. **移动端体验约束**：
   - 保持触控热区合理（主要按钮 ≥ 36–44px）、文字清晰可读、底部安全区与抽屉面板不遮挡关键操作、窄屏（375px 起）无横向溢出。
   - 平台识别统一走 `usePlatformMode(hostPlatform)`（`src/utils/platformMode.ts`），不要散落硬编码断点判断。

### 阶段 4：同步到小黑盒小程序 · PC 端（`heybox-miniapp/src/MiniApp.tsx` 桌面端路径）
1. **桌面壳层同步**：
   - 逐项核对 `heybox-miniapp/src/MiniApp.tsx` 与根目录 `src/App.tsx` 的桌面端渲染分支（`Sidebar`、`TopControlBar`、6 个业务模块、`ExportImportModal`），保证状态结构、回调函数、导入导出、多地图切换与主题同步完全对齐。
   - 确认所有持久化读写走 `readScopedJson` / `writeScopedJson`（账号隔离），剪贴板与顶栏配色走 `heyboxBridge`，不依赖仅浏览器可用的弹窗或本地路径假设。
   - 兼顾小黑盒 PC 客户端可缩放窗口（`minWidth: 375` ~ `defaultWidth: 1240`）的布局稳健性。
2. **小程序端门禁（覆盖手机 + PC）**：
   ```powershell
   npm run heybox:build
   ```
   确保 `tsc --noEmit && hb-sdk build` 全部通过，且 `heybox-miniapp/` 下无符号链接。

### 阶段 5：同步说明文档
- 凡改动涉及目录结构、数据契约、同步脚本、命令、配置字段或四端能力边界，须同步更新对应的说明文档（参见第 5 节文档清单），避免文档滞后。

---

## 3. 按改动类型的同步对照表

| 改动类型 | ① Web 端 | ② Mod 端 | ③ 小程序手机端 | ④ 小程序 PC 端 | 必跑校验 |
| --- | --- | --- | --- | --- | --- |
| **配方 / 实体 / 图谱 / 图标数据变更** | 修改 `shared/catalog.json` 或 `public/icons/` | 运行 `export:catalog` 同步；必要时更新 `CatalogModels.cs` | 自动实文件同步；检查移动端展示 | 自动实文件同步；检查 PC 端展示 | `export:catalog` + `lint` + `build` + Mod Tests + `heybox:build` |
| **计算引擎 / 公式 / 互通 JSON 变更** | 优先修改 `src/utils/*` | 同步 `oni-mod/.../Engine/` 与 `Models/` | 经 `@oni-src` 复用；核对 `Mobile*View` 展示字段 | 经 `@oni-src` 复用；核对 `MiniApp.tsx` 状态字段 | `export:catalog` + `lint` + `build` + Mod Tests + Mod Build + `heybox:build` |
| **新功能 / 交互流程变更** | 优先在 `src/` 实现 | 评估并在 `oni-mod/.../UI/` 对齐对应能力 | 同步到 `src/components/mobile/` 与 `MiniApp.tsx` | 同步 `MiniApp.tsx` 桌面分支与 props | `lint` + `build` + Mod Build（如改动）+ `heybox:build` |
| **纯桌面端样式 / 排版微调** | 在 `src/components/` 修改 | 不涉及（汇报说明） | 检查是否误伤移动端共享子组件 | 确认小黑盒 PC 窗口下无遮挡/溢出 | `lint` + `build` + `heybox:build` |
| **纯移动端样式 / 触控优化** | Web 窄屏同步受益 | 不涉及（汇报说明） | 在 `src/components/mobile/` 修改并检查 `MiniApp.tsx` | 确认不影响 PC 宽屏布局 | `lint` + `build` + `heybox:build` |

---

## 4. 协作与工程红线

1. **干活时边做边说**：
   - 动手前用一句话告诉用户接下来要做什么；
   - 之后不必每步都报，但在有新发现、切换阶段/方向、遇到卡点、或连续执行了 4–5 步工具调用时，必须简短同步进展，禁止长时间沉默。
2. **严守单一数据源（SSOT）**：
   - 禁止手工直接编辑 `heybox-miniapp/src/shared-data/*` 或 `oni-mod/workshop/OniModulePlanner/data/catalog.json`，必须改 `shared/catalog.json` 后通过 `npm run export:catalog` 同步。
   - 严禁在 `heybox-miniapp/` 中创建符号链接（`hb-sdk build` 要求实文件）。
3. **汇报四端同步结果**：
   - 每次完成任务时，在最终总结中按 **Web 端 / Mod 端 / 小程序手机端 / 小程序 PC 端** 清晰列出各端的改动与验证结果（未涉及的端明确标注“不涉及及原因”）。
4. **安全与最小化变更**：
   - 不随意改动用户未要求触碰的模块；
   - 未经用户明确要求，不执行 `git push`、不执行 `npm run deploy`（向小黑盒开放平台提交审核）、不修改发布版本号或覆写线上配置。

---

## 5. 项目说明文档地图

| 文档路径 | 职责范围 | 何时需要更新 |
| --- | --- | --- |
| [AGENTS.md](./AGENTS.md) | 全仓 AI 开发准则与四端协同 SOP（本文件） | 开发流程、同步顺序或门禁命令变更时 |
| [GEMINI.md](./GEMINI.md) | Antigravity / Gemini 快捷规则入口（继承 `AGENTS.md`） | 关键摘要规则变更时 |
| [README.md](./README.md) | 项目总览、四端目录结构、快速开始与常用命令 | 目录结构、脚本命令或四端架构变更时 |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | 四端共享壳层、计算引擎分层、懒加载分包与性能优化总览 | 壳层架构、引擎模块拆分或打包优化策略变更时 |
| [shared/schema-contract.md](./shared/schema-contract.md) | 四端共享数据契约（`catalog.json`、`icons-manifest.json`、互通 JSON） | 数据 Schema、版本号或图标规范变更时 |
| [heybox-miniapp/README.md](./heybox-miniapp/README.md) | 小黑盒小程序（手机 + PC）架构、本地调试与日常命令 | 小程序目录、平台适配或配置变更时 |
| [heybox-miniapp/PUBLISH_AND_ICONS_GUIDE.md](./heybox-miniapp/PUBLISH_AND_ICONS_GUIDE.md) | 小黑盒工坊上架流程与实体贴图提取/同步指南 | 上架流程、图标提取脚本或图标进度变更时 |
| [wiki/README.md](./wiki/README.md) | 游戏本体 / DLC / 工业革命 Wiki 参考数据说明 | Wiki 抽取数据更新时 |
