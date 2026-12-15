using System;
using System.Collections.Generic;
using System.Runtime.Serialization;
using KSerialization;

namespace OniRecipeStockControlMod.Models
{
    /// <summary>
    /// 规则处于暂停状态时的主原因（运行态，用于 UI 状态文案与配方列表角标区分“满停”与“缺料”）。
    /// </summary>
    public enum StockPauseReason
    {
        None = 0,
        OutputFull = 1,
        LowInput = 2
    }

    /// <summary>
    /// 单个原材料的最低库存保护规则：当星球库存（含本建筑待加工仓与气液储库）严格大于 MinStockKg 时才允许生产。
    /// </summary>
    [SerializationConfig(MemberSerialization.OptIn)]
    public sealed class IngredientReserveRule
    {
        public const float DefaultMinStockKg = 1000f;

        [Serialize]
        public string TagName;

        [Serialize]
        public bool Enabled;

        /// <summary>
        /// 最低保留库存，底层统一以 kg 存储（默认 1000 kg = 1 t）。
        /// </summary>
        [Serialize]
        public float MinStockKg = DefaultMinStockKg;

        /// <summary>
        /// UI 显示单位偏好：默认 true = t (1 t = 1000 kg)，false = kg。
        /// </summary>
        [Serialize]
        public bool UseTons = true;

        public IngredientReserveRule()
        {
        }

        public IngredientReserveRule(string tagName, bool enabled = false, float minStockKg = DefaultMinStockKg, bool useTons = true)
        {
            TagName = tagName ?? string.Empty;
            Enabled = enabled;
            MinStockKg = minStockKg < 0f || float.IsNaN(minStockKg) || float.IsInfinity(minStockKg)
                ? DefaultMinStockKg
                : minStockKg;
            UseTons = useTons;
        }

        [OnDeserialized]
        private void OnDeserializedMethod()
        {
            SanitizeAfterDeserialize();
        }

        public void SanitizeAfterDeserialize()
        {
            if (TagName == null)
                TagName = string.Empty;

            if (float.IsNaN(MinStockKg) || float.IsInfinity(MinStockKg) || MinStockKg < 0f)
                MinStockKg = DefaultMinStockKg;
        }

        public IngredientReserveRule Clone()
        {
            return new IngredientReserveRule
            {
                TagName = TagName,
                Enabled = Enabled,
                MinStockKg = MinStockKg,
                UseTons = UseTons
            };
        }
    }

    /// <summary>
    /// 单个配方（或单产物/转化建筑）的按星球库存重量自动生产规则：
    /// 支持“产物上限控制”与“多原材料下限控制”独立开启或叠加生效（AND 逻辑）。
    /// 支持 KSerialization 随存档保存，并在反序列化后自动校正边界字段。
    /// </summary>
    [SerializationConfig(MemberSerialization.OptIn)]
    public sealed class RecipeStockRule
    {
        public const float DefaultTargetKg = 1000f;

        [Serialize]
        public string RecipeId;

        /// <summary>
        /// 是否启用“产物上限控制”（小于目标库存时生产，达到目标停产）。
        /// </summary>
        [Serialize]
        public bool Enabled;

        /// <summary>
        /// 目标库存重量，底层统一以 kg 存储（默认 1000 kg = 1 t）。
        /// </summary>
        [Serialize]
        public float TargetKg = DefaultTargetKg;

        /// <summary>
        /// UI 显示单位偏好：默认 true = t (1 t = 1000 kg)，false = kg。
        /// </summary>
        [Serialize]
        public bool UseTons = true;

        /// <summary>
        /// 是否启用“少于指定百分比时重新开启生产”。
        /// </summary>
        [Serialize]
        public bool RestartThresholdEnabled;

        /// <summary>
        /// 重启阈值百分比（1 ~ 99，默认 90 表示少于 90% 时重新开启）。
        /// </summary>
        [Serialize]
        public float RestartThresholdPercent = 90f;

        /// <summary>
        /// 运行态：上次评估时是否处于“生产中”。随存档保存以确保读档后维持重启阈值区间状态。
        /// </summary>
        [Serialize]
        public bool IsProducing;

        /// <summary>
        /// 用于多产物配方或转化建筑（如等离子熔炉、碎石机、水筛、电解器、原油精炼器等）：
        /// 记录用户选定的原始产物 Tag 名称（空字符串表示采用默认产物）。
        /// </summary>
        [Serialize]
        public string SelectedOutputTagName;

        /// <summary>
        /// 是否启用“原材料下限控制”（勾选的原材料库存全部大于设定值时才允许生产）。
        /// 可与产物上限控制独立开启；同时开启时两者需同时满足。
        /// </summary>
        [Serialize]
        public bool InputReserveEnabled;

        /// <summary>
        /// 各原材料的独立最低库存配置列表。
        /// </summary>
        [Serialize]
        public List<IngredientReserveRule> IngredientReserves = new List<IngredientReserveRule>();

        /// <summary>
        /// 非持久化运行态：最近一次评估得出的停产主原因。
        /// </summary>
        public StockPauseReason LastPauseReason;

        public bool IsAnyControlActive => Enabled || InputReserveEnabled;

        public bool HasEffectiveControl => Enabled || HasActiveIngredientReserve();

        public RecipeStockRule()
        {
        }

        public RecipeStockRule(string recipeId, bool defaultRestartEnabled = false, float defaultRestartPercent = 90f)
        {
            RecipeId = recipeId ?? string.Empty;
            Enabled = false;
            TargetKg = DefaultTargetKg;
            UseTons = true;
            RestartThresholdEnabled = defaultRestartEnabled;
            RestartThresholdPercent = ClampPercent(defaultRestartPercent);
            IsProducing = false;
            SelectedOutputTagName = string.Empty;
            InputReserveEnabled = false;
            IngredientReserves = new List<IngredientReserveRule>();
            LastPauseReason = StockPauseReason.None;
        }

        [OnDeserialized]
        private void OnDeserializedMethod()
        {
            SanitizeAfterDeserialize();
        }

        public bool HasActiveIngredientReserve(IReadOnlyList<string> validIngredientTagNames = null)
        {
            if (!InputReserveEnabled || IngredientReserves == null || IngredientReserves.Count == 0)
                return false;

            for (int i = 0; i < IngredientReserves.Count; i++)
            {
                var item = IngredientReserves[i];
                if (item == null || !item.Enabled || string.IsNullOrEmpty(item.TagName))
                    continue;

                if (validIngredientTagNames == null || ContainsTagName(validIngredientTagNames, item.TagName))
                    return true;
            }

            return false;
        }

        public IngredientReserveRule GetIngredientReserve(string tagName)
        {
            if (string.IsNullOrEmpty(tagName) || IngredientReserves == null)
                return null;

            for (int i = 0; i < IngredientReserves.Count; i++)
            {
                var item = IngredientReserves[i];
                if (item != null && string.Equals(item.TagName, tagName, StringComparison.Ordinal))
                    return item;
            }

            return null;
        }

        public IngredientReserveRule GetOrCreateIngredientReserve(string tagName, bool defaultEnabled = false)
        {
            if (string.IsNullOrEmpty(tagName))
                return null;

            if (IngredientReserves == null)
                IngredientReserves = new List<IngredientReserveRule>();

            var existing = GetIngredientReserve(tagName);
            if (existing != null)
                return existing;

            var created = new IngredientReserveRule(tagName, enabled: defaultEnabled, minStockKg: IngredientReserveRule.DefaultMinStockKg, useTons: true);
            IngredientReserves.Add(created);
            return created;
        }

        /// <summary>
        /// KSerialization 反序列化时不调用构造函数，需对缺省或异常值做兜底校正。
        /// </summary>
        public void SanitizeAfterDeserialize()
        {
            if (RecipeId == null)
                RecipeId = string.Empty;

            if (float.IsNaN(TargetKg) || float.IsInfinity(TargetKg) || TargetKg < 0f)
                TargetKg = DefaultTargetKg;

            // 旧档或未初始化反序列化时若 RestartThresholdPercent 为 0，恢复默认 90%
            if (RestartThresholdPercent <= 0f || float.IsNaN(RestartThresholdPercent) || float.IsInfinity(RestartThresholdPercent))
                RestartThresholdPercent = 90f;
            else
                RestartThresholdPercent = ClampPercent(RestartThresholdPercent);

            if (SelectedOutputTagName == null)
                SelectedOutputTagName = string.Empty;

            if (IngredientReserves == null)
            {
                IngredientReserves = new List<IngredientReserveRule>();
            }
            else
            {
                var seen = new HashSet<string>(StringComparer.Ordinal);
                for (int i = IngredientReserves.Count - 1; i >= 0; i--)
                {
                    var item = IngredientReserves[i];
                    if (item == null || string.IsNullOrEmpty(item.TagName))
                    {
                        IngredientReserves.RemoveAt(i);
                        continue;
                    }

                    item.SanitizeAfterDeserialize();
                    if (!seen.Add(item.TagName))
                        IngredientReserves.RemoveAt(i);
                }
            }
        }

        public RecipeStockRule Clone()
        {
            var cloned = new RecipeStockRule
            {
                RecipeId = RecipeId,
                Enabled = Enabled,
                TargetKg = TargetKg,
                UseTons = UseTons,
                RestartThresholdEnabled = RestartThresholdEnabled,
                RestartThresholdPercent = RestartThresholdPercent,
                IsProducing = IsProducing,
                SelectedOutputTagName = SelectedOutputTagName,
                InputReserveEnabled = InputReserveEnabled,
                IngredientReserves = new List<IngredientReserveRule>(),
                LastPauseReason = LastPauseReason
            };

            if (IngredientReserves != null)
            {
                for (int i = 0; i < IngredientReserves.Count; i++)
                {
                    var item = IngredientReserves[i];
                    if (item != null)
                        cloned.IngredientReserves.Add(item.Clone());
                }
            }

            return cloned;
        }

        public static bool ContainsTagName(IReadOnlyList<string> list, string tagName)
        {
            if (list == null || string.IsNullOrEmpty(tagName))
                return false;

            for (int i = 0; i < list.Count; i++)
            {
                if (string.Equals(list[i], tagName, StringComparison.Ordinal))
                    return true;
            }
            return false;
        }

        public static float ClampPercent(float percent)
        {
            if (float.IsNaN(percent) || float.IsInfinity(percent))
                return 90f;
            if (percent < 1f) return 1f;
            if (percent > 99f) return 99f;
            return (float)Math.Round(percent, 1);
        }
    }
}
