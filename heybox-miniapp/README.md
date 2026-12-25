# 缺氧 ONI 规划器 · 小黑盒工坊小程序（手机端 + PC 端）

本目录是《缺氧 ONI 模块产出规划器》的**小黑盒工坊小程序**工程，基于 `@heybox/hb-sdk` + React 19 + Vite + Tailwind CSS 构建，同一份工程同时适配**小黑盒手机端**与**小黑盒 PC 端**。

> **开发顺序约束**：按根目录 [AGENTS.md](../AGENTS.md) 规范，所有业务功能与修复须**优先在仓库根目录 Web 端（`src/`）完成并验证**，再同步 Mod 端，随后同步本小程序的**手机端**与 **PC 端**。

---

## 架构与双端分流

- **源码与统一壳层复用（`@oni-src` + `src/shell/`）**：`vite.config.ts` 将 `@oni-src` 指向仓库根目录 `../src`，直接复用统一壳层（`src/shell/PlannerShell.tsx`、`usePlannerController.ts`、`colonyState.ts`、`stateMigrations.ts`）、六阶段工作台管道（`src/utils/workbench/stages/*`）、通用计算引擎（`src/utils/*`）、可扩展内容包注册中心（`src/data/contentPackRegistry.ts`）、桌面组件（`src/components/*`）与移动端工作台（`src/components/mobile/*`），支持 50 步工作台撤销/重做、v1.0–1.2 状态无损迁移、`ONI1:` 紧凑蓝图分享码及全部业务模块 `React.lazy` 按需加载（核电页面 `NuclearPowerModule` / `MobileNuclearView` 保持独立页签）。
- **宿主桥接与跨端云同步（`src/sdk/heyboxBridge.ts` + `src/shell/cloudSync.ts` + 薄入口 `src/MiniApp.tsx`）**：`MiniApp.tsx` 接入小黑盒本地账号隔离存储（`readScopedJson` / `writeScopedJson`）、**官方跨端云存储（`hbSDK.cloud.storage`，需 `cloud_storage` 权限）**、系统剪贴板、顶栏主题同步、后台切出即时落盘/上传与宿主 OS 平台探测。已登录小黑盒客户端时，手机端与 PC 端自动同步殖民地规划、自定义模块、蓝图与主题偏好（采用 UTF-8 安全 16 KB 分片、A/B 原子双槽防写坏、3.5s 防抖自动上传、回前台节流拉取与冲突弹窗保护）。
- **手机端 vs PC 端分流（`PlannerShell` + `usePlatformMode`）**：
  - **手机端（Android / iOS / OHOS）**：`usePlatformMode(hostPlatform)` 返回 `'mobile'`，按需加载 `MobileWorkspace`（底部导航 + 抽屉配置面板 + 7 个触控优化移动端视图）。
  - **PC 端（Windows / macOS）**：`usePlatformMode(hostPlatform)` 返回 `'desktop'`，渲染桌面端 `Sidebar` + `TopControlBar` + 7 个按需加载宽屏业务模块，兼容可缩放窗口（`minWidth: 375` ~ `defaultWidth: 1240`）。
- **SSOT V2 拆分运行包与无损 WebP 图集同步（零符号链接）**：`vite.config.ts` 将 `shared/runtime/core-catalog.json`、`graph-pack.json`、`packs/industrial_rev.pack.json`、`bp-atlas-map.json` 与紧凑图集索引 `icons-index.json`（`mode: "atlas"`）全部路由到小程序本地实文件副本（`src/shared-data/` 与 `public/a/` 6 张 `≤2048×2048` **无损 WebP** 图集），工业革命、图谱包与蓝图图集坐标表均按需懒加载。**严禁手工修改 `src/shared-data/` 或 `public/a/`**：数据变更后在仓库根目录运行 `npm run export:catalog`；跨电脑无 `scratch/` 改贴图时先跑 `npm run atlas:unpack` 查看，再把新/改贴图放入 `scratch/icon-staging/` 并跑 `npm run atlas:add`（无损重打包零损耗）。
- **详细架构说明**：见根目录 [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md)。

---

## 常用命令

```powershell
# 在 heybox-miniapp/ 目录内执行
npm install
npm run dev          # 启动 hb-sdk 调试台（可切换手机/PC 预览与宿主模拟）
npm run dev:web      # 仅启动纯 Vite 本地预览 (http://localhost:3100)
npm run typecheck    # TypeScript 类型检查 (tsc --noEmit)
npm run build        # 类型检查并打包小程序 (tsc --noEmit && hb-sdk build)
```

在仓库根目录也可直接执行一键构建：
```powershell
npm run heybox:build
```

---

## 发布与配置核对清单

提交小黑盒工坊审核前，请逐项核对 `heybox-miniapp/package.json` 中的 `heybox` 字段：

1. **`miniProgramId`**：通过 `npm run hb-sdk -- remote create` 创建或 `npm run hb-sdk -- remote bind <id>` 绑定。
2. **`icon` 与 `coverImages`**：确认已从占位图 `assets/heybox-placeholder.png` 切换为正式图标与运行截图（如 `assets/icon.png`、`assets/cover.png`）。
3. **`category` 与 `desc`**：当前已配置为 `tool` 及完整功能简介，发版前可按需微调。
4. **`platforms`**：当前声明 `android`、`ios`、`ohos`、`windows`、`macos`；仅保留已完成真机/PC 验收的平台。
5. **关联游戏（推荐）**：通过 `npm run hb-sdk -- remote games search "缺氧" --json` 核对 appid 并执行 `npm run hb-sdk -- remote games configure --app-id <appid>`，便于在 PC 游戏工作区被发现。

> 完整的登录、绑定、提审流程与游戏实体贴图提取说明见 [PUBLISH_AND_ICONS_GUIDE.md](./PUBLISH_AND_ICONS_GUIDE.md)。  
> 更多官方指南见 [小黑盒 CLI 文档](https://docs.xiaoheihe.cn/hb_sdk/guide/cli) 与 [SDK 文档](https://docs.xiaoheihe.cn/hb_sdk/)。
