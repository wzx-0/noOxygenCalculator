using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Models;
using OniModulePlannerMod.Services;

namespace OniModulePlannerMod.Engine
{
    public static partial class WorkbenchCalculator
    {
        public static readonly Dictionary<string, string> PlasmaFurnaceOreRecipeMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["copper_ore"] = "ir_plasma_furnace",
            ["iron_ore"] = "ir_plasma_furnace_iron",
            ["gold_amalgam"] = "ir_plasma_furnace_gold",
            ["aluminum_ore"] = "ir_plasma_furnace_aluminum",
            ["wolframite"] = "ir_plasma_furnace_tungsten",
            ["cobalt_ore"] = "ir_plasma_furnace_cobalt",
            ["nickel_ore"] = "ir_plasma_furnace_nickel",
            ["silver_ore"] = "ir_plasma_furnace_silver",
            ["zinc_ore"] = "ir_plasma_furnace_zinc",
            ["pyrite"] = "ir_plasma_furnace_pyrite",
            ["electrum"] = "ir_plasma_furnace_electrum",
            ["cinnabar_ore"] = "ir_plasma_furnace_cinnabar"
        };

        public sealed class PlasmaSmeltOrePlanItem
        {
            public string OreId { get; set; }
            public string RecipeId { get; set; }
            public double OreKgPerCycle { get; set; }
            public double ExactFurnaces { get; set; }
            public double SandKgPerCycle { get; set; }
            public double HydrogenKgPerCycle { get; set; }
            public double HeatKdtu { get; set; }
        }

        public sealed class PlasmaSmeltPlan
        {
            public List<PlasmaSmeltOrePlanItem> Items { get; set; } = new List<PlasmaSmeltOrePlanItem>();
            public double TotalOreKgPerCycle { get; set; }
            public double TotalSandKgPerCycle { get; set; }
            public double TotalHydrogenKgPerCycle { get; set; }
            public double TotalExactFurnaces { get; set; }
            public int RecommendedFurnaces { get; set; }
            public double AvgPowerW { get; set; }
            public double SmeltCoolingHeatKdtu { get; set; }
            public double ReplacedRawOreHeatKdtu { get; set; }
            public double ProjectedTotalHeatKdtu { get; set; }
            public double ProjectedExactTurbines { get; set; }
            public int ProjectedRecommendedTurbines { get; set; }
            public double ProjectedTurbinePowerW { get; set; }
            public double ProjectedExactAquatuners { get; set; }
            public int ProjectedRecommendedAquatuners { get; set; }
        }

        public static PlasmaSmeltPlan ComputePlasmaSmeltPlan(
            CatalogRepository catalog,
            WorkbenchAnalysis analysis,
            IEnumerable<string> enabledDlcs)
        {
            if (catalog == null || analysis == null || analysis.NetOutputs == null) return null;
            bool hasIr = enabledDlcs != null && enabledDlcs.Any(d => string.Equals(d, "industrial_rev", StringComparison.OrdinalIgnoreCase));
            if (!hasIr) return null;

            double targetTempC = analysis.CoolingAnalysis?.TargetTempC ?? DefaultCoolingTargetTempC;
            var items = new List<PlasmaSmeltOrePlanItem>();
            var smeltCoolingItems = new List<CoolingHeatItem>();
            var smeltedOreAmounts = new Dictionary<string, double>(StringComparer.OrdinalIgnoreCase);

            double totalOre = 0, totalSand = 0, totalH2 = 0, totalFurnaces = 0, avgPowerW = 0;

            foreach (var netOut in analysis.NetOutputs)
            {
                if (netOut == null || netOut.Net <= 0.01) continue;
                if (!PlasmaFurnaceOreRecipeMap.TryGetValue(netOut.MaterialId, out var recipeId)) continue;
                if (!catalog.IrMergedBuildings.TryGetValue(recipeId, out var recipe) || recipe == null) continue;

                var oreIn = recipe.Inputs?.FirstOrDefault(i => string.Equals(i.MaterialId, netOut.MaterialId, StringComparison.OrdinalIgnoreCase));
                if (oreIn == null || oreIn.AmountPerCycle <= 0) continue;

                double exactFurnaces = netOut.Net / oreIn.AmountPerCycle;
                double sandIn = recipe.Inputs?.FirstOrDefault(i => i.MaterialId == "sand")?.AmountPerCycle ?? 0;
                double h2In = recipe.Inputs?.FirstOrDefault(i => i.MaterialId == "hydrogen")?.AmountPerCycle ?? 0;
                double sandKg = sandIn * exactFurnaces;
                double h2Kg = h2In * exactFurnaces;

                double itemHeat = 0;
                if (recipe.Outputs != null)
                {
                    foreach (var rOut in recipe.Outputs)
                    {
                        double amt = rOut.AmountPerCycle * exactFurnaces;
                        double outTemp = rOut.OutputTempC ?? recipe.OutputTempC ?? 1526.85;
                        if (outTemp > targetTempC)
                        {
                            var ci = BuildCoolingHeatItem(catalog, "building", $"plasma-preview-{recipeId}", $"{recipe.Name} (预估)", rOut.MaterialId, amt, outTemp, targetTempC);
                            if (ci != null && ci.HeatKdtu > 0.01)
                            {
                                smeltCoolingItems.Add(ci);
                                itemHeat += ci.HeatKdtu;
                            }
                        }
                    }
                }

                items.Add(new PlasmaSmeltOrePlanItem
                {
                    OreId = netOut.MaterialId,
                    RecipeId = recipeId,
                    OreKgPerCycle = netOut.Net,
                    ExactFurnaces = exactFurnaces,
                    SandKgPerCycle = sandKg,
                    HydrogenKgPerCycle = h2Kg,
                    HeatKdtu = itemHeat
                });
                smeltedOreAmounts[netOut.MaterialId] = netOut.Net;
                totalOre += netOut.Net;
                totalSand += sandKg;
                totalH2 += h2Kg;
                totalFurnaces += exactFurnaces;
                avgPowerW += recipe.PowerW * exactFurnaces;
            }

            if (items.Count == 0) return null;
            items = items.OrderByDescending(i => i.HeatKdtu).ToList();

            double smeltHeat = smeltCoolingItems.Sum(i => i.HeatKdtu);
            double replacedRawHeat = 0;
            var remainingExisting = new List<CoolingHeatItem>();
            var budgetMap = new Dictionary<string, double>(smeltedOreAmounts, StringComparer.OrdinalIgnoreCase);

            if (analysis.CoolingAnalysis?.Items != null)
            {
                foreach (var ex in analysis.CoolingAnalysis.Items)
                {
                    if (ex.SourceKind == "building" && budgetMap.TryGetValue(ex.MaterialId, out double budget) && budget > 0.01 && ex.AmountPerCycle > 0)
                    {
                        double consumedFrac = Math.Min(1.0, budget / ex.AmountPerCycle);
                        budgetMap[ex.MaterialId] = Math.Max(0.0, budget - ex.AmountPerCycle * consumedFrac);
                        replacedRawHeat += ex.HeatKdtu * consumedFrac;
                        double keepFrac = 1.0 - consumedFrac;
                        if (keepFrac > 0.005)
                        {
                            remainingExisting.Add(new CoolingHeatItem
                            {
                                SourceKind = ex.SourceKind,
                                SourceId = ex.SourceId,
                                SourceName = ex.SourceName,
                                MaterialId = ex.MaterialId,
                                AmountPerCycle = ex.AmountPerCycle * keepFrac,
                                MassGs = ex.MassGs * keepFrac,
                                Shc = ex.Shc,
                                OutputTempC = ex.OutputTempC,
                                TargetTempC = ex.TargetTempC,
                                HeatKdtu = ex.HeatKdtu * keepFrac,
                                HighTempHeatKdtu = ex.HighTempHeatKdtu * keepFrac,
                                LowTempHeatKdtu = ex.LowTempHeatKdtu * keepFrac
                            });
                        }
                    }
                    else
                    {
                        remainingExisting.Add(ex);
                    }
                }
            }

            remainingExisting.AddRange(smeltCoolingItems);
            var projected = FinalizeCoolingAnalysis(
                remainingExisting,
                targetTempC,
                true,
                analysis.CoolingAnalysis?.ExistingTurbines ?? 0,
                analysis.CoolingAnalysis?.ExistingAquatuners ?? 0);

            return new PlasmaSmeltPlan
            {
                Items = items,
                TotalOreKgPerCycle = totalOre,
                TotalSandKgPerCycle = totalSand,
                TotalHydrogenKgPerCycle = totalH2,
                TotalExactFurnaces = totalFurnaces,
                RecommendedFurnaces = Math.Max(1, (int)Math.Ceiling(totalFurnaces)),
                AvgPowerW = avgPowerW,
                SmeltCoolingHeatKdtu = smeltHeat,
                ReplacedRawOreHeatKdtu = replacedRawHeat,
                ProjectedTotalHeatKdtu = projected.TotalHeatKdtu,
                ProjectedExactTurbines = projected.ExactTurbines,
                ProjectedRecommendedTurbines = projected.RecommendedTurbines,
                ProjectedTurbinePowerW = projected.EstimatedTurbinePowerW,
                ProjectedExactAquatuners = projected.ExactAquatuners,
                ProjectedRecommendedAquatuners = projected.RecommendedAquatuners
            };
        }

        public static int ApplyPlasmaSmeltingToModule(UserCustomModule mod, PlasmaSmeltPlan plan)
        {
            if (mod == null || plan == null || plan.Items == null || plan.Items.Count == 0) return 0;
            if (mod.Buildings == null) mod.Buildings = new List<BuildingEntry>();

            int touched = 0;
            long now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            for (int i = 0; i < plan.Items.Count; i++)
            {
                var item = plan.Items[i];
                int needed = Math.Max(1, (int)Math.Ceiling(item.ExactFurnaces));
                var existing = mod.Buildings.FirstOrDefault(b => string.Equals(b.BuildingId, item.RecipeId, StringComparison.OrdinalIgnoreCase));
                if (existing != null)
                {
                    existing.Count = Math.Max(existing.Count, needed);
                    existing.UptimePercent = 100;
                    existing.AutoDutyFromFlow = true;
                    existing.AutoDutyBasis = "supply";
                    existing.AutoDutyMaterialId = item.OreId;
                }
                else
                {
                    mod.Buildings.Add(new BuildingEntry
                    {
                        InstanceId = $"ub-plasma-{now}-{i}",
                        BuildingId = item.RecipeId,
                        Count = needed,
                        UptimePercent = 100,
                        AutoDutyFromFlow = true,
                        AutoDutyBasis = "supply",
                        AutoDutyMaterialId = item.OreId,
                        SupportEnabled = false,
                        SupportStacks = 1
                    });
                }
                touched++;
            }
            return touched;
        }

        public static readonly Dictionary<string, string> AdvRefineryOreRecipeMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["copper_ore"] = "ir_adv_metal_refinery_copper",
            ["iron_ore"] = "ir_adv_metal_refinery_iron",
            ["gold_amalgam"] = "ir_adv_metal_refinery_gold",
            ["aluminum_ore"] = "ir_adv_metal_refinery_aluminum",
            ["wolframite"] = "ir_adv_metal_refinery_tungsten",
            ["cobalt_ore"] = "ir_adv_metal_refinery_cobalt",
            ["nickel_ore"] = "ir_adv_metal_refinery_nickel",
            ["silver_ore"] = "ir_adv_metal_refinery_silver",
            ["zinc_ore"] = "ir_adv_metal_refinery_zinc",
            ["pyrite"] = "ir_adv_metal_refinery_pyrite",
            ["electrum"] = "ir_adv_metal_refinery_electrum",
            ["cinnabar_ore"] = "ir_adv_metal_refinery_cinnabar"
        };

        public static readonly Dictionary<string, string> ArcFurnaceMaterialRecipeMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["high_grade_metallic_sand"] = "ir_arc_furnace_rare",
            ["low_grade_metallic_sand"] = "ir_arc_furnace_silver_zinc",
            ["iron"] = "ir_arc_furnace_steel",
            ["zinc"] = "ir_arc_furnace_brass",
            ["silver"] = "ir_arc_furnace_electrum",
            ["thermium"] = "ir_arc_furnace_niobium"
        };

        public static string GetMineProcessorKindForBuilding(string buildingId)
        {
            if (string.IsNullOrEmpty(buildingId)) return null;
            if (buildingId.StartsWith("ir_plasma_furnace", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(buildingId, "ir_plasma_mercury_extractor", StringComparison.OrdinalIgnoreCase))
                return "plasma_furnace";
            if (buildingId.StartsWith("ir_adv_metal_refinery", StringComparison.OrdinalIgnoreCase))
                return "adv_metal_refinery";
            if (buildingId.StartsWith("ir_arc_furnace", StringComparison.OrdinalIgnoreCase))
                return "arc_furnace";
            return null;
        }

        public static bool HasMineInModule(UserCustomModule mod)
        {
            if (mod?.Buildings == null) return false;
            return mod.Buildings.Any(b => b != null && b.Count > 0 && !string.IsNullOrEmpty(b.BuildingId) &&
                (b.BuildingId.StartsWith("ir_auger_drill", StringComparison.OrdinalIgnoreCase) ||
                 b.BuildingId.StartsWith("ir_laser_drill", StringComparison.OrdinalIgnoreCase)));
        }

        public sealed class MineProcessorPlanItem
        {
            public string InputMaterialId { get; set; }
            public string RecipeId { get; set; }
            public double InputKgPerCycle { get; set; }
            public double ExactCount { get; set; }
            public int RecommendedCount { get; set; }
            public double DutyPct { get; set; }
            public double HeatKdtu { get; set; }
        }

        public sealed class MineProcessorPlan
        {
            public string Kind { get; set; }
            public string Label { get; set; }
            public int Priority { get; set; }
            public bool BlockedByHigherPriority { get; set; }
            public List<MineProcessorPlanItem> Items { get; set; } = new List<MineProcessorPlanItem>();
            public double TotalExactCount { get; set; }
            public int RecommendedTotalCount { get; set; }
            public double TotalDutyPct { get; set; }
            public double AvgPowerW { get; set; }
            public double TotalHeatKdtu { get; set; }
        }

        public static MineProcessorPlan ComputeMineProcessorPlan(
            CatalogRepository catalog,
            UserCustomModule mod,
            WorkbenchAnalysis analysis,
            IEnumerable<string> enabledDlcs,
            string kind)
        {
            if (catalog == null || mod == null || analysis == null || !HasMineInModule(mod)) return null;
            bool hasIr = enabledDlcs != null && enabledDlcs.Any(d => string.Equals(d, "industrial_rev", StringComparison.OrdinalIgnoreCase));
            if (!hasIr) return null;

            string label = kind == "plasma_furnace" ? "等离子熔炉" : (kind == "adv_metal_refinery" ? "先进金属精炼器" : "选择性电弧炉");
            int priority = kind == "plasma_furnace" ? 1 : (kind == "adv_metal_refinery" ? 2 : 3);

            var mineOutputs = new Dictionary<string, double>(StringComparer.OrdinalIgnoreCase);
            var plasmaConsumed = new Dictionary<string, double>(StringComparer.OrdinalIgnoreCase);
            foreach (var entry in mod.Buildings)
            {
                if (entry == null || entry.Count <= 0 || string.IsNullOrEmpty(entry.BuildingId)) continue;
                if (!catalog.IrMergedBuildings.TryGetValue(entry.BuildingId, out var rawR) || rawR == null) continue;
                double dutyPct = entry.UptimePercent;
                if (analysis.BuildingDetails != null && !string.IsNullOrEmpty(entry.InstanceId) &&
                    analysis.BuildingDetails.TryGetValue(entry.InstanceId, out var det) && det != null)
                {
                    dutyPct = det.EffectiveDutyPct;
                }
                double scale = entry.Count * Math.Max(0, Math.Min(100, dutyPct)) / 100.0;
                if (scale <= 0) continue;

                if (entry.BuildingId.StartsWith("ir_auger_drill", StringComparison.OrdinalIgnoreCase) ||
                    entry.BuildingId.StartsWith("ir_laser_drill", StringComparison.OrdinalIgnoreCase))
                {
                    if (rawR.Outputs != null)
                    {
                        foreach (var o in rawR.Outputs)
                        {
                            if (o.AmountPerCycle > 0)
                                mineOutputs[o.MaterialId] = (mineOutputs.TryGetValue(o.MaterialId, out var cur) ? cur : 0) + o.AmountPerCycle * scale;
                        }
                    }
                }
                else if (GetMineProcessorKindForBuilding(entry.BuildingId) == "plasma_furnace")
                {
                    if (rawR.Inputs != null)
                    {
                        foreach (var inp in rawR.Inputs)
                        {
                            if (inp.AmountPerCycle > 0)
                                plasmaConsumed[inp.MaterialId] = (plasmaConsumed.TryGetValue(inp.MaterialId, out var cur) ? cur : 0) + inp.AmountPerCycle * scale;
                        }
                    }
                }
            }

            var netOutMap = new Dictionary<string, double>(StringComparer.OrdinalIgnoreCase);
            if (analysis.NetOutputs != null)
            {
                foreach (var row in analysis.NetOutputs)
                    if (row != null && row.Net > 0.01) netOutMap[row.MaterialId] = row.Net;
            }

            var recipeMap = kind == "plasma_furnace"
                ? PlasmaFurnaceOreRecipeMap
                : (kind == "adv_metal_refinery" ? AdvRefineryOreRecipeMap : ArcFurnaceMaterialRecipeMap);

            double targetTempC = analysis.CoolingAnalysis?.TargetTempC ?? DefaultCoolingTargetTempC;
            var items = new List<MineProcessorPlanItem>();
            double totalExact = 0, avgPowerW = 0, totalHeat = 0;
            bool blockedByPlasma = false;

            foreach (var kv in recipeMap)
            {
                string matId = kv.Key;
                string recipeId = kv.Value;
                double mineAmt = mineOutputs.TryGetValue(matId, out var ma) ? ma : 0;
                double netAmt = netOutMap.TryGetValue(matId, out var na) ? na : 0;
                double plasmaAmt = plasmaConsumed.TryGetValue(matId, out var pa) ? pa : 0;
                double avail = 0;

                if (kind == "plasma_furnace")
                {
                    avail = Math.Max(Math.Max(0, mineAmt - plasmaAmt), netAmt);
                }
                else if (kind == "adv_metal_refinery")
                {
                    if (mineAmt > 0.01 && netAmt <= 0.01 && plasmaAmt > 0.01) blockedByPlasma = true;
                    avail = Math.Min(mineAmt, netAmt);
                }
                else
                {
                    bool isSand = matId == "low_grade_metallic_sand" || matId == "high_grade_metallic_sand";
                    avail = isSand ? netAmt : Math.Min(mineAmt > 0.01 ? mineAmt : netAmt, netAmt);
                    if (!isSand && mineAmt <= 0.01 && netAmt <= 0.01) avail = 0;
                }

                if (avail <= 0.01) continue;
                if (!catalog.IrMergedBuildings.TryGetValue(recipeId, out var recipe) || recipe == null) continue;
                var primaryIn = recipe.Inputs?.FirstOrDefault(i => string.Equals(i.MaterialId, matId, StringComparison.OrdinalIgnoreCase));
                if (primaryIn == null || primaryIn.AmountPerCycle <= 0) continue;

                double exact = avail / primaryIn.AmountPerCycle;
                int rec = Math.Max(1, (int)Math.Ceiling(exact));
                double duty = Math.Min(100.0, (exact / rec) * 100.0);

                double itemHeat = (recipe.CoolantHeatKdtu ?? 0) * exact;
                if (recipe.Outputs != null)
                {
                    foreach (var rOut in recipe.Outputs)
                    {
                        double? ot = rOut.OutputTempC ?? recipe.OutputTempC;
                        if (ot.HasValue && ot.Value > targetTempC)
                        {
                            var ci = BuildCoolingHeatItem(catalog, "building", $"mp-{recipeId}", recipe.Name, rOut.MaterialId, rOut.AmountPerCycle * exact, ot.Value, targetTempC);
                            if (ci != null && ci.HeatKdtu > 0.01) itemHeat += ci.HeatKdtu;
                        }
                    }
                }

                items.Add(new MineProcessorPlanItem
                {
                    InputMaterialId = matId,
                    RecipeId = recipeId,
                    InputKgPerCycle = avail,
                    ExactCount = exact,
                    RecommendedCount = rec,
                    DutyPct = duty,
                    HeatKdtu = itemHeat
                });
                totalExact += exact;
                avgPowerW += recipe.PowerW * exact;
                totalHeat += itemHeat;
            }

            items = items.OrderByDescending(i => i.InputKgPerCycle).ToList();
            return new MineProcessorPlan
            {
                Kind = kind,
                Label = label,
                Priority = priority,
                BlockedByHigherPriority = items.Count == 0 && blockedByPlasma,
                Items = items,
                TotalExactCount = totalExact,
                RecommendedTotalCount = items.Count > 0 ? Math.Max(1, (int)Math.Ceiling(totalExact)) : 0,
                TotalDutyPct = totalExact * 100.0,
                AvgPowerW = avgPowerW,
                TotalHeatKdtu = totalHeat
            };
        }

        public static int ApplyMineProcessorPlanToModule(CatalogRepository catalog, UserCustomModule mod, MineProcessorPlan plan)
        {
            if (mod == null || plan == null || plan.Items == null || plan.Items.Count == 0) return 0;
            if (mod.Buildings == null) mod.Buildings = new List<BuildingEntry>();

            if (plan.Kind == "plasma_furnace")
            {
                var claimed = new HashSet<string>(plan.Items.Select(i => i.InputMaterialId), StringComparer.OrdinalIgnoreCase);
                mod.Buildings.RemoveAll(b =>
                {
                    if (GetMineProcessorKindForBuilding(b.BuildingId) != "adv_metal_refinery") return false;
                    if (catalog != null && catalog.IrMergedBuildings.TryGetValue(b.BuildingId, out var r) && r.Inputs != null && r.Inputs.Count > 0)
                        return claimed.Contains(r.Inputs[0].MaterialId);
                    return false;
                });
            }

            int touched = 0;
            long now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            for (int i = 0; i < plan.Items.Count; i++)
            {
                var item = plan.Items[i];
                double safeDuty = Math.Max(1.0, Math.Min(100.0, Math.Round(item.DutyPct, 1)));
                var existing = mod.Buildings.FirstOrDefault(b => string.Equals(b.BuildingId, item.RecipeId, StringComparison.OrdinalIgnoreCase));
                if (existing != null)
                {
                    existing.Count = Math.Max(existing.Count, item.RecommendedCount);
                    existing.UptimePercent = safeDuty;
                    existing.AutoDutyFromFlow = true;
                    existing.AutoDutyBasis = "supply";
                    existing.AutoDutyMaterialId = item.InputMaterialId;
                }
                else
                {
                    mod.Buildings.Add(new BuildingEntry
                    {
                        InstanceId = $"ub-mineproc-{plan.Kind}-{now}-{i}",
                        BuildingId = item.RecipeId,
                        Count = item.RecommendedCount,
                        UptimePercent = safeDuty,
                        AutoDutyFromFlow = true,
                        AutoDutyBasis = "supply",
                        AutoDutyMaterialId = item.InputMaterialId,
                        SupportEnabled = false,
                        SupportStacks = 1
                    });
                }
                touched++;
            }
            return touched;
        }

        public static List<PresetUnitCandidate> FindPresetFlowCandidates(
            CatalogRepository catalog,
            string direction,
            string materialId,
            double targetPerCycle,
            IEnumerable<string> enabledDlcs = null)
        {
            var results = new List<PresetUnitCandidate>();
            if (catalog == null || string.IsNullOrEmpty(materialId)) return results;

            bool isInput = string.Equals(direction, "input", StringComparison.OrdinalIgnoreCase);
            double target = Math.Max(0, targetPerCycle);
            int CalcCount(double rate) => target > 0 && rate > 1e-6 ? Math.Max(1, (int)Math.Ceiling(target / rate - 1e-6)) : 1;

            var blds = new List<PresetUnitCandidate>();
            var activeBuildings = enabledDlcs != null ? catalog.GetActiveBuildings(enabledDlcs) : catalog.IrMergedBuildings.Values.ToList();
            foreach (var b in activeBuildings)
            {
                if (b.LogisticsSpec != null) continue;
                var ios = isInput ? b.Inputs : b.Outputs;
                if (ios == null || ios.Count == 0) continue;
                double rate = 0;
                foreach (var io in ios)
                {
                    if (io.MaterialId == materialId && io.AmountPerCycle > 0)
                        rate += io.AmountPerCycle;
                }
                if (rate <= 1e-6) continue;
                string powerTag = b.PowerW < 0 ? $"发电 {Math.Abs(b.PowerW):0.#}W" : b.PowerW > 0 ? $"耗电 {b.PowerW:0.#}W" : "零耗电";
                blds.Add(new PresetUnitCandidate
                {
                    Key = $"bld:{b.Id}",
                    Kind = "building",
                    Id = b.Id,
                    Name = b.Name,
                    Subtitle = !string.IsNullOrEmpty(b.RecipeLabel) ? $"{b.RecipeLabel} · {powerTag}" : powerTag,
                    Dlc = b.Dlc ?? "base",
                    RatePerUnitPerCycle = rate,
                    SuggestedCount = CalcCount(rate),
                    PowerW = b.PowerW,
                    IsMultiIoForDirection = ios.Count > 1
                });
            }
            blds.Sort((a, b) => b.RatePerUnitPerCycle.CompareTo(a.RatePerUnitPerCycle));

            var crts = new List<PresetUnitCandidate>();
            var activeCritters = enabledDlcs != null ? catalog.GetActiveCritters(enabledDlcs) : catalog.Critters.Values.ToList();
            foreach (var c in activeCritters)
            {
                if (c.Diets == null || c.Diets.Count == 0) continue;
                if (isInput)
                {
                    foreach (var diet in c.Diets)
                    {
                        if (diet.Input != null && diet.Input.MaterialId == materialId && diet.Input.AmountPerCycle > 0)
                        {
                            double rate = diet.Input.AmountPerCycle;
                            crts.Add(new PresetUnitCandidate
                            {
                                Key = $"crt:{c.Id}:{diet.Id}",
                                Kind = "critter",
                                Id = c.Id,
                                Name = c.Name,
                                Subtitle = $"食谱：{diet.Label}",
                                Dlc = c.Dlc ?? "base",
                                RatePerUnitPerCycle = rate,
                                SuggestedCount = CalcCount(rate),
                                DietId = diet.Id,
                                DietLabel = diet.Label
                            });
                        }
                    }
                }
                else
                {
                    var lifecycle = GetCritterLifecycle(catalog, c.Id);
                    bool canLayEggs = c.EggsPerCycleHappy > 0;
                    double adultLifespan = Math.Max(1, lifecycle.LifespanCycles - lifecycle.BabyCycles);
                    double adultFraction = lifecycle.LifespanCycles > 0 && lifecycle.LifespanCycles < 999
                        ? adultLifespan / lifecycle.LifespanCycles
                        : 1.0;
                    double slotEggs = ComputeEggsPerCycle(c, true, c.IsAquatic, 0) * adultFraction;
                    double reqRep = canLayEggs && lifecycle.LifespanCycles > 0 && lifecycle.LifespanCycles < 999
                        ? 1.0 / lifecycle.LifespanCycles
                        : 0.0;
                    double seaquineOvolene = 0;
                    double eggsForHatch = slotEggs;
                    if (c.Id == "seaquine")
                    {
                        double reserved = Math.Min(slotEggs, reqRep);
                        double milkable = Math.Max(0, slotEggs - reserved);
                        eggsForHatch = reserved;
                        seaquineOvolene = milkable * 200.0;
                    }

                    double passiveRate = 0;
                    if (c.ShearingOutputs != null)
                    {
                        foreach (var sh in c.ShearingOutputs)
                        {
                            if (sh.MaterialId != materialId) continue;
                            if (c.Id == "seaquine" && sh.MaterialId == "ovolene") passiveRate += seaquineOvolene;
                            else if (sh.AmountPerCycle > 0) passiveRate += sh.AmountPerCycle;
                        }
                    }
                    string meatMatId = c.MeatType == "pacu_fillet" ? "pacu_fillet" : c.MeatType == "tough_meat" ? "tough_meat" : c.MeatType == "squid_meat" ? "squid_meat" : "meat";
                    if (materialId == meatMatId && eggsForHatch > 0 && c.MeatKgPerDeath > 0)
                        passiveRate += eggsForHatch * c.MeatKgPerDeath;
                    if (materialId == "egg_shell" && eggsForHatch > 0 && c.EggShellKgPerEgg > 0)
                        passiveRate += eggsForHatch * c.EggShellKgPerEgg;

                    bool matchedDietSpecific = false;
                    foreach (var diet in c.Diets)
                    {
                        double dietOut = 0;
                        if (diet.Outputs != null)
                        {
                            foreach (var o in diet.Outputs)
                                if (o.MaterialId == materialId && o.AmountPerCycle > 0) dietOut += o.AmountPerCycle;
                        }
                        if (dietOut > 1e-6)
                        {
                            matchedDietSpecific = true;
                            double totalRate = dietOut + passiveRate;
                            crts.Add(new PresetUnitCandidate
                            {
                                Key = $"crt:{c.Id}:{diet.Id}",
                                Kind = "critter",
                                Id = c.Id,
                                Name = c.Name,
                                Subtitle = $"食谱：{diet.Label}",
                                Dlc = c.Dlc ?? "base",
                                RatePerUnitPerCycle = totalRate,
                                SuggestedCount = CalcCount(totalRate),
                                DietId = diet.Id,
                                DietLabel = diet.Label
                            });
                        }
                    }
                    if (!matchedDietSpecific && passiveRate > 1e-6)
                    {
                        var d0 = c.Diets[0];
                        crts.Add(new PresetUnitCandidate
                        {
                            Key = $"crt:{c.Id}:{d0.Id}",
                            Kind = "critter",
                            Id = c.Id,
                            Name = c.Name,
                            Subtitle = $"养殖副产/修剪 · 默认食谱：{d0.Label}",
                            Dlc = c.Dlc ?? "base",
                            RatePerUnitPerCycle = passiveRate,
                            SuggestedCount = CalcCount(passiveRate),
                            DietId = d0.Id,
                            DietLabel = d0.Label
                        });
                    }
                }
            }
            crts.Sort((a, b) => b.RatePerUnitPerCycle.CompareTo(a.RatePerUnitPerCycle));

            var plts = new List<PresetUnitCandidate>();
            var activePlants = enabledDlcs != null ? catalog.GetActivePlants(enabledDlcs) : catalog.Plants.Values.ToList();
            foreach (var p in activePlants)
            {
                double rate = 0;
                if (isInput)
                {
                    if (!p.WildOnly && p.Inputs != null)
                    {
                        foreach (var inp in p.Inputs)
                            if (inp.MaterialId == materialId && inp.AmountPerCycle > 0) rate += inp.AmountPerCycle;
                    }
                }
                else
                {
                    if (p.Outputs != null)
                    {
                        foreach (var o in p.Outputs)
                            if (o.MaterialId == materialId && o.AmountPerCycle > 0) rate += o.AmountPerCycle;
                    }
                }
                if (rate <= 1e-6) continue;
                plts.Add(new PresetUnitCandidate
                {
                    Key = $"plt:{p.Id}",
                    Kind = "plant",
                    Id = p.Id,
                    Name = p.Name,
                    Subtitle = $"{(p.WildOnly ? "仅野生" : "人工培育")} · {p.EnName}",
                    Dlc = p.Dlc ?? "base",
                    RatePerUnitPerCycle = rate,
                    SuggestedCount = CalcCount(rate),
                    WildOnly = p.WildOnly
                });
            }
            plts.Sort((a, b) => b.RatePerUnitPerCycle.CompareTo(a.RatePerUnitPerCycle));

            results.AddRange(blds);
            results.AddRange(crts);
            results.AddRange(plts);
            return results;
        }
    }
}
