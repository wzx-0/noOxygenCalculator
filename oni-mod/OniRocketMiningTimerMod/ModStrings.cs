using System;
using System.Collections.Generic;

namespace OniRocketMiningTimerMod
{
    /// <summary>
    /// 集中管理的本地化词条（默认英文基准，支持 translations/zh.po 与内置简体中文兜底）。
    /// </summary>
    public static class ModStrings
    {
        public static class UI
        {
            // ---- 侧边栏标题 ----
            public static LocString POI_PANEL_TITLE = "Space POI Recovery";
            public static LocString ROCKET_PANEL_TITLE = "Rocket Mining Timer";
            public static LocString TOGGLE_DETAILS_EXPAND = "+ Details";
            public static LocString TOGGLE_DETAILS_COLLAPSE = "- Compact";
            public static LocString TOGGLE_PANEL_COLLAPSE = "- Hide";
            public static LocString TOGGLE_PANEL_EXPAND = "+ Show";

            // ---- 通用单位与标签 ----
            public static LocString UNIT_CYCLES = "cycles";
            public static LocString UNIT_CYCLE_SHORT = "cyc";
            public static LocString UNIT_SEC_SHORT = "s";
            public static LocString UNIT_HEXES = "hex";
            public static LocString UNIT_HEX_PER_CYCLE = "hex/cyc";

            // ---- 星图矿带详情界面（2B） ----
            public static LocString POI_FULL_RECHARGE_LABEL = "Full Recharge (0% -> 100%)";
            public static LocString POI_REMAINING_RECHARGE_LABEL = "Time to Full";
            public static LocString POI_REMAINING_RECHARGE_TOOLTIP_FMT = "Average remaining: {0} cycles.\nIn game, POIs recharge once per New Day (~{1} whole cycles).";
            public static LocString POI_REMAINING_FULL = "Full (0 cycles)";
            public static LocString POI_RECHARGE_RATE_LABEL = "Recharge Rate";
            public static LocString POI_CAPACITY_LABEL = "Current / Max Mass";
            public static LocString POI_CAPACITY_LIBERATED_TIP_FMT = "Regenerative core: {0} / {1}\nStarmap hex loose inventory: {2} (collectible directly, does not regenerate).";
            public static LocString POI_LIBERATED_SHORT_FMT = "Loose {0}";
            public static LocString POI_STATE_RATIO_LABEL = "Matter States";
            public static LocString POI_NO_RECHARGE_HINT = "This space POI does not regenerate harvestable mass.";

            public static LocString STATE_SOLID = "Solid";
            public static LocString STATE_LIQUID = "Liquid";
            public static LocString STATE_GAS = "Gas";

            // ---- 火箭挖矿侧边栏：状态与提示 ----
            public static LocString ROCKET_TARGET_FMT = "Target: {0} ({1} hex round-trip)";
            public static LocString ROCKET_SPEED_FMT = "Effective Speed: {0} ({1})";
            public static LocString ROCKET_NO_DEST_HINT = "Set a harvestable Space POI destination on the Starmap to calculate mining cycle times.";
            public static LocString ROCKET_NO_CARGO_HINT = "No cargo bay matches this POI's resource states (Solid/Liquid/Gas). Add a matching cargo bay.";
            public static LocString ROCKET_INVALID_SPEED_HINT = "Rocket speed is 0. Ensure an engine and a pilot module or fueled Robo-Pilot (>1 data bank) are installed.";
            public static LocString ROCKET_ZERO_RECHARGE_HINT = "Target Space POI has no regeneration rate.";
            public static LocString ROCKET_HARDWARE_SUMMARY_FMT = "Drillcones: {0} ({1} max)  |  Speed: {2}";
            public static LocString ROCKET_CARGO_SUMMARY_FMT = "Cargo Bays: S {0} / L {1} / G {2}";

            // ---- 四项核心时间（语雀公式体系） ----
            public static LocString RECOMMENDED_INTERVAL_LABEL = "Recommended Interval (Zc)";
            public static LocString RECOMMENDED_INTERVAL_TOOLTIP_FMT = "Wait time after landing before next launch.\nFormula: Zc = C - (Rc + Wc) = {0} - ({1} + {2}) = {3} cycles.\nGround prep margin: {4} cycles.";
            public static LocString MARGIN_CLAMP_NOTE_FMT = "POI regenerates faster than trip; clamped to prep margin ({0}).";

            public static LocString POI_RECOVERY_TIME_LABEL = "POI Recovery Time (C)";
            public static LocString POI_RECOVERY_TIME_TOOLTIP_FMT = "Cycles for the POI to regenerate the {0} mined per trip (at {1}).";

            public static LocString RESIDENCE_TIME_LABEL = "Mining Residence (Rc)";
            public static LocString RESIDENCE_TIME_TOOLTIP_FMT = "Max of drilling {0} at {1} kg/s ({2} drillcone(s)) = {3} cyc, and cargo bay collection = {4} cyc.";

            public static LocString ROUND_TRIP_TIME_LABEL = "Rocket Round-Trip (Wc)";
            public static LocString ROUND_TRIP_TIME_TOOLTIP_FMT = "Flight time for {6} effective hexes ({0} route / {1} each way; launch & landing skip 1 hex each) at {2} hex/cycle.\nBase speed RsB = {3}, Multiplier = {4}x ({5}).";

            // ---- 3A: 时间传感器与信号计数器推荐值 ----
            public static LocString SENSOR_SECTION_TITLE = "Automation Sensor Setup";
            public static LocString SENSOR_COUNTER_FMT = "Timer (Cycle): Red {0} / Green {0}  |  Counter: {1}";
            public static LocString SENSOR_SINGLE_FMT = "Timer (Cycle): Red {0} / Green {1} (Direct)";
            public static LocString SENSOR_LIMIT_WARN_FMT = "Exceeds 200-cycle timer limit! Increase Counter to >= {0}.";
            public static LocString SENSOR_TOOLTIP_FMT = "Counter Split Mode: Red = Green = Zc / (2 x {0}) = {1} cycles.\nDirect Single Timer Alt: Red {2} / Green {3} cycles.\nCustomize margin, mode & counter in Mod Options.";

            // ---- 3B: 单次开采上限与周期均摊产出 ----
            public static LocString YIELD_SECTION_TITLE = "Yield & Amortized Output";
            public static LocString PER_TRIP_YIELD_LABEL = "Per-Trip Yield Cap";
            public static LocString PER_TRIP_NET_FMT = "{0} (Mined {1})";
            public static LocString LOOP_CYCLE_LABEL = "Full Loop (Wc+Rc+Zc)";
            public static LocString AVG_YIELD_RATE_LABEL = "Avg Net Output";
            public static LocString DIAMOND_LOW_NOTE_FMT = "Loaded diamond only mines {0} (full capacity {1}).";
            public static LocString WASTED_STATE_NOTE = "Cargo bays do not stop drilling when full; excess/unmatched mass remains in the starmap hex inventory.";
            public static LocString ELEMENT_YIELD_TOOLTIP_HEADER = "Amortized Net Output by Element:";
            public static LocString ELEMENT_YIELD_ROW_FMT = "  • {0} ({1}%): {2}/trip -> {3}";
            public static LocString ELEMENT_YIELD_NO_CARGO_FMT = "  • {0} ({1}%): no matching cargo bay";

            // ---- 航速来源说明 ----
            public static LocString SPEED_SRC_LIVE = "In-Flight Live";
            public static LocString SPEED_SRC_PILOT_FMT = "Pilot Lv.{0}";
            public static LocString SPEED_SRC_ROBO = "Robo-Pilot";
            public static LocString SPEED_SRC_PILOT_ROBO_FMT = "Pilot Lv.{0} + Robo";
            public static LocString SPEED_SRC_AUTOPILOT = "Unmanned 0.5x";
            public static LocString SPEED_SRC_NO_PILOT = "No Pilot/Robo";
        }

        public static class OPTIONS
        {
            public const string GROUND_MARGIN_TITLE_KEY = "STRINGS.ONIROCKETMININGTIMER.OPTIONS.GROUND_MARGIN_TITLE";
            public const string GROUND_MARGIN_TOOLTIP_KEY = "STRINGS.ONIROCKETMININGTIMER.OPTIONS.GROUND_MARGIN_TOOLTIP";
            public const string SENSOR_MODE_TITLE_KEY = "STRINGS.ONIROCKETMININGTIMER.OPTIONS.SENSOR_MODE_TITLE";
            public const string SENSOR_MODE_TOOLTIP_KEY = "STRINGS.ONIROCKETMININGTIMER.OPTIONS.SENSOR_MODE_TOOLTIP";
            public const string SENSOR_COUNTER_TITLE_KEY = "STRINGS.ONIROCKETMININGTIMER.OPTIONS.SENSOR_COUNTER_TITLE";
            public const string SENSOR_COUNTER_TOOLTIP_KEY = "STRINGS.ONIROCKETMININGTIMER.OPTIONS.SENSOR_COUNTER_TOOLTIP";
            public const string SINGLE_PULSE_TITLE_KEY = "STRINGS.ONIROCKETMININGTIMER.OPTIONS.SINGLE_PULSE_TITLE";
            public const string SINGLE_PULSE_TOOLTIP_KEY = "STRINGS.ONIROCKETMININGTIMER.OPTIONS.SINGLE_PULSE_TOOLTIP";
            public const string REFRESH_INTERVAL_TITLE_KEY = "STRINGS.ONIROCKETMININGTIMER.OPTIONS.REFRESH_INTERVAL_TITLE";
            public const string REFRESH_INTERVAL_TOOLTIP_KEY = "STRINGS.ONIROCKETMININGTIMER.OPTIONS.REFRESH_INTERVAL_TOOLTIP";

            public const string SENSOR_MODE_COUNTER_KEY = "STRINGS.ONIROCKETMININGTIMER.OPTIONS.SENSOR_MODE_COUNTER";
            public const string SENSOR_MODE_SINGLE_KEY = "STRINGS.ONIROCKETMININGTIMER.OPTIONS.SENSOR_MODE_SINGLE";

            public static LocString GROUND_MARGIN_TITLE = "Ground Prep Margin (cycles)";
            public static LocString GROUND_MARGIN_TOOLTIP = "Minimum ground wait interval reserved for unloading cargo, refilling diamond, and pilot boarding when POI regenerates quickly (default 0.5 cycles).";

            public static LocString SENSOR_MODE_TITLE = "Automation Sensor Mode";
            public static LocString SENSOR_MODE_TOOLTIP = "Choose how Recommended Interval (Zc) is converted into automation timer settings.";

            public static LocString SENSOR_COUNTER_TITLE = "Signal Counter Multiplier (N)";
            public static LocString SENSOR_COUNTER_TOOLTIP = "Counter count N for Counter Split Mode: Red = Green = Zc / (2 x N). Vanilla single Signal Counter max is 10 (default 10 divides Zc by 20).";

            public static LocString SINGLE_PULSE_TITLE = "Single Timer Green Pulse (cycles)";
            public static LocString SINGLE_PULSE_TOOLTIP = "Green launch pulse duration when using Single Timer Direct Mode (default 0.1 cycles = 60s).";

            public static LocString REFRESH_INTERVAL_TITLE = "UI Refresh Interval (s)";
            public static LocString REFRESH_INTERVAL_TOOLTIP = "How often the open side screen recalculates live rocket and POI stats (1-5 seconds).";

            public static LocString SENSOR_MODE_COUNTER = "Timer + Signal Counter (Red/Green Split)";
            public static LocString SENSOR_MODE_SINGLE = "Single Timer Direct Pulse";
        }

        private const string DefaultEnglishHeader = "Rocket Mining Timer";

        private static readonly Dictionary<string, string> BuiltInChineseFallback = new Dictionary<string, string>
        {
            ["OniRocketMiningTimerMod.ModStrings.UI.POI_PANEL_TITLE"] = "矿带恢复周期",
            ["OniRocketMiningTimerMod.ModStrings.UI.ROCKET_PANEL_TITLE"] = "火箭挖矿周期规划",
            ["OniRocketMiningTimerMod.ModStrings.UI.TOGGLE_DETAILS_EXPAND"] = "+ 详情",
            ["OniRocketMiningTimerMod.ModStrings.UI.TOGGLE_DETAILS_COLLAPSE"] = "- 精简",
            ["OniRocketMiningTimerMod.ModStrings.UI.TOGGLE_PANEL_COLLAPSE"] = "- 收起",
            ["OniRocketMiningTimerMod.ModStrings.UI.TOGGLE_PANEL_EXPAND"] = "+ 展开",

            ["OniRocketMiningTimerMod.ModStrings.UI.UNIT_CYCLES"] = "周期",
            ["OniRocketMiningTimerMod.ModStrings.UI.UNIT_CYCLE_SHORT"] = "周期",
            ["OniRocketMiningTimerMod.ModStrings.UI.UNIT_SEC_SHORT"] = "秒",
            ["OniRocketMiningTimerMod.ModStrings.UI.UNIT_HEXES"] = "格",
            ["OniRocketMiningTimerMod.ModStrings.UI.UNIT_HEX_PER_CYCLE"] = "格/周期",

            ["OniRocketMiningTimerMod.ModStrings.UI.POI_FULL_RECHARGE_LABEL"] = "满储恢复时间（空→满）",
            ["OniRocketMiningTimerMod.ModStrings.UI.POI_REMAINING_RECHARGE_LABEL"] = "当前回满剩余时间",
            ["OniRocketMiningTimerMod.ModStrings.UI.POI_REMAINING_RECHARGE_TOOLTIP_FMT"] = "按均摊速率剩余：{0} 周期。\n游戏内仅在每日切换（NewDay）时按天结算恢复（预计约 {1} 整周期回满）。",
            ["OniRocketMiningTimerMod.ModStrings.UI.POI_REMAINING_FULL"] = "已满 (0 周期)",
            ["OniRocketMiningTimerMod.ModStrings.UI.POI_RECHARGE_RATE_LABEL"] = "矿带恢复速率",
            ["OniRocketMiningTimerMod.ModStrings.UI.POI_CAPACITY_LABEL"] = "当前 / 最大储量",
            ["OniRocketMiningTimerMod.ModStrings.UI.POI_CAPACITY_LIBERATED_TIP_FMT"] = "矿带可再生核心储量：{0} / {1}\n星图格游离库存：{2}（货舱可直接吸取，不计入再生上限）。",
            ["OniRocketMiningTimerMod.ModStrings.UI.POI_LIBERATED_SHORT_FMT"] = "游离 {0}",
            ["OniRocketMiningTimerMod.ModStrings.UI.POI_STATE_RATIO_LABEL"] = "矿物物态占比",
            ["OniRocketMiningTimerMod.ModStrings.UI.POI_NO_RECHARGE_HINT"] = "该太空地点不具备可再生矿带储量。",

            ["OniRocketMiningTimerMod.ModStrings.UI.STATE_SOLID"] = "固",
            ["OniRocketMiningTimerMod.ModStrings.UI.STATE_LIQUID"] = "液",
            ["OniRocketMiningTimerMod.ModStrings.UI.STATE_GAS"] = "气",

            ["OniRocketMiningTimerMod.ModStrings.UI.ROCKET_TARGET_FMT"] = "目标：{0}（往返 {1} 格）",
            ["OniRocketMiningTimerMod.ModStrings.UI.ROCKET_SPEED_FMT"] = "有效航速：{0}（{1}）",
            ["OniRocketMiningTimerMod.ModStrings.UI.ROCKET_NO_DEST_HINT"] = "请在星图设定可开采太空矿带作为目的地，以计算挖矿周期。",
            ["OniRocketMiningTimerMod.ModStrings.UI.ROCKET_NO_CARGO_HINT"] = "当前火箭缺少匹配目标矿带物态（固/液/气）的货舱，无法装载矿物。",
            ["OniRocketMiningTimerMod.ModStrings.UI.ROCKET_INVALID_SPEED_HINT"] = "火箭有效航速为 0，请确认已安装有效引擎，以及乘员舱或数据盘大于 1 的智控模块。",
            ["OniRocketMiningTimerMod.ModStrings.UI.ROCKET_ZERO_RECHARGE_HINT"] = "目标矿带恢复速率为 0，无法计算再生周期。",
            ["OniRocketMiningTimerMod.ModStrings.UI.ROCKET_HARDWARE_SUMMARY_FMT"] = "钻头前锥：{0} 个（满钻上限 {1}） | 航速：{2}",
            ["OniRocketMiningTimerMod.ModStrings.UI.ROCKET_CARGO_SUMMARY_FMT"] = "货舱容量：固 {0} / 液 {1} / 气 {2}",

            ["OniRocketMiningTimerMod.ModStrings.UI.RECOMMENDED_INTERVAL_LABEL"] = "推荐设计间隔时间 (Zc)",
            ["OniRocketMiningTimerMod.ModStrings.UI.RECOMMENDED_INTERVAL_TOOLTIP_FMT"] = "火箭返航着陆后到下次发射的推荐等待时长。\n计算公式：Zc = C - (Rc + Wc) = {0} - ({1} + {2}) = {3} 周期。\n当前地面整备安全余量：{4} 周期。",
            ["OniRocketMiningTimerMod.ModStrings.UI.MARGIN_CLAMP_NOTE_FMT"] = "矿带恢复快于往返，已按安全余量（{0}）兜底。",

            ["OniRocketMiningTimerMod.ModStrings.UI.POI_RECOVERY_TIME_LABEL"] = "矿带恢复时间 (C)",
            ["OniRocketMiningTimerMod.ModStrings.UI.POI_RECOVERY_TIME_TOOLTIP_FMT"] = "矿带恢复单次开采量 {0} 所需的时间（按恢复速率 {1} 计算）。",

            ["OniRocketMiningTimerMod.ModStrings.UI.RESIDENCE_TIME_LABEL"] = "挖矿滞留时间 (Rc)",
            ["OniRocketMiningTimerMod.ModStrings.UI.RESIDENCE_TIME_TOOLTIP_FMT"] = "取钻头采掘与货舱并行吸取的较大值：\n钻头采掘 {0}（{2} 个钻头，{1} kg/秒）= {3} 周期\n货舱吸取耗时 = {4} 周期。",

            ["OniRocketMiningTimerMod.ModStrings.UI.ROUND_TRIP_TIME_LABEL"] = "火箭往返时间 (Wc)",
            ["OniRocketMiningTimerMod.ModStrings.UI.ROUND_TRIP_TIME_TOOLTIP_FMT"] = "实际按航速飞行 {6} 格（航线往返 {0} 格 / 单程 {1} 格；发射与进轨道降落各免飞 1 格），按有效航速 {2} 格/周期计算。\n基础航速 RsB = {3}，倍率 = {4}x（{5}）。",

            ["OniRocketMiningTimerMod.ModStrings.UI.SENSOR_SECTION_TITLE"] = "自动化传感器推荐设定",
            ["OniRocketMiningTimerMod.ModStrings.UI.SENSOR_COUNTER_FMT"] = "时间传感器(周期)：红 {0} / 绿 {0}  |  信号计数器：{1} 次",
            ["OniRocketMiningTimerMod.ModStrings.UI.SENSOR_SINGLE_FMT"] = "时间传感器(周期)：红 {0} / 绿 {1}（直连）",
            ["OniRocketMiningTimerMod.ModStrings.UI.SENSOR_LIMIT_WARN_FMT"] = "单段超过 200 周期上限！建议将计数器调至 ≥ {0} 次。",
            ["OniRocketMiningTimerMod.ModStrings.UI.SENSOR_TOOLTIP_FMT"] = "计数器红绿均分模式：红 = 绿 = Zc ÷ (2 × {0}) = {1} 周期。\n单时间传感器直连对照：红 {2} / 绿 {3} 周期。\n可在「模组选项」中自定义安全余量、模式与分频次数。",

            ["OniRocketMiningTimerMod.ModStrings.UI.YIELD_SECTION_TITLE"] = "单次开采上限与周期均摊产出",
            ["OniRocketMiningTimerMod.ModStrings.UI.PER_TRIP_YIELD_LABEL"] = "单次开采上限",
            ["OniRocketMiningTimerMod.ModStrings.UI.PER_TRIP_NET_FMT"] = "净收 {0}（采掘 {1}）",
            ["OniRocketMiningTimerMod.ModStrings.UI.LOOP_CYCLE_LABEL"] = "完整循环总周期",
            ["OniRocketMiningTimerMod.ModStrings.UI.AVG_YIELD_RATE_LABEL"] = "周期均摊净产出",
            ["OniRocketMiningTimerMod.ModStrings.UI.DIAMOND_LOW_NOTE_FMT"] = "当前实装钻石仅够采 {0}（满钻上限 {1}）。",
            ["OniRocketMiningTimerMod.ModStrings.UI.WASTED_STATE_NOTE"] = "货舱满不会停止钻头/返航；超出或未匹配物态的矿物将滞留在星图格背包中。",
            ["OniRocketMiningTimerMod.ModStrings.UI.ELEMENT_YIELD_TOOLTIP_HEADER"] = "各元素周期均摊净产出明细：",
            ["OniRocketMiningTimerMod.ModStrings.UI.ELEMENT_YIELD_ROW_FMT"] = "  • {0}（{1}%）：单趟 {2} → {3}",
            ["OniRocketMiningTimerMod.ModStrings.UI.ELEMENT_YIELD_NO_CARGO_FMT"] = "  • {0}（{1}%）：无对应物态货舱",

            ["OniRocketMiningTimerMod.ModStrings.UI.SPEED_SRC_LIVE"] = "飞行中实时",
            ["OniRocketMiningTimerMod.ModStrings.UI.SPEED_SRC_PILOT_FMT"] = "驾驶 Lv.{0}",
            ["OniRocketMiningTimerMod.ModStrings.UI.SPEED_SRC_ROBO"] = "智控模块",
            ["OniRocketMiningTimerMod.ModStrings.UI.SPEED_SRC_PILOT_ROBO_FMT"] = "驾驶 Lv.{0}+智控",
            ["OniRocketMiningTimerMod.ModStrings.UI.SPEED_SRC_AUTOPILOT"] = "无控 0.5x",
            ["OniRocketMiningTimerMod.ModStrings.UI.SPEED_SRC_NO_PILOT"] = "无乘员舱/无智控",

            ["OniRocketMiningTimerMod.ModStrings.OPTIONS.GROUND_MARGIN_TITLE"] = "地面整备安全余量 (周期)",
            ["OniRocketMiningTimerMod.ModStrings.OPTIONS.GROUND_MARGIN_TOOLTIP"] = "当矿带恢复快于火箭往返时，强制预留的地面卸货、补钻与登舱等待时间（默认 0.5 周期，保存后即时生效）。",
            ["OniRocketMiningTimerMod.ModStrings.OPTIONS.SENSOR_MODE_TITLE"] = "传感器推荐换算模式",
            ["OniRocketMiningTimerMod.ModStrings.OPTIONS.SENSOR_MODE_TOOLTIP"] = "选择将推荐设计间隔 Zc 换算为自动化电路参数的方式。",
            ["OniRocketMiningTimerMod.ModStrings.OPTIONS.SENSOR_COUNTER_TITLE"] = "信号计数器分频次数 (N)",
            ["OniRocketMiningTimerMod.ModStrings.OPTIONS.SENSOR_COUNTER_TOOLTIP"] = "红绿均分模式下的信号计数器次数 N：单段时长 = Zc ÷ (2 × N)。原版单个信号计数器上限为 10 次（默认 10 次即 ÷20 红绿均分方案）。",
            ["OniRocketMiningTimerMod.ModStrings.OPTIONS.SINGLE_PULSE_TITLE"] = "单传感器绿信号脉冲 (周期)",
            ["OniRocketMiningTimerMod.ModStrings.OPTIONS.SINGLE_PULSE_TOOLTIP"] = "使用「单时间传感器直连」模式时的绿信号发射脉冲时长（默认 0.1 周期 = 60 秒）。",
            ["OniRocketMiningTimerMod.ModStrings.OPTIONS.REFRESH_INTERVAL_TITLE"] = "侧边栏刷新间隔 (秒)",
            ["OniRocketMiningTimerMod.ModStrings.OPTIONS.REFRESH_INTERVAL_TOOLTIP"] = "打开矿带或火箭侧边栏时自动刷新实时数据的间隔（1~5 秒）。",
            ["OniRocketMiningTimerMod.ModStrings.OPTIONS.SENSOR_MODE_COUNTER"] = "时间传感器 + 信号计数器（红绿均分）",
            ["OniRocketMiningTimerMod.ModStrings.OPTIONS.SENSOR_MODE_SINGLE"] = "单时间传感器直连脉冲"
        };

        public static void ApplyFallbackAndSyncOptionsStrings()
        {
            try
            {
                var locale = Localization.GetLocale();
                bool isChinese = locale != null &&
                                 !string.IsNullOrEmpty(locale.Code) &&
                                 locale.Code.StartsWith("zh", StringComparison.OrdinalIgnoreCase);

                if (isChinese && string.Equals(UI.ROCKET_PANEL_TITLE.text, DefaultEnglishHeader, StringComparison.Ordinal))
                {
                    Localization.OverloadStrings(BuiltInChineseFallback);
                }
            }
            catch
            {
                // 忽略早期初始化阶段 Locale 尚未就绪的情况
            }

            SyncOptionsStrings();
        }

        public static void SyncOptionsStrings()
        {
            Strings.Add(OPTIONS.GROUND_MARGIN_TITLE_KEY, OPTIONS.GROUND_MARGIN_TITLE.text);
            Strings.Add(OPTIONS.GROUND_MARGIN_TOOLTIP_KEY, OPTIONS.GROUND_MARGIN_TOOLTIP.text);
            Strings.Add(OPTIONS.SENSOR_MODE_TITLE_KEY, OPTIONS.SENSOR_MODE_TITLE.text);
            Strings.Add(OPTIONS.SENSOR_MODE_TOOLTIP_KEY, OPTIONS.SENSOR_MODE_TOOLTIP.text);
            Strings.Add(OPTIONS.SENSOR_COUNTER_TITLE_KEY, OPTIONS.SENSOR_COUNTER_TITLE.text);
            Strings.Add(OPTIONS.SENSOR_COUNTER_TOOLTIP_KEY, OPTIONS.SENSOR_COUNTER_TOOLTIP.text);
            Strings.Add(OPTIONS.SINGLE_PULSE_TITLE_KEY, OPTIONS.SINGLE_PULSE_TITLE.text);
            Strings.Add(OPTIONS.SINGLE_PULSE_TOOLTIP_KEY, OPTIONS.SINGLE_PULSE_TOOLTIP.text);
            Strings.Add(OPTIONS.REFRESH_INTERVAL_TITLE_KEY, OPTIONS.REFRESH_INTERVAL_TITLE.text);
            Strings.Add(OPTIONS.REFRESH_INTERVAL_TOOLTIP_KEY, OPTIONS.REFRESH_INTERVAL_TOOLTIP.text);
            Strings.Add(OPTIONS.SENSOR_MODE_COUNTER_KEY, OPTIONS.SENSOR_MODE_COUNTER.text);
            Strings.Add(OPTIONS.SENSOR_MODE_SINGLE_KEY, OPTIONS.SENSOR_MODE_SINGLE.text);
        }
    }
}
