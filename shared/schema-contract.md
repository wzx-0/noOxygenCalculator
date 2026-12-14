# ONI 四端共享数据契约（Web 网页端 / 游戏内 C# Mod / 小黑盒小程序手机端 & PC 端）

本目录维护全仓各端之间的**单一权威数据源（SSOT）**与互通数据结构协议：
1. **Web 网页端（主开发端，根目录 `src/`）**：直接导入 `shared/catalog.json` 与 `shared/icons-manifest.json`，图标从 `public/icons/` 提供。
2. **游戏内 C# Unity Mod（`oni-mod/`）**：直接反序列化 `shared/catalog.json`（构建/打包产物同步至 `oni-mod/workshop/OniModulePlanner/data/catalog.json`，兼容可选 `iconKey` / `gamePrefabId` 字段），并通过 `shared/parity-fixtures.json` 校验双端数值一致性。
3. **小黑盒小程序 · 手机端 & PC 端（`heybox-miniapp/`）**：通过同步脚本将 `catalog.json`、`icons-manifest.json` 与 `public/icons/` 以**实文件复制（零符号链接）**同步至 `heybox-miniapp/src/shared-data/` 与 `heybox-miniapp/public/icons/`，满足 `hb-sdk build` 规范。

> **修改原则**：严禁直接编辑下游同步副本（`heybox-miniapp/src/shared-data/*`、`oni-mod/workshop/.../catalog.json`）。所有静态数据变更只改根目录 `shared/catalog.json`，随后运行 `npm run export:catalog` 一键同步。

---

## 1. 唯一静态百科与配方目录 (`shared/catalog.json`)

- **唯一维护源（SSOT）**：`shared/catalog.json`
- **同步与校验命令**：
  - `npm run export:catalog`：执行 `scripts/sync-catalog-and-icons.ts`（补齐 `iconKey`/`gamePrefabId`、刷新 `shared/icons-manifest.json`、实文件同步到 `heybox-miniapp/` 与 `oni-mod/workshop/`）并重新生成 `shared/parity-fixtures.json`。
  - `npm run sync:catalog`：仅执行目录与图标同步，不重新生成 `parity-fixtures.json`。
- **顶层结构**：
  - `schemaVersion`: `"ONI-U60-Catalog-1.1"`
  - `plannerVersion`: `"ONI-U60-Planner-1.1"`
  - `dlcs`: `DlcInfo[]`
  - `supportTools`: `Record<SupportToolType, SupportToolInfo>`
  - `materials`: `MaterialItem[]`（含可选 `iconKey`、`gamePrefabId`）
  - `buildings`: `BuildingRecipe[]`（含可选 `iconKey`、`gamePrefabId`、建筑本体产热 `heatKdtu`（kDTU/s，按 `ExhaustKilowattsWhenActive + SelfHeatKilowattsWhenActive` 与主动制热/删热校准；蒸汽涡轮机取 200°C 闭环净删热 `-785.83`，小型蒸汽机 `-261.94`）、冷却液精炼热 `coolantHeatKdtu?: number`（kDTU/s，来自 `LiquidCooledRefinery` / `ContinuousLiquidCooledFabricatorAddon` 的 `mass × SHC × (T_melt - T_out) × thermalFudge / time`，随吞吐倍率缩放并直入蒸汽室高温段）、默认出料温度 `outputTempC?: number`（°C）、多阶段链路定义 `stages?: BuildingStageSpec[]` 与随机矿业产出元信息 `stochasticMeta?: BuildingStochasticMeta`；单条输出 `ResourceFlow` 可携带 `outputTempC?: number`（覆盖建筑默认出料温度）、`stochasticKind?: "guaranteed_range" | "prob_drop" | "weighted_pool"`、`chance?: number`、`batchMinKg?: number`、`batchMaxKg?: number`、`minPerCycle?: number`、`maxPerCycle?: number`、`poolNote?: string`，`amountPerCycle` 恒为长期数学期望；另内置 `steam_turbine_closed_loop` 闭环蒸汽涡轮机条目供蒸汽室降温一键配置使用）
  - `critters`: `CritterSpec[]`（含可选 `iconKey`、`gamePrefabId`）
  - `critterLifecycles`: `Record<string, CritterLifecycleSpec>`
  - `byproductProcessors`: `CritterByproductProcessor[]`
  - `foodRecipes`: `FoodRecipe[]`
  - `colonyPresets`: `ColonyPreset[]`
  - `plants`: `EcoConverterSpec[]`（附加 `wildOnly`、`iconKey`、`gamePrefabId`）
  - `plantEnvSpecs` / `critterEnvSpecs`: 动植物温压介质环境表
  - `geysers`: `GeyserSpec[]`（含可选 `iconKey`、`gamePrefabId`）
  - `productionModules`: `ProductionModuleTemplate[]`
  - `wikiSubgraphPresets` / `dlcRouteShortcuts` / `graphExtraLinks`: 关系导图主题子图预设、DLC 全路线快捷入口与扩展关系边
  - `industrialRev`: 工业革命（Ronivan's Legacy）子模块表、非守恒白名单、扩展材料、建筑、间歇泉、预设模块与原版配方覆写表

---

## 2. 实体图标清单协议 (`shared/icons-manifest.json`)

- `schemaVersion`: `"ONI-Icon-Manifest-1.0"`
- 列出全部原版 + 全 DLC + 工业革命的唯一实体图标键（共 607 项；建筑按 `machineGroup` 去重，避免同一台机器多配方重复存图）。
- **根目录图标路径规范（复数子目录）**：
  - 建筑：`public/icons/buildings/<id>.(webp|png)`
  - 动物：`public/icons/critters/<id>.(webp|png)`
  - 植物：`public/icons/plants/<id>.(webp|png)`
  - 物质：`public/icons/materials/<id>.(webp|png)`
  - 间歇泉：`public/icons/geysers/<id>.(webp|png)`
- 放入或更新贴图后，在根目录运行 `npm run export:catalog`（或 `npm run sync:catalog`），脚本会自动检测文件存在性，将对应条目标记为 `status: "ready"`、`fileExt: "webp" | "png"` 并同步至 `heybox-miniapp/public/icons/`。
- 缺失贴图的条目保持 `status: "placeholder"`，运行时自动降级为内置几何 SVG 图标。

---

## 3. 双端数值校验基线 (`shared/parity-fixtures.json`)

- 由 `npm run export:catalog` 基于 `src/utils/workbenchCalc.ts` 从 4 个典型领域模板（`industrial` / `ranching` / `farming` / `hybrid`）生成。
- `oni-mod/OniModulePlannerMod.Tests` 读取此文件并校验 C# 引擎的发电、耗电、净热量、潜在涡轮功率、导线等级、净输入输出、内部流与 BOM，误差阈值 `< 0.02`。

---

## 4. 用户自定义模块与殖民地配置互通协议 (`ONI-U60-Planner-1.1`)

Web 网页端、游戏内 Mod、小黑盒小程序手机端与 PC 端的 JSON 导入导出完全互通（camelCase）：

```json
{
  "version": "ONI-U60-Planner-1.1",
  "enabledDlcs": ["base", "spaced_out"],
  "timeUnit": "kg_per_cycle",
  "duplicants": {
    "normalCount": 8,
    "bionicCount": 0,
    "flydoCount": 0,
    "normalOxygenModifier": 1,
    "bionicPowerBankType": "eco",
    "includeDupeFoodKcal": true
  },
  "buildings": [],
  "stockpiles": {},
  "ranches": [],
  "plants": [],
  "geysers": [],
  "customModules": [],
  "activeCustomModuleId": "umod-...",
  "includeRanchesInLoop": false,
  "includeGeysersInLoop": true
}
```

- `BuildingEntry` 可选自动效率字段（均向后兼容，缺省时沿用按输入瓶颈自动计算）：
  - `autoDutyFromFlow?: boolean`：是否开启自动效率计算；
  - `autoDutyBasis?: "supply" | "demand"`：非物流设备的自动效率方向，`"supply"` 为按输入供给消化、`"demand"` 为按输出消耗需求满足；
  - `autoDutyMaterialId?: string | null`：可选指定某一种输入/输出物质 ID 驱动占空比；为 `null` 或省略时自动按输入瓶颈最小值或输出最大需求缺口计算。
- `BuildingEntry` 可选多阶段开关字段（向后兼容，缺省时按各 `BuildingStageSpec.defaultEnabled` 启用）：
  - `enabledStages?: string[]`：针对定义有 `stages` 的多阶段/可选过滤模块建筑（如多级原料气精炼厂、多级原油精炼厂、藻类光生物反应器、菌泥/珊瑚培养器），记录当前勾选启用的阶段 ID 列表；计算引擎按启用阶段累加功率/热量并自动抵消阶段间中间产物。
- `BuildingEntry` 可选独立燃料选择字段（向后兼容，缺省取 `fuelOptions[0]`）：
  - `selectedFuelId?: string`：配合 `BuildingRecipe.fuelOptions?: Array<{ materialId: string; label?: string; amountPerCycle: number }>` 使用（如 Mk II 型小行星旋钻机拆分为 5 种钻探任务配方 + 独立的 `石油 / 生物柴油 / 乙醇` 燃料切换），计算引擎自动替换输入中的燃料项；旧版含燃料后缀的建筑 ID（如 `ir_laser_drill_tungsten_biodiesel`）加载时自动迁移。
- `BuildingEntry` 可选单机多配方并行槽位字段（向后兼容，缺省或空数组时行为与单配方完全一致）：
  - `extraRecipes?: Array<{ buildingId: string; uptimePercent: number; autoDutyFromFlow?: boolean; autoDutyBasis?: "supply" | "demand"; autoDutyMaterialId?: string | null; enabledStages?: string[]; selectedFuelId?: string }>`：允许同一台实体机器（同 `machineGroup` 的非物流设备）同时挂载多条配方并行调度。主配方为槽位 0，`extraRecipes` 为附加槽位；各槽位独立支持手动占空比或按输入/按输出自动效率；BOM 仅计一次实体台数，峰值功率取同机多槽位最大值 × 台数，平均功率、产热、输入输出与降温显热按各槽位实际占空比相加。当同一台机器所有槽位原始占空比之和超过 `100%` 时，计算引擎标记超载并按 `overloadScale = 100 / rawTotalDemandPct` 等比限产，同时给出推荐补齐台数 `ceil(count * rawTotalDemandPct / 100)`（一键补台时手动槽位按 `oldCount / newCount` 等比折算，自动槽位由流求解器重新收敛）。
- `UserCustomModule` 可选外部边界预设字段（向后兼容，缺省为空数组）：
  - `presetFlows?: Array<{ id: string; direction: "input" | "output"; materialId: string; amountPerCycle: number }>`：模块的外部供给预设输入（`"input"`）或目标产出（`"output"`），`amountPerCycle` 统一按周期规范单位存储（质量为 `kg/周期`、热量食物为 `kcal/周期`、计数为 `个/周期`）。仅作为求解器边界驱动自动效率、功率分析与达标进度统计，不篡改真实单位的净收支与殖民地总账。
- `UserCustomModule` 可选蒸汽室降温目标温度字段（向后兼容，缺省为 `35`°C）：
  - `coolingTargetTempC?: number`：高温建筑出料与高温泉源/火山的降温目标使用温度（°C），结合精炼冷却液热 `coolantHeatKdtu` 与显热公式 `Q = (kg/s) × SHC × (T_out - T_target)` 计算总排热量（`kDTU/s`）；按 `SteamTurbine.cs` 200°C 闭环自发热回流耦合（单台吸热 `877.59`，自发热 `91.759`，净对外删热 `785.831 kDTU/s`）核算推荐蒸汽机台数与含蒸汽机冷却在内的液冷机总负荷（`lowTempHeatKdtu + turbineSelfHeatKdtu`）。
- 顶层可选随机矿业统计口径字段（向后兼容，缺省为 `"expected"`）：
  - `stochasticYieldMode?: "conservative" | "expected" | "optimistic"`：控制工业革命随机矿业设备（旋钻、Mk II 激光钻机、球磨破碎机、选择性电弧炉）的汇总统计口径；`"conservative"` 取保底区间下限（概率掉落按 0），`"expected"` 取数学期望（默认），`"optimistic"` 取上限。按输出自动占空与逆向配平始终锁定按 `"expected"` 期望值反推目标矿物。


