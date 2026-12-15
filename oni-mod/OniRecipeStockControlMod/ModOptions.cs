using System.Collections.Generic;
using Newtonsoft.Json;
using PeterHan.PLib.Options;

namespace OniRecipeStockControlMod
{
    [JsonObject(MemberSerialization.OptIn)]
    [ModInfo("https://github.com/wzx-0/noOxygenCalculator")]
    [ConfigFile(SharedConfigLocation: true)]
    public sealed class ModOptions : IOptions
    {
        private static ModOptions cached;

        /// <summary>
        /// 获取当前最新的 Mod 配置；修改设置点击保存后通过 OnOptionsChanged 自动热刷新。
        /// </summary>
        public static ModOptions Current
        {
            get
            {
                if (cached == null)
                    Reload();
                return cached;
            }
        }

        [Option(ModStrings.OPTIONS.CHECK_INTERVAL_TITLE_KEY, ModStrings.OPTIONS.CHECK_INTERVAL_TOOLTIP_KEY)]
        [Limit(1, 30)]
        [JsonProperty]
        public int CheckIntervalSeconds { get; set; } = 5;

        [Option(ModStrings.OPTIONS.DEFAULT_RESTART_ENABLED_TITLE_KEY, ModStrings.OPTIONS.DEFAULT_RESTART_ENABLED_TOOLTIP_KEY)]
        [JsonProperty]
        public bool DefaultRestartThresholdEnabled { get; set; } = false;

        [Option(ModStrings.OPTIONS.DEFAULT_RESTART_PERCENT_TITLE_KEY, ModStrings.OPTIONS.DEFAULT_RESTART_PERCENT_TOOLTIP_KEY)]
        [Limit(1, 99)]
        [JsonProperty]
        public int DefaultRestartThresholdPercent { get; set; } = 90;

        public static void Reload()
        {
            cached = POptions.ReadSettings<ModOptions>() ?? new ModOptions();
        }

        public IEnumerable<IOptionsEntry> CreateOptions()
        {
            return null;
        }

        public void OnOptionsChanged()
        {
            // 用户在 Mod 选项界面保存设置后立刻刷新缓存，无需重启游戏
            Reload();
        }

        public int GetClampedCheckIntervalSeconds()
        {
            if (CheckIntervalSeconds < 1) return 1;
            if (CheckIntervalSeconds > 30) return 30;
            return CheckIntervalSeconds;
        }

        public float GetClampedDefaultRestartPercent()
        {
            if (DefaultRestartThresholdPercent < 1) return 1f;
            if (DefaultRestartThresholdPercent > 99) return 99f;
            return DefaultRestartThresholdPercent;
        }
    }
}
