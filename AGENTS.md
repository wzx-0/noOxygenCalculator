# AGENTS.md - 项目 AI 开发准则与多端协同 SOP

本文件是《缺氧 ONI 模块产出规划器》仓库的**唯一权威 AI 开发准则**。所有在本仓库工作的 AI Agent（包括 Antigravity / Gemini、Claude、Cursor、Codex 等）均须严格遵守。

---

## 1. 仓库四端架构总览

本仓库采用**单一权威数据源（SSOT V2）+ 双轨运行包编译 + 共享业务壳层 + 多端同步**架构，同时维护 4 种运行形态：

| 端 / 形态 | 核心代码位置 | 定位与技术栈 | 构建 / 校验命令 |
| --- | --- | --- | --- |
| **① Web 端（主开发端）** | `src/`、`public/`、`tests/`、`index.html` | React 19 + TypeScript + Vite 8 (Rolldown) + Tailwind CSS；**所有功能与修复的第一落地点** | `npm run test:engine`<br>`npm run lint` / `npm run build` |
| **② 游戏内独立 Mod** | `oni-mod/OniModulePlannerMod/`、`oni-mod/OniModulePlannerMod.Tests/` | C# (`net48`) + Harmony + PLib.UI + ILRepack 单包；独立引擎与 UI，消费完整 `shared/catalog.json` | `dotnet run --project oni-mod/OniModulePlannerMod.Tests/OniModulePlannerMod.Tests.csproj`<br>`dotnet build oni-mod/OniModulePlannerMod/OniModulePlannerMod.csproj -c Release` |
| **③ 小黑盒小程序 · 手机端** | `src/components/mobile/*` + `heybox-miniapp/src/MiniApp.tsx` (`platformMode === 'mobile'`) | `@heybox/hb-sdk`（Android / iOS / OHOS）；复用 `@oni-src` 壳层与 `MobileWorkspace`（7 个按需加载移动端视图） | `npm run heybox:build` |
| **④ 小黑盒小程序 · PC 端** | `heybox-miniapp/src/MiniApp.tsx` (`platformMode === 'desktop'`) + `src/components/*` | `@heybox/hb-sdk`（Windows / macOS）；复用 `@oni-src` 壳层与 7 个桌面端业务模块，结合 `heyboxBridge` 宿主能力 | `npm run heybox:build` |
| **共享数据契约（SSOT V2）** | `shared/catalog.json`（主源）→ `shared/runtime/*`、`shared/icons-index.json`、`shared/parity-fixtures.json` | 全端配方、百科、规则表（`machineGroups` / `preferredProducers` / `naturalLeafMaterials` / `foodEnergyByMaterial`）、按需内容包、紧凑图标索引与 11 组双端数值校验基线 | `npm run export:catalog` |

> **关键架构与复用关系**：
> - **统一壳层（`src/shell/`）**：`src/App.tsx` 与 `heybox-miniapp/src/MiniApp.tsx` 均为薄宿主入口，统一复用 `src/shell/`（`stateMigrations.ts`、`colonyState.ts`、`usePlannerController.ts`、`PlannerShell.tsx`）管理跨端状态、v1.0–1.2 无损迁移、`ONI1:` 紧凑分享码、50 步工作台 Undo/Redo、防抖落盘、内容包懒加载与 7 模块按需加载。修改顶层状态、互通字段或壳层回调时，统一在 `src/shell/` 落地并核对两端宿主适配器。
> - **SSOT V2 双轨编译与小程序实文件同步**：`scripts/sync-catalog-and-icons.ts` 从唯一主源 `shared/catalog.json`（`ONI-U60-Catalog-1.2`）编译出 `shared/runtime/core-catalog.json`、`shared/runtime/graph-pack.json`、`shared/runtime/packs/industrial_rev.pack.json`（`ONI-ContentPack-1.0`）及极简运行时图标索引 `shared/icons-index.json`（~18 KB）；同时以**实文件复制（零符号链接）**同步至 `heybox-miniapp/src/shared-data/`（含扁平 `icons-index.json` ~22 KB）、`heybox-miniapp/public/i/` 以及 `oni-mod/workshop/OniModulePlanner/data/catalog.json`。`heybox-miniapp/vite.config.ts` 通过路径别名将这些拆分 JSON 路由到小程序本地实文件副本。
> - **六阶段工作台管道与可扩展机制**：`src/utils/workbenchCalc.ts` 编排 `src/utils/workbench/stages/stage1~stage6` 六阶段纯函数管道（含 30 轮自适应阻尼求解器、`solverDiagnostics` 振荡诊断、`PRE_THERMAL_CACHE` 调温增量缓存与 `ModuleContributor` 扩展钩子）；`src/data/contentPackRegistry.ts` 负责懒加载工业革命及后续外部 Mod/DLC 内容包；`src/data/plants.ts` 与 `wikiGraph.ts` 解耦以避免非图谱页面拉入图谱包。
> - **核电独立模块约束（强制）**：核电页面（`NuclearPowerModule` / `MobileNuclearView` / `nuclearCalc.ts`）保持为独立页签与独立计算模型，**禁止并入通用模块工作台**。

---

## 2. 核心开发优先级与四端同步顺序（强制执行）

除用户明确指定“只改某一端”外，所有需求开发、Bug 修复、数值调整、交互优化均须严格按以下 **4 + 1 阶段** 依次推进，**禁止跳过 Web 端直接改下游端，也禁止改完 Web 端后遗漏下游同步**：

### 阶段 1：优先修复与调整 Web 端（`src/` & `shared/`）
1. **先行落地与验证**：所有新功能、Bug 修复、计算公式改动、内容包扩展、UI/交互改进与数据契约变更，优先在根目录 Web 端完成实现与验证。
2. **SSOT V2 数据同步**：
   - 凡涉及实体、配方、规则表（`machineGroups`、`preferredProducers`、`naturalLeafMaterials`、`foodEnergyByMaterial`）、DLC、工业革命、图谱关系或实体图标（`public/icons/`）的修改，必须修改唯一数据源 `shared/catalog.json`（或 `public/icons/` 源文件），并执行：
     ```powershell
     npm run export:catalog
     ```
   - 该命令会自动校验 `machineGroup` 引用完整性、刷新 `shared/icons-manifest.json` 与紧凑 `shared/icons-index.json`、生成 `shared/runtime/*` 拆分运行包、刷新 `shared/parity-fixtures.json`（11 组场景），并实文件同步至 `heybox-miniapp/` 与 `oni-mod/workshop/OniModulePlanner/data/catalog.json`。
3. **Web 端门禁**：本阶段完成后必须通过：
   ```powershell
   npm run test:engine
   npm run lint
   npm run build
   ```
   凡修改计算引擎、求解器、内容包注册或状态迁移逻辑，须同步在 `tests/engine.test.ts` 补充回归测试。

### 阶段 2：同步到游戏内 C# Mod（`oni-mod/`）
1. **代码与契约对齐**：
   - 若本次变更涉及**计算公式、阻尼/配比规则、SSOT V2 规则字段、JSON 导入导出格式（`ONI-U60-Planner-1.1`）或核心功能逻辑**，同步更新 `oni-mod/OniModulePlannerMod/` 下对应的 `Models/`、`Engine/`、`Services/`、`UI/`（如 `CatalogModels.cs`、`WorkbenchCalculator.cs`、`ReverseBalancer.cs`）。
   - 若仅涉及静态目录/配方数据，确认 `npm run export:catalog` 已将最新 `catalog.json` 同步到 `oni-mod/workshop/OniModulePlanner/data/catalog.json`。
   - 若改动仅为纯 Web/CSS 视觉样式且 Mod 端无对应项，在汇报中明确说明“Mod 端不涉及”即可。
2. **Mod 端门禁**：凡触及 `shared/catalog.json`、`src/utils/*` 计算引擎或 `oni-mod/` 代码，必须通过：
   ```powershell
   dotnet run --project oni-mod/OniModulePlannerMod.Tests/OniModulePlannerMod.Tests.csproj
   dotnet build oni-mod/OniModulePlannerMod/OniModulePlannerMod.csproj -c Release
   ```
   确保 11 组双端数值一致性测试误差 `< 0.02` 且 Release 单包编译通过（若当前运行环境无 `dotnet` SDK，须在交付汇报中明确标注待本地 Windows 复核）。

### 阶段 3：同步到小黑盒小程序 · 手机端（`src/components/mobile/` + `src/shell/` + `MiniApp.tsx`）
1. **移动端组件同步**：
   - 检查 `src/components/mobile/MobileWorkspace.tsx` 及全部 7 个移动端视图（`MobileWikiGraphView.tsx`、`MobileProductionView.tsx`、`MobileRanchingView.tsx`、`MobileGeyserView.tsx`、`MobileNuclearView.tsx`、`MobileColonyLedgerView.tsx`、`MobileReferenceView.tsx`），确保 Web 端新增的功能、状态、求解器诊断提示、内容包加载态、撤销/重做与 Bug 修复在移动端同样生效。
   - 核对 `src/shell/PlannerShell.tsx` 传入 `MobileWorkspace` 的 props 与 `heybox-miniapp/src/MiniApp.tsx` 宿主适配一致。
2. **移动端体验约束**：
   - 保持触控热区合理（主要按钮 ≥ 36–44px）、文字清晰可读、底部安全区与抽屉面板不遮挡关键操作、窄屏（375px 起）无横向溢出。
   - 平台识别统一走 `usePlatformMode(hostPlatform)`（`src/utils/platformMode.ts`），不要散落硬编码断点判断。

### 阶段 4：同步到小黑盒小程序 · PC 端（`heybox-miniapp/src/MiniApp.tsx` + `vite.config.ts`）
1. **桌面壳层与打包配置同步**：
   - 逐项核对 `src/shell/PlannerShell.tsx`、`heybox-miniapp/src/MiniApp.tsx` 与 `heybox-miniapp/vite.config.ts`：保证 7 个桌面端业务模块、快捷键、导入导出（含 `ONI1:` 分享码）、多地图切换、主题同步与拆分运行包别名完全对齐。
   - 确认所有持久化读写走 `readScopedJson` / `writeScopedJson`（账号隔离），剪贴板与顶栏配色走 `heyboxBridge`，不依赖仅浏览器可用的弹窗或本地路径假设。
   - 兼顾小黑盒 PC 客户端可缩放窗口（`minWidth: 375` ~ `defaultWidth: 1240`）的布局稳健性。
2. **小程序端门禁（覆盖手机 + PC）**：
   ```powershell
   npm run heybox:build
   ```
   确保 `tsc --noEmit && hb-sdk build` 全部通过，且 `heybox-miniapp/` 下**零符号链接**。

### 阶段 5：同步说明文档
- 凡改动涉及目录结构、数据契约、内容包格式、同步脚本、命令、配置字段或四端能力边界，须同步更新对应的说明文档（参见第 5 节文档清单），避免文档滞后。

---

## 3. 按改动类型的同步对照表

| 改动类型 | ① Web 端 | ② Mod 端 | ③ 小程序手机端 | ④ 小程序 PC 端 | 必跑校验 |
| --- | --- | --- | --- | --- | --- |
| **配方 / 实体 / 规则表 / 图谱 / 图标数据变更** | 修改 `shared/catalog.json` 或 `public/icons/` | 运行 `export:catalog` 同步；必要时更新 `CatalogModels.cs` | 自动实文件同步拆分包与扁平图标；检查移动端展示 | 自动实文件同步；检查 `heybox-miniapp/vite.config.ts` 别名 | `export:catalog` + `test:engine` + `lint` + `build` + Mod Tests + `heybox:build` |
| **新增外部 Mod / DLC 内容包** | 按 `ONI-ContentPack-1.0` 接入 `contentPackRegistry.ts` 与编译脚本 | 评估同步至 `CatalogRepository.cs` | 经统一壳层自动按需加载；核对加载/重试提示 | 核对 `heybox-miniapp/vite.config.ts` 对应 pack 别名与分包 | `export:catalog` + `test:engine` + `lint` + `build` + Mod Tests + `heybox:build` |
| **计算引擎 / 公式 / 求解器 / 互通 JSON 变更** | 优先修改 `src/utils/*` 或 `src/shell/stateMigrations.ts` | 同步 `oni-mod/.../Engine/`、`Models/`、`Services/` | 经 `@oni-src` 复用；核对 `Mobile*View` 展示字段 | 经 `@oni-src` 复用；核对 `PlannerShell` / `MiniApp.tsx` | `export:catalog` + `test:engine` + `lint` + `build` + Mod Tests + Mod Build + `heybox:build` |
| **新功能 / 交互流程变更** | 优先在 `src/` 与 `src/shell/` 实现 | 评估并在 `oni-mod/.../UI/` 对齐对应能力 | 同步到 `src/components/mobile/` 与 `PlannerShell.tsx` | 同步 `PlannerShell.tsx` / `MiniApp.tsx` 桌面分支与快捷键 | `test:engine` + `lint` + `build` + Mod Build（如改动）+ `heybox:build` |
| **纯桌面端样式 / 排版微调** | 在 `src/components/` 修改 | 不涉及（汇报说明） | 检查是否误伤移动端共享子组件 | 确认小黑盒 PC 窗口下无遮挡/溢出 | `lint` + `build` + `heybox:build` |
| **纯移动端样式 / 触控优化** | Web 窄屏同步受益 | 不涉及（汇报说明） | 在 `src/components/mobile/` 修改并检查 `PlannerShell.tsx` | 确认不影响 PC 宽屏布局 | `lint` + `build` + `heybox:build` |

---

## 4. 协作与工程红线

1. **干活时边做边说**：
   - 动手前用一句话告诉用户接下来要做什么；
   - 之后不必每步都报，但在有新发现、切换阶段/方向、遇到卡点、或连续执行了 4–5 步工具调用时，必须简短同步进展，禁止长时间沉默。
2. **严守单一数据源（SSOT V2）**：
   - 禁止手工直接编辑任何派生或同步产物：`shared/runtime/*`、`shared/icons-index.json`、`heybox-miniapp/src/shared-data/*`、`heybox-miniapp/public/i/*`、`oni-mod/workshop/OniModulePlanner/data/catalog.json`；所有静态数据修改必须改 `shared/catalog.json` 后执行 `npm run export:catalog`。
   - 严禁在 `heybox-miniapp/` 中创建符号链接（`hb-sdk build` 要求实文件）。
3. **业务边界红线**：
   - **核电模块独立**：`NuclearPowerModule` / `MobileNuclearView` / `nuclearCalc.ts` 保持为独立页面与独立引擎，禁止并入通用模块工作台。
   - **非图谱代码禁引图谱包**：动植物基础查询统一引用 `src/data/plants.ts` / `src/data/critters.ts`，禁止在非图谱模块导入 `src/data/wikiGraph.ts`，防止首屏误拉 `graph-pack.json`。
4. **汇报四端同步结果**：
   - 每次完成任务时，在最终总结中按 **Web 端 / Mod 端 / 小程序手机端 / 小程序 PC 端** 清晰列出各端的改动与验证结果（未涉及的端或当前环境缺少工具链时明确说明）。
5. **安全与最小化变更**：
   - 不随意改动用户未要求触碰的模块；
   - 未经用户明确要求，不执行 `git push`、不执行 `npm run deploy`（向小黑盒开放平台提交审核）、不修改发布版本号或覆写线上配置。

---

## 5. 项目说明文档地图

| 文档路径 | 职责范围 | 何时需要更新 |
| --- | --- | --- |
| [AGENTS.md](./AGENTS.md) | 全仓 AI 开发准则与四端协同 SOP（本文件） | 开发流程、同步顺序、架构红线或门禁命令变更时 |
| [GEMINI.md](./GEMINI.md) | Antigravity / Gemini 快捷规则入口（继承 `AGENTS.md`） | 关键摘要规则变更时 |
| [README.md](./README.md) | 项目总览、四端目录结构、快速开始与常用命令 | 目录结构、脚本命令或四端架构变更时 |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | SSOT V2 拆分包、统一壳层、六阶段引擎、内容包注册、状态迁移与性能优化总览 | 壳层架构、引擎管道、内容包机制或打包策略变更时 |
| [docs/ANDROID_APK_GUIDE.md](./docs/ANDROID_APK_GUIDE.md) | 安卓离线 APK（Capacitor）原生适配、签名密钥与 GitHub Actions 自动发布指南 | 安卓配置、Capacitor 插件或 APK 发布工作流变更时 |
| [shared/schema-contract.md](./shared/schema-contract.md) | 四端共享数据契约（`ONI-U60-Catalog-1.2`、`ONI-ContentPack-1.0`、`icons-index.json`、互通 JSON 与 `ONI1:` 分享码） | 数据 Schema、版本号、规则字段或图标规范变更时 |
| [heybox-miniapp/README.md](./heybox-miniapp/README.md) | 小黑盒小程序（手机 + PC）架构、拆分包别名、本地调试与日常命令 | 小程序目录、平台适配、分包别名或配置变更时 |
| [heybox-miniapp/PUBLISH_AND_ICONS_GUIDE.md](./heybox-miniapp/PUBLISH_AND_ICONS_GUIDE.md) | 小黑盒工坊上架流程与实体贴图提取/扁平图标同步指南 | 上架流程、图标提取脚本或图标进度变更时 |
| [wiki/README.md](./wiki/README.md) | 游戏本体 / DLC / 工业革命 Wiki 参考数据说明 | Wiki 抽取数据更新时 |
