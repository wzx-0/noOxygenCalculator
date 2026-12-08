# ONI 三端共享数据契约（Web 网页端 / 小黑盒小程序 / 游戏内 C# Mod）

本目录维护三端之间的**单一权威数据源（SSOT）**与互通数据结构协议：
1. **Web 网页端**（根目录 `src/`）：直接导入 `shared/catalog.json` 与 `shared/icons-manifest.json`
2. **小黑盒小程序端**（`heybox-miniapp/`）：构建同步同一份 `catalog.json`、`icons-manifest.json` 与 `public/icons/`（实文件复制，零符号链接，满足 `hb-sdk build` 规范）
3. **游戏内 C# Unity Mod**（`oni-mod/`）：直接反序列化 `shared/catalog.json`（兼容可选 `iconKey` / `gamePrefabId` 字段）

## 1. 唯一静态百科与配方目录 (`shared/catalog.json`)

- **唯一维护源（SSOT）**：`shared/catalog.json`
- **同步与校验命令**：在仓库根目录执行 `npm run export:catalog`（自动补齐 `iconKey`/`gamePrefabId`、刷新 `shared/icons-manifest.json`、生成 `shared/parity-fixtures.json` 并同步到 `heybox-miniapp/` 与 `oni-mod/workshop/`）
- **顶层结构**：
  - `schemaVersion`: `"ONI-U60-Catalog-1.1"`
  - `plannerVersion`: `"ONI-U60-Planner-1.1"`
  - `dlcs`: `DlcInfo[]`
  - `supportTools`: `Record<SupportToolType, SupportToolInfo>`
  - `materials`: `MaterialItem[]`（含可选 `iconKey`、`gamePrefabId`）
  - `buildings`: `BuildingRecipe[]`（含可选 `iconKey`、`gamePrefabId`）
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

## 2. 实体图标清单协议 (`shared/icons-manifest.json`)

- 列出全部原版 + 全 DLC + 工业革命的唯一实体图标键（建筑按 `machineGroup` 去重，避免同一台机器多配方重复存图）。
- 本地提取后的透明 PNG/WebP 放入 `public/icons/<category>/<id>.(webp|png)` 后，运行 `npm run export:catalog` 即自动标记为 `status: "ready"` 并同步至小黑盒小程序。

## 3. 用户自定义模块与殖民地配置互通协议 (`ONI-U60-Planner-1.1`)

Web 网页端、小黑盒小程序与游戏内 Mod 的 JSON 导入导出完全互通（camelCase）：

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
