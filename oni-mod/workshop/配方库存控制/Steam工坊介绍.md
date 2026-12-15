[h1]配方库存控制 (Recipe Stock Control)[/h1]

还在为《缺氧》中后期产线爆仓、原料被「持续生产」烧空，或者复制人无休止翻堆肥浪费人力而烦恼吗？
本 Mod 为制造类建筑与常规转化/产出建筑提供[b]原生面板集成的库存自动控制功能[/b]，无需铺设繁琐的智能存储箱与自动化线缆，即可按[b]产物上限[/b]与[b]原材料下限[/b]自动启停生产！

[h2]主要功能[/h2]
[list]
[*][b]产物上限自动启停[/b]：勾选「启用库存自动控制」后，可自由设定目标重量（默认单位 [b]t[/b]，支持 [b]t / kg[/b] 一键切换、数值输入与滑块调节），实时显示当前星球库存与状态（如：[i]已达标停产[/i]）。
[*][b]多原材料下限保护（新增）[/b]：独立勾选「原材料大于设定值才生产」，可在卡片内折叠展开并[b]同时为多个原料分别设定保底库存[/b]（全部勾选原料同时满足“当前库存 > 设定下限”才开始生产）。可单独启用，也可与产物上限同时开启（双重条件同时满足才生产），彻底避免把煤炭、矿石等基础资源烧空。
[*][b]滞回区间防反复启停[/b]：产物上限支持开启「少于指定百分比时重新开启」（例如目标 300 t、低于 90% 即 270 t 时重新开启），有效避免在阈值附近频繁启停造成的复制人来回跑腿与功耗浪费。
[*][b]多配方/多产物独立控制与状态角标[/b]：同一建筑内不同配方各自独立控制，多产物配方支持自由切换监控产物；右侧配方列表直观展示 [b][自动][/b]（绿色，自动生产中）、[b][满停][/b]（橙色，产物达标停产）与 [b][缺料][/b]（红色，原料不足暂停）角标；未启用的配方仍可正常手动排产，互不干扰。
[*][b]智能平滑停产与防吐料[/b]：库存统计覆盖地面、已预约、复制人搬运途中及建筑输入仓内材料，杜绝搬运瞬间库存骤降引发的反复启停；暂停时保留机内输入仓原料不排出地面，且已备齐一整批或正在加工的批次会平滑做完后再停。
[*][b]气液储库与特殊熔炉适配[/b]：监测气体/液体时自动合并同星球储气库、储液库与瓶罐存量；针对原版玻璃熔炉、工业革命工业玻璃熔炉、等离子/选择性电弧熔炉等高温熔融产物，自动映射并统计冷却后的固态/常温成品库存。
[*][b]广泛建筑覆盖与快捷配置[/b]：覆盖全制造台（含原版 / DLC / 工业革命等第三方扩展配方）及堆肥堆、常规元素转化建筑；支持[b]复制建筑设置[/b]一键同步规则；界面底部及 Mod 选项支持调整[b]全局扫描周期[/b]（默认 5 秒，1–30 秒可调，修改即时生效）。
[*][b]中英双语 & 翻译模板[/b]：原生支持简体中文与英文（自动跟随游戏语言），内置 [b]translations/strings.pot[/b] 翻译模板方便社区扩展更多语言。
[/list]

[h2]使用方法[/h2]
[olist]
[*]选中任意支持的制造建筑（如窑炉、金属精炼器、钻头制造台等）或转化/产出建筑（如堆肥堆），打开对应配方/配置面板。
[*]在「配方库存控制」区域按需勾选 [b]启用库存自动控制[/b]（控产物上限）和/或 [b]原材料大于设定值才生产[/b]（控原料保底）。
[*]设置目标重量与单位（`t` / `kg`），产物上限可按需开启「少于指定百分比时重新开启」；多原料配方可展开原料列表逐项勾选阈值。
[*]完成设置后即可自动接管生产队列，也可用「复制设置」快速批量应用到同类型建筑。
[/olist]

[h2]更新日志（优化与新增功能）[/h2]
[list]
[*][b][新增] 多原材料下限控制[/b]：支持为任意配方或转化建筑独立开启原料保底开关，折叠列表内可同时勾选并配置多种原材料（AND 逻辑，全部大于设定下限时才生产），可与产物上限独立使用或叠加生效；配方列表新增 [b][缺料][/b] 状态角标。
[*][b][新增] 中英双语支持与翻译模板[/b]：完整提供英文与简体中文文本，并在 Mod 目录内置 [b]translations/strings.pot[/b] 供社区制作其他语言翻译。
[*][b][新增] 特殊熔炉相变映射与气液储库统计[/b]：支持原版玻璃熔炉、工业革命工业玻璃熔炉及等离子/电弧熔炉（含 [i]Chemical_SelectiveArcFurnace[/i]）高温熔融产物自动按固态成品查库存；气体/液体自动计入同星球储气/储液库。
[*][b][优化] 彻底解决搬运时库存归零与停产吐料鬼畜[/b]：库存查询改用含预约量的总库存并计入复制人搬运途中及本建筑输入仓未消耗材料，消除搬运瞬间归零导致的反复开关；暂停时拦截制造建筑排空输入仓的行为，不再把机内材料吐回地面，已凑齐的整批或加工中批次会平滑完成后再停。
[*][b][优化] 默认单位与界面排版修复[/b]：产物目标与原材料下限默认单位统一调整为 [b]t[/b]（仍可随时切换 kg）；修复 1440p 等高分辨率及窄侧边栏下的面板溢出、长文字截断与部分文本不显示问题，统一多产物双列等宽换行按钮与左对齐勾选框。
[*][b][优化] 扫描周期与热更新配置[/b]：全局扫描周期默认调整为 5 秒，支持面板与 Mod 选项内即时热修改，大基地运行更流畅。
[/list]

[h2]兼容性与反馈[/h2]
[list]
[*]支持《缺氧》本体及全 DLC，兼容添加新配方/新建筑的第三方 Mod（如工业革命等）。
[*]如遇到任何 Bug、翻译建议或希望适配更多建筑，欢迎在下方评论区留言反馈！
[/list]

[hr][/hr]

[h1]Recipe Stock Control (English Overview)[/h1]
Automatically pause and resume crafting recipes (and supported converter/production buildings such as Compost) based on your colony's [b]output stock cap[/b] and [b]input material reserves[/b]—directly inside the native building panel, with zero automation wiring required.

[h2]Key Features[/h2]
[list]
[*][b]Output Target Mass Control[/b]: Set target stock in [b]t[/b] (default) or [b]kg[/b] via input box or slider, with live planet-wide stock readout.
[*][b]Multi-Ingredient Minimum Reserve (New)[/b]: Independently enable minimum raw material thresholds (collapsible inline list, AND logic across all checked ingredients). Works standalone or combined with output caps so fabricators never drain critical raw resources.
[*][b]Hysteresis Restart Threshold[/b]: Optionally resume production only when output stock drops below a chosen percentage of the target (e.g., restart below 90%), preventing rapid on/off cycling.
[*][b]Per-Recipe Independence & Badges[/b]: Manage each recipe independently in multi-recipe fabricators with clear [b][Auto][/b], [b][Full][/b], and [b][Low][/b] badges, plus multi-output selector buttons, while keeping manual queues untouched.
[*][b]Smooth Batch Finish & No Material Dumping[/b]: Counts reserved, in-transit (Duplicant-carried), and buffered in-machine ingredients so stock never drops to 0 mid-delivery; pauses cleanly without dumping buffered ingredients from input storage onto the floor.
[*][b]Reservoirs & High-Temp Furnace Support[/b]: Automatically includes Gas/Liquid Reservoirs for fluid stock and maps molten outputs of Glass Forge / Industrial Revolution Glass Foundry & Plasma/Arc Furnaces to their cooled solid equivalents.
[*][b]Localization & Translation Template[/b]: Full English & Simplified Chinese support out of the box, with [b]translations/strings.pot[/b] included for community translators.
[*][b]Configurable Global Scan Interval[/b]: Adjust the global scan interval (default 5s, range 1–30s) directly in the panel or Mod Options with live hot-reload.
[/list]

[h2]Changelog (Recent Features & Improvements)[/h2]
[list]
[*][b][Added] Multi-Ingredient Minimum Reserve Control[/b]: Toggle per-recipe raw material reserve thresholds (expandable multi-ingredient list with AND logic) independently or alongside output stock caps, plus a dedicated [b][Low][/b] badge.
[*][b][Added] Full English Localization & .pot Template[/b]: Added complete English UI strings and included [b]translations/strings.pot[/b] for easy community translations.
[*][b][Added] High-Temp Furnace Mapping & Reservoir Stock[/b]: Added solid-output stock mapping for Glass Forge and Industrial Revolution Glass Foundry / Plasma & Selective Arc Furnaces, plus Gas/Liquid Reservoir stock aggregation.
[*][b][Fixed] Delivery Zero-Stock Dip & Pause Ejection Loop[/b]: Switched to total (including reserved) world inventory plus in-transit Duplicant storage and building input storage; prevented paused fabricators from ejecting buffered input items onto the floor and allowed ready/active batches to finish smoothly.
[*][b][Improved] UI Overflow & Text Wrapping Fixes[/b]: Fixed panel truncation/overflow at 1440p and narrow side-screens, fixed missing wrapped labels, aligned checkboxes and equal-width 2-column output buttons, and changed the default unit to [b]t[/b].
[/list]
