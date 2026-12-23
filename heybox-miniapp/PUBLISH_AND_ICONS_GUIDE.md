# 《缺氧 ONI 规划器》小黑盒小程序发布 & 全端图标同步指南

本仓库已完成全端一体化底座与实体图标同步：
1. **全端唯一数据源（SSOT V2）**：Web 网页端（`src/`）、游戏内 C# Mod（`oni-mod/`）与小黑盒小程序手机/PC 端（`heybox-miniapp/`）统一以根目录 `shared/catalog.json`（`ONI-U60-Catalog-1.2`）为唯一维护源，通过 `npm run export:catalog` 自动编译为首屏核心包、图谱按需包与工业革命懒加载内容包。
2. **小黑盒工坊小程序（`heybox-miniapp/`）**：基于 `@heybox/hb-sdk` 搭建，支持手机端（`MobileWorkspace` 底部导航 + 抽屉面板 + 7 个触控优化视图）与 PC 端（宽屏双栏可缩放窗口），集成账号隔离存储、系统剪贴板、顶栏主题同步、工作台 50 步撤销/重做与 `ONI1:` 紧凑蓝图分享码。
3. **实体图集与蓝图图集体系（`public/a/*.webp` & `shared/icons-index.json`）**：全部 915+ 实体图标与蓝图贴图已打包为 **6 张 `≤2048×2048` 无损 WebP 图集**（`i0..i2.webp`、`bp0..bp1.webp`、`bps.webp`，`lossless=True, method=6`、偶数坐标对齐、`2px` 透明间距防串色），同步至小程序 `public/a/`（零符号链接），彻底消除千余散装图片文件且反复增量更新零代际损耗。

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

### 2. 跨电脑无损修改/补齐贴图流程（不依赖 `scratch/`）
仓库已直接保存无损 WebP 图集（`public/a/*.webp`），任何装有 Node.js + Python（`pip install pillow`）的电脑都可以零损耗维护贴图：
- **查看/取出现有贴图**：在根目录运行 `npm run atlas:unpack`，自动将全部实体图标与蓝图贴图无损解包到 `scratch/unpacked-assets/`；
- **新增/替换贴图**：按 `scratch/icon-staging/icons/<复数分类>/<id>.(webp|png)` 或 `scratch/icon-staging/{bp-sprites,bp-tiles,bp-conduits,bp-ports}/<id>.(webp|png)` 放入**仅需改动的几张图**（也可用 `scripts/icon-extract/` 从本机游戏本体提取，脚本默认输出至此目录）。

### 3. 一键无损合入图集并同步到全端
更新 `scratch/icon-staging/` 后，在**仓库根目录**执行：
```powershell
npm run atlas:add
```
脚本会自动完成：
1. 调用 `scripts/pack_atlases.py --add scratch/icon-staging` 无损解包现有图集、覆盖新图并以 **WebP 无损编码（`lossless=True, method=6`）**重打包为 `public/a/*.webp`、`shared/atlas-slots.json` 与 `shared/runtime/bp-atlas-map.json`（未改动贴图像素完全不变，**零代际损耗**）；
2. 触发 `npm run export:catalog` 刷新 `shared/icons-manifest.json`、`shared/icons-index.json`（`mode: "atlas"`），以**实文件复制（零符号链接）**同步到 `heybox-miniapp/src/shared-data/` 与 `heybox-miniapp/public/a/`，同时同步完整 `catalog.json` 至 `oni-mod/workshop/OniModulePlanner/data/catalog.json`；
3. 刷新 `shared/parity-fixtures.json`。

随后按需验证构建即可：
```powershell
npm run test:engine   # 引擎自动化回归测试
npm run build         # Web 端
npm run heybox:build  # 小黑盒小程序端（手机 + PC）
```
