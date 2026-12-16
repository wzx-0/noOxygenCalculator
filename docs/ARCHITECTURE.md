# 系统架构与性能优化总览（ARCHITECTURE）

本文档说明《缺氧 ONI 模块产出规划器》的四端代码架构、共享壳层设计、计算引擎分层以及渲染与打包性能优化方案。

---

## 1. 四端协同与 SSOT 架构

本仓库以 **单一权威数据源（SSOT）+ 共享业务层 + 轻量宿主适配器** 支撑 4 种运行形态：

```
shared/catalog.json & shared/icons-manifest.json   (SSOT 唯一静态数据源)
        │
        ├── npm run export:catalog ──► oni-mod/workshop/OniModulePlanner/data/catalog.json
        │                              shared/parity-fixtures.json (C# 数值一致性基线 < 0.02)
        └── scripts/sync-catalog-and-icons.ts (实文件复制，零符号链接)
                                   ──► heybox-miniapp/src/shared-data/ & public/i/

src/                                               (Web 与小程序共享业务层)
  ├── data/          静态目录与 DLC 缓存查询层（activeCatalog.ts、wikiGraph.ts 等）
  ├── utils/         计算引擎（calc/* 领域模块、workbench/* 工作台引擎、calculations.ts 兼容导出）
  ├── shell/         跨宿主统一应用壳层（colonyState.ts、usePlannerController.ts、PlannerShell.tsx）
  ├── components/    桌面端业务模块 + 领域子组件（wikiGraph/*、production/*、ranching/*）
  └── components/mobile/  移动端工作台（MobileWorkspace + 7 个按需加载视图）

宿主薄入口：
  ├── src/App.tsx                    (~70 行)  Web 宿主适配（localStorage + ?view=graph URL 同步）
  ├── heybox-miniapp/src/MiniApp.tsx (~85 行)  小黑盒宿主适配（heyboxBridge 账号隔离/剪贴板/顶栏配色）
  └── oni-mod/OniModulePlannerMod/             游戏内独立 C# Mod（兼容 ONI-U60-Planner-1.1 协议）
```

---

## 2. 统一应用壳层（`src/shell/`）

为了彻底消除 Web 端（`src/App.tsx`）与小黑盒端（`heybox-miniapp/src/MiniApp.tsx`）之间约 90% 的状态与布局重复代码，顶层壳层被拆分为三部分：

| 文件 | 职责 |
| --- | --- |
| `src/shell/colonyState.ts` | 跨端共享状态模型 `SavedColonyState`、互通 JSON 版本号 `ONI-U60-Planner-1.1`、默认初始状态、读取净化（`sanitizeLoadedColonyState`）、JSON 序列化与养殖模块一键建表工具 |
| `src/shell/usePlannerController.ts` | 统一状态控制器，通过 `PlannerHostAdapter` 注入宿主差异（账号键、读写存储、主题同步、Toast、后台切出），内置 300ms 防抖自动保存 + 切后台/隐藏页面/切换账号前强制落盘 |
| `src/shell/PlannerShell.tsx` | 统一 UI 布局与平台分流壳层：移动端懒加载 `MobileWorkspace`，桌面端按需懒加载 7 个业务模块与 `ExportImportModal` |

> 新增或修改全局状态、跨模块回调或互通 JSON 字段时，只需在 `src/shell/` 维护一处，Web 桌面/窄屏与小黑盒手机/PC 四种形态同步生效。

---

## 3. 计算引擎分层与缓存策略

### 3.1 领域拆分（100% 向后兼容导出）

- **通用计算引擎**（`src/utils/calculations.ts` 作为稳定 Barrel 导出）：
  - `src/utils/calc/recipeResolver.ts`：建筑多阶段 / 燃料 / 随机产出模式解析与速率格式化
  - `src/utils/calc/critterMetrics.ts`：小动物代谢、拥挤/空间、产蛋模式与副产物加工链计算
  - `src/utils/calc/foodPlanner.ts`：食谱加工链与目标人口逆向种养方案计算
  - `src/utils/calc/colonyBalance.ts`：基地总账（复制人消耗 + 间歇泉 + 核电 + 养殖 + 自定义模块汇总）
  - `src/utils/calc/markdownReport.ts`：基地工程摘要 Markdown 报告生成
- **模块工作台求解引擎**（`src/utils/workbenchCalc.ts`）：
  - `src/utils/workbench/types.ts`：工作台分析类型定义
  - `src/utils/workbench/moduleFactory.ts`：默认模块与模板克隆工厂
  - `src/utils/workbench/mineProcessors.ts`：矿物碎石/加工快捷配置规则
  - `src/utils/workbench/presetCandidates.ts`：快速添加候选与推荐配比
  - `src/utils/workbenchCalc.ts`：保留核心 4-pass 不动点平衡求解逻辑不变，确保与 C# Mod `parity-fixtures.json` 误差 `< 0.02`

### 3.2 热路径缓存

1. **DLC 目录缓存（`src/data/activeCatalog.ts`）**：`getActiveBuildings`、`getActiveBuildingMap`、`getBuildingRecipeGroupInfo` 基于规范化的 `getDlcCatalogKey(enabledDlcs)` 记忆化，避免每次渲染重建建筑数组与映射表。
2. **模块分析 `WeakMap` 缓存（`src/utils/workbenchCalc.ts`）**：`computeCustomModuleAnalysis` 按不可变 `UserCustomModule` 对象引用为键，结合 `dlcKey + stochasticYieldMode` 缓存结果；对象更新即自动失效且可被 GC 回收。
3. **消除启动期死算（`src/data/wikiGraph.ts`）**：移除模块导入阶段立即构建全量图谱的无效计算，并将 `builtInGraph` 延迟到实际进入关系导图或基地总账页签时构建。

---

## 4. 渲染与交互性能优化

### 4.1 关系导图 60fps 平移/缩放（`WikiGraphModule` & `MobileWikiGraphView`）

- **纯几何解耦（`src/components/wikiGraph/graphGeometry.ts`）**：将边贝塞尔路径计算、文本宽度估算与标签碰撞避让剥离为纯函数 `computeEdgeGeometries`，仅依赖 `(visibleGraph.edges, layout.positions, timeUnit)`，与鼠标悬停/节点高亮彻底解耦；悬停节点时不再重算碰撞布局。
- **`requestAnimationFrame` 直接 DOM 变换**：拖拽平移与双指捏合缩放期间，直接通过 `viewportGroupRef.current.setAttribute('transform', ...)` 更新 SVG `<g>` 变换，整个手势过程 **0 次 React 重渲染**，仅在手势结束（`pointerUp` / `touchEnd`）时提交最终 `{ pan, zoom }` 状态。

### 4.2 超大视图拆分与记忆化

- 导图拆出 `WikiNodeInspector`、`WikiCodeExportDrawer`（`React.memo`）。
- 生产工作台拆出 `ReferenceTemplatesDrawer`、`ModuleEngineeringSummary`（桌面端）与 `MobileProductionBalanceTab`（移动端），均为 `React.memo`。
- 养殖模块拆出 `RanchingReverseResultPanel`（`React.memo`）。

### 4.3 高频搜索响应与按需计算

- `EntityPicker`、`MaterialReferenceModule`、`MobileReferenceView` 统一使用 React 19 `useDeferredValue` 延迟列表过滤，配合预转小写的搜索索引与非激活页签短路，保证百级以上条目输入不卡顿。
- `MobileReferenceView` 的全量数据自检（`runFullDataAudit`）按需仅在切入「数据自检」页签时运行，并预缓存间歇泉默认指标。

### 4.4 按需懒加载与 Vite 8（Rolldown）分包

- `PlannerShell` 与 `MobileWorkspace` 对所有业务模块与导出弹窗采用 `React.lazy` + `Suspense` 动态加载。
- `vite.config.ts` 与 `heybox-miniapp/vite.config.ts` 均通过 `build.rolldownOptions.output.codeSplitting.groups` 拆分长效缓存块：`vendor-react`、`vendor-icons`、`data-catalog`、`data-icons-manifest`，显著缩小首屏入口体积。
