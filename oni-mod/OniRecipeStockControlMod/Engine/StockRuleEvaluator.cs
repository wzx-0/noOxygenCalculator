using System;
using System.Collections.Generic;
using OniRecipeStockControlMod.Models;

namespace OniRecipeStockControlMod.Engine
{
    /// <summary>
    /// 纯 C# 库存规则评估引擎（无 Unity 依赖，可直接单元测试）。
    /// 支持产物上限控制（含防抖重启区间）与多原材料下限控制（严格大于 + AND 逻辑）独立或叠加评估。
    /// </summary>
    public static class StockRuleEvaluator
    {
        public const float KgPerTon = 1000f;
        public const float DefaultKgSliderMax = 1000f;
        public const float DefaultTonSliderMax = 100f;

        /// <summary>
        /// 仅按产物库存评估（向后兼容旧签名，等价于无原料下限约束）。
        /// </summary>
        public static bool Evaluate(RecipeStockRule rule, float currentWorldKg)
        {
            return EvaluateCombined(rule, currentWorldKg, ingredientStockLookup: null, validIngredientTagNames: null);
        }

        /// <summary>
        /// 综合评估产物上限控制与多原材料下限控制，更新 rule.IsProducing 与 rule.LastPauseReason。
        /// - 仅开启产物上限：按原有精确阈值或重启阈值区间判定；
        /// - 仅开启原材料下限：所有已勾选原料的当前库存均严格大于各自 MinStockKg（AND）才生产；
        /// - 两者同时开启：需同时满足产物未满且所有已勾选原料均大于下限才生产。
        /// </summary>
        public static bool EvaluateCombined(
            RecipeStockRule rule,
            float currentOutputKg,
            Func<string, float> ingredientStockLookup,
            IReadOnlyList<string> validIngredientTagNames = null)
        {
            if (rule == null)
                return false;

            bool hasOutputCap = rule.Enabled;
            bool hasInputReserve = rule.HasActiveIngredientReserve(validIngredientTagNames);
            if (!hasOutputCap && !hasInputReserve)
            {
                rule.IsProducing = false;
                rule.LastPauseReason = StockPauseReason.None;
                return false;
            }

            // 1. 产物上限检查
            bool outputAllows = true;
            if (hasOutputCap)
            {
                float targetKg = SanitizeTargetKg(rule.TargetKg);
                if (targetKg <= 0f)
                {
                    outputAllows = false;
                }
                else
                {
                    float stock = SanitizeTargetKg(currentOutputKg);
                    if (!rule.RestartThresholdEnabled)
                    {
                        outputAllows = stock < targetKg;
                    }
                    else
                    {
                        float restartKg = GetRestartThresholdKg(rule);
                        outputAllows = rule.IsProducing ? stock < targetKg : stock < restartKg;
                    }
                }
            }

            // 2. 多原材料下限检查（AND：所有已勾选原料均需严格大于设定值）
            bool inputAllows = true;
            if (hasInputReserve && rule.IngredientReserves != null)
            {
                for (int i = 0; i < rule.IngredientReserves.Count; i++)
                {
                    var entry = rule.IngredientReserves[i];
                    if (entry == null || !entry.Enabled || string.IsNullOrEmpty(entry.TagName))
                        continue;

                    if (validIngredientTagNames != null && !RecipeStockRule.ContainsTagName(validIngredientTagNames, entry.TagName))
                        continue;

                    float availableKg = ingredientStockLookup != null
                        ? SanitizeTargetKg(ingredientStockLookup(entry.TagName))
                        : 0f;
                    if (!IsIngredientReserveSatisfied(entry, availableKg))
                    {
                        inputAllows = false;
                        break;
                    }
                }
            }

            bool shouldProduce = outputAllows && inputAllows;
            rule.IsProducing = shouldProduce;
            if (shouldProduce)
                rule.LastPauseReason = StockPauseReason.None;
            else if (!outputAllows)
                rule.LastPauseReason = StockPauseReason.OutputFull;
            else
                rule.LastPauseReason = StockPauseReason.LowInput;

            return shouldProduce;
        }

        /// <summary>
        /// 判断单条原料下限是否满足：严格大于 MinStockKg 才放行（<= 设定值则不足）。
        /// </summary>
        public static bool IsIngredientReserveSatisfied(IngredientReserveRule entry, float availableKg)
        {
            if (entry == null || !entry.Enabled)
                return true;

            float minKg = SanitizeTargetKg(entry.MinStockKg);
            float safeStock = SanitizeTargetKg(availableKg);
            return safeStock > minKg;
        }

        /// <summary>
        /// 计算制造建筑的目标队列数：
        /// 当规则切换为停产但建筑正在制作当前这一批配方时，将队列平滑收敛为 1（做完当前批自动归零），
        /// 避免直接设 0 强制取消工作单把原料吐回地面引发“库存反弹 -> 反复重开”的鬼畜循环。
        /// </summary>
        public static int ComputeDesiredFabricatorQueueCount(
            bool shouldProduce,
            bool isCurrentlyWorkingThisRecipe,
            int infiniteQueueValue)
        {
            if (shouldProduce)
                return infiniteQueueValue;

            return isCurrentlyWorkingThisRecipe ? 1 : 0;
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

        /// <summary>
        /// ComplexFabricator 输入仓 (inStorage) 物品保留上下文（纯 C# 模型，便于跨气体/液体/固体做单元测试）：
        /// 统一汇总配方原料、keepAdditionalTag、keepExcessLiquids、管道进气/进液/进固 (ConduitConsumer / SolidConduitConsumer)、
        /// 内部转化器 (ElementConverter)、手动燃料/耗材搬运 (ManualDeliveryKG) 与发电机燃料 (EnergyGenerator)。
        /// </summary>
        public sealed class StorageRetentionContext
        {
            public HashSet<string> ProtectedTagNames { get; } = new HashSet<string>(StringComparer.Ordinal);
            public bool KeepAllGases { get; set; }
            public bool KeepAllLiquids { get; set; }
            public bool KeepAllSolids { get; set; }

            public bool HasAnyProtection =>
                KeepAllGases || KeepAllLiquids || KeepAllSolids || ProtectedTagNames.Count > 0;

            public void AddProtectedTag(string tagName)
            {
                if (!string.IsNullOrEmpty(tagName))
                    ProtectedTagNames.Add(tagName);
            }
        }

        /// <summary>
        /// 判定输入仓中的某件物品（气体/液体/固体）是否应当保留在仓内、避免被 DropExcessIngredients 弹出：
        /// - 若该物品为气体且 KeepAllGases，或为液体且 KeepAllLiquids，或为固体且 KeepAllSolids，则保留；
        /// - 若物品 PrefabID、ElementID 或其任意 Tag（含分类标签如 BuildingWood/Edible）命中 ProtectedTagNames，则保留；
        /// - 其余真正与当前建筑无关的多余物品返回 false（允许正常排出）。
        /// </summary>
        public static bool ShouldRetainStorageItem(
            StorageRetentionContext context,
            string itemPrefabTagName,
            string itemElementTagName,
            bool isGas,
            bool isLiquid,
            bool isSolid,
            Func<string, bool> itemHasTagPredicate = null)
        {
            if (context == null)
                return false;

            if (isGas && context.KeepAllGases)
                return true;
            if (isLiquid && context.KeepAllLiquids)
                return true;
            if (isSolid && context.KeepAllSolids)
                return true;

            if (context.ProtectedTagNames.Count == 0)
                return false;

            if (!string.IsNullOrEmpty(itemPrefabTagName) && context.ProtectedTagNames.Contains(itemPrefabTagName))
                return true;

            if (!string.IsNullOrEmpty(itemElementTagName) && context.ProtectedTagNames.Contains(itemElementTagName))
                return true;

            if (itemHasTagPredicate != null)
            {
                foreach (var tagName in context.ProtectedTagNames)
                {
                    if (itemHasTagPredicate(tagName))
                        return true;
                }
            }

            return false;
        }
    }
}
