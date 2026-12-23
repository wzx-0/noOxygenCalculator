# ONI 四端共享数据契约（Web 网页端 / 游戏内 C# Mod / 小黑盒小程序手机端 & PC 端）

本目录维护全仓各端之间的**单一权威数据源（SSOT）**与互通数据结构协议：
1. **Web 网页端（主开发端，根目录 `src/`）**：编译期消费由 `shared/catalog.json` 拆分生成的 `shared/runtime/core-catalog.json`、`shared/runtime/graph-pack.json`、`shared/runtime/packs/industrial_rev.pack.json`、蓝图图集索引 `shared/runtime/bp-atlas-map.json` 与紧凑图集索引 `shared/icons-index.json`（`mode: "atlas"`），全部图标与蓝图贴图打包在 `public/a/*.webp`（6 张 `≤2048×2048` 图集）。
2. **游戏内 C# Unity Mod（`oni-mod/`）**：直接反序列化完整的 `shared/catalog.json`（同步至 `oni-mod/workshop/OniModulePlanner/data/catalog.json`，向后兼容可选 `iconKey` / `gamePrefabId` 及 V2 规则表字段），并通过 `shared/parity-fixtures.json` 校验双端数值一致性。
3. **小黑盒小程序 · 手机端 & PC 端（`heybox-miniapp/`）**：通过同步脚本将 `shared/runtime/*`、`icons-index.json`（与 Web 端统一为 `mode: "atlas"`）与 `public/a/*.webp`（6 张实文件，零符号链接）同步至 `heybox-miniapp/src/shared-data/` 与 `heybox-miniapp/public/a/`，满足 `hb-sdk build` 规范。

> **修改原则**：严禁直接编辑下游同步副本（`shared/runtime/*`、`shared/icons-index.json`、`heybox-miniapp/src/shared-data/*`、`oni-mod/workshop/.../catalog.json`）。所有静态数据变更只改根目录 `shared/catalog.json`，随后运行 `npm run export:catalog` 一键同步。

---

## 1. 唯一静态百科与配方目录 (`shared/catalog.json`)

- **唯一维护源（SSOT）**：`shared/catalog.json`
- **同步与校验命令**：
  - `npm run export:catalog`：执行 `scripts/sync-catalog-and-icons.ts`（校验 `machineGroup` 引用完整性、补齐 `iconKey`/`gamePrefabId`、生成 `shared/runtime/*` 拆分运行包与 `shared/icons-index.json`、实文件同步到 `heybox-miniapp/` 与 `oni-mod/workshop/`）并重新生成 `shared/parity-fixtures.json`。
  - `npm run sync:catalog`：仅执行目录拆分与图标同步，不重新生成 `parity-fixtures.json`。
- **顶层结构**：
  - `schemaVersion`: `"ONI-U60-Catalog-1.2"`
  - `plannerVersion`: `"ONI-U60-Planner-1.1"`
  - `dlcs`: `DlcInfo[]`
  - `supportTools`: `Record<SupportToolType, SupportToolInfo>`
  - `materials`: `MaterialItem[]`（含可选 `iconKey`、`gamePrefabId`）
  - `buildings`: `BuildingRecipe[]`（含可选 `iconKey`、`gamePrefabId`、建筑本体产热 `heatKdtu`（kDTU/s，按 `ExhaustKilowattsWhenActive + SelfHeatKilowattsWhenActive` 与主动制热/删热校准；蒸汽涡轮机取 200°C 闭环净删热 `-785.83`，小型蒸汽机 `-261.94`）、冷却液精炼热 `coolantHeatKdtu?: number`（kDTU/s，来自 `LiquidCooledRefinery` / `ContinuousLiquidCooledFabricatorAddon` 的 `mass × SHC × (T_melt - T_out) × thermalFudge / time`，随吞吐倍率缩放并直入蒸汽室高温段）、默认出料温度 `outputTempC?: number`（°C）、多阶段链路定义 `stages?: BuildingStageSpec[]` 与随机矿业产出元信息 `stochasticMeta?: BuildingStochasticMeta`；单条输出 `ResourceFlow` 可携带 `outputTempC?: number`（覆盖建筑默认出料温度）、`stochasticKind?: "guaranteed_range" | "prob_drop" | "weighted_pool"`、`chance?: number`、`batchMinKg?: number`、`batchMaxKg?: number`、`minPerCycle?: number`、`maxPerCycle?: number`、`poolNote?: string`，`amountPerCycle` 恒为长期数学期望；另内置 `steam_turbine_closed_loop` 闭环蒸汽涡轮机条目供蒸汽室降温一键配置使用）
  - `critters`: `CritterSpec[]`（含可选 `rawEggKgPerEgg`、`crackEggShellKgPerEgg`、`crackRawEggKgPerEgg`、`crackBonusOutputsPerEgg`、`deathDropOutputs`、`iconKey`、`gamePrefabId`；`meatType` 含 `meat | pacu_fillet | tough_meat | squid_meat | shellfish_meat | prehistoric_pacu_fillet`；食谱 `CritterDietOption` 支持可选 `livePrey?: LivePreySpec` 活体捕食定义，覆盖霸王鹦 `rhex_land_prey`、颚鱼 `aquatic_pacu` 等，可选 `babyOnlyPreyIds` 标注仅幼体可捕食、`maxMealKcal` 与 `overkillDeadRateRatio` 模拟游戏 `Butcherable.CreateDrops` 溢出掉肉均摊排泄倍率、`preyKcalOverrides` 覆盖特定猎物热量（如颚鱼捕食树鼠鱼按 1 只=1 周期折算）；缺省 `rawEggKgPerEgg` 时按传统 50/50 蛋壳/生蛋拆分，非 50/50 物种如帕库/灯喙鱼/缓螺/彩斑鱿/颚鱼/矿甲龟/蚋虱显式填写；`crackEggShellKgPerEgg`/`crackRawEggKgPerEgg` 用于敲蛋桌质量与本体质量不同的物种，如 7 种发光虫本体蛋 `1.0 kg`（`0.5/0.5`）、敲蛋桌 `0.2 kg`（`0.1/0.1`）且额外掉 `5 kg` `natural_resin`；`deathDropOutputs` 记录成体死亡非肉掉落，如栓角海豹 `50 kg` 油脂、抛壳蟹 `60 kg` 蟹壳、木壳蟹 `500 kg` 木壳）
  - `critterLifecycles`: `Record<string, CritterLifecycleSpec>`
  - `byproductProcessors`: `CritterByproductProcessor[]`
  - `foodRecipes`: `FoodRecipe[]`
  - `colonyPresets`: `ColonyPreset[]`
  - `plants`: `EcoConverterSpec[]`（附加 `wildOnly`、`growthCycles?: number`、`mutatable?: boolean`、`livePrey?: LivePreySpec`（如露饵花捕食飞行小动物 `flying_critter`）、`iconKey`、`gamePrefabId`）
  - `plantMutations`: `PlantMutationSpec[]`（眼冒金星 DLC 全部 11 项：基础 `original` + 10 种官方变异；含 `enName`、`minRadiationRads`（拉德/周期）、`maturityMaxMod`、`yieldAmountMod`、`fertilizerUsageMod`、`tempRangeMod`、`lightOverride`、`bonusCrop`（如多虱 `meal_lice`、旺盛 `rot_pile`）、`decorBonus`、`selfHarvestOnGrown`、`harvestTimeMod`、`germsNote`）
  - `plantEnvSpecs` / `critterEnvSpecs`: 动植物温压介质环境表（辐射与光照单位统一使用中文「拉德」「勒克斯」）
  - `geysers`: `GeyserSpec[]`（含可选 `iconKey`、`gamePrefabId`）
  - `productionModules`: `ProductionModuleTemplate[]`
  - `wikiSubgraphPresets` / `dlcRouteShortcuts` / `graphExtraLinks`: 关系导图主题子图预设、DLC 全路线快捷入口与扩展关系边（运行期拆分至 `shared/runtime/graph-pack.json`）
  - `machineGroups`: `Array<{ groupId: string; machineName: string; buildingIds: string[] }>`（单机多配方分组权威表，同步脚本强制校验无孤立 `machineGroup`）
  - `foodEnergyByMaterial`: `Record<string, { kcalPerUnit: number; unitLabel: string; isCookedEnergy?: boolean; basisLabel: string }>`（逆向配平热量换算权威表）
  - `preferredProducers`: `Record<string, string>`（逆向配平默认首选生产商映射表）
  - `naturalLeafMaterials`: `string[]`（逆向配平默认外部原料叶节点清单）
  - `industrialRev`: 工业革命（Ronivan's Legacy）子模块表、非守恒白名单、扩展材料、建筑、间歇泉、预设模块、原版配方覆写表与 `preferredProducerOverrides`（运行期编译为 `ONI-ContentPack-1.0` 格式输出至 `shared/runtime/packs/industrial_rev.pack.json`）

---

## 2. 实体图集索引与蓝图图集映射 (`shared/icons-index.json` & `shared/runtime/bp-atlas-map.json`)

- **图集资源（`public/a/*.webp`，共 6 个文件，全部 `≤2048×2048`、偶数坐标对齐、`2px` 透明间距防串色、WebP 无损编码 `lossless=True, method=6`）**：
  - `i0.webp`、`i1.webp`、`i2.webp`：全部 `96×96` 实体图标（`20×20=400` 格/张，末张按实际行数裁切）。
  - `bp0.webp`、`bp1.webp`：蓝图设计器建筑真实帧（shelf-packing 紧凑排布）。
  - `bps.webp`：12 张 `256×256` 自动砖 + 14 张 `256×256` 管线/电线 + 8 张 `64×64` 端口图。
- **维护清单与槽位表（`shared/icons-manifest.json` & `shared/atlas-slots.json`）**：`atlas-slots.json` 由 `scripts/pack_atlases.py` 生成（含每张图标槽位与预计算紧致不透明 `trim` 裁剪框），供 `sync-catalog-and-icons.ts` 编译 `icons-manifest.json` 与 `icons-index.json`。
- **运行时紧凑图集索引（`shared/icons-index.json` & `heybox-miniapp/src/shared-data/icons-index.json`）**：`schemaVersion: "ONI-Icon-Index-2.0"`、`mode: "atlas"`，每条实体仅存单个整数槽位序号，运行时零额外请求换算 `(sheet, x, y, w, h)` 与可选 `trim` 裁剪框。
- **蓝图图集坐标表（`shared/runtime/bp-atlas-map.json`）**：`schemaVersion: "ONI-BP-Atlas-1.0"`，随 `blueprint-studio` 懒加载分包打入 JS，消除原先运行时 `fetch('./bp-sprites/manifest.json')`。
- **跨电脑无损增量维护流程（不依赖 `scratch/`）**：
  1. 若需要查看或修改现有贴图，运行 `npm run atlas:unpack` 直接从仓库 `public/a/*.webp` 无损解包至 `scratch/unpacked-assets/`（需 Python + Pillow）。
  2. 将新增或修改后的贴图按 `icons/{buildings,critters,plants,materials,geysers}/` 或 `bp-{sprites,tiles,conduits,ports}/` 放入 `scratch/icon-staging/`。
  3. 运行 `npm run atlas:add`（无损解包合并重打包，**零代际损耗**，并自动触发 `npm run export:catalog` 同步全端）。
- 缺失贴图的条目运行时自动降级为内置几何 SVG 图标。

---

## 3. 双端数值校验基线 (`shared/parity-fixtures.json`)

- 由 `npm run export:catalog` 基于 `src/utils/workbenchCalc.ts` 生成 **14 组典型与压力校验场景**（4 大领域预设模板 + 单机多槽位联合超载 + 双向供需闭环阻尼 + 外部边界预设流 + 高温降温目标温度扫描 + 随机矿业保守/乐观口径 + 工业革命模块 + 眼冒金星植物变异组合场景 + 史前活体捕食闭环 + 动物多食谱内部循环自动扣减）。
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
- `ModulePlantItem` 与 `PlantEntry` 可选字段（向后兼容）：
  - `mutation?: PlantMutationId`：仅在启用 `spaced_out`（眼冒金星）且植物 `mutatable !== false` 时生效；若未启用 `spaced_out`，字段无损保留但计算引擎自动降级为普通植物。游戏内 C# Mod 扫描存档时自动读取 `MutantPlant.MutationIDs` 写入该字段。
  - `preferredPreyCritterId?: string`：用于捕食性植物（如露饵花 `plant_lura`）指定优先捕食的活体物种 ID（须在 `livePrey.compatiblePreyIds` 内，缺省取 `defaultPreyCritterId`）。
- `ModuleCritterItem` 与 `RanchEntry` 可选活体捕食与多食谱字段（向后兼容）：
  - `eggMode` 新增第 5 种模式 `"hatch_live_prey"`（自然孵化作活体饲料）：补种蛋仍计入老死成体肉与全额蛋壳，多余蛋按 `livePreyHeadsPerCycle` 供给活体捕食者（不重复计死肉），未被捕食消耗的溢出活体自动按 `overflowHeads × meatKgPerDeath` 折算饿死产肉（0 肉物种如蚋虱溢出肉量为 0）。
  - `preferredPreyCritterId?: string`：当动物主食谱含 `livePrey` 时，指定优先捕食的兼容猎物物种 ID，引擎按卡路里或只数自动换算需求量。
  - `extraDiets?: Array<{ dietId: string; preferredPreyCritterId?: string }>`：动物附加食谱（吃内部循环）；默认 100% 按主食谱计算，附加食谱自动消化模块/畜舍内已产出的内部循环供给（如霸王鹦自产硬肉、植物收获物或活体猎物），仅在存在可用内部供给时从主食谱份额中按比例减除，无内部供给时附加食谱占比为 0%。
- **版本迁移与紧凑蓝图分享码（`src/shell/stateMigrations.ts`）**：
  - 导入时自动执行 `v1.0 → v1.1 → v1.2` 无损迁移（如旧版含燃料后缀的激光钻机 ID 迁移、DLC 去重与模块字段补全）。
  - 除原始 JSON 外，导入/导出支持 `ONI1:<base64url>` 前缀的紧凑蓝图分享码，便于聊天/社区复制粘贴；解析后与标准 JSON 走同一套迁移与净化管线。


