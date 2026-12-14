using System;
using OniRecipeStockControlMod.Models;

namespace OniRecipeStockControlMod.Engine
{
    /// <summary>
    /// 纯 C# 库存规则评估引擎（无 Unity 依赖，可直接单元测试）。
    /// </summary>
    public static class StockRuleEvaluator
    {
        public const float KgPerTon = 1000f;
        public const float DefaultKgSliderMax = 1000f;
        public const float DefaultTonSliderMax = 100f;

        /// <summary>
        /// 计算当前库存下该规则是否应当处于生产状态，并更新 rule.IsProducing。
        /// </summary>
        public static bool Evaluate(RecipeStockRule rule, float currentWorldKg)
        {
            if (rule == null || !rule.Enabled)
                return false;

            float targetKg = SanitizeTargetKg(rule.TargetKg);
            if (targetKg <= 0f)
            {
                rule.IsProducing = false;
                return false;
            }

            float stock = currentWorldKg < 0f || float.IsNaN(currentWorldKg) ? 0f : currentWorldKg;

            if (!rule.RestartThresholdEnabled)
            {
                // 精确阈值模式：< targetKg 开启，>= targetKg 停止
                rule.IsProducing = stock < targetKg;
                return rule.IsProducing;
            }

            // 重启阈值模式（例如 90%）：
            // - 正在生产时：直到达到 targetKg 才停产
            // - 已停产时：直到库存少于 targetKg * (percent / 100) 才重新开启
            float restartKg = GetRestartThresholdKg(rule);
            if (rule.IsProducing)
            {
                if (stock >= targetKg)
                    rule.IsProducing = false;
            }
            else
            {
                if (stock < restartKg)
                    rule.IsProducing = true;
            }

            return rule.IsProducing;
        }

        public static float GetRestartThresholdKg(RecipeStockRule rule)
        {
            if (rule == null) return 0f;
            float targetKg = SanitizeTargetKg(rule.TargetKg);
            float pct = RecipeStockRule.ClampPercent(rule.RestartThresholdPercent);
            return targetKg * (pct / 100f);
        }

        public static float SanitizeTargetKg(float kg)
        {
            if (float.IsNaN(kg) || float.IsInfinity(kg) || kg < 0f)
                return 0f;
            return kg;
        }

        public static float KgToDisplay(float kg, bool useTons)
        {
            float safeKg = SanitizeTargetKg(kg);
            return useTons ? safeKg / KgPerTon : safeKg;
        }

        public static float DisplayToKg(float displayValue, bool useTons)
        {
            if (float.IsNaN(displayValue) || float.IsInfinity(displayValue) || displayValue < 0f)
                return 0f;
            return useTons ? displayValue * KgPerTon : displayValue;
        }

        public static string FormatMass(float kg, bool useTons)
        {
            float safeKg = SanitizeTargetKg(kg);
            if (useTons)
                return $"{safeKg / KgPerTon:0.##} t";
            return $"{safeKg:0.#} kg";
        }
    }
}
