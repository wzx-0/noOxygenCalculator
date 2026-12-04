# ONI 缺氧模块产出规划器 (Web + 游戏内独立 Mod)

本仓库以**网页端为根目录**（兼容平台根目录直接执行 `npm run dev` / `npm run build` / `npm run lint` 与实时预览），同时在 `oni-mod/` 目录维护独立的《缺氧》游戏内 C# Mod，双方通过 `shared/` 数据契约实现配方单源同步与 JSON 双向互通。

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `./` (`src/`, `public/`, `package.json`, `metadata.json`, `index.html`, `vite.config.ts`) | React + TypeScript 网页端完整应用（Wiki 拓扑图、产线工作台、间歇泉计算、养殖/种植与全殖民地闭环） |
| `scripts/export-shared-catalog.ts` | 从网页端 `src/data/*.ts` 导出共享目录 `shared/catalog.json` 与校验基线 |
| `oni-mod/OniModulePlannerMod/` | 独立《缺氧》C# 游戏内 Mod（`net48` + `Harmony` + `PLib.UI` + `ILRepack` 单包免前置），通过左上角 HUD 按钮或 `Alt+P` 打开模块规划窗口 |
| `oni-mod/OniModulePlannerMod.Tests/` | 双端数值一致性校验套件（比对 C# 引擎与网页端 TS 基线误差 `< 0.02`） |
| `shared/` | 共享数据契约（`catalog.json`、`parity-fixtures.json`、`schema-contract.md`） |
| `wiki/` | 从游戏本体、全 DLC 与工业革命 Mod 提取整理的 Wiki 参考文档与 JSON 数据 |

## 快速开始

### 1. 运行网页端（根目录）
```powershell
npm install
npm run dev
```

### 2. 网页端检查与生产构建（根目录）
```powershell
npm run lint
npm run build
```

### 3. 从网页端同步共享目录到 Mod
```powershell
npm run export:catalog
```

### 4. 编译、打包完成版压缩包并部署到本地 `mods/dev`
```powershell
dotnet build oni-mod/OniModulePlannerMod/OniModulePlannerMod.csproj -c Release
```
> 默认引用 `C:\Program Files (x86)\Steam\steamapps\common\OxygenNotIncluded`，编译完成后自动合并 `PLib.dll`：
> - 生成完成版安装包：`oni-mod/release/OniModulePlanner-v0.1.0.zip`（解压到游戏 `mods/local/` 即用）
> - 自动同步部署到本机开发目录：`%USERPROFILE%\Documents\Klei\OxygenNotIncluded\mods\dev\OniModulePlanner\`

### 5. 运行双端计算一致性校验
```powershell
dotnet run --project oni-mod/OniModulePlannerMod.Tests/OniModulePlannerMod.Tests.csproj
```
