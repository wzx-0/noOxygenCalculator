using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Models;
using OniModulePlannerMod.Services;

namespace OniModulePlannerMod.Engine
{
    public static partial class WorkbenchCalculator
    {
        public const double MaxUnlimitedPhaseDutyPct = 10000.0;

        public static bool IsUnlimitedPhaseChange(BuildingRecipe r)
        {
            return r != null
                && r.Category == "thermal_phase"
                && Math.Abs(r.PowerW) < 1e-6
                && Math.Abs(r.HeatKdtu) < 1e-6
                && r.LogisticsSpec == null
                && r.Inputs != null && r.Inputs.Count > 0
                && r.Outputs != null && r.Outputs.Count > 0;
        }

        public static double ClampBuildingDutyPct(double pct, BuildingRecipe r)
        {
            if (double.IsNaN(pct) || double.IsInfinity(pct)) return 0.0;
            double maxPct = IsUnlimitedPhaseChange(r) ? MaxUnlimitedPhaseDutyPct : 100.0;
            return Math.Max(0.0, Math.Min(maxPct, pct));
        }

        public static bool HasParallelStages(BuildingRecipe recipe)
        {
            return recipe?.Stages != null && recipe.Stages.Count > 0;
        }

        public static List<string> ResolveEnabledStageIds(BuildingRecipe recipe, BuildingEntry entry = null)
        {
            var result = new List<string>();
            if (recipe == null || recipe.Stages == null || recipe.Stages.Count == 0)
                return result;

            if (entry?.StageConfigs != null)
            {
                foreach (var st in recipe.Stages)
                {
                    if (st == null || string.IsNullOrEmpty(st.Id)) continue;
                    bool enabled;
                    if (entry.StageConfigs.TryGetValue(st.Id, out var cfg) && cfg != null)
                        enabled = cfg.Enabled;
                    else if (entry.EnabledStages != null)
                        enabled = entry.EnabledStages.Contains(st.Id);
                    else
                        enabled = st.DefaultEnabled;
                    if (enabled) result.Add(st.Id);
                }
                return result;
            }

            if (entry?.EnabledStages != null && entry.EnabledStages.Count > 0)
            {
                var set = new HashSet<string>(entry.EnabledStages);
                foreach (var st in recipe.Stages)
                {
                    if (st != null && !string.IsNullOrEmpty(st.Id) && set.Contains(st.Id))
                        result.Add(st.Id);
                }
                if (result.Count > 0)
                    return result;
            }

            foreach (var st in recipe.Stages)
            {
                if (st != null && !string.IsNullOrEmpty(st.Id) && st.DefaultEnabled)
                    result.Add(st.Id);
            }
            if (result.Count == 0)
            {
                foreach (var st in recipe.Stages)
                {
                    if (st != null && !string.IsNullOrEmpty(st.Id))
                        result.Add(st.Id);
                }
            }
            return result;
        }

        public static Dictionary<string, BuildingStageRuntimeConfig> ResolveBuildingStageConfigs(
            BuildingRecipe recipe,
            BuildingEntry entry = null)
        {
            var result = new Dictionary<string, BuildingStageRuntimeConfig>(StringComparer.Ordinal);
            if (!HasParallelStages(recipe)) return result;

            var legacyEnabled = new HashSet<string>(
                ResolveEnabledStageIds(recipe, entry != null ? new BuildingEntry { EnabledStages = entry.EnabledStages } : null));
            double fallbackUptime = Math.Max(0.0, Math.Min(100.0, entry?.UptimePercent ?? 100.0));
            bool fallbackAuto = entry?.AutoDutyFromFlow ?? false;

            foreach (var st in recipe.Stages)
            {
                if (st == null || string.IsNullOrEmpty(st.Id)) continue;
                if (entry?.StageConfigs != null && entry.StageConfigs.TryGetValue(st.Id, out var existing) && existing != null)
                {
                    double up = (double.IsNaN(existing.UptimePercent) || double.IsInfinity(existing.UptimePercent))
                        ? fallbackUptime
                        : existing.UptimePercent;
                    result[st.Id] = new BuildingStageRuntimeConfig
                    {
                        Enabled = existing.Enabled,
                        UptimePercent = Math.Max(0.0, Math.Min(100.0, up)),
                        AutoDutyFromFlow = existing.AutoDutyFromFlow ?? false,
                        AutoDutyBasis = existing.AutoDutyBasis,
                        AutoDutyMaterialId = existing.AutoDutyMaterialId
                    };
                }
                else
                {
                    result[st.Id] = new BuildingStageRuntimeConfig
                    {
                        Enabled = legacyEnabled.Contains(st.Id),
                        UptimePercent = fallbackUptime,
                        AutoDutyFromFlow = fallbackAuto,
                        AutoDutyBasis = fallbackAuto ? entry?.AutoDutyBasis : null,
                        AutoDutyMaterialId = fallbackAuto ? entry?.AutoDutyMaterialId : null
                    };
                }
            }
            return result;
        }

        public static BuildingRecipe BuildStageVirtualRecipe(
            BuildingRecipe baseRecipe,
            BuildingStageSpec stage,
            string yieldMode = "expected")
        {
            if (baseRecipe == null || stage == null) return baseRecipe;
            string mode = NormalizeStochasticYieldMode(yieldMode);
            var outputs = (stage.Outputs ?? new List<ResourceFlow>())
                .Select(o => new ResourceFlow
                {
                    MaterialId = o.MaterialId,
                    AmountPerCycle = mode == "expected" ? o.AmountPerCycle : ResolveStochasticFlowAmount(o, mode),
                    StochasticKind = o.StochasticKind,
                    Chance = o.Chance,
                    BatchMinKg = o.BatchMinKg,
                    BatchMaxKg = o.BatchMaxKg,
                    MinPerCycle = o.MinPerCycle,
                    MaxPerCycle = o.MaxPerCycle,
                    PoolNote = o.PoolNote,
                    OutputTempC = o.OutputTempC
                })
                .ToList();
            return new BuildingRecipe
            {
                Id = baseRecipe.Id,
                Name = baseRecipe.Name,
                EnName = baseRecipe.EnName,
                Category = baseRecipe.Category,
                Dlc = baseRecipe.Dlc,
                PowerW = stage.PowerW,
                HeatKdtu = stage.HeatKdtu,
                CoolantHeatKdtu = baseRecipe.CoolantHeatKdtu,
                OutputTempC = baseRecipe.OutputTempC,
                DefaultUptime = baseRecipe.DefaultUptime,
                SupportCategory = baseRecipe.SupportCategory,
                LogisticsSpec = baseRecipe.LogisticsSpec,
                Inputs = stage.Inputs ?? new List<ResourceFlow>(),
                Outputs = outputs,
                Stages = null,
                FuelOptions = baseRecipe.FuelOptions,
                StochasticMeta = baseRecipe.StochasticMeta,
                Construction = baseRecipe.Construction,
                Note = baseRecipe.Note,
                U60Highlight = baseRecipe.U60Highlight,
                ModSubmodule = baseRecipe.ModSubmodule,
                VanillaOverrideSummary = baseRecipe.VanillaOverrideSummary,
                RequiresAllPipes = baseRecipe.RequiresAllPipes,
                MachineGroup = baseRecipe.MachineGroup,
                MachineName = baseRecipe.MachineName,
                RecipeLabel = baseRecipe.RecipeLabel,
                IconKey = baseRecipe.IconKey,
                GamePrefabId = baseRecipe.GamePrefabId
            };
        }

        public static (double RatedPowerW, double RatedHeatKdtu) ResolveParallelMachineRatedPowerAndHeat(
            BuildingRecipe baseRecipe,
            List<BuildingStageSpec> activeStages)
        {
            if (baseRecipe == null || activeStages == null || activeStages.Count == 0)
                return (0.0, 0.0);
            var allStages = baseRecipe.Stages ?? activeStages;
            double sumAbsPower = allStages.Sum(st => Math.Abs(st?.PowerW ?? 0.0));
            double sumHeat = allStages.Sum(st => st?.HeatKdtu ?? 0.0);
            double sign = baseRecipe.PowerW < 0 ? -1.0 : 1.0;
            double ratedPowerAbs = Math.Max(Math.Abs(baseRecipe.PowerW), sumAbsPower);
            double ratedHeatKdtu = Math.Max(baseRecipe.HeatKdtu, sumHeat);
            return (sign * ratedPowerAbs, ratedHeatKdtu);
        }

        public static List<string> ToggleBuildingStageId(BuildingRecipe recipe, BuildingEntry entry, string stageId)
        {
            var current = ResolveEnabledStageIds(recipe, entry);
            if (recipe == null || recipe.Stages == null || recipe.Stages.Count == 0 || string.IsNullOrEmpty(stageId))
                return current;

            var nextSet = new HashSet<string>(current);
            if (nextSet.Contains(stageId))
            {
                if (nextSet.Count <= 1)
                    return current; // Keep at least one active stage
                nextSet.Remove(stageId);
            }
            else
            {
                nextSet.Add(stageId);
            }

            var ordered = new List<string>();
            foreach (var st in recipe.Stages)
            {
                if (st != null && !string.IsNullOrEmpty(st.Id) && nextSet.Contains(st.Id))
                    ordered.Add(st.Id);
            }
            return ordered.Count > 0 ? ordered : current;
        }

        public static string NormalizeStochasticYieldMode(string mode)
        {
            if (string.Equals(mode, "conservative", StringComparison.OrdinalIgnoreCase))
                return "conservative";
            if (string.Equals(mode, "optimistic", StringComparison.OrdinalIgnoreCase))
                return "optimistic";
            return "expected";
        }

        public static string GetStochasticYieldModeLabel(string mode)
        {
            switch (NormalizeStochasticYieldMode(mode))
            {
                case "conservative": return "保守";
                case "optimistic": return "乐观";
                default: return "期望";
            }
        }

        public static bool IsStochasticFlow(ResourceFlow flow)
        {
            return flow != null
                && (!string.IsNullOrEmpty(flow.StochasticKind)
                    || flow.MinPerCycle.HasValue
                    || flow.MaxPerCycle.HasValue);
        }

        public static bool IsStochasticBuilding(BuildingRecipe recipe)
        {
            if (recipe == null) return false;
            if (recipe.StochasticMeta != null) return true;
            return recipe.Outputs != null && recipe.Outputs.Any(IsStochasticFlow);
        }

        public static double ResolveStochasticFlowAmount(ResourceFlow flow, string yieldMode = "expected")
        {
            if (flow == null) return 0;
            string mode = NormalizeStochasticYieldMode(yieldMode);
            if (mode == "conservative" && flow.MinPerCycle.HasValue)
                return flow.MinPerCycle.Value;
            if (mode == "optimistic" && flow.MaxPerCycle.HasValue)
                return flow.MaxPerCycle.Value;
            return flow.AmountPerCycle;
        }

        private static BuildingRecipe ApplyStochasticModeToRecipe(BuildingRecipe recipe, string yieldMode)
        {
            string mode = NormalizeStochasticYieldMode(yieldMode);
            if (recipe == null || mode == "expected" || !IsStochasticBuilding(recipe))
                return recipe;

            var scaledOutputs = (recipe.Outputs ?? new List<ResourceFlow>())
                .Select(o => new ResourceFlow
                {
                    MaterialId = o.MaterialId,
                    AmountPerCycle = ResolveStochasticFlowAmount(o, mode),
                    StochasticKind = o.StochasticKind,
                    Chance = o.Chance,
                    BatchMinKg = o.BatchMinKg,
                    BatchMaxKg = o.BatchMaxKg,
                    MinPerCycle = o.MinPerCycle,
                    MaxPerCycle = o.MaxPerCycle,
                    PoolNote = o.PoolNote,
                    OutputTempC = o.OutputTempC
                })
                .ToList();

            return new BuildingRecipe
            {
                Id = recipe.Id,
                Name = recipe.Name,
                EnName = recipe.EnName,
                Category = recipe.Category,
                Dlc = recipe.Dlc,
                PowerW = recipe.PowerW,
                HeatKdtu = recipe.HeatKdtu,
                CoolantHeatKdtu = recipe.CoolantHeatKdtu,
                OutputTempC = recipe.OutputTempC,
                DefaultUptime = recipe.DefaultUptime,
                SupportCategory = recipe.SupportCategory,
                LogisticsSpec = recipe.LogisticsSpec,
                Inputs = recipe.Inputs,
                Outputs = scaledOutputs,
                Stages = recipe.Stages,
                FuelOptions = recipe.FuelOptions,
                StochasticMeta = recipe.StochasticMeta,
                Construction = recipe.Construction,
                Note = recipe.Note,
                U60Highlight = recipe.U60Highlight,
                ModSubmodule = recipe.ModSubmodule,
                VanillaOverrideSummary = recipe.VanillaOverrideSummary,
                RequiresAllPipes = recipe.RequiresAllPipes,
                MachineGroup = recipe.MachineGroup,
                MachineName = recipe.MachineName,
                RecipeLabel = recipe.RecipeLabel,
                IconKey = recipe.IconKey,
                GamePrefabId = recipe.GamePrefabId
            };
        }

        private static readonly Dictionary<string, KeyValuePair<string, string>> LegacyBuildingFuelMap =
            new Dictionary<string, KeyValuePair<string, string>>(StringComparer.Ordinal)
            {
                { "ir_laser_drill_tungsten_biodiesel", new KeyValuePair<string, string>("ir_laser_drill", "biodiesel") },
                { "ir_laser_drill_tungsten_ethanol", new KeyValuePair<string, string>("ir_laser_drill", "ethanol") },
                { "ir_laser_drill_diamond", new KeyValuePair<string, string>("ir_laser_drill", "petroleum") },
                { "ir_laser_drill_diamond_petroleum", new KeyValuePair<string, string>("ir_laser_drill", "petroleum") },
                { "ir_laser_drill_diamond_biodiesel", new KeyValuePair<string, string>("ir_laser_drill", "biodiesel") },
                { "ir_laser_drill_diamond_ethanol", new KeyValuePair<string, string>("ir_laser_drill", "ethanol") },
                { "ir_laser_drill_guided_rare", new KeyValuePair<string, string>("ir_laser_drill_guided_mantle", "petroleum") },
                { "ir_laser_drill_guided_rare_biodiesel", new KeyValuePair<string, string>("ir_laser_drill_guided_mantle", "biodiesel") },
                { "ir_laser_drill_guided_chemical", new KeyValuePair<string, string>("ir_laser_drill_guided_soft", "petroleum") },
            };

        public static void NormalizeLegacyBuildingEntry(BuildingEntry entry)
        {
            if (entry == null || string.IsNullOrEmpty(entry.BuildingId)) return;
            if (LegacyBuildingFuelMap.TryGetValue(entry.BuildingId, out var mapped))
            {
                entry.BuildingId = mapped.Key;
                if (string.IsNullOrEmpty(entry.SelectedFuelId))
                    entry.SelectedFuelId = mapped.Value;
            }
        }

        public static BuildingFuelOption ResolveSelectedFuelOption(BuildingRecipe recipe, BuildingEntry entry = null)
        {
            if (recipe?.FuelOptions == null || recipe.FuelOptions.Count == 0)
                return null;
            if (!string.IsNullOrEmpty(entry?.SelectedFuelId))
            {
                var found = recipe.FuelOptions.FirstOrDefault(f => f != null && f.MaterialId == entry.SelectedFuelId);
                if (found != null) return found;
            }
            return recipe.FuelOptions[0];
        }

        private static BuildingRecipe ApplySelectedFuelToRecipe(BuildingRecipe recipe, BuildingEntry entry)
        {
            if (recipe == null || recipe.FuelOptions == null || recipe.FuelOptions.Count == 0)
                return recipe;
            var chosen = ResolveSelectedFuelOption(recipe, entry);
            if (chosen == null || string.IsNullOrEmpty(chosen.MaterialId))
                return recipe;

            var fuelMats = new HashSet<string>(
                recipe.FuelOptions.Where(f => f != null && !string.IsNullOrEmpty(f.MaterialId)).Select(f => f.MaterialId));
            bool replaced = false;
            bool changed = false;
            var nextInputs = new List<ResourceFlow>();
            if (recipe.Inputs != null)
            {
                foreach (var inp in recipe.Inputs)
                {
                    if (inp == null) continue;
                    if (!replaced && fuelMats.Contains(inp.MaterialId))
                    {
                        replaced = true;
                        if (inp.MaterialId != chosen.MaterialId || Math.Abs(inp.AmountPerCycle - chosen.AmountPerCycle) > 1e-6)
                            changed = true;
                        nextInputs.Add(new ResourceFlow { MaterialId = chosen.MaterialId, AmountPerCycle = chosen.AmountPerCycle });
                    }
                    else
                    {
                        nextInputs.Add(inp);
                    }
                }
            }
            if (!replaced)
            {
                changed = true;
                nextInputs.Add(new ResourceFlow { MaterialId = chosen.MaterialId, AmountPerCycle = chosen.AmountPerCycle });
            }
            if (!changed) return recipe;

            return new BuildingRecipe
            {
                Id = recipe.Id,
                Name = recipe.Name,
                EnName = recipe.EnName,
                Category = recipe.Category,
                Dlc = recipe.Dlc,
                PowerW = recipe.PowerW,
                HeatKdtu = recipe.HeatKdtu,
                CoolantHeatKdtu = recipe.CoolantHeatKdtu,
                OutputTempC = recipe.OutputTempC,
                DefaultUptime = recipe.DefaultUptime,
                SupportCategory = recipe.SupportCategory,
                LogisticsSpec = recipe.LogisticsSpec,
                Inputs = nextInputs,
                Outputs = recipe.Outputs,
                Stages = recipe.Stages,
                FuelOptions = recipe.FuelOptions,
                StochasticMeta = recipe.StochasticMeta,
                Construction = recipe.Construction,
                Note = recipe.Note,
                U60Highlight = recipe.U60Highlight,
                ModSubmodule = recipe.ModSubmodule,
                VanillaOverrideSummary = recipe.VanillaOverrideSummary,
                RequiresAllPipes = recipe.RequiresAllPipes,
                MachineGroup = recipe.MachineGroup,
                MachineName = recipe.MachineName,
                RecipeLabel = recipe.RecipeLabel,
                IconKey = recipe.IconKey,
                GamePrefabId = recipe.GamePrefabId
            };
        }

        public static BuildingRecipe ResolveEffectiveRecipe(
            BuildingRecipe recipe,
            BuildingEntry entry = null,
            string stochasticYieldMode = "expected")
        {
            if (recipe == null || recipe.Stages == null || recipe.Stages.Count == 0)
                return ApplySelectedFuelToRecipe(ApplyStochasticModeToRecipe(recipe, stochasticYieldMode), entry);

            var activeIds = new HashSet<string>(ResolveEnabledStageIds(recipe, entry));
            var activeStages = recipe.Stages.Where(s => s != null && !string.IsNullOrEmpty(s.Id) && activeIds.Contains(s.Id)).ToList();
            if (activeStages.Count == 0)
                return ApplySelectedFuelToRecipe(ApplyStochasticModeToRecipe(recipe, stochasticYieldMode), entry);

            double powerW = 0;
            double heatKdtu = 0;
            var rawIn = new Dictionary<string, double>();
            var rawOut = new Dictionary<string, double>();
            var rawOutTemp = new Dictionary<string, double>();
            var inOrder = new List<string>();
            var outOrder = new List<string>();

            foreach (var st in activeStages)
            {
                powerW += st.PowerW;
                heatKdtu += st.HeatKdtu;
                if (st.Inputs != null)
                {
                    foreach (var inp in st.Inputs)
                    {
                        if (inp == null || string.IsNullOrEmpty(inp.MaterialId) || inp.AmountPerCycle <= 0) continue;
                        if (!rawIn.ContainsKey(inp.MaterialId)) inOrder.Add(inp.MaterialId);
                        rawIn[inp.MaterialId] = rawIn.TryGetValue(inp.MaterialId, out var cur) ? cur + inp.AmountPerCycle : inp.AmountPerCycle;
                    }
                }
                if (st.Outputs != null)
                {
                    foreach (var o in st.Outputs)
                    {
                        if (o == null || string.IsNullOrEmpty(o.MaterialId) || o.AmountPerCycle <= 0) continue;
                        if (!rawOut.ContainsKey(o.MaterialId)) outOrder.Add(o.MaterialId);
                        rawOut[o.MaterialId] = rawOut.TryGetValue(o.MaterialId, out var cur) ? cur + o.AmountPerCycle : o.AmountPerCycle;
                        double? t = o.OutputTempC ?? recipe.OutputTempC;
                        if (t.HasValue)
                        {
                            rawOutTemp[o.MaterialId] = rawOutTemp.TryGetValue(o.MaterialId, out var prevT)
                                ? Math.Max(prevT, t.Value)
                                : t.Value;
                        }
                    }
                }
            }

            // Cancel internal intermediates produced by an earlier active stage and consumed by a later active stage
            var allIds = new HashSet<string>(rawIn.Keys);
            allIds.UnionWith(rawOut.Keys);
            foreach (var matId in allIds)
            {
                if (rawIn.TryGetValue(matId, out var inAmt) && rawOut.TryGetValue(matId, out var outAmt))
                {
                    double cancelled = Math.Min(inAmt, outAmt);
                    rawIn[matId] = Math.Max(0, inAmt - cancelled);
                    rawOut[matId] = Math.Max(0, outAmt - cancelled);
                }
            }

            var effInputs = new List<ResourceFlow>();
            foreach (var matId in inOrder)
            {
                if (rawIn.TryGetValue(matId, out var amt) && amt > 1e-6)
                    effInputs.Add(new ResourceFlow { MaterialId = matId, AmountPerCycle = Math.Round(amt, 4) });
            }
            var effOutputs = new List<ResourceFlow>();
            foreach (var matId in outOrder)
            {
                if (rawOut.TryGetValue(matId, out var amt) && amt > 1e-6)
                {
                    effOutputs.Add(new ResourceFlow
                    {
                        MaterialId = matId,
                        AmountPerCycle = Math.Round(amt, 4),
                        OutputTempC = rawOutTemp.TryGetValue(matId, out var ot) ? (double?)ot : null
                    });
                }
            }

            return new BuildingRecipe
            {
                Id = recipe.Id,
                Name = recipe.Name,
                EnName = recipe.EnName,
                Category = recipe.Category,
                Dlc = recipe.Dlc,
                PowerW = Math.Round(powerW, 2),
                HeatKdtu = Math.Round(heatKdtu, 3),
                CoolantHeatKdtu = recipe.CoolantHeatKdtu,
                OutputTempC = recipe.OutputTempC,
                DefaultUptime = recipe.DefaultUptime,
                SupportCategory = recipe.SupportCategory,
                LogisticsSpec = recipe.LogisticsSpec,
                Inputs = effInputs,
                Outputs = effOutputs,
                Stages = recipe.Stages,
                StochasticMeta = recipe.StochasticMeta,
                Construction = recipe.Construction,
                Note = recipe.Note,
                U60Highlight = recipe.U60Highlight,
                ModSubmodule = recipe.ModSubmodule,
                VanillaOverrideSummary = recipe.VanillaOverrideSummary,
                RequiresAllPipes = recipe.RequiresAllPipes,
                MachineGroup = recipe.MachineGroup,
                MachineName = recipe.MachineName,
                RecipeLabel = recipe.RecipeLabel,
                IconKey = recipe.IconKey,
                GamePrefabId = recipe.GamePrefabId
            };
        }

        public static string ResolveEffectiveAutoDutyBasis(BuildingEntry entry, BuildingRecipe r)
        {
            if (r == null || r.LogisticsSpec != null)
                return null;
            bool hasIn = r.Inputs != null && r.Inputs.Count > 0;
            bool hasOut = r.Outputs != null && r.Outputs.Count > 0;
            if (string.Equals(entry?.AutoDutyBasis, "demand", StringComparison.OrdinalIgnoreCase))
            {
                if (hasOut) return "demand";
                return hasIn ? "supply" : null;
            }
            if (string.Equals(entry?.AutoDutyBasis, "supply", StringComparison.OrdinalIgnoreCase))
            {
                if (hasIn) return "supply";
                return hasOut ? "demand" : null;
            }
            if (hasIn) return "supply";
            if (hasOut) return "demand";
            return null;
        }

        public static string ResolveEffectiveAutoDutyMaterialId(BuildingEntry entry, string basis, BuildingRecipe r)
        {
            if (r == null || string.IsNullOrEmpty(basis) || string.IsNullOrEmpty(entry?.AutoDutyMaterialId))
                return null;
            var list = basis == "demand" ? r.Outputs : r.Inputs;
            if (list == null) return null;
            return list.Any(io => io.MaterialId == entry.AutoDutyMaterialId)
                ? entry.AutoDutyMaterialId
                : null;
        }

        public static double GetSupportMultiplier(CatalogRepository catalog, Dictionary<string, BuildingRecipe> bldMap, BuildingEntry entry)
        {
            if (entry == null || !entry.SupportEnabled)
                return 1.0;
            if (!bldMap.TryGetValue(entry.BuildingId, out var recipe) || string.IsNullOrEmpty(recipe.SupportCategory))
                return 1.0;
            if (catalog.Raw.SupportTools == null || !catalog.Raw.SupportTools.TryGetValue(recipe.SupportCategory, out var tool))
                return 1.0;

            int stacks = tool.Stackable
                ? Math.Max(1, Math.Min(tool.MaxStacks, entry.SupportStacks > 0 ? entry.SupportStacks : 1))
                : 1;
            return 1.0 + tool.SpeedBonusPerUnit * stacks;
        }
    }
}
