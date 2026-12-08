# 《缺氧 ONI 规划器》小黑盒小程序发布 & 三端图标提取指南

本仓库现已完成以下三端一体化底座：
1. **三端唯一数据源（SSOT）**：Web 网页端 (`src/`)、小黑盒小程序 (`heybox-miniapp/`)、游戏内 C# Mod (`oni-mod/`) 均统一消费根目录 `shared/catalog.json`。
2. **小黑盒工坊小程序 (`heybox-miniapp/`)**：基于 `@heybox/hb-sdk` 搭建，支持移动端底部 5 标签导航 + 抽屉配置面板、PC 客户端宽屏双栏、账号隔离本地存储（`accountKey`）、系统剪贴板与顶栏主题同步，已通过 `tsc --noEmit && hb-sdk build`。
3. **实体图标占位架构 (`shared/icons-manifest.json`)**：已自动登记 **558** 个实体（本体 + 5 大官方 DLC + Ronivan 工业革命 Mod）的 `iconKey` 与 `gamePrefabId`。当前以工业几何 SVG 占位，待你在本地提取游戏贴图后即可一键点亮三端。

---

## 一、本地发布到小黑盒工坊步骤

> 由于 `hb-sdk login`、`remote create/bind` 与 `remote deploy` 需要登录你本人的小黑盒开放平台账号，请在本地克隆/拉取本仓库后执行：

### 1. 安装依赖与检查环境
```bash
cd heybox-miniapp
npm install
npm run hb-sdk -- doctor
```

### 2. 替换上架图标与封面（上架审核前必做）
当前 `heybox-miniapp/assets/heybox-placeholder.png` 为脚手架生成的 200×200 占位图。提交审核前请替换为正式素材，并同步更新 `heybox-miniapp/package.json` 中的 `heybox.icon` 与 `heybox.coverImages` 字段（建议 200×200 PNG 图标 + 1~3 张真实运行截图）。

### 3. 登录并绑定开放平台小程序
```bash
# 1) 登录小黑盒开发者账号（会弹出浏览器/二维码登录）
npm run hb-sdk -- login

# 2) 二选一：创建新小程序 或 绑定你在开放平台已创建的小程序 ID
npm run hb-sdk -- remote create
# 或：
npm run hb-sdk -- remote bind <你的 miniProgramId>

# 3) （推荐）关联游戏《Oxygen Not Included / 缺氧》，方便在 PC 游戏工作区被玩家发现
npm run hb-sdk -- remote games configure
```

### 4. 真机/宿主联调
```bash
npm run dev
```
使用小黑盒 App / PC 端调试台预览移动端（底部 5 标签 + 关系导图双指缩放 + 抽屉面板）与 PC 宽屏表现。

### 5. 构建并提交审核
```bash
npm run build
npm run deploy -- --release-note "首发版：缺氧 U60 关系导图、模块配比、种养计算、间歇泉与殖民地总账"
```
提交后可在 [小黑盒开放平台](https://open.xiaoheihe.cn/zh_cn/user_miniprogram/list?scope=mine) 查看审核状态与版本发布。

---

## 二、本地提取游戏 / DLC / 工业革命 Mod 图标并点亮三端

### 1. 清单契约：`shared/icons-manifest.json`
所有需要提取的实体已自动列出在 `shared/icons-manifest.json` 中，每条记录结构如下：
```json
{
  "iconKey": "building/electrolyzer",
  "category": "building",
  "id": "electrolyzer",
  "name": "电解器 (Electrolyzer)",
  "dlc": "base",
  "gamePrefabId": "Electrolyzer",
  "relativePath": "icons/building/electrolyzer.webp",
  "status": "placeholder"
}
```

目录规范（根目录 `public/icons/`）：
- 建筑：`public/icons/building/<id>.webp`（或 `.png`）
- 动物：`public/icons/critter/<id>.webp`（或 `.png`）
- 植物：`public/icons/plant/<id>.webp`（或 `.png`）
- 物质：`public/icons/material/<id>.webp`（或 `.png`）
- 间歇泉：`public/icons/geyser/<id>.webp`（或 `.png`）

推荐尺寸：**64×64 或 96×96 透明背景 WebP（或 PNG）**。控制单图在 3~8 KB 内，558 张全量约 2~3 MB，可直接随小程序包离线分发。

### 2. 两条推荐提取方案（交给你本地 Agent 执行）

#### 方案 A（最省力、最准确）：通过 C# Mod 导出器直接渲染游戏内 UI 图标
本仓库已有 `oni-mod/` C# Mod 工程。你可以在本地让 Agent 给 Mod 增加一个临时开发命令：
1. 读取 `shared/icons-manifest.json` 中的 `gamePrefabId`；
2. 在游戏主菜单加载完成后，对每个 `prefabId` 调用 `Def.GetUISprite(prefabId)` 获取官方（含已启用 DLC 及 Ronivan 工业革命 Mod）已合成着色后的 `Sprite`；
3. 将 `Sprite.texture` 拷贝至可读 `Texture2D`，按 96×96 透明背景保存为 PNG，再批量转 WebP 放入 `public/icons/<category>/<id>.webp`。

> 优点：自动兼容本体、5 个官方 DLC、以及订阅的 Ronivan's Legacy 工业革命 Mod，无需手工拼装 kanim 骨骼。

#### 方案 B（离线静态解包）：AssetStudio + kanimal-se
1. 从本地 Steam 安装目录读取本体与 DLC 资源：
   `OxygenNotIncluded/OxygenNotIncluded_Data/sharedassets*.assets`
2. 工业革命 Mod 资源位于 Steam 创意工坊目录的 `anim/assets/` 与 `templates/`；
3. 使用 `AssetStudio` 或 `kanimal-se` 导出首帧 `ui` 图标，按 `shared/icons-manifest.json` 的 `id` 重命名并输出至 `public/icons/<category>/<id>.webp`。

### 3. 一键同步并点亮三端
将提取好的图标放入根目录 `public/icons/` 后，在仓库根目录运行一条命令：
```bash
npm run export:catalog
```
该脚本会自动完成：
1. 扫描 `public/icons/` 中已就绪的 `.webp`/`.png` 文件；
2. 自动更新 `shared/icons-manifest.json` 中对应条目的 `status: "ready"` 与实际 `relativePath`；
3. 自动同步 `catalog.json`、`icons-manifest.json` 以及实体图标文件到 `heybox-miniapp/src/shared-data/`、`heybox-miniapp/public/icons/` 与 `oni-mod/workshop/OniModulePlanner/data/catalog.json`；
4. 重新执行 `npm run build`（网页端）与 `npm run heybox:build`（小黑盒小程序端）即可看到全部真实图标自动替换占位图。
