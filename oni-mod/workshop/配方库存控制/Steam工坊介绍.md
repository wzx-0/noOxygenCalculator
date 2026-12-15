[h1]配方库存控制 (Recipe Stock Control)[/h1]

还在为《缺氧》中后期产线爆仓、原料被「持续生产」烧空，或者复制人无休止翻堆肥浪费人力而烦恼吗？
本 Mod 为制造类建筑与部分产出建筑提供**原生面板集成的库存自动控制功能**，无需铺设繁琐的智能存储箱与自动化线缆，即可按当前库存自动启停生产！

[h2]主要功能[/h2]
[list]
[*][b]按目标重量自动启停[/b]：勾选「启用库存自动控制」后，可自由设定目标重量（支持 [b]kg / t[/b] 单位一键切换、数值输入与滑块调节），并实时显示当前库存与状态（如：[i]已达标停产[/i]）。
[*][b]滞回区间防反复启停[/b]：支持开启「少于指定百分比时重新开启」（例如目标 300 t、低于 80% 即 240 t 时重新开启），有效避免在阈值附近频繁启停造成的复制人来回跑腿与功耗浪费。
[*][b]多配方独立控制与状态角标[/b]：同一建筑内不同配方各自独立控制，右侧配方列表直观展示 [b][满停][/b]（橙色，已达标停产）与 [b][自动][/b]（绿色，自动补货中）角标；未启用的配方仍可正常手动排产，互不干扰。
[*][b]支持常规产出建筑[/b]：不仅适用于多配方制造台（窑炉、工作台等，兼容原版 / DLC / 第三方扩展配方），同样支持如 [b]堆肥堆[/b] 等建筑的产出库存控制，达标自动停产，解放人力。
[*][b]可调全局扫描周期[/b]：界面内直接通过 `-` / `+` 调整全局扫描周期（默认 2 秒），在响应速度与大基地性能开销之间自由平衡。
[/list]

[h2]使用方法[/h2]
[olist]
[*]选中任意支持的制造建筑（如窑炉、钻头/引导设备制造台等）或堆肥堆，打开对应配方/配置面板。
[*]在「配方库存控制」区域勾选 [b]启用库存自动控制[/b]。
[*]设置目标重量与单位（`kg` / `t`），按需勾选并设置「少于指定百分比时重新开启」。
[*]完成设置后即可自动接管生产队列，达标自动停产、低于阈值自动恢复。
[/olist]

[h2]更新日志（优化与新增功能）[/h2]
[list]
[*][b][新增] 多原材料下限控制[/b]：支持为任意配方或转化建筑独立开启原料保底开关，折叠列表内可同时勾选并配置多种原材料（AND 逻辑，全部大于设定下限时才生产），可与产物上限独立使用或叠加生效；配方列表新增 [b][缺料][/b] 状态角标。
[*][b][新增] 中英双语支持与翻译模板[/b]：完整提供英文与简体中文文本，并在 Mod 目录内置 [b]translations/strings.pot[/b] 供社区制作其他语言翻译。
[*][b][新增] 特殊熔炉相变映射与气液储库统计[/b]：支持原版玻璃熔炉、工业革命工业玻璃熔炉及等离子/电弧熔炉（含 [i]Chemical_SelectiveArcFurnace[/i]）高温熔融产物自动按固态成品查库存；气体/液体自动计入同星球储气/储液库。
[/list]

[h2]兼容性与反馈[/h2]
[list]
[*]支持《缺氧》本体及全 DLC，兼容添加新配方的第三方 Mod（如工业革命等）。
[*]如遇到任何 Bug、翻译问题或希望支持更多建筑，欢迎在下方评论区留言反馈！
[/list]

[hr][/hr]

[h1]Recipe Stock Control (English Overview)[/h1]
Automatically pause and resume crafting recipes (and supported production buildings such as Compost) based on your colony's current stock—directly inside the native building panel, with zero automation wiring required.

[h2]Key Features[/h2]
[list]
[*][b]Target Mass Control[/b]: Set target stock in [b]kg[/b] or [b]t[/b] via input box or slider, with live stock readout.
[*][b]Hysteresis Restart Threshold[/b]: Optionally resume production only when stock drops below a chosen percentage of the target (e.g., restart below 80%), preventing rapid on/off cycling.
[*][b]Per-Recipe Independence & Badges[/b]: Manage each recipe independently in multi-recipe fabricators with clear status badges, while keeping manual queues untouched.
[*][b]Configurable Global Scan Interval[/b]: Adjust the global scan interval (default 2s) directly in the panel for optimal late-game performance.
[/list]