# AGENTS.md

《缺氧 ONI 模块产出规划器》AI Agent 精简工作指南。架构与数据细节按需查阅对应文档，不在此赘述。

## 项目形态与入口

| 端 | 核心路径 | 说明 |
| --- | --- | --- |
| **Web（主开发端）** | `src/`、`public/`、`tests/` | React 19 + TS + Vite 8 + Tailwind；所有功能与修复优先落地于此 |
| **C# 游戏内 Mod** | `oni-mod/` | `net48` 独立引擎与 UI，消费完整 `shared/catalog.json` |
| **小黑盒 · 手机/PC** | `heybox-miniapp/`、`src/components/mobile/` | 复用 `src/shell/` 与业务模块，经 `heyboxBridge` 适配宿主 |
| **共享数据源（SSOT）** | `shared/catalog.json` | 唯一静态数据主源，经脚本编译并同步至全端 |

- **共享壳层**：顶层状态、迁移、分享码与跨端回调统一维护在 `src/shell/`。
- **本地参考资产（已排除 Git 提交）**：
  - `scratch/decomp_latest/`：ONI 最新反编译 C# 源码（含 `TUNING/FOOD.cs`、`STRINGS/ITEMS.cs`、`SapTree.cs`、`SapTreeConfig.cs` 等）。核对数值、配方、状态机或 DLC 机制时**默认优先查阅**此目录，而非凭记忆猜测。
  - `scratch/ONI_Icons_Export/`：游戏全量导出原生图标包（含 `export_report.json`、`matched/` 与 `all_by_prefab/{building,critter,element,geyser,item,plant}/`）。补全缺失图标或校验实体图标时**默认优先从此目录选取**；其他电脑无 `scratch/` 时也可先运行 `npm run atlas:unpack` 从仓库内**无损 WebP 图集**解包查改，再将新增/替换文件放入 `scratch/icon-staging/` 后执行 `npm run atlas:add`（零代际损耗合入 `public/a/` 并同步全端）。
- **延伸文档（按需查阅）**：`docs/ARCHITECTURE.md`（架构与引擎管道）、`shared/schema-contract.md`（数据契约）、`heybox-miniapp/README.md`（小程序配置）、`docs/ANDROID_APK_GUIDE.md`（安卓 APK）、`README.md`。

## 开发与四端同步顺序

除用户明确只改单端外，按以下顺序推进，不可跳过 Web 或遗漏下游同步：

1. **Web 端（`src/`、`shared/`）**：先完成实现与验证；改引擎/求解器/迁移逻辑须在 `tests/engine.test.ts` 补回归测试。
2. **C# Mod（`oni-mod/`）**：涉及计算公式、规则字段或互通 JSON 变更时同步 C# 侧；纯静态数据改动确认 `export:catalog` 已同步；纯 Web 样式改动在总结中注明不涉及。
3. **小黑盒 · 手机端（`src/components/mobile/`、`src/shell/`）**：确认 7 个移动端视图同步生效，窄屏（≥375px）无横向溢出，平台判断统一走 `usePlatformMode`。
4. **小黑盒 · PC 端（`src/shell/`、`heybox-miniapp/`）**：核对桌面壳层、`vite.config.ts` 分包别名及宿主桥接（存储走 `readScopedJson`/`writeScopedJson`，剪贴板/顶栏走 `heyboxBridge`）。
5. **文档**：涉及结构、数据契约或命令变更时，同步更新对应文档。

## 校验命令

```bash
# 静态数据变更后同步全端；新增/更新图标先放入 scratch/icon-staging/ 再跑 atlas:add
npm run export:catalog
npm run atlas:add
npm run atlas:unpack  # 按需将 public/a/*.webp 解包到 scratch/unpacked-assets/ 查验

# Web 门禁
npm run test:engine && npm run lint && npm run build

# C# Mod 门禁（无 dotnet 环境时在汇报中标注待 Windows 复核）
dotnet run --project oni-mod/OniModulePlannerMod.Tests/OniModulePlannerMod.Tests.csproj
dotnet build oni-mod/OniModulePlannerMod/OniModulePlannerMod.csproj -c Release

# 小黑盒小程序门禁（覆盖手机 + PC）
npm run heybox:build
```

## 工程红线

- **严守 SSOT**：静态数据只改 `shared/catalog.json` 后跑 `npm run export:catalog`；图标/蓝图贴图统一走无损 WebP 打包器 `scripts/pack_atlases.py`（`npm run atlas:unpack` / `npm run atlas:add`）合入 `public/a/`；禁止手改 `shared/runtime/*`、`shared/atlas-slots.json`、`shared/icons-index.json`、`heybox-miniapp/src/shared-data/*`、`heybox-miniapp/public/a/*`、`oni-mod/workshop/OniModulePlanner/data/catalog.json`。
- **零符号链接**：禁止在 `heybox-miniapp/` 中创建符号链接（`hb-sdk build` 要求实文件）。
- **核电模块独立**：`NuclearPowerModule` / `MobileNuclearView` / `nuclearCalc.ts` 保持独立页签与引擎，禁止并入通用模块工作台。
- **禁误引图谱包**：非图谱模块查动植物统一用 `src/data/plants.ts` / `src/data/critters.ts`，禁止导入 `src/data/wikiGraph.ts`。
- **操作安全**：只改任务相关模块；未经明确要求，不执行 `git push`、`npm run deploy`，不修改发布版本号或线上配置。

## 协作约定

- **同步进度**：动手前简短说明计划；遇新发现、切方向、卡点或连续 4–5 步操作后简短同步，避免长时间沉默。
- **四端汇报**：完成任务时按 **Web 端 / Mod 端 / 小程序手机端 / 小程序 PC 端** 简明列出改动与校验结果（未涉及或缺少工具链时说明）。
