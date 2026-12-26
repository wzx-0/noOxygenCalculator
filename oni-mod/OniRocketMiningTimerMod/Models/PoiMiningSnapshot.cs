using System.Collections.Generic;

namespace OniRocketMiningTimerMod.Models
{
    /// <summary>
    /// 太空矿带（Space POI）某一时刻的只读数据快照（零 Unity 依赖）。
    /// </summary>
    public sealed class PoiMiningSnapshot
    {
        public string Name { get; set; } = string.Empty;
        public float MaxCapacityKg { get; set; }
        public float CurrentCapacityKg { get; set; }
        /// <summary>
        /// 从 0 恢复至 MaxCapacityKg 所需的总秒数（1 周期 = 600 秒）。
        /// </summary>
        public float FullRechargeSeconds { get; set; }
        /// <summary>
        /// 该星图格 StarmapHexCellInventory 中已游离的可直接吸取资源总量（kg，含初始游离资源与历史溢出）。
        /// </summary>
        public float HexCellLiberatedMassKg { get; set; }
        public List<MiningElementShare> Elements { get; set; } = new List<MiningElementShare>();
    }
}
