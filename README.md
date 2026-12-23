# ONI 缺氧模块产出规划器（Web + 游戏内 Mod + 小黑盒小程序手机/PC）

面向《缺氧》（Oxygen Not Included）U60 全版本、全官方 DLC 及 Ronivan 工业革命（Ronivan's Legacy）模组的离线殖民地规划与配比计算器，涵盖关系导图、模块配比工作台、动植物种养计算、间歇泉计算、殖民地总账与参数速查。

本仓库采用**单一权威数据源（SSOT）+ Web 主开发端优先**架构，同时交付 4 种运行形态：
1. **Web 网页端**（仓库根目录 `src/`）：核心开发与优先验证入口，支持桌面端与窄屏移动端视图。
2. **游戏内独立 C# Mod**（`oni-mod/`）：`net48` + `Harmony` + `PLib.UI` + `ILRepack` 单包免前置，在游戏内直接打开规划器并与 Web/小程序 JSON 互通。
3. **小黑盒小程序 · 手机端**（`heybox-miniapp/` + `src/components/mobile/`）：适配 Android / iOS / OHOS，提供移动端底部导航、抽屉配置面板与触控优化工作台。
4. **小黑盒小程序 · PC 端**（`heybox-miniapp/` + `src/components/`）：适配 Windows / macOS，复用桌面端宽屏工作台并集成小黑盒账号隔离存储、剪贴板与顶栏主题同步。
5. **安卓独立离线 App（APK）**（`android/` + `capacitor.config.ts`）：基于 Capacitor 8 封装根目录 Web 离线产物，支持状态栏/安全区自适应、物理返回键分层拦截、原生剪贴板与 JSON 文件分享导入导出，并通过 GitHub Actions 自动签名发布到 GitHub Releases。

---

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `./` (`src/`, `public/`, `package.json`, `index.html`, `vite.config.ts`) | **Web 端（主开发端）**：React 19 + TypeScript + Vite + Tailwind CSS，包含共享壳层（`src/shell/`）、分层计算引擎（`src/utils/calc/`、`src/utils/workbench/`）、桌面端模块（`src/components/`）与移动端工作台（`src/components/mobile/`） |
| `shared/` | **全端共享数据契约（SSOT V2）**：唯一静态百科与配方目录 `catalog.json`、拆分运行包 `runtime/`（`core-catalog` / `graph-pack` / `packs/industrial_rev.pack` / `bp-atlas-map`）、无损图集槽位表 `atlas-slots.json`、紧凑图集索引 `icons-index.json`、双端数值校验基线 `parity-fixtures.json` 与契约说明 `schema-contract.md` |
| `scripts/` | 同步与打包脚本：`export-shared-catalog.ts`（同步数据并刷新校验基线）、`sync-catalog-and-icons.ts`（三端实文件同步）、`pack_atlases.py`（无损 WebP 图集打包/解包/增量合入）、`icon-extract/`（游戏贴图提取脚本） |
| `oni-mod/OniModulePlannerMod/` | **游戏内独立 Mod**：C# 计算引擎（`Engine/`）、模型（`Models/`）、存档桥接（`Services/`）与游戏内 UI（`UI/`），支持左上角 HUD 按钮或 `Alt+P` 打开 |
| `oni-mod/OniModulePlannerMod.Tests/` | **双端数值一致性测试套件**：比对 C# 引擎与 `shared/parity-fixtures.json` 基线，校验误差 `< 0.02` |
| `heybox-miniapp/` | **小黑盒工坊小程序（手机 + PC）**：基于 `@heybox/hb-sdk`，通过 `@oni-src` 复用根目录 `src/shell/` 与全套业务/移动端组件，薄入口位于 `src/MiniApp.tsx` 与 `src/sdk/heyboxBridge.ts` |
| `android/`、`capacitor.config.ts`、`.github/workflows/android-apk.yml` | **安卓独立离线 APK**：基于 Capacitor 8 离线封装 `dist/` 与原生桥接（`src/utils/capacitorBridge.ts`），支持 GitHub Actions 云端自动签名编译与 Releases 发布 |
| `docs/` | 架构、性能与安卓打包文档（[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)、[docs/ANDROID_APK_GUIDE.md](./docs/ANDROID_APK_GUIDE.md)） |
| `wiki/` | 从游戏本体、全 DLC 与工业革命 Mod 提取整理的 Wiki 参考文档与 JSON 数据 |
| `AGENTS.md` / `GEMINI.md` | AI 开发准则与四端协同 SOP（**优先 Web 端 → 同步 Mod → 同步小程序手机 → 同步小程序 PC**） |

---

## 快速开始

### 1. 运行与构建 Web 端（根目录）
```powershell
npm install
npm run dev          # 启动本地开发服务器 (http://localhost:3000)
npm run lint         # TypeScript 类型检查 (tsc --noEmit)
npm run test:engine  # 运行 TypeScript 计算引擎与迁移/分享码回归测试
npm run build        # 生产构建输出至 dist/
```

### 2. 同步共享数据源与无损图集到全端（SSOT）
修改 `shared/catalog.json` 后，在仓库根目录执行：
```powershell
npm run export:catalog
```
该命令会自动完成：
1. 校验 `machineGroup` 引用完整性并补齐 `shared/catalog.json` 中的 `iconKey` / `gamePrefabId`；
2. 读取 `shared/atlas-slots.json` 更新 `shared/icons-manifest.json` 并编译紧凑图集索引 `shared/icons-index.json`（`mode: "atlas"`）；
3. 生成拆分运行包 `shared/runtime/`（`core-catalog.json`、`graph-pack.json`、`packs/industrial_rev.pack.json`）并以实文件复制（零符号链接）将 `bp-atlas-map.json` 与 6 张无损 WebP 图集（`public/a/*.webp`）同步至 `heybox-miniapp/src/shared-data/`、`heybox-miniapp/public/a/`，同时同步完整 `catalog.json` 至 `oni-mod/workshop/OniModulePlanner/data/catalog.json`；
4. 重新生成 `shared/parity-fixtures.json`（15 组典型与压力场景）供 Mod 端数值一致性校验。

> - 若仅需同步目录与图集、不重新生成 `parity-fixtures.json`，可运行 `npm run sync:catalog`。
> - 跨电脑调整或新增贴图（无需 `scratch/` 缓存）：先运行 `npm run atlas:unpack` 解包查看（输出到 `scratch/unpacked-assets/`），把新增/修改的图标放入 `scratch/icon-staging/` 后执行 `npm run atlas:add`（**无损 WebP 零代际损耗**重打包并自动同步全端，需 Python + Pillow）。

### 3. 编译、打包与校验游戏内 Mod（`oni-mod/`）
```powershell
# 运行 C# 与 Web 端数值一致性校验（误差 < 0.02）
dotnet run --project oni-mod/OniModulePlannerMod.Tests/OniModulePlannerMod.Tests.csproj

# Release 编译、ILRepack 合并 PLib.dll、生成安装包并同步到本地开发目录
dotnet build oni-mod/OniModulePlannerMod/OniModulePlannerMod.csproj -c Release
```
> 默认引用 `C:\Program Files (x86)\Steam\steamapps\common\OxygenNotIncluded`，编译完成后：
> - 生成压缩包：`oni-mod/release/OniModulePlanner-v0.1.0.zip`（解压到游戏 `mods/local/` 即用）
> - 自动同步部署到本机开发目录：`%USERPROFILE%\Documents\Klei\OxygenNotIncluded\mods\dev\OniModulePlanner\`

### 4. 开发与构建小黑盒小程序（手机 + PC）
```powershell
# 在仓库根目录一键类型检查并构建小黑盒小程序
npm run heybox:build

# 或进入小程序目录进行真机/PC 调试台联调
cd heybox-miniapp
npm install
npm run dev       # 启动 hb-sdk 调试台（可切换手机/PC 视图）
npm run build     # 执行 tsc --noEmit && hb-sdk build
```
> 上架登录、绑定小程序、关联《缺氧》游戏与提交审核步骤详见 [小黑盒小程序发布与图标指南](./heybox-miniapp/PUBLISH_AND_ICONS_GUIDE.md)。

### 5. 构建与发布安卓独立 APK（Capacitor + GitHub Actions）
```powershell
npm run android:sync   # 编译 Web 产物并同步至 android/
npm run android:open   # 可选：用本地 Android Studio 打开工程
```
> 推荐使用 GitHub Actions 云端免 Android Studio 自动签名构建与发布至 GitHub Releases，签名密钥生成与 Secrets 配置步骤详见 [安卓 APK 构建与发布指南](./docs/ANDROID_APK_GUIDE.md)。

---

## 多端协同开发顺序

本仓库所有迭代、修复与调整默认遵循以下顺序（详见 [AGENTS.md](./AGENTS.md)）：

1. **Web 端优先**：在 `src/` 与 `shared/` 完成功能实现、修复与验证（`npm run lint && npm run build`），涉及数据时运行 `npm run export:catalog`。
2. **同步 Mod 端**：对齐 `oni-mod/OniModulePlannerMod/` 的引擎、模型与 UI，通过 `OniModulePlannerMod.Tests` 与 `Release` 编译。
3. **同步小程序手机端**：对齐 `src/components/mobile/` 与 `heybox-miniapp/src/MiniApp.tsx` 的移动端路径，核对触控热区与窄屏表现。
4. **同步小程序 PC 端**：核对 `heybox-miniapp/src/MiniApp.tsx` 桌面分支与 `src/App.tsx` 状态/回调一致，最后通过 `npm run heybox:build`。

---

## 文档索引

| 文档 | 说明 |
| --- | --- |
| [AGENTS.md](./AGENTS.md) | 全仓 AI 开发准则、四端同步顺序、改动对照表与校验门禁 |
| [GEMINI.md](./GEMINI.md) | Antigravity / Gemini 快捷入口约束（继承 `AGENTS.md`） |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | 四端共享壳层、计算引擎分层、懒加载分包与图谱 60fps 渲染优化说明 |
| [docs/ANDROID_APK_GUIDE.md](./docs/ANDROID_APK_GUIDE.md) | 安卓离线 APK 签名密钥生成、GitHub Actions 云端自动发布与安装说明 |
| [shared/schema-contract.md](./shared/schema-contract.md) | 共享百科目录、实体图标清单与跨端 JSON 互通协议（`ONI-U60-Planner-1.1`） |
| [heybox-miniapp/README.md](./heybox-miniapp/README.md) | 小黑盒小程序（手机 + PC）架构、平台分流与日常命令 |
| [heybox-miniapp/PUBLISH_AND_ICONS_GUIDE.md](./heybox-miniapp/PUBLISH_AND_ICONS_GUIDE.md) | 小黑盒工坊上架流程与实体贴图提取/同步指南 |
| [wiki/README.md](./wiki/README.md) | 游戏本体 / 全 DLC / 工业革命 Wiki 参考数据说明 |
