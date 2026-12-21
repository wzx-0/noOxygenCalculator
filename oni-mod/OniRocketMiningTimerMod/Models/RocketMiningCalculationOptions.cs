namespace OniRocketMiningTimerMod.Models
{
    /// <summary>
    /// 自动化时间传感器推荐换算模式。
    /// </summary>
    public enum AutomationSensorMode
    {
        /// <summary>
        /// 语雀文档经典方案：时间传感器（周期模式）红绿均分 + 信号计数器分频。
        /// 单段红/绿时长 = Zc / (2 * N)。
        /// </summary>
        CounterSplitHalf = 0,

        /// <summary>
        /// 单时间传感器直连方案：红信号等待 (Zc - 绿脉冲)，绿信号输出短脉冲触发发射。
        /// </summary>
        SingleTimerPulse = 1
    }

    /// <summary>
    /// 传入纯 C# 计算引擎的参数配置（与 PLib ModOptions 解耦，便于单测）。
    /// </summary>
    public sealed class RocketMiningCalculationOptions
    {
        public const float DefaultGroundPrepMarginCycles = 0.5f;
        public const int DefaultSensorCounterCount = 10;
        public const float DefaultSingleTimerGreenPulseCycles = 0.1f;
        public const float DefaultMaxTimerSegmentCycles = 200f;

        /// <summary>
        /// 地面装卸、补给钻石与驾驶员登舱预留的安全余量（周期）。
        /// 当理论间隔 Zc_raw 低于此值时，按此余量作为推荐发射间隔。
        /// </summary>
        public float GroundPrepMarginCycles { get; set; } = DefaultGroundPrepMarginCycles;

        /// <summary>
        /// 自动化传感器换算模式。
        /// </summary>
        public AutomationSensorMode SensorMode { get; set; } = AutomationSensorMode.CounterSplitHalf;

        /// <summary>
        /// 信号计数器分频次数 N（默认 10，对应红绿均分 ÷20）。
        /// </summary>
        public int SensorCounterCount { get; set; } = DefaultSensorCounterCount;

        /// <summary>
        /// 单时间传感器直连模式下的绿信号脉冲时长（周期，默认 0.1 周期 = 60 秒）。
        /// </summary>
        public float SingleTimerGreenPulseCycles { get; set; } = DefaultSingleTimerGreenPulseCycles;

        /// <summary>
        /// 原版时间传感器周期模式单段红/绿上限（默认 200 周期）。
        /// </summary>
        public float MaxTimerSegmentCycles { get; set; } = DefaultMaxTimerSegmentCycles;
    }
}
