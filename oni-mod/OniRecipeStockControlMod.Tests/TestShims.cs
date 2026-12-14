using System;

// 轻量级特性垫片，使单元测试工程无需引用 Unity / ONI DLL 即可直接测试 RecipeStockRule 与 StockRuleEvaluator
namespace KSerialization
{
    public enum MemberSerialization
    {
        OptIn,
        OptOut
    }

    [AttributeUsage(AttributeTargets.Class | AttributeTargets.Struct)]
    public sealed class SerializationConfig : Attribute
    {
        public SerializationConfig(MemberSerialization mode) { }
    }

    [AttributeUsage(AttributeTargets.Field | AttributeTargets.Property)]
    public sealed class Serialize : Attribute
    {
    }
}
