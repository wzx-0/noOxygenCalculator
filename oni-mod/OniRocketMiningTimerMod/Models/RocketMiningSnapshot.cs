namespace OniRocketMiningTimerMod.Models
{
    /// <summary>
    /// 火箭航速倍率的判定来源，用于在 UI 悬浮提示中透明展示计算口径。
    /// </summary>
    public enum RocketSpeedSource
    {
        LiveInFlight = 0,
        HumanPilot = 1,
        RoboPilotOnly = 2,
        HumanAndRoboPilot = 3,
        UnmannedAutopilot = 4,
        NoPilotControl = 5
    }

    /// <summary>
    /// 单枚钻头火箭的实时硬件与目标航线快照（零 Unity 依赖）。
    /// </summary>
    public sealed class RocketMiningSnapshot
    {
        public const float DefaultDrillconeDiamondCapacityKg = 1000f;
        public const float DefaultDiamondConsumedPerHarvestKg = 0.05f;
        public const float DefaultDrillconeHarvestSpeedKgPerSec = 7.5f;
        public const float DefaultCargoBayFillSeconds = 3600f;

        public string RocketName { get; set; } = string.Empty;
        public int DrillconeCount { get; set; }

        /// <summary>
        /// 所有钻头前锥的钻石额定总装填上限（kg，原版单个为 1000 kg）。
        /// </summary>
        public float TotalDiamondCapacityKg { get; set; }

        /// <summary>
        /// 当前钻头前锥内实际已装填的钻石总量（kg）。
        /// </summary>
        public float CurrentDiamondLoadedKg { get; set; }

        /// <summary>
        /// 每开采 1 kg 矿带质量消耗的钻石质量比例（原版固定 0.05，即 1 kg 钻石采 20 kg 矿）。
        /// </summary>
        public float DiamondConsumedPerHarvestKg { get; set; } = DefaultDiamondConsumedPerHarvestKg;

        /// <summary>
        /// 所有钻头前锥合并后的总开采速率（kg/s，原版单个为 7.5 kg/s）。
        /// </summary>
        public float TotalHarvestSpeedKgPerSec { get; set; }

        /// <summary>
        /// 火箭各物态有效货舱容量上限（kg，尊重玩家货舱滑块上限，含 0）。
        /// </summary>
        public float SolidCargoCapacityKg { get; set; }
        public float LiquidCargoCapacityKg { get; set; }
        public float GasCargoCapacityKg { get; set; }

        /// <summary>
        /// 火箭各物态货舱从星图格背包吸取资源的总速率（kg/s）。
        /// 若为 0 且对应货舱容量大于 0，计算引擎按原版公式 capacity / 3600 估算。
        /// </summary>
        public float SolidCollectSpeedKgPerSec { get; set; }
        public float LiquidCollectSpeedKgPerSec { get; set; }
        public float GasCollectSpeedKgPerSec { get; set; }

        /// <summary>
        /// 火箭基础航速 RsB = EnginePower / TotalBurden（格/周期）。
        /// </summary>
        public float BaseSpeedHexPerCycle { get; set; }

        /// <summary>
        /// 最终有效航速（格/周期）；若已计算或处于飞行实时态可直接提供。
        /// </summary>
        public float EffectiveSpeedHexPerCycle { get; set; }

        /// <summary>
        /// 航速倍率（例如人工 Lv.12 1.30x、智控 1.00x、人工 Lv.12+智控 1.95x、有乘员舱无控 0.50x）。
        /// 默认 0 表示由计算引擎根据驾驶/智控/控制站状态自动计算。
        /// </summary>
        public float SpeedMultiplier { get; set; } = 0f;

        public RocketSpeedSource SpeedSource { get; set; } = RocketSpeedSource.UnmannedAutopilot;
        public int PilotSkillLevel { get; set; }
        public bool HasRoboPilot { get; set; }
        /// <summary>
        /// 智控模块当前是否存有足够数据盘（原版要求 > 1 个）。为 null 时默认与 HasRoboPilot 一致。
        /// </summary>
        public bool? RoboPilotHasDataBanks { get; set; }
        public bool HasHumanPilot { get; set; }
        /// <summary>
        /// 是否装有乘员舱。为 null 时纯数值快照默认按 true 处理以兼容自动驾驶测试。
        /// </summary>
        public bool? HasPassengerModule { get; set; }
        /// <summary>
        /// 是否受任务控制站加速 Buff 影响（原版 +0.2 * baseSpeed）。
        /// </summary>
        public bool HasMissionControlBuff { get; set; }
        public bool IsInFlight { get; set; }

        /// <summary>
        /// 单程最短星图格数（发射地到目标矿带，不含折返）。
        /// </summary>
        public int OneWayHexDistance { get; set; }

        /// <summary>
        /// 是否已设定有效可开采太空矿带作为目的地。
        /// </summary>
        public bool HasDestinationPoi { get; set; }

        /// <summary>
        /// 目标太空矿带快照（未设目标时为 null）。
        /// </summary>
        public PoiMiningSnapshot TargetPoi { get; set; }
    }
}
