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

        [Option("库存扫描周期 (秒)", "每隔多少秒查询一次当前星球资源统计以更新生产状态（默认 5 秒，越大越省性能，保存后即时生效）。")]
        [Limit(1, 30)]
        [JsonProperty]
        public int CheckIntervalSeconds { get; set; } = 5;

        [Option("新建规则默认开启重启阈值", "勾选后，新启用库存控制的配方默认开启「少于指定百分比重新开启」功能。")]
        [JsonProperty]
        public bool DefaultRestartThresholdEnabled { get; set; } = false;

        [Option("默认重启阈值 (%)", "当启用重启阈值时，库存少于目标重量的该百分比才重新开启生产（默认 90%）。")]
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
