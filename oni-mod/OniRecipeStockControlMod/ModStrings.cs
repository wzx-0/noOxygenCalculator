using System;
using System.Collections.Generic;

namespace OniRecipeStockControlMod
{
    /// <summary>
    /// 集中管理的本地化词条（默认英文基准，支持通过 translations/*.po 自动翻译与社区扩展）。
    /// </summary>
    public static class ModStrings
    {
        public static class UI
        {
            public static LocString PANEL_HEADER = "Recipe Stock Control";
            public static LocString ENABLE_TOGGLE = "Enable Output Stock Cap";
            public static LocString MONITORED_OUTPUT_TITLE = "Monitored Output:";
            public static LocString STOCK_PLACEHOLDER = "Current Stock: --";
            public static LocString STOCK_PROGRESS_FMT = "{0}: {1} / {2}";
            public static LocString STATUS_LINE_FMT = "Status: {0}";
            public static LocString STATUS_PRODUCING = "Producing";
            public static LocString STATUS_PAUSED_FULL = "Full (Paused)";
            public static LocString STATUS_PAUSED_LOW_INPUT = "Low Input (Paused)";
            public static LocString STATUS_DISABLED = "Disabled";

            public static LocString MAPPED_SOLID_FMT = "Mapped from: {0} (solid only)";
            public static LocString MAPPED_TARGET_FMT = "Mapped from: {0} -> {1}";
            public static LocString FLUID_BREAKDOWN_FMT = "Bottles {0} + Reservoirs {1}";
            public static LocString OUTPUT_TOOLTIP_MAPPED_FMT = "Control production by asteroid stock of '{0}' (mapped from '{1}').";
            public static LocString OUTPUT_TOOLTIP_FMT = "Control production by asteroid stock of '{0}'.";

            public static LocString TARGET_LABEL = "Target:";
            public static LocString UNIT_TOOLTIP = "Click to switch unit: t <-> kg (1 t = 1000 kg)";

            public static LocString RESTART_TOGGLE = "Restart below threshold %";
            public static LocString RESTART_PREFIX = "Below";
            public static LocString RESTART_SUFFIX = "% restart";
            public static LocString RESTART_HINT_PLACEHOLDER = "Restart threshold: --";
            public static LocString RESTART_HINT_FMT = "Restart below {0}% ({1})";

            public static LocString INPUT_RESERVE_TOGGLE = "Enable Input Reserve";
            public static LocString INPUT_RESERVE_HINT = "Produce only when all checked inputs exceed minimum:";
            public static LocString INPUT_RESERVE_MIN_PREFIX = ">";
            public static LocString INPUT_STATUS_OK = "OK";
            public static LocString INPUT_STATUS_LOW = "Low";

            public static LocString SCAN_INTERVAL_LABEL = "Global Scan:";
            public static LocString SCAN_INTERVAL_TOOLTIP = "How often to check asteroid stock and update queues (1-30s, global).";
            public static LocString SCAN_INTERVAL_VALUE_FMT = "{0}s";

            public static LocString BADGE_AUTO = "Auto";
            public static LocString BADGE_FULL = "Full";
            public static LocString BADGE_LOW_INPUT = "Low";
            public static LocString FALLBACK_PRODUCT = "Product";
        }

        public static class OPTIONS
        {
            public const string CHECK_INTERVAL_TITLE_KEY = "STRINGS.ONIRECIPESTOCKCONTROL.OPTIONS.CHECK_INTERVAL_TITLE";
            public const string CHECK_INTERVAL_TOOLTIP_KEY = "STRINGS.ONIRECIPESTOCKCONTROL.OPTIONS.CHECK_INTERVAL_TOOLTIP";
            public const string DEFAULT_RESTART_ENABLED_TITLE_KEY = "STRINGS.ONIRECIPESTOCKCONTROL.OPTIONS.DEFAULT_RESTART_ENABLED_TITLE";
            public const string DEFAULT_RESTART_ENABLED_TOOLTIP_KEY = "STRINGS.ONIRECIPESTOCKCONTROL.OPTIONS.DEFAULT_RESTART_ENABLED_TOOLTIP";
            public const string DEFAULT_RESTART_PERCENT_TITLE_KEY = "STRINGS.ONIRECIPESTOCKCONTROL.OPTIONS.DEFAULT_RESTART_PERCENT_TITLE";
            public const string DEFAULT_RESTART_PERCENT_TOOLTIP_KEY = "STRINGS.ONIRECIPESTOCKCONTROL.OPTIONS.DEFAULT_RESTART_PERCENT_TOOLTIP";

            public static LocString CHECK_INTERVAL_TITLE = "Stock Scan Interval (s)";
            public static LocString CHECK_INTERVAL_TOOLTIP = "How often to query asteroid resources and update production queues (default 5s; higher saves CPU; takes effect immediately).";
            public static LocString DEFAULT_RESTART_ENABLED_TITLE = "Enable Restart Threshold by Default";
            public static LocString DEFAULT_RESTART_ENABLED_TOOLTIP = "When checked, newly enabled stock rules start with 'Restart below threshold %' enabled.";
            public static LocString DEFAULT_RESTART_PERCENT_TITLE = "Default Restart Threshold (%)";
            public static LocString DEFAULT_RESTART_PERCENT_TOOLTIP = "When restart threshold is enabled, production resumes only after stock drops below this percentage of target (default 90%).";
        }

        private const string DefaultEnglishHeader = "Recipe Stock Control";

        /// <summary>
        /// 内置简体中文兜底表：当游戏语言为中文且本地未找到 translations/zh.po 时自动生效，
        /// 若存在 translations/zh.po 或社区自定义翻译文件，则优先采用 .po 文件内容。
        /// </summary>
        private static readonly Dictionary<string, string> BuiltInChineseFallback = new Dictionary<string, string>
        {
            ["OniRecipeStockControlMod.ModStrings.UI.PANEL_HEADER"] = "配方库存控制",
            ["OniRecipeStockControlMod.ModStrings.UI.ENABLE_TOGGLE"] = "启用产物上限控制",
            ["OniRecipeStockControlMod.ModStrings.UI.MONITORED_OUTPUT_TITLE"] = "监控产物（点选切换）：",
            ["OniRecipeStockControlMod.ModStrings.UI.STOCK_PLACEHOLDER"] = "当前库存：--",
            ["OniRecipeStockControlMod.ModStrings.UI.STOCK_PROGRESS_FMT"] = "{0}：{1} / 目标 {2}",
            ["OniRecipeStockControlMod.ModStrings.UI.STATUS_LINE_FMT"] = "状态：{0}",
            ["OniRecipeStockControlMod.ModStrings.UI.STATUS_PRODUCING"] = "生产中",
            ["OniRecipeStockControlMod.ModStrings.UI.STATUS_PAUSED_FULL"] = "已达标停产",
            ["OniRecipeStockControlMod.ModStrings.UI.STATUS_PAUSED_LOW_INPUT"] = "原料不足暂停",
            ["OniRecipeStockControlMod.ModStrings.UI.STATUS_DISABLED"] = "未启用",

            ["OniRecipeStockControlMod.ModStrings.UI.MAPPED_SOLID_FMT"] = "映射自：{0}（仅计固态）",
            ["OniRecipeStockControlMod.ModStrings.UI.MAPPED_TARGET_FMT"] = "映射自：{0} -> {1}",
            ["OniRecipeStockControlMod.ModStrings.UI.FLUID_BREAKDOWN_FMT"] = "瓶罐 {0} + 储库 {1}",
            ["OniRecipeStockControlMod.ModStrings.UI.OUTPUT_TOOLTIP_MAPPED_FMT"] = "点击按「{0}」（映射自配方产物「{1}」）的星球库存控制启停。",
            ["OniRecipeStockControlMod.ModStrings.UI.OUTPUT_TOOLTIP_FMT"] = "点击按「{0}」的星球库存控制启停。",

            ["OniRecipeStockControlMod.ModStrings.UI.TARGET_LABEL"] = "目标：",
            ["OniRecipeStockControlMod.ModStrings.UI.UNIT_TOOLTIP"] = "点击切换单位：t <-> kg (1 t = 1000 kg)",

            ["OniRecipeStockControlMod.ModStrings.UI.RESTART_TOGGLE"] = "少于指定百分比时重新开启",
            ["OniRecipeStockControlMod.ModStrings.UI.RESTART_PREFIX"] = "少于",
            ["OniRecipeStockControlMod.ModStrings.UI.RESTART_SUFFIX"] = "% 重启",
            ["OniRecipeStockControlMod.ModStrings.UI.RESTART_HINT_PLACEHOLDER"] = "重启阈值：--",
            ["OniRecipeStockControlMod.ModStrings.UI.RESTART_HINT_FMT"] = "低于 {0}%（{1}）时重新开启",

            ["OniRecipeStockControlMod.ModStrings.UI.INPUT_RESERVE_TOGGLE"] = "启用原材料下限控制",
            ["OniRecipeStockControlMod.ModStrings.UI.INPUT_RESERVE_HINT"] = "勾选原料全部大于下限时才生产：",
            ["OniRecipeStockControlMod.ModStrings.UI.INPUT_RESERVE_MIN_PREFIX"] = "大于",
            ["OniRecipeStockControlMod.ModStrings.UI.INPUT_STATUS_OK"] = "达标",
            ["OniRecipeStockControlMod.ModStrings.UI.INPUT_STATUS_LOW"] = "不足",

            ["OniRecipeStockControlMod.ModStrings.UI.SCAN_INTERVAL_LABEL"] = "全局扫描周期：",
            ["OniRecipeStockControlMod.ModStrings.UI.SCAN_INTERVAL_TOOLTIP"] = "每隔多少秒统计一次当前星球库存并更新生产队列（1~30 秒，全局生效）。",
            ["OniRecipeStockControlMod.ModStrings.UI.SCAN_INTERVAL_VALUE_FMT"] = "{0} 秒",

            ["OniRecipeStockControlMod.ModStrings.UI.BADGE_AUTO"] = "自动",
            ["OniRecipeStockControlMod.ModStrings.UI.BADGE_FULL"] = "满停",
            ["OniRecipeStockControlMod.ModStrings.UI.BADGE_LOW_INPUT"] = "缺料",
            ["OniRecipeStockControlMod.ModStrings.UI.FALLBACK_PRODUCT"] = "产物",

            ["OniRecipeStockControlMod.ModStrings.OPTIONS.CHECK_INTERVAL_TITLE"] = "库存扫描周期 (秒)",
            ["OniRecipeStockControlMod.ModStrings.OPTIONS.CHECK_INTERVAL_TOOLTIP"] = "每隔多少秒查询一次当前星球资源统计以更新生产状态（默认 5 秒，越大越省性能，保存后即时生效）。",
            ["OniRecipeStockControlMod.ModStrings.OPTIONS.DEFAULT_RESTART_ENABLED_TITLE"] = "新建规则默认开启重启阈值",
            ["OniRecipeStockControlMod.ModStrings.OPTIONS.DEFAULT_RESTART_ENABLED_TOOLTIP"] = "勾选后，新启用库存控制的配方默认开启「少于指定百分比重新开启」功能。",
            ["OniRecipeStockControlMod.ModStrings.OPTIONS.DEFAULT_RESTART_PERCENT_TITLE"] = "默认重启阈值 (%)",
            ["OniRecipeStockControlMod.ModStrings.OPTIONS.DEFAULT_RESTART_PERCENT_TOOLTIP"] = "当启用重启阈值时，库存少于目标重量的该百分比才重新开启生产（默认 90%）。"
        };

        /// <summary>
        /// 在语言加载完成后同步字符串表：
        /// 1. 若游戏处于中文环境且 .po 未覆盖词条，应用内置中文兜底；
        /// 2. 将当前已翻译的选项词条同步注册至 STRINGS.ONIRECIPESTOCKCONTROL.*，供 PLib Options 自动读取。
        /// </summary>
        public static void ApplyFallbackAndSyncOptionsStrings()
        {
            try
            {
                var locale = Localization.GetLocale();
                bool isChinese = locale != null &&
                                 !string.IsNullOrEmpty(locale.Code) &&
                                 locale.Code.StartsWith("zh", StringComparison.OrdinalIgnoreCase);

                if (isChinese && string.Equals(UI.PANEL_HEADER.text, DefaultEnglishHeader, StringComparison.Ordinal))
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
            Strings.Add(OPTIONS.CHECK_INTERVAL_TITLE_KEY, OPTIONS.CHECK_INTERVAL_TITLE.text);
            Strings.Add(OPTIONS.CHECK_INTERVAL_TOOLTIP_KEY, OPTIONS.CHECK_INTERVAL_TOOLTIP.text);
            Strings.Add(OPTIONS.DEFAULT_RESTART_ENABLED_TITLE_KEY, OPTIONS.DEFAULT_RESTART_ENABLED_TITLE.text);
            Strings.Add(OPTIONS.DEFAULT_RESTART_ENABLED_TOOLTIP_KEY, OPTIONS.DEFAULT_RESTART_ENABLED_TOOLTIP.text);
            Strings.Add(OPTIONS.DEFAULT_RESTART_PERCENT_TITLE_KEY, OPTIONS.DEFAULT_RESTART_PERCENT_TITLE.text);
            Strings.Add(OPTIONS.DEFAULT_RESTART_PERCENT_TOOLTIP_KEY, OPTIONS.DEFAULT_RESTART_PERCENT_TOOLTIP.text);
        }
    }
}
