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
        UnmannedAutopilot = 4
    }

    /// <summary>
    /// 单枚钻头火箭的实时硬件与目标航线快照（零 Unity 依赖）。
    /// </summary>
    public sealed class RocketMiningSnapshot
    {
        public const float DefaultDrillconeDiamondCapacityKg = 1000f;
        public const float DefaultDiamondConsumedPerHarvestKg = 0.05f;
        public const float DefaultDrillconeHarvestSpeedKgPerSec = 7.5f;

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
        /// 火箭各物态有效货舱容量上限（kg，尊重玩家货舱滑块上限）。
        /// </summary>
        public float SolidCargoCapacityKg { get; set; }
        public float LiquidCargoCapacityKg { get; set; }
        public float GasCargoCapacityKg { get; set; }

        /// <summary>
        /// 火箭基础航速 RsB = EnginePower / TotalBurden（格/周期）。
        /// </summary>
        public float BaseSpeedHexPerCycle { get; set; }

        /// <summary>
        /// 最终有效航速（格/周期）；若已计算或处于飞行实时态可直接提供。
        /// </summary>
        public float EffectiveSpeedHexPerCycle { get; set; }

        /// <summary>
        /// 航速倍率（例如人工驾驶 1.30x、智控 1.00x、人工+智控 1.80x、无控 0.50x）。
        /// </summary>
        public float SpeedMultiplier { get; set; } = 1f;

        public RocketSpeedSource SpeedSource { get; set; } = RocketSpeedSource.UnmannedAutopilot;
        public int PilotSkillLevel { get; set; }
        public bool HasRoboPilot { get; set; }
        public bool HasHumanPilot { get; set; }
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
