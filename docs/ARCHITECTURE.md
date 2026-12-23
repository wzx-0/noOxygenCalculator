# 系统架构与性能优化总览（ARCHITECTURE）

本文档说明《缺氧 ONI 模块产出规划器》的四端代码架构、共享壳层设计、计算引擎分层以及渲染与打包性能优化方案。

---

## 1. 四端协同与 SSOT V2 架构

本仓库以 **单一权威数据源（SSOT V2）+ 双轨运行包编译 + 共享业务层 + 轻量宿主适配器** 支撑 4 种运行形态：

```
shared/catalog.json (SSOT V2: ONI-U60-Catalog-1.2)
  │
  ├── npm run export:catalog (scripts/sync-catalog-and-icons.ts + export-shared-catalog.ts)
  │     ├──► shared/runtime/core-catalog.json          (首屏原版 + 官方 DLC 核心数据，约 430 KB)
  │     ├──► shared/runtime/graph-pack.json            (关系导图预设与扩展边，进图谱按需加载)
  │     ├──► shared/runtime/packs/industrial_rev.pack.json (工业革命独立内容包，勾选时懒加载)
  │     ├──► shared/runtime/bp-atlas-map.json          (蓝图图集坐标表，随 blueprint-studio 懒加载)
  │     ├──► shared/icons-index.json                   (紧凑图集索引 mode: 'atlas'，整数槽位换算坐标)
  │     ├──► shared/parity-fixtures.json               (15 场景 C# / TS 数值一致性基线 < 0.02)
  │     ├──► oni-mod/workshop/OniModulePlanner/data/catalog.json  (C# Mod 完整目录向后兼容)
  │     └──► heybox-miniapp/src/shared-data/ & public/a/          (6 张无损 WebP 图集实文件复制，零符号链接)

src/                                               (Web 与小程序共享业务层)
  ├── data/          核心目录、独立植物表(plants.ts)、可扩展内容包注册中心(contentPackRegistry.ts)与 DLC 缓存查询层
  ├── utils/         计算引擎（calc/* 领域模块、workbench/stages/* 六阶段纯函数管道、blueprint/* 蓝图几何/房间/5档电网引擎、reverseBalance.ts）
  ├── shell/         跨宿主统一壳层（stateMigrations.ts、colonyState.ts、usePlannerController.ts、PlannerShell.tsx）
  ├── components/    桌面端业务模块 + 领域子组件（核电 NuclearPowerModule 保持独立页面与独立引擎；蓝图设计器 BlueprintDesignerModule 按需懒加载）
  └── components/mobile/  移动端工作台（MobileWorkspace + 8 个按需加载视图，含触控蓝图预览 MobileBlueprintView）

宿主薄入口：
  ├── src/App.tsx                    Web 与安卓 APK 宿主适配（localStorage + 运行时隔离的 capacitorBridge 原生能力）
  ├── heybox-miniapp/src/MiniApp.tsx (~85 行)  小黑盒宿主适配（heyboxBridge 账号隔离/剪贴板/顶栏配色）
  └── oni-mod/OniModulePlannerMod/             游戏内独立 C# Mod（兼容 ONI-U60-Planner-1.1 与 ONI-U60-Catalog-1.2）
```

> **本地参考资产（`.gitignore` 已通过 `scratch/` 排除提交）**：
> - `scratch/decomp_latest/`：ONI 最新反编译 C# 源码，核对配方/数值/状态机逻辑时默认优先查阅。
> - `scratch/ONI_Icons_Export/`：ONI 全量导出原生图标包（`all_by_prefab/`、`matched/`、`export_report.json`），补全图标时默认从此取图；其他电脑无 `scratch/` 时也可先跑 `npm run atlas:unpack` 从仓库内**无损 WebP 图集**解包查看，再把新增/修改图片放入 `scratch/icon-staging/` 后执行 `npm run atlas:add`（零代际损耗合入 `public/a/` 并同步全端）。

---

## 2. 统一应用壳层与状态演进（`src/shell/`）

为了彻底消除 Web 端（`src/App.tsx`）与小黑盒端（`heybox-miniapp/src/MiniApp.tsx`）之间的状态与布局重复代码，顶层壳层分为四部分：

| 文件 | 职责 |
| --- | --- |
| `src/shell/stateMigrations.ts` | 版本化状态迁移管道（`v1.0 → v1.1 → v1.2` 无损迁移，含多地图 `maps[*].buildings` 旧 ID 迁移）、压缩蓝图分享码（`ONI2:` deflate-raw + 向后兼容 `ONI1:`）与兼容解析器 |
| `src/shell/moduleHistoryReducer.ts` | 原子化 50 步工作台 Undo/Redo 纯函数 reducer，兼容 React 19 StrictMode 与并发过渡 |
| `src/shell/colonyState.ts` | 跨端共享状态模型 `SavedColonyState`、互通 JSON 协议、读取净化（`sanitizeLoadedColonyState`）、JSON 序列化与养殖模块一键建表工具 |
| `src/shell/usePlannerController.ts` | 统一状态控制器，内置 300ms 防抖自动保存、原子 50 步 Undo/Redo、`ContentPackRegistry` 懒加载订阅、关系导图按需动态导入以及 `ONI2:` 分享码导出 |
| `src/shell/PlannerShell.tsx` | 统一 UI 布局与平台分流壳层：移动端懒加载 `MobileWorkspace`，桌面端按需懒加载 7 个独立业务模块（含独立核电页面 `NuclearPowerModule`）并支持 `Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z` 快捷键 |

> 新增或修改全局状态、跨模块回调或互通 JSON 字段时，只需在 `src/shell/` 维护一处，Web 桌面/窄屏与小黑盒手机/PC 四种形态同步生效。

---

## 3. 计算引擎分层、六阶段管道与可扩展机制

### 3.1 领域拆分（100% 向后兼容导出）

- **通用计算引擎**（`src/utils/calculations.ts` 作为稳定 Barrel 导出）：
  - `src/utils/calc/recipeResolver.ts`：建筑多阶段 / 燃料 / 随机产出模式解析与速率格式化
  - `src/utils/calc/critterMetrics.ts`：小动物代谢、拥挤/空间、产蛋模式与副产物加工链计算
  - `src/utils/calc/ecoIndexes.ts` / `src/utils/calc/ranchForwardSummary.ts`：桌面与移动端共享的动植物配对索引与正推总览计算引擎
  - `src/utils/calc/entityEvaluators.ts`：总账与工作台共享的多槽位超载限产与小动物固定副产收集原语
  - `src/utils/calc/foodPlanner.ts`：食谱加工链与目标人口逆向种养方案计算
  - `src/utils/calc/colonyBalance.ts`：基地总账（复制人消耗 + 间歇泉 + 核电 + 养殖 + 自定义模块汇总）
  - `src/utils/calc/markdownReport.ts`：基地工程摘要 Markdown 报告生成
- **模块工作台六阶段纯函数管道**（`src/utils/workbenchCalc.ts` + `src/utils/workbench/stages/`，C# 端以 `WorkbenchCalculator.*.cs` 分部类镜像拆分）：
  1. `stage1StaticEntities.ts`：小动物 / 植物 / 间歇泉 / 固定建筑聚合与初始槽位收集
  2. `stage2FlowSolver.ts`：双向供需自动效率不动点求解器，支持 **30 轮迭代 + 自适应松弛阻尼 + 2-周期振荡检测**、单机多槽位联合 `≤ 100%` 限产，并输出 `solverDiagnostics`（与 C# `WorkbenchCalculator.cs` 保持数值一致）
  3. `stage3PowerEnvelope.ts`：每台建筑与槽位功耗、峰值/谷值包络、超载检测与副产物冲突提示
  4. `stage4Logistics.ts`：气泵/液泵/装料器/机械臂物流吞吐估算与缺口分析
  5. `stage5ThermalCooling.ts`：高温出料显热、精炼冷却液热与蒸汽室 200°C 闭环自发热耦合分析
  6. `stage6Summary.ts`：全量净收支行、闭环分类、预设边界状态与 BOM 汇总
  - 同时保留 `ModuleContributor` 扩展钩子注册接口（`registerModuleContributor`），供后续新增特殊模块扩展使用（注：核电页面 `NuclearPowerModule` / `nuclearCalc.ts` 保持独立页面与独立计算模型，不并入通用模块工作台）。
- **逆向配平引擎**（`src/utils/reverseBalance.ts`）：
  - 直接消费 SSOT `foodEnergyByMaterial` / `preferredProducers` / `naturalLeafMaterials` 与内容包 `preferredProducerOverrides`；
  - 按 `dlcKey + packVersion` 记忆化候选索引，并输出 `loopFeedbackRows` 闭环反馈提示。

### 3.2 热路径缓存与懒加载扩展包

1. **可扩展内容包注册中心（`src/data/contentPackRegistry.ts`）**：统一管理 `industrial_rev` 与后续外部 Mod/DLC 内容包（`ensureContentPackLoaded` / `registerExternalContentPack`），未启用工业革命时首屏零加载其 250 KB 数据块。
2. **DLC 目录缓存（`src/data/activeCatalog.ts`）**：`getActiveBuildings`、`getActiveBuildingMap`、`getBuildingRecipeGroupInfo` 基于 `dlcKey + contentPackVersion` 记忆化；`machineGroup` 映射表直接来自 SSOT `catalog.machineGroups`。
3. **两级工作台增量缓存（`src/utils/workbenchCalc.ts`）**：
   - 外层 `WeakMap` 缓存完整 `WorkbenchAnalysis`（缓存键纳入 `ModuleContributor` 注册版本号，增删扩展自动失效）；
   - 内层 `PRE_THERMAL_CACHE` 缓存 Stage 1–4 与 Stage 6 结果，调整 `coolingTargetTempC`（蒸汽室降温目标温度）时直接跳过前序求解，仅重跑 Stage 5 显热分析。
4. **独立植物表与图谱真懒加载（`src/data/plants.ts`、`src/data/graphConstants.ts`）**：将植物静态数据与 `COMMON_HUB_MATERIALS` 常量与 `wikiGraph.ts` 解耦，且控制器仅在进入关系导图或导入外部图谱时动态 `import('../data/wikiGraph')`，首屏彻底零拉取 `data-graph-pack`。

---

## 4. 渲染优化、打包分包与自动化测试

### 4.1 关系导图 60fps 平移/缩放（`WikiGraphModule` & `MobileWikiGraphView`）

- **纯几何解耦（`src/components/wikiGraph/graphGeometry.ts`）**：边贝塞尔路径与标签碰撞避让仅依赖 `(visibleGraph.edges, layout.positions, timeUnit)`，悬停高亮零重算。
- **`requestAnimationFrame` 直接 DOM 变换**：拖拽与双指捏合期间直接更新 SVG `<g>` 的 `transform`，手势结束再提交 React 状态。

### 4.2 按需懒加载与 Vite 8（Rolldown）分包

- `PlannerShell` 与 `MobileWorkspace` 对所有业务模块与导出弹窗采用 `React.lazy` + `Suspense` 动态加载。
- `vite.config.ts` 与 `heybox-miniapp/vite.config.ts` 按 `vendor-react`、`vendor-icons`、`data-core-catalog`、`data-graph-pack`、`pack-industrial-rev`、`data-icons-index` 与 `blueprint-studio`（含 `bp-atlas-map.json`）拆分长效缓存块；全部实体图标与蓝图贴图打包为 6 张无损 WebP 图集（`public/a/*.webp`），蓝图设计器零侵入首屏包。

### 4.3 自动化回归与双端一致校验

- **TS 引擎自动化测试**：`npm run test:engine`（Node 原生 `tsx --test tests/engine.test.ts`），覆盖六阶段求解器、双向振荡阻尼收敛、单机多槽位限产、Stage 5 增量缓存、内容包动态注册、`ModuleContributor` 缓存失效、原子 Undo/Redo、逆向配平闭环反馈、多地图状态迁移、`ONI2:`/`ONI1:` 与单蓝图 `ONIBP2:`/`ONIBP1:` 分享码往返、蓝图全量建筑/房间空间(F11)/5档4kW电网/工作台联动及双端食物卡路里一致校验。
- **C# Mod 双端校验**：`shared/parity-fixtures.json` 覆盖 13+ 典型与压力场景（含多物种肉/蛋 `critterFoodKcalPerCycle` 汇总基线），确保双端误差 `< 0.02`。
