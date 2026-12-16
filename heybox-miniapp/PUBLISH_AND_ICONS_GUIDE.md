# 《缺氧 ONI 规划器》小黑盒小程序发布 & 全端图标同步指南

本仓库已完成全端一体化底座与实体图标同步：
1. **全端唯一数据源（SSOT V2）**：Web 网页端（`src/`）、游戏内 C# Mod（`oni-mod/`）与小黑盒小程序手机/PC 端（`heybox-miniapp/`）统一以根目录 `shared/catalog.json`（`ONI-U60-Catalog-1.2`）为唯一维护源，通过 `npm run export:catalog` 自动编译为首屏核心包、图谱按需包与工业革命懒加载内容包。
2. **小黑盒工坊小程序（`heybox-miniapp/`）**：基于 `@heybox/hb-sdk` 搭建，支持手机端（`MobileWorkspace` 底部导航 + 抽屉面板 + 7 个触控优化视图）与 PC 端（宽屏双栏可缩放窗口），集成账号隔离存储、系统剪贴板、顶栏主题同步、工作台 50 步撤销/重做与 `ONI1:` 紧凑蓝图分享码。
3. **实体图标体系（`shared/icons-manifest.json` & 紧凑运行时索引 `icons-index.json`）**：已登记 **626** 个唯一实体（本体 + 5 大官方 DLC + Ronivan 工业革命 Mod）的 `iconKey` 与 `gamePrefabId`。目前已完成 **618 / 626** 张 96×96 WebP 贴图提取并同步全端（其余 8 项自动降级为内置几何 SVG 占位），运行时仅加载约 **18–22 KB** 的紧凑索引 `icons-index.json`，不再在运行时打包 217 KB 完整清单。

---

## 一、本地发布到小黑盒工坊步骤

> 由于 `hb-sdk login`、`remote create/bind` 与 `remote deploy` 需要登录你本人的小黑盒开放平台账号，请在本地环境执行以下命令：

### 1. 安装依赖与环境自检
```powershell
cd heybox-miniapp
npm install
npm run hb-sdk -- doctor
```

### 2. 核对上架图标与封面配置（审核前必做）
- 目录中已准备 `heybox-miniapp/assets/icon.png` 与 `heybox-miniapp/assets/cover.png`；
- 提交审核前请确认 `heybox-miniapp/package.json` 中的 `heybox.icon` 与 `heybox.coverImages` 已从占位图 `assets/heybox-placeholder.png` 替换为正式素材路径（建议 200×200 PNG 图标 + 1~3 张真实运行截图），修改后需重新构建。

### 3. 登录并绑定开放平台小程序
```powershell
# 1) 登录小黑盒开发者账号（弹出浏览器/二维码登录）
npm run hb-sdk -- login

# 2) 二选一：创建新小程序 或 绑定你在开放平台已创建的小程序 ID
npm run hb-sdk -- remote create
# 或：
npm run hb-sdk -- remote bind <你的 miniProgramId>

# 3) （推荐）关联游戏《Oxygen Not Included / 缺氧》，方便在 PC 游戏工作区被玩家发现
npm run hb-sdk -- remote games search "缺氧" --json
npm run hb-sdk -- remote games configure --app-id <查到的 appid>
```

### 4. 手机端 & PC 端真机/调试台联调
```powershell
npm run dev
```
使用小黑盒 App 扫码及 PC 端调试台分别验收：
- **小程序手机端（Android / iOS / OHOS）**：底部导航切换、关系导图缩放拖拽、抽屉配置面板、触控热区与窄屏无溢出；
- **小程序 PC 端（Windows / macOS）**：桌面双栏布局、窗口缩放（`375px` ~ `1240px+`）、导入导出剪贴板与顶栏配色同步。

### 5. 构建并提交审核
```powershell
# 如修改过根目录数据或图标，先回仓库根目录同步：
# npm run export:catalog

npm run build
npm run deploy -- --release-note "版本更新说明"
```
提交后可在 [小黑盒开放平台](https://open.xiaoheihe.cn/zh_cn/user_miniprogram/list?scope=mine) 查看审核状态与版本发布。

---

## 二、实体贴图提取与全端同步指南

### 1. 清单契约与目录规范
所有实体的图标状态登记在 `shared/icons-manifest.json`，单条记录结构示例：
```json
{
  "key": "buildings/aetn",
  "category": "building",
  "id": "aetn",
  "name": "反熵热量中和器 (AETN · 耗氢强冷)",
  "enName": "Anti Entropy Thermo-Nullifier (AETN)",
  "dlc": "base",
  "gamePrefabId": "AntiEntropyThermoNullifier",
  "relativePath": "icons/buildings/aetn.webp",
  "status": "ready",
  "fileExt": "webp"
}
```

**根目录图标路径规范（复数子目录，`public/icons/`）**：
- 建筑：`public/icons/buildings/<id>.webp`（或 `.png`，共 200 项）
- 动物：`public/icons/critters/<id>.webp`（或 `.png`，共 60 项）
- 植物：`public/icons/plants/<id>.webp`（或 `.png`，共 41 项）
- 物质：`public/icons/materials/<id>.webp`（或 `.png`，共 289 项）
- 间歇泉：`public/icons/geysers/<id>.webp`（或 `.png`，共 36 项）

推荐规格：**96×96 透明背景 WebP（或 PNG）**，单图控制在 3~8 KB 左右，便于随小程序包离线分发。

### 2. 增量提取/补齐剩余贴图
仓库已内置自动化提取脚本目录 `scripts/icon-extract/`：
- `run_extract.py` / `extract_icons.py`：批量解析游戏本体、官方 DLC 与工业革命 Mod 的 kanim/贴图资源并输出 96×96 透明 WebP；
- `resolve.py` / `overrides.json`：维护 `id` 与游戏 `prefabId` / kanim 资产的映射覆盖。

如需补齐剩余 `status: "placeholder"` 条目，可补充 `scripts/icon-extract/overrides.json` 后重跑提取脚本，或直接将手工/Mod 导出的 96×96 透明 `.webp`/`.png` 放入对应的 `public/icons/<复数分类>/<id>.webp`。

### 3. 一键同步到全端
更新 `public/icons/` 后，在**仓库根目录**执行：
```powershell
npm run export:catalog
```
脚本会自动完成：
1. 扫描 `public/icons/` 中已就绪的 `.webp` / `.png` 文件，更新 `shared/icons-manifest.json` 并生成极简运行时索引 `shared/icons-index.json`（~18 KB）；
2. 从 `shared/catalog.json` 编译拆分运行包至 `shared/runtime/`（`core-catalog.json`、`graph-pack.json`、`packs/industrial_rev.pack.json`）；
3. 以**实文件复制（零符号链接）**同步拆分包、扁平化图标索引 `icons-index.json`（~22 KB）与扁平图标文件到 `heybox-miniapp/src/shared-data/` 与 `heybox-miniapp/public/i/`，同时同步完整 `catalog.json` 至 `oni-mod/workshop/OniModulePlanner/data/catalog.json`；
4. 刷新 `shared/parity-fixtures.json`（11 组双端校验基线）。

随后按需验证构建即可：
```powershell
npm run test:engine   # 引擎自动化回归测试
npm run build         # Web 端
npm run heybox:build  # 小黑盒小程序端（手机 + PC）
```
