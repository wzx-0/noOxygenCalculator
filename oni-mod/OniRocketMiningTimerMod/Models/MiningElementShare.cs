namespace OniRocketMiningTimerMod.Models
{
    /// <summary>
    /// 太空矿带元素的物理物态分类（对应固态/液态/气态货舱）。
    /// </summary>
    public enum ElementMatterState
    {
        Solid = 0,
        Liquid = 1,
        Gas = 2
    }

    /// <summary>
    /// 矿带中单个可开采元素的质量占比信息。
    /// </summary>
    public sealed class MiningElementShare
    {
        public string ElementId { get; set; } = string.Empty;
        public string DisplayName { get; set; } = string.Empty;
        public ElementMatterState State { get; set; } = ElementMatterState.Solid;
        public float Weight { get; set; }

        public MiningElementShare()
        {
        }

        public MiningElementShare(string elementId, string displayName, ElementMatterState state, float weight)
        {
            ElementId = elementId ?? string.Empty;
            DisplayName = string.IsNullOrEmpty(displayName) ? ElementId : displayName;
            State = state;
            Weight = weight;
        }
    }
}
