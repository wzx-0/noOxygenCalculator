# ONI 网页端与游戏内 Mod 共享数据契约

本目录维护 `noOxygenCalculator`（Web React/TS）与 `OniModulePlannerMod`（C#/.NET Unity ONI Mod）之间的共享数据结构协议。

## 1. 静态百科与配方目录 (`shared/catalog.json`)

- **唯一维护源**：根目录 `src/data/*.ts`
- **同步命令**：在仓库根目录执行 `npm run export:catalog`
- **顶层结构**：
  - `schemaVersion`: `"ONI-U60-Catalog-1.1"`
  - `plannerVersion`: `"ONI-U60-Planner-1.1"`
  - `dlcs`: `DlcInfo[]`
  - `supportTools`: `Record<SupportToolType, SupportToolInfo>`
  - `materials`: `MaterialItem[]`
  - `buildings`: `BuildingRecipe[]`
  - `critters`: `CritterSpec[]`
  - `critterLifecycles`: `Record<string, CritterLifecycleSpec>`
  - `byproductProcessors`: `CritterByproductProcessor[]`
  - `foodRecipes`: `FoodRecipe[]`
  - `colonyPresets`: `ColonyPreset[]`
  - `plants`: `EcoConverterSpec[]`（附加 `wildOnly: boolean`）
  - `plantEnvSpecs` / `critterEnvSpecs`: 动植物温压介质环境表
  - `geysers`: `GeyserSpec[]`
  - `productionModules`: `ProductionModuleTemplate[]`
  - `wikiSubgraphPresets` / `dlcRouteShortcuts` / `graphExtraLinks`: 关系导图主题子图预设、DLC 全路线快捷入口与热力相变/啃食/变异扩展关系边
  - `industrialRev`: 工业革命（Ronivan's Legacy）子模块表、非守恒白名单、扩展材料、建筑、间歇泉、预设模块与原版配方覆写表

## 2. 用户自定义模块与殖民地配置互通协议 (`ONI-U60-Planner-1.1`)

网页端导出 JSON（`ExportImportModal`）与游戏内 Mod 导出 JSON 使用完全一致的字段命名（camelCase）：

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
  "customModules": [
    {
      "id": "umod-...",
      "name": "全满载高压制氧 SPOM",
      "domain": "industrial",
      "notes": "",
      "updatedAt": "2026-12-04T00:00:00.000Z",
      "buildings": [],
      "critters": [],
      "plants": [],
      "geysers": [],
      "extraBom": []
    }
  ],
  "activeCustomModuleId": "umod-...",
  "includeRanchesInLoop": false,
  "includeGeysersInLoop": true
}
```

### 双向兼容规则
1. **网页端 → Mod**：网页端点击「导出 JSON」复制完整配置后，在游戏内 Mod 点击「从剪贴板导入 JSON」，Mod 会解析 `customModules`、`enabledDlcs`、`timeUnit`、`geysers` 并保留未识别字段（支持只粘贴单个 `UserCustomModule` 对象或完整 `SavedColonyState`）。
2. **Mod → 网页端**：游戏内 Mod 点击「复制 JSON 给网页」，会输出完整的 `ONI-U60-Planner-1.1` 对象（含合法默认的 `duplicants` 与 `buildings` 数组），可直接粘贴到网页端「导入 JSON」中无损加载。
