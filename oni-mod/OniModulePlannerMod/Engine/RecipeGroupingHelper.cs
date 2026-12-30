using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using OniModulePlannerMod.Models;
using OniModulePlannerMod.Services;

namespace OniModulePlannerMod.Engine
{
    public class InputRouteOption
    {
        public string BuildingId { get; set; }
        public BuildingRecipe Building { get; set; }
        public string InputLabel { get; set; }
        public string DistinguishingInputMatId { get; set; }
        public string IoRateSummary { get; set; }
        public string RatioText { get; set; }
        public bool IsModuleSupplied { get; set; }
        public string PowerTag { get; set; }
        public string SearchText { get; set; }
    }

    public class OutputRecipeCluster
    {
        public string ClusterKey { get; set; }
        public bool IsMerged { get; set; }
        public string OutputLabel { get; set; }
        public string Subtitle { get; set; }
        public List<InputRouteOption> Routes { get; set; } = new List<InputRouteOption>();
        public string DefaultBuildingId { get; set; }
        public bool HasModuleSuppliedRoute { get; set; }
        public string SearchText { get; set; }
    }

    public class ResolvedBuildingSlot
    {
        public int Index { get; set; }
        public string BuildingId { get; set; }
        public double UptimePercent { get; set; }
        public bool? AutoDutyFromFlow { get; set; }
        public string AutoDutyBasis { get; set; }
        public string AutoDutyMaterialId { get; set; }
        public List<string> EnabledStages { get; set; }
        public Dictionary<string, BuildingStageRuntimeConfig> StageConfigs { get; set; }
        public string SelectedFuelId { get; set; }

        public BuildingEntry ToProxyEntry(BuildingEntry parent)
        {
            return new BuildingEntry
            {
                InstanceId = parent.InstanceId,
                BuildingId = BuildingId,
                Count = parent.Count,
                UptimePercent = UptimePercent,
                AutoDutyFromFlow = AutoDutyFromFlow,
                AutoDutyBasis = AutoDutyBasis,
                AutoDutyMaterialId = AutoDutyMaterialId,
                EnabledStages = EnabledStages,
                StageConfigs = StageConfigs,
                SelectedFuelId = SelectedFuelId,
                SupportEnabled = parent.SupportEnabled,
                SupportStacks = parent.SupportStacks
            };
        }
    }

    /// <summary>
    /// Pure C# mirror of src/utils/recipeGrouping.ts:
    /// - Two-tier output cluster grouping + distinguishing-input extraction
    /// - Multi-recipe slot list expansion, patching, removal, and overload count scaling
    /// </summary>
    public static class RecipeGroupingHelper
    {
        private static readonly Regex RedundantIoParenRegex =
            new Regex(@"\s*[（(][^（()）]*(?:→|->)[^（()）]*[)）]\s*$", RegexOptions.Compiled);

        public static string StripRedundantIoSuffix(string label)
        {
            if (string.IsNullOrWhiteSpace(label)) return "";
            string trimmed = label.Trim();
            string stripped = RedundantIoParenRegex.Replace(trimmed, "").Trim();
            return string.IsNullOrEmpty(stripped) ? trimmed : stripped;
        }

        private static string GetOutputSignature(BuildingRecipe b)
        {
            if (b?.Outputs == null || b.Outputs.Count == 0) return "";
            var ids = b.Outputs
                .Where(o => o != null && !string.IsNullOrEmpty(o.MaterialId))
                .Select(o => o.MaterialId)
                .Distinct()
                .OrderBy(id => id, StringComparer.Ordinal)
                .ToList();
            return string.Join("|", ids);
        }

        public static bool ShouldMergeOutputCluster(List<BuildingRecipe> recipes)
        {
            if (recipes == null || recipes.Count < 2) return false;
            var first = recipes[0];
            var outIds = (first.Outputs ?? new List<ResourceFlow>())
                .Where(o => o != null && !string.IsNullOrEmpty(o.MaterialId))
                .Select(o => o.MaterialId)
                .Distinct()
                .ToList();
            if (outIds.Count == 0) return false;

            if (first.Category == "food" &&
                outIds.All(id => id == "food_kcal" || id == "carbon_dioxide"))
            {
                return false;
            }

            if (outIds.All(id => id == "food_kcal" || id == "radbolt"))
            {
                return false;
            }

            return true;
        }

        public static string FormatRateShort(
            CatalogRepository catalog,
            double kgPerCycle,
            string materialId,
            string timeUnit = "kg_per_cycle")
        {
            catalog.AllMaterials.TryGetValue(materialId ?? "", out var mat);
            string unitType = mat?.UnitType ?? "mass";
            double absVal = Math.Abs(kgPerCycle);

            if (unitType == "kcal")
                return $"{absVal:0.#} kcal/c";
            if (unitType == "rad")
                return $"{absVal:0.#} rad/c";
            if (unitType == "units")
                return $"{absVal:0.##} 个/c";

            if (timeUnit == "g_per_sec")
            {
                double gs = (absVal * 1000.0) / 600.0;
                if (gs >= 1000.0) return $"{gs / 1000.0:0.##} kg/s";
                return $"{gs:0.#} g/s";
            }
            if (timeUnit == "kg_per_sec")
            {
                double kgs = absVal / 600.0;
                return $"{kgs:0.###} kg/s";
            }
            return $"{absVal:0.#} kg/c";
        }

        private static string FormatIoSummary(
            CatalogRepository catalog,
            BuildingRecipe b,
            string timeUnit)
        {
            var ins = b.Inputs ?? new List<ResourceFlow>();
            var outs = b.Outputs ?? new List<ResourceFlow>();
            if (b.FoodSpec != null)
            {
                string massStr = FormatRateShort(catalog, b.FoodSpec.MassKgPerCycle, "bristle_berry", timeUnit);
                string kcalStr = $"{Math.Round(b.FoodSpec.KcalPerCycle):N0} kcal/c";
                string outStrFood = outs.Count > 0
                    ? string.Join(" + ", outs.Select(o => $"{catalog.GetMaterialName(o.MaterialId)} {FormatRateShort(catalog, o.AmountPerCycle, o.MaterialId, timeUnit)}"))
                    : "无物质产出";
                return $"{b.FoodSpec.FoodName} {massStr} ({kcalStr}) → {outStrFood}";
            }
            string inStr = ins.Count > 0
                ? string.Join(" + ", ins.Select(i => $"{catalog.GetMaterialName(i.MaterialId)} {FormatRateShort(catalog, i.AmountPerCycle, i.MaterialId, timeUnit)}"))
                : "无原料";
            string outStr = outs.Count > 0
                ? string.Join(" + ", outs.Select(o => $"{catalog.GetMaterialName(o.MaterialId)} {FormatRateShort(catalog, o.AmountPerCycle, o.MaterialId, timeUnit)}"))
                : "无物质产出";
            return $"{inStr} → {outStr}";
        }

        private static string ComputeRatioText(
            CatalogRepository catalog,
            BuildingRecipe b,
            string distinguishingInputMatId)
        {
            var ins = b.Inputs ?? new List<ResourceFlow>();
            var outs = b.Outputs ?? new List<ResourceFlow>();
            if (b.FoodSpec != null)
            {
                double sapAmt = outs.Count > 0 ? outs[0].AmountPerCycle : 0;
                return $"{Math.Round(b.FoodSpec.KcalPerKg):N0} kcal/kg · 产 {sapAmt:0.#} kg";
            }
            if (ins.Count == 0 || outs.Count == 0) return null;

            var primaryIn = !string.IsNullOrEmpty(distinguishingInputMatId)
                ? ins.FirstOrDefault(i => i.MaterialId == distinguishingInputMatId) ?? ins[0]
                : ins[0];
            var primaryOut = outs.FirstOrDefault(o =>
            {
                catalog.AllMaterials.TryGetValue(o.MaterialId, out var m);
                return m == null || string.IsNullOrEmpty(m.UnitType) || m.UnitType == "mass";
            }) ?? outs[0];

            if (primaryIn == null || primaryOut == null || primaryIn.AmountPerCycle <= 1e-6)
                return null;

            catalog.AllMaterials.TryGetValue(primaryIn.MaterialId, out var inMat);
            catalog.AllMaterials.TryGetValue(primaryOut.MaterialId, out var outMat);
            string inUnit = inMat?.UnitType ?? "mass";
            string outUnit = outMat?.UnitType ?? "mass";
            if (inUnit != "mass" || outUnit != "mass")
                return null;

            double ratio = primaryOut.AmountPerCycle / primaryIn.AmountPerCycle;
            string outName = catalog.GetMaterialName(primaryOut.MaterialId);
            if (ratio >= 10.0) return $"{outName} {ratio:0.#}×";
            if (ratio >= 0.05) return $"{outName} {ratio:0.00}×";
            return $"{outName} {ratio * 100.0:0.#}%";
        }

        private static string FormatPowerTag(BuildingRecipe b)
        {
            if (b.PowerW < 0) return $"+{Math.Abs(b.PowerW):0}W";
            if (b.PowerW > 0) return $"{b.PowerW:0}W";
            return "0W";
        }

        private static string BuildInputRouteLabel(
            CatalogRepository catalog,
            BuildingRecipe b,
            string distinguishingMatId)
        {
            if (b.FoodSpec != null)
                return b.FoodSpec.FoodName;
            var ins = b.Inputs ?? new List<ResourceFlow>();
            if (ins.Count == 0)
            {
                string cleaned = StripRedundantIoSuffix(b.RecipeLabel ?? b.Name);
                return string.IsNullOrEmpty(cleaned) ? "无原料" : cleaned;
            }
            if (ins.Count == 1)
                return catalog.GetMaterialName(ins[0].MaterialId);
            if (!string.IsNullOrEmpty(distinguishingMatId))
            {
                var others = ins
                    .Where(i => i.MaterialId != distinguishingMatId)
                    .Select(i => catalog.GetMaterialName(i.MaterialId))
                    .ToList();
                string mainName = catalog.GetMaterialName(distinguishingMatId);
                return others.Count > 0
                    ? $"{mainName}（配{string.Join("+", others)}）"
                    : mainName;
            }
            return string.Join(" + ", ins.Select(i => catalog.GetMaterialName(i.MaterialId)));
        }

        private static string BuildMergedOutputLabel(CatalogRepository catalog, BuildingRecipe sample)
        {
            var outs = sample.Outputs ?? new List<ResourceFlow>();
            if (outs.Count == 0)
                return StripRedundantIoSuffix(sample.RecipeLabel ?? sample.Name);
            return string.Join(" + ", outs.Select(o => catalog.GetMaterialName(o.MaterialId)));
        }

        private static string BuildSingleRecipeLabel(CatalogRepository catalog, BuildingRecipe b)
        {
            string baseLbl = StripRedundantIoSuffix(b.RecipeLabel ?? "");
            if (!string.IsNullOrEmpty(baseLbl)) return baseLbl;
            if (b.Outputs != null && b.Outputs.Count > 0)
                return string.Join(" + ", b.Outputs.Select(o => catalog.GetMaterialName(o.MaterialId)));
            return b.Name ?? b.Id;
        }

        public static List<OutputRecipeCluster> BuildOutputClusters(
            CatalogRepository catalog,
            List<BuildingRecipe> siblings,
            HashSet<string> availableInputIds = null,
            string timeUnit = "kg_per_cycle")
        {
            var result = new List<OutputRecipeCluster>();
            if (siblings == null || siblings.Count == 0) return result;

            var bucketOrder = new List<string>();
            var buckets = new Dictionary<string, List<BuildingRecipe>>();

            for (int i = 0; i < siblings.Count; i++)
            {
                var b = siblings[i];
                string sig = GetOutputSignature(b);
                string key = string.IsNullOrEmpty(sig) ? $"__empty__:{b.Id}" : sig;
                if (!buckets.TryGetValue(key, out var list))
                {
                    list = new List<BuildingRecipe>();
                    buckets[key] = list;
                    bucketOrder.Add(key);
                }
                list.Add(b);
            }

            foreach (var key in bucketOrder)
            {
                var group = buckets[key];
                bool canMerge = ShouldMergeOutputCluster(group);

                if (!canMerge)
                {
                    foreach (var b in group)
                    {
                        var ins = b.Inputs ?? new List<ResourceFlow>();
                        var outs = b.Outputs ?? new List<ResourceFlow>();
                        string primaryInId = ins.Count > 0 ? ins[0].MaterialId : null;
                        bool supplied = availableInputIds != null && availableInputIds.Count > 0 &&
                            ins.Count > 0 &&
                            ins.Any(i => availableInputIds.Contains(i.MaterialId));
                        string ratioText = ComputeRatioText(catalog, b, primaryInId);
                        string ioSummary = FormatIoSummary(catalog, b, timeUnit);
                        string label = BuildSingleRecipeLabel(catalog, b);
                        string searchTxt = string.Join(" ", new[]
                        {
                            b.Id, b.Name, b.EnName, b.RecipeLabel, label,
                            string.Join(" ", ins.Select(i => catalog.GetMaterialName(i.MaterialId))),
                            string.Join(" ", outs.Select(o => catalog.GetMaterialName(o.MaterialId)))
                        }.Where(s => !string.IsNullOrEmpty(s)));

                        var route = new InputRouteOption
                        {
                            BuildingId = b.Id,
                            Building = b,
                            InputLabel = BuildInputRouteLabel(catalog, b, primaryInId),
                            DistinguishingInputMatId = primaryInId,
                            IoRateSummary = ioSummary,
                            RatioText = ratioText,
                            IsModuleSupplied = supplied,
                            PowerTag = FormatPowerTag(b),
                            SearchText = searchTxt
                        };

                        result.Add(new OutputRecipeCluster
                        {
                            ClusterKey = $"single:{b.Id}",
                            IsMerged = false,
                            OutputLabel = label,
                            Subtitle = ioSummary,
                            Routes = new List<InputRouteOption> { route },
                            DefaultBuildingId = b.Id,
                            HasModuleSuppliedRoute = supplied,
                            SearchText = searchTxt
                        });
                    }
                    continue;
                }

                // Merged cluster with >= 2 routes
                var matFreq = new Dictionary<string, int>();
                foreach (var b in group)
                {
                    var seen = new HashSet<string>();
                    foreach (var inp in b.Inputs ?? new List<ResourceFlow>())
                    {
                        if (seen.Add(inp.MaterialId))
                            matFreq[inp.MaterialId] = matFreq.TryGetValue(inp.MaterialId, out var c) ? c + 1 : 1;
                    }
                }

                var rawRoutes = new List<(InputRouteOption Route, int OrigIdx)>();
                for (int idx = 0; idx < group.Count; idx++)
                {
                    var b = group[idx];
                    var ins = b.Inputs ?? new List<ResourceFlow>();
                    var outs = b.Outputs ?? new List<ResourceFlow>();
                    string distId = null;
                    int bestFreq = int.MaxValue;
                    foreach (var inp in ins)
                    {
                        int f = matFreq.TryGetValue(inp.MaterialId, out var fv) ? fv : 1;
                        if (f < bestFreq)
                        {
                            bestFreq = f;
                            distId = inp.MaterialId;
                        }
                    }

                    bool supplied = availableInputIds != null && availableInputIds.Count > 0 &&
                        (!string.IsNullOrEmpty(distId)
                            ? availableInputIds.Contains(distId)
                            : ins.Any(i => availableInputIds.Contains(i.MaterialId)));

                    string inputLabel = BuildInputRouteLabel(catalog, b, distId);
                    string ratioText = ComputeRatioText(catalog, b, distId);
                    string ioSummary = FormatIoSummary(catalog, b, timeUnit);
                    string searchTxt = string.Join(" ", new[]
                    {
                        b.Id, b.Name, b.EnName, b.RecipeLabel, inputLabel,
                        b.FoodSpec?.FoodName, b.FoodSpec?.EnFoodName,
                        b.FoodSpec != null ? $"{Math.Round(b.FoodSpec.KcalPerKg)}kcal" : null,
                        string.Join(" ", ins.Select(i => catalog.GetMaterialName(i.MaterialId))),
                        string.Join(" ", outs.Select(o => catalog.GetMaterialName(o.MaterialId)))
                    }.Where(s => !string.IsNullOrEmpty(s)));

                    rawRoutes.Add((new InputRouteOption
                    {
                        BuildingId = b.Id,
                        Building = b,
                        InputLabel = inputLabel,
                        DistinguishingInputMatId = distId,
                        IoRateSummary = ioSummary,
                        RatioText = ratioText,
                        IsModuleSupplied = supplied,
                        PowerTag = FormatPowerTag(b),
                        SearchText = searchTxt
                    }, idx));
                }

                // Float module-supplied routes to the top while preserving original order
                var sortedRoutes = rawRoutes
                    .OrderByDescending(x => x.Route.IsModuleSupplied)
                    .ThenBy(x => x.OrigIdx)
                    .Select(x => x.Route)
                    .ToList();

                string outLabel = BuildMergedOutputLabel(catalog, group[0]);
                bool isFoodCluster = group.All(b => b.FoodSpec != null);
                var previewNames = sortedRoutes
                    .Take(4)
                    .Select(r => isFoodCluster
                        ? r.InputLabel
                        : (!string.IsNullOrEmpty(r.DistinguishingInputMatId)
                            ? catalog.GetMaterialName(r.DistinguishingInputMatId)
                            : r.InputLabel))
                    .ToList();
                string moreSuffix = sortedRoutes.Count > 4 ? $" 等{sortedRoutes.Count}种{(isFoodCluster ? "食物" : "原料")}" : "";
                string subtitle = $"可选{(isFoodCluster ? "食物" : "原料")}：{string.Join(" / ", previewNames)}{moreSuffix}";
                bool hasSupplied = sortedRoutes.Any(r => r.IsModuleSupplied);

                result.Add(new OutputRecipeCluster
                {
                    ClusterKey = $"out:{key}",
                    IsMerged = true,
                    OutputLabel = outLabel,
                    Subtitle = subtitle,
                    Routes = sortedRoutes,
                    DefaultBuildingId = sortedRoutes[0].BuildingId,
                    HasModuleSuppliedRoute = hasSupplied,
                    SearchText = $"{outLabel} {string.Join(" ", sortedRoutes.Select(r => r.SearchText))}"
                });
            }

            return result;
        }

        public static (OutputRecipeCluster Cluster, InputRouteOption Route) ResolveClusterForBuilding(
            List<OutputRecipeCluster> clusters,
            string buildingId)
        {
            if (clusters == null || clusters.Count == 0)
                return (null, null);

            foreach (var c in clusters)
            {
                var r = c.Routes.FirstOrDefault(x => x.BuildingId == buildingId);
                if (r != null) return (c, r);
            }
            var fallback = clusters[0];
            return (fallback, fallback.Routes.FirstOrDefault());
        }

        public static string PickSmartNextRecipeId(
            List<BuildingRecipe> siblings,
            IEnumerable<string> existingBuildingIds,
            HashSet<string> availableInputIds = null)
        {
            if (siblings == null || siblings.Count == 0) return null;
            var used = new HashSet<string>(existingBuildingIds ?? Enumerable.Empty<string>());
            var unused = siblings.Where(s => !used.Contains(s.Id)).ToList();

            if (availableInputIds != null && availableInputIds.Count > 0)
            {
                var suppliedUnused = unused.FirstOrDefault(s =>
                    s.Inputs != null && s.Inputs.Any(i => availableInputIds.Contains(i.MaterialId)));
                if (suppliedUnused != null) return suppliedUnused.Id;
            }

            if (unused.Count > 0) return unused[0].Id;
            return siblings[0].Id;
        }

        public static List<ResolvedBuildingSlot> GetBuildingSlots(BuildingEntry entry)
        {
            var list = new List<ResolvedBuildingSlot>();
            if (entry == null) return list;

            list.Add(new ResolvedBuildingSlot
            {
                Index = 0,
                BuildingId = entry.BuildingId,
                UptimePercent = entry.UptimePercent,
                AutoDutyFromFlow = entry.AutoDutyFromFlow,
                AutoDutyBasis = entry.AutoDutyBasis,
                AutoDutyMaterialId = entry.AutoDutyMaterialId,
                EnabledStages = entry.EnabledStages,
                StageConfigs = entry.StageConfigs,
                SelectedFuelId = entry.SelectedFuelId
            });

            if (entry.ExtraRecipes != null)
            {
                for (int i = 0; i < entry.ExtraRecipes.Count; i++)
                {
                    var ex = entry.ExtraRecipes[i];
                    if (ex == null) continue;
                    list.Add(new ResolvedBuildingSlot
                    {
                        Index = i + 1,
                        BuildingId = ex.BuildingId,
                        UptimePercent = ex.UptimePercent,
                        AutoDutyFromFlow = ex.AutoDutyFromFlow,
                        AutoDutyBasis = ex.AutoDutyBasis,
                        AutoDutyMaterialId = ex.AutoDutyMaterialId,
                        EnabledStages = ex.EnabledStages,
                        StageConfigs = ex.StageConfigs,
                        SelectedFuelId = ex.SelectedFuelId
                    });
                }
            }
            return list;
        }

        public static bool HasMultipleRecipeSlots(BuildingEntry entry)
        {
            return entry?.ExtraRecipes != null && entry.ExtraRecipes.Count > 0;
        }

        public static void AppendSlot(BuildingEntry entry, BuildingRecipeSlot newSlot)
        {
            if (entry == null || newSlot == null) return;
            if (entry.ExtraRecipes == null)
                entry.ExtraRecipes = new List<BuildingRecipeSlot>();
            entry.ExtraRecipes.Add(newSlot);
        }

        public static void RemoveSlot(BuildingEntry entry, int slotIndex)
        {
            if (entry?.ExtraRecipes == null || entry.ExtraRecipes.Count == 0) return;
            if (slotIndex == 0)
            {
                var promoted = entry.ExtraRecipes[0];
                entry.BuildingId = promoted.BuildingId;
                entry.UptimePercent = promoted.UptimePercent;
                entry.AutoDutyFromFlow = promoted.AutoDutyFromFlow;
                entry.AutoDutyBasis = promoted.AutoDutyBasis;
                entry.AutoDutyMaterialId = promoted.AutoDutyMaterialId;
                entry.EnabledStages = promoted.EnabledStages;
                entry.StageConfigs = promoted.StageConfigs;
                entry.SelectedFuelId = promoted.SelectedFuelId;
                entry.ExtraRecipes.RemoveAt(0);
                if (entry.ExtraRecipes.Count == 0)
                    entry.ExtraRecipes = null;
                return;
            }
            int extraIdx = slotIndex - 1;
            if (extraIdx >= 0 && extraIdx < entry.ExtraRecipes.Count)
            {
                entry.ExtraRecipes.RemoveAt(extraIdx);
                if (entry.ExtraRecipes.Count == 0)
                    entry.ExtraRecipes = null;
            }
        }

        public static void ScaleBuildingCountResolvingOverload(BuildingEntry entry, double nextCount)
        {
            if (entry == null) return;
            double oldCount = Math.Max(1.0, entry.Count);
            double clampedNext = Math.Max(1.0, Math.Round(nextCount));
            entry.Count = clampedNext;
            if (clampedNext <= oldCount) return;

            double scale = oldCount / clampedNext;
            if (!(entry.AutoDutyFromFlow ?? false))
                entry.UptimePercent = Math.Round(Math.Max(0, Math.Min(100, entry.UptimePercent * scale)) * 10.0) / 10.0;

            if (entry.ExtraRecipes != null)
            {
                foreach (var ex in entry.ExtraRecipes)
                {
                    if (ex != null && !(ex.AutoDutyFromFlow ?? false))
                        ex.UptimePercent = Math.Round(Math.Max(0, Math.Min(100, ex.UptimePercent * scale)) * 10.0) / 10.0;
                }
            }
        }
    }
}
