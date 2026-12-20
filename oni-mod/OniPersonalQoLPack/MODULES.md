# OniPersonalQoLPack（18 合 1 个人实用整合包）溯源与维护文档

- **目标游戏版本**：《缺氧 Oxygen Not Included》U60-766861（兼容 Moono .NET 10 引擎）
- **最后同步与校验日期**：2026-12-20
- **统一运行库**：PLib 4.17.1（单份 ILRepack 合并，消除原 10+ 个旧版/独立 `PLib.dll` 带来的启动警告与版本冲突）
- **Mod StaticID**：`Local.OniPersonalQoLPack`

---

## 一、已整合 Mod 完整清单（18 合 1 → 17 个独立子模块）

> 所有子模块均可在游戏内 **模组 → 个人实用功能整合包 → 选项** 中独立开关（全中文配置）。

| 序号 | 整合子模块目录 | 原 Mod 名称 | 原 Steam ID / 来源 | 原 DLL 版本 / 日期 | 本地修复与优化记录 |
| --- | --- | --- | --- | --- | --- |
| 1 | `Modules/PrintingPod/` | PrintingPodRefresh / 刷新选人 | `2841963310` | 2023-12-07 | **彻底重写修复**：不再拦截 `ImmigrantScreen.OnRejectAll`（完美兼容 `PrintListSelect` 全部刷新）；正确绑定打印舱 `modelDropDown` / `archetypeDropDown` 的 `targetDropDownContainer` 到最顶层并修正 `is_starter: false`，修复点击小人类型无效的 Bug |
| 2 | `Modules/PrintingPod/` | Always3Interests / 始终保持 3 种兴趣 | `1717999057` | 2026-11-28 | **全中文汉化 + 安全兜底**：将原 13 项英文设置全汉化，默认继承个人配置（5 兴趣/随机开/20 属性点/5 正面 0 负面/打印舱初始 5 级）；修复屏蔽仿生/普通小人与下拉框组合可能清空 `permittedModels` 的崩溃隐患；消除 `mod.yaml` 与旧 PLib 警告 |
| 3 | `Modules/ChainedDeconstruction/` | ChainedDeconstruction | `1737893485` | 2023 停更 | **U60 重写修复**：将失效的 `StandardWorker` 签名升级为 `WorkerBase`；改用 `KPrefabID.PrefabTag` 匹配（修复默认列表缺 `Complete` 后缀）；改用 `Building.Def.ObjectLayer` + 非递归 BFS + `Grid.IsValidCell` 校验，支持内置中文开关与全建筑连锁选项 |
| 4 | `Modules/SandboxAchievements/` | 去除沙盒模式限制 (`RemoveSandboxLockMode`) | `2549472747` | 2025-11-16 | 与成就解锁合并为统一模块，随时开关沙盒模式并在保存时清除 `debugWasUsed` |
| 5 | `Modules/SandboxAchievements/` | Achievement Enabler (`ONIAchievementEnabler`) | `1830166724` | 2024-01-08 | 与沙盒自由开关合并，解锁平台成就时自动临时放行沙盒/调试标志 |
| 6 | `Modules/FullMinerYield/` | Full Miner Yield | `2527442674` | 2023-12-02 | 100% 挖掘掉落（`WorldDamage.OnDigComplete` Transpiler），支持运行时开关 |
| 7 | `Modules/SuperCompost/` | 超级堆肥堆 (`Super.Compost`) | `3129448555` | 2024-10-16 | 消除原 GBK 乱码 DLL 文件名，保留高速堆肥转换率并支持选项开关 |
| 8 | `Modules/ManualGeneratorExp/` | 人力发电机可获取所有属性经验 | `3606741605` | 2025-12-21 | 消除 690KB 独立旧版 `PLib.dll` 与 `mod.yaml` 警告，保留开关与 1x~10x 经验倍率 |
| 9 | `Modules/GroundRendererFix/` | Fix GroundRenderer MarkDirty Crash | `local` | 2026-12-10 | 吸收本地防崩补丁，防止无效格或空引用导致 `GroundRenderer.MarkDirty` 闪退 |
| 10 | `Modules/QueueForSink/` | Queue For Sinks | `1881925531` | 2025-11-15 | 迁移 PeterHan 核心洗手排队逻辑，共享新版 PLib，支持开关 |
| 11 | `Modules/FallingSand/` | Falling Sand | `1855163252` | 2023-12-02 | 迁移自动挖掘掉落沙土逻辑，消除旧 PLib 缺失类型警告，支持开关 |
| 12 | `Modules/ShowRange/` | Show Building Ranges | `1960996649` | 2026-11-28 | 迁移建筑作用范围可视化（清扫器/望远镜/传感器/灯具等），共享新版 PLib，支持开关 |
| 13 | `Modules/RotateEverything/` | Rotate Everything | `1715709940` | 2026-11-28 | 迁移全建筑旋转逻辑（含光照、泵、门禁、扫地机、牧场等 24 处补丁），逐一核验 U60 签名 |
| 14 | `Modules/BiggerCameraZoomOut/` | Bigger Camera Zoom Out | `1717463209` | 2024-01-08 | 迁移镜头缩放扩展（含星图缩放），消除旧 PLib `CROPS.CROP_TYPES` 等缺失类型警告，全中文选项 |
| 15 | `Modules/EfficientFetch/` | Efficient Supply (`EfficientFetch`) | `1874600082` | 2025-11-15 | 迁移高效搬运与补料阈值优化，共享新版 PLib，支持全中文比例设置 |
| 16 | `Modules/ResearchQueue/` | Research Queue | `1893887916` | 2025-06-14 | 迁移科技树 Shift 排队功能与队列序号显示，共享新版 PLib |
| 17 | `Modules/SuppressNotifications/` | Suppress Notifications | `1832319118` | 2026-11-28 | 迁移建筑警告图标屏蔽、批量复制设置与工具栏入口，全中文按钮与提示 |
| 18 | `Modules/WoundedGoToMedBed/` | Wounded Go To Med Bed | `1822160024` | 2024-11-01 | 迁移伤员自动前往医疗床逻辑，消除旧 PLib 缺失类型警告，兼容 U60 `WoundMonitor` |
| 19* | `Modules/CleanFloors/` | Clean Floors | `1937854017` | 2026-11-28 | 迁移地板视觉清理（移除顶部草皮/矿渣装饰物），支持中文选项开关 |

*(注：上表按原 Mod 计数共 18 个独立旧 Mod——PrintingPod 合并了 2 个、SandboxAchievements 合并了 2 个，其余 14 个各自独立，合计 18 原 Mod → 17 子模块。)*

---

## 二、明确未整合项说明

- **`#12 Build Over Plants` (`1835394161`)**：反编译确认为 0 逻辑空壳 DLL（游戏本体已原生支持在野生植物上建造自动挖除），保持禁用即可。
- **`#36 ConvenientScheduling` (`3369089274`)**：按需求保留独立 Steam Mod 运行。
- **`#38 PrintListSelect` (`2019780544`)**：内置 300+ DLC 物品表且自带中文，由作者持续同步新版本，保留独立并与本整合包 `PrintingPod` 模块深度兼容。

---

## 三、后续游戏更新核对指南

当游戏发布大版本（如 U61+）或上游某原 Mod 发布新修复时：
1. 根据上表的 **原 Steam ID** 在工坊查看对应原 Mod 更新日志；
2. 定位到对应的 `Modules/<模块名>/` 目录局部更新代码，互不影响其他模块；
3. 如某模块在新版本出现异常，可直接在游戏内 Mod 选项面板将其单独关闭，然后用本工程编译命令重新构建：
   ```powershell
   dotnet build oni-mod/OniPersonalQoLPack/OniPersonalQoLPack.csproj -c Release
   ```
4. 更新本表中的“最后同步与校验日期”与“本地修复与优化记录”。
