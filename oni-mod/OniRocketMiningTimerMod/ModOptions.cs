using System;
using System.Collections.Generic;
using Newtonsoft.Json;
using OniRocketMiningTimerMod.Models;
using PeterHan.PLib.Options;

namespace OniRocketMiningTimerMod
{
    public enum ModSensorModeOption
    {
        [Option(ModStrings.OPTIONS.SENSOR_MODE_COUNTER_KEY)]
        CounterSplitHalf = 0,

        [Option(ModStrings.OPTIONS.SENSOR_MODE_SINGLE_KEY)]
        SingleTimerPulse = 1
    }

    [JsonObject(MemberSerialization.OptIn)]
    [ModInfo("https://github.com/wzx-0/noOxygenCalculator")]
    [ConfigFile(SharedConfigLocation: true)]
    public sealed class ModOptions : IOptions
    {
        private static ModOptions cached;

        /// <summary>
        /// 用户在游戏内 Mod 选项保存后触发，便于已打开的侧边栏立刻重算刷新。
        /// </summary>
        public static event System.Action OptionsReloaded;

        public static ModOptions Current
        {
            get
            {
                if (cached == null)
                    Reload();
                return cached;
            }
        }

        [Option(ModStrings.OPTIONS.GROUND_MARGIN_TITLE_KEY, ModStrings.OPTIONS.GROUND_MARGIN_TOOLTIP_KEY, Format = "F1")]
        [Limit(0.0, 5.0)]
        [JsonProperty]
        public float GroundPrepMarginCycles { get; set; } = RocketMiningCalculationOptions.DefaultGroundPrepMarginCycles;

        [Option(ModStrings.OPTIONS.SENSOR_MODE_TITLE_KEY, ModStrings.OPTIONS.SENSOR_MODE_TOOLTIP_KEY)]
        [JsonProperty]
        public ModSensorModeOption SensorMode { get; set; } = ModSensorModeOption.CounterSplitHalf;

        [Option(ModStrings.OPTIONS.SENSOR_COUNTER_TITLE_KEY, ModStrings.OPTIONS.SENSOR_COUNTER_TOOLTIP_KEY)]
        [Limit(1, 10)]
        [JsonProperty]
        public int SensorCounterCount { get; set; } = RocketMiningCalculationOptions.DefaultSensorCounterCount;

        [Option(ModStrings.OPTIONS.SINGLE_PULSE_TITLE_KEY, ModStrings.OPTIONS.SINGLE_PULSE_TOOLTIP_KEY, Format = "F2")]
        [Limit(0.05, 1.0)]
        [JsonProperty]
        public float SingleTimerGreenPulseCycles { get; set; } = RocketMiningCalculationOptions.DefaultSingleTimerGreenPulseCycles;

        [Option(ModStrings.OPTIONS.REFRESH_INTERVAL_TITLE_KEY, ModStrings.OPTIONS.REFRESH_INTERVAL_TOOLTIP_KEY)]
        [Limit(1, 5)]
        [JsonProperty]
        public int RefreshIntervalSeconds { get; set; } = 1;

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
            Reload();
            OptionsReloaded?.Invoke();
        }

        public RocketMiningCalculationOptions ToCalculationOptions()
        {
            return new RocketMiningCalculationOptions
            {
                GroundPrepMarginCycles = Clamp(GroundPrepMarginCycles, 0f, 5f),
                SensorMode = SensorMode == ModSensorModeOption.SingleTimerPulse
                    ? AutomationSensorMode.SingleTimerPulse
                    : AutomationSensorMode.CounterSplitHalf,
                SensorCounterCount = ClampInt(SensorCounterCount, 1, 10),
                SingleTimerGreenPulseCycles = Clamp(SingleTimerGreenPulseCycles, 0.05f, 1f)
            };
        }

        public float GetClampedRefreshIntervalSeconds()
        {
            return ClampInt(RefreshIntervalSeconds, 1, 5);
        }

        private static float Clamp(float v, float min, float max)
        {
            if (float.IsNaN(v) || float.IsInfinity(v)) return min;
            if (v < min) return min;
            if (v > max) return max;
            return v;
        }

        private static int ClampInt(int v, int min, int max)
        {
            if (v < min) return min;
            if (v > max) return max;
            return v;
        }
    }
}
