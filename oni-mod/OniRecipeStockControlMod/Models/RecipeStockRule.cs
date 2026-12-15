using System;
using System.Runtime.Serialization;
using KSerialization;

namespace OniRecipeStockControlMod.Models
{
    /// <summary>
    /// 单个配方（或单产物/转化建筑）的按星球库存重量自动生产规则。
    /// 支持 KSerialization 随存档保存，并在反序列化后自动校正边界字段。
    /// </summary>
    [SerializationConfig(MemberSerialization.OptIn)]
    public sealed class RecipeStockRule
    {
        [Serialize]
        public string RecipeId;

        [Serialize]
        public bool Enabled;

        /// <summary>
        /// 目标库存重量，底层统一以 kg 存储。
        /// </summary>
        [Serialize]
        public float TargetKg = 500f;

        /// <summary>
        /// UI 显示单位偏好：false = kg，true = t (1 t = 1000 kg)。
        /// </summary>
        [Serialize]
        public bool UseTons;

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

        public RecipeStockRule()
        {
        }

        public RecipeStockRule(string recipeId, bool defaultRestartEnabled = false, float defaultRestartPercent = 90f)
        {
            RecipeId = recipeId ?? string.Empty;
            Enabled = false;
            TargetKg = 500f;
            UseTons = false;
            RestartThresholdEnabled = defaultRestartEnabled;
            RestartThresholdPercent = ClampPercent(defaultRestartPercent);
            IsProducing = false;
            SelectedOutputTagName = string.Empty;
        }

        [OnDeserialized]
        private void OnDeserializedMethod()
        {
            SanitizeAfterDeserialize();
        }

        /// <summary>
        /// KSerialization 反序列化时不调用构造函数，需对缺省或异常值做兜底校正。
        /// </summary>
        public void SanitizeAfterDeserialize()
        {
            if (RecipeId == null)
                RecipeId = string.Empty;

            if (float.IsNaN(TargetKg) || float.IsInfinity(TargetKg) || TargetKg < 0f)
                TargetKg = 500f;

            // 旧档或未初始化反序列化时若 RestartThresholdPercent 为 0，恢复默认 90%
            if (RestartThresholdPercent <= 0f || float.IsNaN(RestartThresholdPercent) || float.IsInfinity(RestartThresholdPercent))
                RestartThresholdPercent = 90f;
            else
                RestartThresholdPercent = ClampPercent(RestartThresholdPercent);

            if (SelectedOutputTagName == null)
                SelectedOutputTagName = string.Empty;
        }

        public RecipeStockRule Clone()
        {
            return new RecipeStockRule
            {
                RecipeId = RecipeId,
                Enabled = Enabled,
                TargetKg = TargetKg,
                UseTons = UseTons,
                RestartThresholdEnabled = RestartThresholdEnabled,
                RestartThresholdPercent = RestartThresholdPercent,
                IsProducing = IsProducing,
                SelectedOutputTagName = SelectedOutputTagName
            };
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
