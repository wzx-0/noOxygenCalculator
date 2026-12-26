using System.Collections.Generic;

namespace OniRocketMiningTimerMod.Models
{
    /// <summary>
    /// 太空矿带自身恢复指标计算结果（用于星图矿带详情界面）。
    /// </summary>
    public sealed class PoiRecoveryResult
    {
        public string PoiName { get; set; } = string.Empty;
        public bool IsValid { get; set; }
        public float MaxCapacityKg { get; set; }
        public float CurrentCapacityKg { get; set; }
        /// <summary>该星图格游离库存（StarmapHexCellInventory）总质量（kg，不参与矿带再生）。</summary>
        public float HexCellLiberatedMassKg { get; set; }
        public float FullRechargeCycles { get; set; }
        /// <summary>按长期均摊速率计算的回满剩余周期（小数）。</summary>
        public float RemainingToFullCycles { get; set; }
        /// <summary>按原版 NewDay 每日结算口径向上取整后的预计回满整周期数。</summary>
        public int RemainingToFullNewDayCycles { get; set; }
        public float RechargeRateKgPerCycle { get; set; }
        public float RechargeRateKgPerSecond { get; set; }
        public bool IsFull { get; set; }

        public float SolidFraction { get; set; }
        public float LiquidFraction { get; set; }
        public float GasFraction { get; set; }

        public List<NormalizedElementShare> Elements { get; set; } = new List<NormalizedElementShare>();
    }

    public sealed class NormalizedElementShare
    {
        public string ElementId { get; set; } = string.Empty;
        public string DisplayName { get; set; } = string.Empty;
        public ElementMatterState State { get; set; }
        public float Fraction { get; set; }
    }

    /// <summary>
    /// 时间传感器与信号计数器推荐设定值（3A）。
    /// </summary>
    public sealed class SensorRecommendation
    {
        public AutomationSensorMode Mode { get; set; }
        public int ConfiguredCounterCount { get; set; }
        public int EffectiveCounterCount { get; set; }
        public float RedCycles { get; set; }
        public float GreenCycles { get; set; }
        public bool ExceedsTimerLimit { get; set; }
        public int SuggestedMinCounterCount { get; set; }

        /// <summary>
        /// 始终同时附算的单时间传感器直连对照值（便于在悬浮提示中一并查看）。
        /// </summary>
        public float SingleTimerRedCycles { get; set; }
        public float SingleTimerGreenCycles { get; set; }
        public bool SingleTimerExceedsLimit { get; set; }
    }

    /// <summary>
    /// 按矿带元素拆分的单次净收获与周期均摊产出速率（3B）。
    /// </summary>
    public sealed class ElementYieldRate
    {
        public string ElementId { get; set; } = string.Empty;
        public string DisplayName { get; set; } = string.Empty;
        public ElementMatterState State { get; set; }
        public float Fraction { get; set; }
        public bool HasMatchingCargoBay { get; set; }
        public float PerTripNetKg { get; set; }
        public float AvgKgPerCycle { get; set; }
    }

    public enum RocketMiningPlanStatus
    {
        Ready = 0,
        NoDrillcone = 1,
        NoDestinationPoi = 2,
        NoMatchingCargoBay = 3,
        InvalidSpeed = 4,
        ZeroRechargePoi = 5
    }

    /// <summary>
    /// 火箭挖矿完整周期规划结果（四项核心时间 + 传感器推荐 + 单次开采与均摊产出）。
    /// </summary>
    public sealed class RocketMiningPlanResult
    {
        public RocketMiningPlanStatus Status { get; set; } = RocketMiningPlanStatus.NoDestinationPoi;
        public string RocketName { get; set; } = string.Empty;
        public string TargetPoiName { get; set; } = string.Empty;

        // 语雀核心四项时间（周期）
        /// <summary>推荐设计间隔时间 Zc = max(Margin, C - (Rc + Wc))。</summary>
        public float RecommendedIntervalCycles { get; set; }
        /// <summary>理论净间隔时间 Zc_raw = C - (Rc + Wc)（可能为负或低于安全余量）。</summary>
        public float RawIntervalCycles { get; set; }
        /// <summary>矿带恢复本次开采质量所需时间 C。</summary>
        public float PoiRecoveryTimeCycles { get; set; }
        /// <summary>挖矿滞留时间 Rc = max(钻头开采耗时, 货舱收集耗时)。</summary>
        public float MiningResidenceTimeCycles { get; set; }
        /// <summary>钻头采掘 M_trip 所需周期。</summary>
        public float DrillTimeCycles { get; set; }
        /// <summary>各物态货舱从星图格并行吸取资源所需的最大周期。</summary>
        public float CargoCollectTimeCycles { get; set; }
        /// <summary>是否受货舱吸取速率限制（CargoCollectTimeCycles > DrillTimeCycles）。</summary>
        public bool ResidenceLimitedByCargoCollect { get; set; }
        /// <summary>火箭最终往返时间 Wc（按实际需飞行的 EffectiveRoundTripHexes 计算）。</summary>
        public float RoundTripTimeCycles { get; set; }
        /// <summary>完整单轮闭环总周期 T_loop = Wc + Rc + Zc。</summary>
        public float TotalLoopCycles { get; set; }

        public float GroundPrepMarginCycles { get; set; }
        public bool ClampedBySafetyMargin { get; set; }

        // 硬件与开采量明细（3B）
        public int DrillconeCount { get; set; }
        public float TotalHarvestSpeedKgPerSec { get; set; }
        public float DiamondCapacityYieldKg { get; set; }
        public float CurrentDiamondYieldKg { get; set; }
        public float CargoRawYieldKg { get; set; }
        /// <summary>单次从矿带扣除的总开采质量 M_trip（kg，实际钻头会挖到钻石耗尽或矿带空）。</summary>
        public float TripMinedMassKg { get; set; }
        /// <summary>单次实际装入火箭货舱的净收获质量 M_net（kg）。</summary>
        public float TripNetHarvestMassKg { get; set; }
        /// <summary>单次开采是否存在超出货舱上限或无匹配货舱而滞留在星图格的矿物（kg）。</summary>
        public float TripStarmapLeftoverKg { get; set; }
        public bool HasWastedElementStates { get; set; }
        public bool HasStarmapLeftovers { get; set; }
        public bool CurrentDiamondInsufficient { get; set; }
        /// <summary>周期均摊净产出速率 Y_avg = M_net / T_loop（kg/周期）。</summary>
        public float AvgNetYieldKgPerCycle { get; set; }

        // 航速与距离明细
        public int OneWayHexes { get; set; }
        public int RoundTripHexes { get; set; }
        /// <summary>实际按航速计时的往返飞行格数 = 2 * max(0, OneWayHexes - 1)（发射与进轨道降落各免飞 1 格）。</summary>
        public int EffectiveRoundTripHexes { get; set; }
        public float BaseSpeedHexPerCycle { get; set; }
        public float EffectiveSpeedHexPerCycle { get; set; }
        public float SpeedMultiplier { get; set; }
        public RocketSpeedSource SpeedSource { get; set; }
        public int PilotSkillLevel { get; set; }

        // 货舱概览
        public float SolidCargoCapacityKg { get; set; }
        public float LiquidCargoCapacityKg { get; set; }
        public float GasCargoCapacityKg { get; set; }

        // 附属报告
        public SensorRecommendation Sensor { get; set; }
        public PoiRecoveryResult PoiRecovery { get; set; }
        public List<ElementYieldRate> ElementYields { get; set; } = new List<ElementYieldRate>();
    }
}
