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

            // 6. 特殊熔炉固态库存映射（玻璃熔炉 / 工业玻璃熔炉 / 等离子熔炉）
            var mockElements = new System.Collections.Generic.Dictionary<string, ElementTransitionInfo>(StringComparer.OrdinalIgnoreCase)
            {
                ["Glass"] = new ElementTransitionInfo("Glass", isSolid: true, isLiquid: false, isGas: false, lowTempKelvin: 0f, lowTempTransitionTagName: ""),
                ["MoltenGlass"] = new ElementTransitionInfo("MoltenGlass", isSolid: false, isLiquid: true, isGas: false, lowTempKelvin: 1400.15f, lowTempTransitionTagName: "Glass"),
                ["Copper"] = new ElementTransitionInfo("Copper", isSolid: true, isLiquid: false, isGas: false, lowTempKelvin: 0f, lowTempTransitionTagName: ""),
                ["MoltenCopper"] = new ElementTransitionInfo("MoltenCopper", isSolid: false, isLiquid: true, isGas: false, lowTempKelvin: 1357.0f, lowTempTransitionTagName: "Copper"),
                ["Silver"] = new ElementTransitionInfo("Silver", isSolid: true, isLiquid: false, isGas: false, lowTempKelvin: 0f, lowTempTransitionTagName: ""),
                ["MoltenSilver"] = new ElementTransitionInfo("MoltenSilver", isSolid: false, isLiquid: true, isGas: false, lowTempKelvin: 1234.93f, lowTempTransitionTagName: "Silver"),
                ["Slag"] = new ElementTransitionInfo("Slag", isSolid: true, isLiquid: false, isGas: false, lowTempKelvin: 0f, lowTempTransitionTagName: ""),
                ["Ice"] = new ElementTransitionInfo("Ice", isSolid: true, isLiquid: false, isGas: false, lowTempKelvin: 0f, lowTempTransitionTagName: ""),
                ["Water"] = new ElementTransitionInfo("Water", isSolid: false, isLiquid: true, isGas: false, lowTempKelvin: 273.15f, lowTempTransitionTagName: "Ice"),
                ["SolidMercury"] = new ElementTransitionInfo("SolidMercury", isSolid: true, isLiquid: false, isGas: false, lowTempKelvin: 0f, lowTempTransitionTagName: ""),
                ["Mercury"] = new ElementTransitionInfo("Mercury", isSolid: false, isLiquid: true, isGas: false, lowTempKelvin: 234.32f, lowTempTransitionTagName: "SolidMercury"),
                ["MercuryGas"] = new ElementTransitionInfo("MercuryGas", isSolid: false, isLiquid: false, isGas: true, lowTempKelvin: 629.88f, lowTempTransitionTagName: "Mercury"),
            };
            Func<string, ElementTransitionInfo?> lookup = tag => mockElements.TryGetValue(tag, out var info) ? info : (ElementTransitionInfo?)null;

            Assert(SpecialBuildingStockMapper.IsSpecialSolidMappingBuilding("GlassForge"), "Whitelist: GlassForge");
            Assert(SpecialBuildingStockMapper.IsSpecialSolidMappingBuilding("IndustrialGlassForge"), "Whitelist: IndustrialGlassForge");
            Assert(SpecialBuildingStockMapper.IsSpecialSolidMappingBuilding("Chemical_GlassFoundry"), "Whitelist: Chemical_GlassFoundry");
            Assert(SpecialBuildingStockMapper.IsSpecialSolidMappingBuilding("Chemical_SelectiveArcFurnace"), "Whitelist: Chemical_SelectiveArcFurnace");
            Assert(SpecialBuildingStockMapper.IsSpecialSolidMappingBuilding("Metallurgy_PlasmaFurnace"), "Whitelist: Metallurgy_PlasmaFurnace");
            Assert(SpecialBuildingStockMapper.IsSpecialSolidMappingBuilding("plasmafurnace"), "Whitelist: case-insensitive PlasmaFurnace");
            Assert(!SpecialBuildingStockMapper.IsSpecialSolidMappingBuilding("MetalRefinery"), "Non-whitelist: MetalRefinery");

            string mappedGlass = SpecialBuildingStockMapper.ResolveMonitoredTagName("GlassForge", "MoltenGlass", lookup, out bool glassWasMapped);
            Assert(glassWasMapped && mappedGlass == "Glass", "GlassForge: MoltenGlass -> Glass");

            string mappedIndGlass = SpecialBuildingStockMapper.ResolveMonitoredTagName("Chemical_GlassFoundry", "MoltenGlass", lookup, out bool indGlassMapped);
            Assert(indGlassMapped && mappedIndGlass == "Glass", "Chemical_GlassFoundry: MoltenGlass -> Glass");

            string mappedCopper = SpecialBuildingStockMapper.ResolveMonitoredTagName("Metallurgy_PlasmaFurnace", "MoltenCopper", lookup, out bool copperMapped);
            Assert(copperMapped && mappedCopper == "Copper", "Metallurgy_PlasmaFurnace: MoltenCopper -> Copper");

            string mappedModSilver = SpecialBuildingStockMapper.ResolveMonitoredTagName("PlasmaFurnace", "MoltenSilver", lookup, out bool silverMapped);
            Assert(silverMapped && mappedModSilver == "Silver", "PlasmaFurnace: Modded MoltenSilver -> Silver");

            // 非白名单建筑不做映射
            string unmappedRefinery = SpecialBuildingStockMapper.ResolveMonitoredTagName("MetalRefinery", "MoltenCopper", lookup, out bool refineryMapped);
            Assert(!refineryMapped && unmappedRefinery == "MoltenCopper", "Non-whitelist building keeps raw output");

            // 安全门槛保护：工业玻璃熔炉融冰产水不得反向映射成冰；固态炉渣保持不变
            string meltedWater = SpecialBuildingStockMapper.ResolveMonitoredTagName("IndustrialGlassForge", "Water", lookup, out bool waterMapped);
            Assert(!waterMapped && meltedWater == "Water", "IndustrialGlassForge: Water (0C) stays Water, not Ice");

            string slagStay = SpecialBuildingStockMapper.ResolveMonitoredTagName("PlasmaFurnace", "Slag", lookup, out bool slagMapped);
            Assert(!slagMapped && slagStay == "Slag", "PlasmaFurnace: Solid Slag stays Slag");

            // 朱砂提汞：高温气态汞 -> 常温液态汞（不继续映射成固态汞），液态汞本身保持液态汞
            string mercuryFromGas = SpecialBuildingStockMapper.ResolveMonitoredTagName("PlasmaFurnace", "MercuryGas", lookup, out bool hgGasMapped);
            Assert(hgGasMapped && mercuryFromGas == "Mercury", "PlasmaFurnace: MercuryGas -> liquid Mercury (stops above SolidMercury)");

            string mercuryLiquid = SpecialBuildingStockMapper.ResolveMonitoredTagName("PlasmaFurnace", "Mercury", lookup, out bool hgLiqMapped);
            Assert(!hgLiqMapped && mercuryLiquid == "Mercury", "PlasmaFurnace: liquid Mercury stays Mercury");

            // 7. 多产物配方监控产物解析与切换回退
            var plasmaOutputs = new[] { "MoltenCopper", "Slag" };
            Assert(SpecialBuildingStockMapper.ResolveSelectedOutputTagName(plasmaOutputs, "", preferSolidDefault: false) == "MoltenCopper",
                "Multi-output recipe defaults to first output");
            Assert(SpecialBuildingStockMapper.ResolveSelectedOutputTagName(plasmaOutputs, "Slag", preferSolidDefault: false) == "Slag",
                "Multi-output recipe honors saved second output");
            Assert(SpecialBuildingStockMapper.ResolveSelectedOutputTagName(plasmaOutputs, "UnknownTag", preferSolidDefault: false) == "MoltenCopper",
                "Multi-output recipe falls back when saved tag invalid");

            var waterSieveOutputs = new[] { "Water", "ToxicSand" };
            Assert(SpecialBuildingStockMapper.ResolveSelectedOutputTagName(waterSieveOutputs, "", preferSolidDefault: true, t => t == "ToxicSand") == "ToxicSand",
                "Converter building defaults to first solid output");
            Assert(SpecialBuildingStockMapper.ResolveSelectedOutputTagName(waterSieveOutputs, "Water", preferSolidDefault: true, t => t == "ToxicSand") == "Water",
                "Converter building honors explicitly selected fluid output");

            // 8. 气液产物瓶罐 + 储气/储液库存量合并计算
            Assert(Math.Abs(SpecialBuildingStockMapper.CombineStockMassKg(400f, 3800f, includeReservoir: true) - 4200f) < 0.01f,
                "Fluid stock combines worldInventory + reservoir");
            Assert(Math.Abs(SpecialBuildingStockMapper.CombineStockMassKg(400f, 3800f, includeReservoir: false) - 400f) < 0.01f,
                "Solid stock ignores reservoir amount");
            Assert(Math.Abs(SpecialBuildingStockMapper.CombineStockMassKg(-10f, float.NaN, includeReservoir: true) - 0f) < 0.01f,
                "Combined stock sanitizes negative and NaN values");

            Console.WriteLine($"Summary: {passed} passed, {failed} failed.");
            return failed == 0 ? 0 : 1;
        }
    }
}
