# ONI 缺氧模块产出规划器 (Web + 游戏内独立 Mod)

本仓库采用 Monorepo 结构，统一维护《缺氧》(Oxygen Not Included) 的**网页端规划器**与**游戏内独立 Mod**，并通过标准化 JSON 契约共享数据目录与用户模块配置。

## 目录结构

| 目录 | 说明 |
| --- | --- |
| `noOxygenCalculator/` | React + TypeScript 网页端完整应用（Wiki 拓扑图、产线工作台、间歇泉计算、养殖/种植与全殖民地闭环） |
| `OniModulePlannerMod/` | 独立《缺氧》C# 游戏内 Mod（`net48` + `Harmony` + `PLib.UI` + `ILRepack` 单包免前置），通过左上角 HUD 按钮或 `Alt+P` 打开模块规划窗口 |
| `OniModulePlannerMod.Tests/` | 双端数值一致性校验套件（比对 C# 引擎与网页端 TS 基线误差 `< 0.02`） |
| `shared/` | 共享数据契约（`catalog.json`、`parity-fixtures.json`、`schema-contract.md`） |
| `wiki/` | 从游戏本体、全 DLC 与工业革命 Mod 提取整理的 Wiki 参考文档与 JSON 数据 |

## 快速开始

### 1. 运行网页端
```powershell
cd noOxygenCalculator
npm install
npm run dev
```

### 2. 从网页端同步共享目录到 Mod
```powershell
cd noOxygenCalculator
npm run export:catalog
```

### 3. 编译并自动部署游戏内 Mod 到本地 `mods/dev`
```powershell
dotnet build OniModulePlannerMod/OniModulePlannerMod.csproj -c Release
```
> 默认引用 `C:\Program Files (x86)\Steam\steamapps\common\OxygenNotIncluded`，编译完成后自动合并 `PLib.dll` 并拷贝至 `%USERPROFILE%\Documents\Klei\OxygenNotIncluded\mods\dev\OniModulePlanner\`。

### 4. 运行双端计算一致性校验
```powershell
dotnet run --project OniModulePlannerMod.Tests/OniModulePlannerMod.Tests.csproj
```
