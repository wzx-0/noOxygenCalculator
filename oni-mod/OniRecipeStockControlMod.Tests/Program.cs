using System;
using OniRecipeStockControlMod.Engine;
using OniRecipeStockControlMod.Models;

namespace OniRecipeStockControlMod.Tests
{
    internal static class Program
    {
        private static int passed;
        private static int failed;

        private static void Assert(bool condition, string name)
        {
            if (condition)
            {
                passed++;
                Console.WriteLine($"[PASS] {name}");
            }
            else
            {
                failed++;
                Console.WriteLine($"[FAIL] {name}");
            }
        }

        private static int Main()
        {
            // 1. 精确阈值模式（不开启重启阈值）
            var exactRule = new RecipeStockRule("Steel")
            {
                Enabled = true,
                TargetKg = 1000f,
                RestartThresholdEnabled = false
            };
            Assert(StockRuleEvaluator.Evaluate(exactRule, 0f) == true, "Exact: 0 < 1000 => produce");
            Assert(StockRuleEvaluator.Evaluate(exactRule, 999.9f) == true, "Exact: 999.9 < 1000 => produce");
            Assert(StockRuleEvaluator.Evaluate(exactRule, 1000f) == false, "Exact: 1000 >= 1000 => stop");
            Assert(StockRuleEvaluator.Evaluate(exactRule, 1500f) == false, "Exact: 1500 >= 1000 => stop");
            Assert(StockRuleEvaluator.Evaluate(exactRule, 999f) == true, "Exact: drop back to 999 => produce");

            // 2. 重启阈值模式（少于 90% 重新开启）
            var restartRule = new RecipeStockRule("Steel")
            {
                Enabled = true,
                TargetKg = 1000f,
                RestartThresholdEnabled = true,
                RestartThresholdPercent = 90f,
                IsProducing = false
            };
            Assert(Math.Abs(StockRuleEvaluator.GetRestartThresholdKg(restartRule) - 900f) < 0.01f, "Restart threshold 90% of 1000kg = 900kg");
            // 初始停产，950kg 高于 900kg => 保持停产
            Assert(StockRuleEvaluator.Evaluate(restartRule, 950f) == false, "Restart: stopped at 950kg => stay stopped");
            // 降至 899kg (< 900kg) => 重新开启生产
            Assert(StockRuleEvaluator.Evaluate(restartRule, 899f) == true, "Restart: drop to 899kg => start producing");
            // 生产至 950kg (< 1000kg) => 继续生产直到满 1000kg
            Assert(StockRuleEvaluator.Evaluate(restartRule, 950f) == true, "Restart: producing at 950kg => keep producing");
            // 到达 1000kg => 停止生产
            Assert(StockRuleEvaluator.Evaluate(restartRule, 1000f) == false, "Restart: reach 1000kg => stop producing");
            // 消耗到 900kg (等于 90%，非少于 90%) => 保持停产
            Assert(StockRuleEvaluator.Evaluate(restartRule, 900f) == false, "Restart: 900kg == 90% => stay stopped");
            // 消耗到 899.5kg (< 90%) => 重新开启
            Assert(StockRuleEvaluator.Evaluate(restartRule, 899.5f) == true, "Restart: 899.5kg < 90% => restart producing");

            // 3. kg <-> t 单位换算
            Assert(Math.Abs(StockRuleEvaluator.KgToDisplay(1500f, useTons: true) - 1.5f) < 0.001f, "Unit: 1500 kg -> 1.5 t");
            Assert(Math.Abs(StockRuleEvaluator.DisplayToKg(2.5f, useTons: true) - 2500f) < 0.001f, "Unit: 2.5 t -> 2500 kg");
            Assert(Math.Abs(StockRuleEvaluator.DisplayToKg(750f, useTons: false) - 750f) < 0.001f, "Unit: 750 kg -> 750 kg");

            // 4. 边界保护（禁用、0 目标、负数）
            var disabledRule = new RecipeStockRule("Gold") { Enabled = false, TargetKg = 500f };
            Assert(StockRuleEvaluator.Evaluate(disabledRule, 0f) == false, "Disabled rule never produces");

            var zeroRule = new RecipeStockRule("Gold") { Enabled = true, TargetKg = 0f };
            Assert(StockRuleEvaluator.Evaluate(zeroRule, 0f) == false, "Zero target never produces");

            // 5. KSerialization 反序列化兜底与深拷贝（含 SelectedOutputTagName）
            var deserializedRaw = new RecipeStockRule
            {
                RecipeId = null,
                Enabled = true,
                TargetKg = float.NaN,
                RestartThresholdEnabled = true,
                RestartThresholdPercent = 0f,
                SelectedOutputTagName = null
            };
            deserializedRaw.SanitizeAfterDeserialize();
            Assert(deserializedRaw.RecipeId == string.Empty, "Sanitize: null RecipeId -> empty");
            Assert(Math.Abs(deserializedRaw.TargetKg - 500f) < 0.01f, "Sanitize: NaN TargetKg -> 500");
            Assert(Math.Abs(deserializedRaw.RestartThresholdPercent - 90f) < 0.01f, "Sanitize: 0% RestartThreshold -> 90%");
            Assert(deserializedRaw.SelectedOutputTagName == string.Empty, "Sanitize: null SelectedOutputTagName -> empty");

            deserializedRaw.SelectedOutputTagName = "Clay";
            var cloned = deserializedRaw.Clone();
            Assert(cloned.SelectedOutputTagName == "Clay", "Clone preserves SelectedOutputTagName");

            Console.WriteLine($"Summary: {passed} passed, {failed} failed.");
            return failed == 0 ? 0 : 1;
        }
    }
}
