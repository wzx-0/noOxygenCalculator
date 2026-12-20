using System;
using System.Collections.Generic;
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
            // 1. 精确阈值模式（不开启重启阈值）+ 默认单位 t 校验
            var exactRule = new RecipeStockRule("Steel")
            {
                Enabled = true,
                TargetKg = 1000f,
                RestartThresholdEnabled = false
            };
            Assert(exactRule.UseTons == true, "Default unit for RecipeStockRule is tons (t)");
            Assert(StockRuleEvaluator.Evaluate(exactRule, 0f) == true, "Exact: 0 < 1000 => produce");
            Assert(StockRuleEvaluator.Evaluate(exactRule, 999.9f) == true, "Exact: 999.9 < 1000 => produce");
            Assert(StockRuleEvaluator.Evaluate(exactRule, 1000f) == false, "Exact: 1000 >= 1000 => stop");
            Assert(exactRule.LastPauseReason == StockPauseReason.OutputFull, "Exact stop sets OutputFull reason");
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
            Assert(StockRuleEvaluator.Evaluate(restartRule, 950f) == false, "Restart: stopped at 950kg => stay stopped");
            Assert(StockRuleEvaluator.Evaluate(restartRule, 899f) == true, "Restart: drop to 899kg => start producing");
            Assert(StockRuleEvaluator.Evaluate(restartRule, 950f) == true, "Restart: producing at 950kg => keep producing");
            Assert(StockRuleEvaluator.Evaluate(restartRule, 1000f) == false, "Restart: reach 1000kg => stop producing");
            Assert(StockRuleEvaluator.Evaluate(restartRule, 900f) == false, "Restart: 900kg == 90% => stay stopped");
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

            // 5. KSerialization 反序列化兜底与深拷贝（含 SelectedOutputTagName 与 IngredientReserves）
            var deserializedRaw = new RecipeStockRule
            {
                RecipeId = null,
                Enabled = true,
                TargetKg = float.NaN,
                RestartThresholdEnabled = true,
                RestartThresholdPercent = 0f,
                SelectedOutputTagName = null,
                InputReserveEnabled = true,
                IngredientReserves = new List<IngredientReserveRule>
                {
                    null,
                    new IngredientReserveRule { TagName = "", Enabled = true, MinStockKg = 100f },
                    new IngredientReserveRule { TagName = "Iron", Enabled = true, MinStockKg = float.NaN, UseTons = true },
                    new IngredientReserveRule { TagName = "Iron", Enabled = false, MinStockKg = 50f, UseTons = false },
                    new IngredientReserveRule { TagName = "Lime", Enabled = true, MinStockKg = 500f, UseTons = false }
                }
            };
            deserializedRaw.SanitizeAfterDeserialize();
            Assert(deserializedRaw.RecipeId == string.Empty, "Sanitize: null RecipeId -> empty");
            Assert(Math.Abs(deserializedRaw.TargetKg - RecipeStockRule.DefaultTargetKg) < 0.01f, "Sanitize: NaN TargetKg -> 1000 (1 t)");
            Assert(Math.Abs(deserializedRaw.RestartThresholdPercent - 90f) < 0.01f, "Sanitize: 0% RestartThreshold -> 90%");
            Assert(deserializedRaw.SelectedOutputTagName == string.Empty, "Sanitize: null SelectedOutputTagName -> empty");
            Assert(deserializedRaw.IngredientReserves.Count == 2, "Sanitize: removes null/empty/duplicate IngredientReserves");

            deserializedRaw.SelectedOutputTagName = "Clay";
            var cloned = deserializedRaw.Clone();
            Assert(cloned.SelectedOutputTagName == "Clay", "Clone preserves SelectedOutputTagName");
            Assert(cloned.InputReserveEnabled == true && cloned.IngredientReserves.Count == 2, "Clone deep-copies IngredientReserves");
            cloned.IngredientReserves[0].MinStockKg = 9999f;
            Assert(Math.Abs(deserializedRaw.IngredientReserves[0].MinStockKg - 9999f) > 1f, "Clone isolates IngredientReserveRule instances");

            // 6. 特殊熔炉固态库存映射（玻璃熔炉 / 工业玻璃熔炉 / 等离子电弧熔炉）
            var mockElements = new Dictionary<string, ElementTransitionInfo>(StringComparer.OrdinalIgnoreCase)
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

            bool mapped;
            string mappedGlass = SpecialBuildingStockMapper.ResolveMonitoredTagName("GlassForge", "MoltenGlass", lookup, out mapped);
            Assert(mapped && mappedGlass == "Glass", "GlassForge: MoltenGlass -> Glass");

            string mappedCopper = SpecialBuildingStockMapper.ResolveMonitoredTagName("Chemical_SelectiveArcFurnace", "MoltenCopper", lookup, out mapped);
            Assert(mapped && mappedCopper == "Copper", "SelectiveArcFurnace: MoltenCopper -> Copper");

            string mappedSlag = SpecialBuildingStockMapper.ResolveMonitoredTagName("Chemical_SelectiveArcFurnace", "Slag", lookup, out mapped);
            Assert(!mapped && mappedSlag == "Slag", "SelectiveArcFurnace: solid Slag stays Slag");

            string mappedWater = SpecialBuildingStockMapper.ResolveMonitoredTagName("Chemical_SelectiveArcFurnace", "Water", lookup, out mapped);
            Assert(!mapped && mappedWater == "Water", "Safety guard: Water (0C < 100C) is NOT mapped to Ice");

            string mappedMercury = SpecialBuildingStockMapper.ResolveMonitoredTagName("Chemical_SelectiveArcFurnace", "Mercury", lookup, out mapped);
            Assert(!mapped && mappedMercury == "Mercury", "Safety guard: liquid Mercury (-38.8C < 100C) is NOT mapped to SolidMercury");

            string mappedMercuryGas = SpecialBuildingStockMapper.ResolveMonitoredTagName("Chemical_SelectiveArcFurnace", "MercuryGas", lookup, out mapped);
            Assert(mapped && mappedMercuryGas == "Mercury", "Safety guard: MercuryGas (357C) maps 1 step to liquid Mercury and stops");

            string nonSpecial = SpecialBuildingStockMapper.ResolveMonitoredTagName("MetalRefinery", "MoltenCopper", lookup, out mapped);
            Assert(!mapped && nonSpecial == "MoltenCopper", "Non-special building does not map MoltenCopper");

            // 7. 多产物选择解析与兜底
            var outputs = new[] { "MoltenCopper", "Slag" };
            Assert(SpecialBuildingStockMapper.ResolveSelectedOutputTagName(outputs, "Slag") == "Slag", "Multi-output: restores saved Slag");
            Assert(SpecialBuildingStockMapper.ResolveSelectedOutputTagName(outputs, "") == "MoltenCopper", "Multi-output: defaults to first output");
            Assert(SpecialBuildingStockMapper.ResolveSelectedOutputTagName(outputs, "InvalidTag") == "MoltenCopper", "Multi-output: invalid saved tag falls back to first");
            Assert(SpecialBuildingStockMapper.ResolveSelectedOutputTagName(
                new[] { "Hydrogen", "Oxygen", "Clay" },
                "",
                preferSolidDefault: true,
                isSolidLookup: tag => tag == "Clay") == "Clay", "Multi-output: preferSolidDefault picks Clay");

            // 8. 液体/气体储库库存合并计算
            Assert(Math.Abs(SpecialBuildingStockMapper.CombineStockMassKg(250f, 3500f, includeReservoir: true) - 3750f) < 0.01f, "Fluid combine: 250 world + 3500 reservoir = 3750");
            Assert(Math.Abs(SpecialBuildingStockMapper.CombineStockMassKg(250f, 3500f, includeReservoir: false) - 250f) < 0.01f, "Solid ignores reservoir: 250");
            Assert(Math.Abs(SpecialBuildingStockMapper.CombineStockMassKg(float.NaN, -10f, includeReservoir: true) - 0f) < 0.01f, "Sanitizes NaN & negative fluid stock");

            // 9. 原材料下限控制：独立开启（无产物上限）+ 多原料 AND 严格大于判定
            var inputOnlyRule = new RecipeStockRule("Steel")
            {
                Enabled = false,
                InputReserveEnabled = true
            };
            var ironReserve = inputOnlyRule.GetOrCreateIngredientReserve("Iron", defaultEnabled: true);
            Assert(ironReserve.UseTons == true, "Default unit for IngredientReserveRule is tons (t)");
            ironReserve.MinStockKg = 2000f;
            var limeReserve = inputOnlyRule.GetOrCreateIngredientReserve("Lime", defaultEnabled: true);
            limeReserve.MinStockKg = 500f;
            var carbonReserve = inputOnlyRule.GetOrCreateIngredientReserve("RefinedCarbon", defaultEnabled: false);
            carbonReserve.MinStockKg = 10000f; // 未勾选，不应影响判断

            var steelIngredients = new[] { "Iron", "Lime", "RefinedCarbon" };
            var stocks = new Dictionary<string, float>
            {
                ["Iron"] = 2500f,
                ["Lime"] = 600f,
                ["RefinedCarbon"] = 0f
            };
            Func<string, float> stockLookup = tag => stocks.TryGetValue(tag, out var v) ? v : 0f;

            Assert(StockRuleEvaluator.EvaluateCombined(inputOnlyRule, 999999f, stockLookup, steelIngredients) == true,
                "Input-only AND: Iron 2500>2000 && Lime 600>500 (unchecked Carbon=0 ignored) => produce");
            Assert(inputOnlyRule.LastPauseReason == StockPauseReason.None, "Producing clears pause reason");

            // 精确边界：等于下限不生产
            stocks["Lime"] = 500f;
            Assert(StockRuleEvaluator.EvaluateCombined(inputOnlyRule, 0f, stockLookup, steelIngredients) == false,
                "Input-only boundary: Lime 500 == 500 => pause");
            Assert(inputOnlyRule.LastPauseReason == StockPauseReason.LowInput, "Input-only pause sets LowInput reason");

            // 10. 产物上限 + 原材料下限同时开启（需同时满足）
            var bothRule = inputOnlyRule.Clone();
            bothRule.Enabled = true;
            bothRule.TargetKg = 5000f;
            bothRule.RestartThresholdEnabled = false;
            stocks["Lime"] = 501f;
            Assert(StockRuleEvaluator.EvaluateCombined(bothRule, 3000f, stockLookup, steelIngredients) == true,
                "Combined: output 3000<5000 && all inputs > min => produce");
            Assert(StockRuleEvaluator.EvaluateCombined(bothRule, 5000f, stockLookup, steelIngredients) == false,
                "Combined: output 5000>=5000 even when inputs OK => pause");
            Assert(bothRule.LastPauseReason == StockPauseReason.OutputFull, "Combined output-full sets OutputFull reason");
            stocks["Iron"] = 1999f;
            Assert(StockRuleEvaluator.EvaluateCombined(bothRule, 1000f, stockLookup, steelIngredients) == false,
                "Combined: output 1000<5000 but Iron 1999<=2000 => pause");
            Assert(bothRule.LastPauseReason == StockPauseReason.LowInput, "Combined low-input sets LowInput reason");

            // 11. 正在制作中的配方不强行取消吐料（防鬼畜队列计算）
            Assert(StockRuleEvaluator.ComputeDesiredFabricatorQueueCount(true, false, -1) == -1, "Queue: shouldProduce => infinite (-1)");
            Assert(StockRuleEvaluator.ComputeDesiredFabricatorQueueCount(false, true, -1) == 1, "Queue: stop while working current order => 1 (finish batch cleanly)");
            Assert(StockRuleEvaluator.ComputeDesiredFabricatorQueueCount(false, false, -1) == 0, "Queue: stop while idle => 0");

            // 12. 配方满停时输入仓气/液/固保护（燃气灶天然气、金属精炼器冷却液、熏炉固体燃料、轨道进料、无关物正常排出）
            var gasRangeCtx = new StockRuleEvaluator.StorageRetentionContext();
            gasRangeCtx.AddProtectedTag("Methane");       // keepAdditionalTag / ConduitConsumer(Gas) / ElementConverter
            gasRangeCtx.AddProtectedTag("ColdWheatSeed"); // 活跃配方原料
            gasRangeCtx.AddProtectedTag("CookedMeat");    // 满停受控配方原料
            Assert(StockRuleEvaluator.ShouldRetainStorageItem(gasRangeCtx, "Methane", "Methane", isGas: true, isLiquid: false, isSolid: false),
                "GasRange: retains piped Methane gas when another recipe is paused");
            Assert(StockRuleEvaluator.ShouldRetainStorageItem(gasRangeCtx, "ColdWheatSeed", "Creature", isGas: false, isLiquid: false, isSolid: true),
                "GasRange: retains active recipe solid ingredient");
            Assert(!StockRuleEvaluator.ShouldRetainStorageItem(gasRangeCtx, "SpiceNut", "Creature", isGas: false, isLiquid: false, isSolid: true),
                "GasRange: drops unrelated manually-canceled solid ingredient");

            var metalRefineryCtx = new StockRuleEvaluator.StorageRetentionContext
            {
                KeepAllLiquids = true // keepExcessLiquids / ConduitConsumer(Liquid, Any)
            };
            metalRefineryCtx.AddProtectedTag("IronOre");
            Assert(StockRuleEvaluator.ShouldRetainStorageItem(metalRefineryCtx, "DirtyWater", "DirtyWater", isGas: false, isLiquid: true, isSolid: false),
                "MetalRefinery: retains arbitrary liquid coolant (DirtyWater) when a recipe pauses");
            Assert(StockRuleEvaluator.ShouldRetainStorageItem(metalRefineryCtx, "SuperCoolant", "SuperCoolant", isGas: false, isLiquid: true, isSolid: false),
                "MetalRefinery: retains arbitrary liquid coolant (SuperCoolant)");
            Assert(!StockRuleEvaluator.ShouldRetainStorageItem(metalRefineryCtx, "CopperOre", "CopperOre", isGas: false, isLiquid: false, isSolid: true),
                "MetalRefinery: still drops unqueued unrelated ore");

            var genericGasPipeCtx = new StockRuleEvaluator.StorageRetentionContext { KeepAllGases = true };
            Assert(StockRuleEvaluator.ShouldRetainStorageItem(genericGasPipeCtx, "Hydrogen", "Hydrogen", isGas: true, isLiquid: false, isSolid: false),
                "Generic Gas ConduitConsumer(Any): retains piped Hydrogen gas");

            var smokerCtx = new StockRuleEvaluator.StorageRetentionContext();
            smokerCtx.AddProtectedTag("BuildingWood"); // ManualDeliveryKG / ElementConverter 通用固体燃料标签
            smokerCtx.AddProtectedTag("Peat");
            Assert(StockRuleEvaluator.ShouldRetainStorageItem(
                smokerCtx,
                "WoodLog",
                "WoodLog",
                isGas: false,
                isLiquid: false,
                isSolid: true,
                itemHasTagPredicate: tag => tag == "BuildingWood"),
                "Smoker: retains WoodLog fuel matched via category tag BuildingWood");

            var solidRailCtx = new StockRuleEvaluator.StorageRetentionContext { KeepAllSolids = true };
            Assert(StockRuleEvaluator.ShouldRetainStorageItem(solidRailCtx, "Sand", "Sand", isGas: false, isLiquid: false, isSolid: true),
                "Generic SolidConduitConsumer(Any): retains rail-delivered solid");

            // 13. 《真·无限气液库》(FullCapacityReservoir) 零依赖反射适配器测试
            Assert(FullReservoirReflectionHelper.IsFullReservoirType(typeof(FullCapacityReservoir.FullReservoir)),
                "FullReservoir type match: FullCapacityReservoir.FullReservoir");
            Assert(!FullReservoirReflectionHelper.IsFullReservoirType(typeof(string)),
                "FullReservoir type reject: non-matching type");

            Assert(Math.Abs(FullReservoirReflectionHelper.ClampReservoirMassKg(25000000.5) - 25000000.5f) < 10f,
                "FullReservoir clamp: 25,000,000.5 kg converts cleanly");
            Assert(FullReservoirReflectionHelper.ClampReservoirMassKg(double.NaN) == 0f,
                "FullReservoir clamp: NaN -> 0");
            Assert(FullReservoirReflectionHelper.ClampReservoirMassKg(-50.0) == 0f,
                "FullReservoir clamp: negative -> 0");
            Assert(FullReservoirReflectionHelper.ClampReservoirMassKg(double.MaxValue) == FullReservoirReflectionHelper.MaxSafeStockKg,
                "FullReservoir clamp: double.MaxValue -> MaxSafeStockKg");

            var mockInfiniteTank = new FullCapacityReservoir.FullReservoir("CrudeOil", 123456.75, 40.0, 25.0);
            Assert(
                FullReservoirReflectionHelper.TryReadState(mockInfiniteTank, out object readTag, out float readMass, out bool includesBuffers)
                && readTag is Tag tTag && tTag.Name == "CrudeOil"
                && Math.Abs(readMass - 123521.75f) < 0.1f
                && includesBuffers == true,
                "FullReservoir reflection (method d): reads Tag + total mass (m_i + mainBuffer + twinBuffer) and flags includesBuffers=true");

            var mockFieldOnlyTank = new MockFieldOnlyFullReservoir("Hydrogen", 98765.0);
            Assert(
                FullReservoirReflectionHelper.TryReadState(mockFieldOnlyTank, out object fTag, out float fMass, out bool fIncludesBuffers)
                && fTag is Tag ft && ft.Name == "Hydrogen"
                && Math.Abs(fMass - 98765f) < 0.1f
                && fIncludesBuffers == false,
                "FullReservoir reflection (field fallback): reads m_i and flags includesBuffers=false");

            Console.WriteLine($"\nSummary: {passed} passed, {failed} failed.");
            return failed == 0 ? 0 : 1;
        }

        private sealed class MockFieldOnlyFullReservoir
        {
            [KSerialization.Serialize]
            private double m_i;

            [KSerialization.Serialize]
            private Tag m_d;

            public MockFieldOnlyFullReservoir(string tagName, double massKg)
            {
                m_d = new Tag(tagName);
                m_i = massKg;
            }
        }
    }
}

namespace FullCapacityReservoir
{
    internal sealed class FullReservoir
    {
        [KSerialization.Serialize]
        private double m_i;

        [KSerialization.Serialize]
        private Tag m_d;

        private readonly double mainBuffer;
        private readonly double twinBuffer;

        public FullReservoir(string tagName, double massKg, double mainBufferKg, double twinBufferKg)
        {
            m_d = new Tag(tagName);
            m_i = massKg;
            mainBuffer = mainBufferKg;
            twinBuffer = twinBufferKg;
        }

        internal double d()
        {
            return mainBuffer + m_i + twinBuffer;
        }
    }
}

public struct Tag
{
    public string Name;
    public Tag(string name) { Name = name; }
}
