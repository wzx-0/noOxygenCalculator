using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Models;
using OniModulePlannerMod.Services;

namespace OniModulePlannerMod.Engine
{
    public class WorkbenchFlowRow
    {
        public string MaterialId { get; set; }
        public double Produced { get; set; }
        public double Consumed { get; set; }
        public double Net { get; set; }
        public double InternalUsed { get; set; }
        public string LoopKind { get; set; } // "eat_harvest" | "fertilize_plant" | "industrial"
        public string LoopNote { get; set; }
        public bool HasStochasticSource { get; set; }
        public double? MinProduced { get; set; }
        public double? ExpectedProduced { get; set; }
        public double? MaxProduced { get; set; }
        public double? OutputTempC { get; set; }
        public double? OutputTempMinC { get; set; }
        public double? OutputTempMaxC { get; set; }
    }

    public class LiveGrazingLoopRow
    {
        public string CritterId { get; set; }
        public string CritterName { get; set; }
        public double CritterCount { get; set; }
        public string PlantId { get; set; }
        public string PlantName { get; set; }
        public int RequiredPlants { get; set; }
        public double InstalledPlants { get; set; }
        public bool WildMode { get; set; }
        public bool Satisfied { get; set; }
    }

    public class WireTierRecommendation
    {
        public string Label { get; set; }
        public double MaxW { get; set; }
        public bool NeedTransformerHint { get; set; }
    }

    public class LogisticsChannelEstimate
    {
        public string Id { get; set; }
        public string Label { get; set; }
        public double FlowKgPerCycle { get; set; }
        public string RecommendedBuildingId { get; set; }
        public int RecommendedCount { get; set; }
        public double InstalledCount { get; set; }
        public double EstimatedDutyPct { get; set; }
        public double AvgPowerW { get; set; }
        public double PeakPowerW { get; set; }
        public int MissingCount { get; set; }
        public double MissingAvgPowerW { get; set; }
        public double MissingPeakPowerW { get; set; }
        public string Status { get; set; } // not_needed | ok | missing | underpowered
    }

    public class ModuleCritterSummary
    {
        public double TotalCritters { get; set; }
        public double TotalTilesNeeded { get; set; }
        public int TotalStables96 { get; set; }
        public double TotalEggsPerCycle { get; set; }
        public double MeatKgPerCycle { get; set; }
        public double PacuFilletKgPerCycle { get; set; }
        public double ShellfishMeatKgPerCycle { get; set; }
        public double PrehistoricPacuFilletKgPerCycle { get; set; }
        public double ToughMeatKgPerCycle { get; set; }
        public double SquidMeatKgPerCycle { get; set; }
        public double RawEggKgPerCycle { get; set; }
        public double EggShellKgPerCycle { get; set; }
    }

    public class BomRow
    {
        public string MaterialId { get; set; }
        public double AmountKg { get; set; }
    }

    public class BuildingSlotRuntimeDetail
    {
        public int SlotIndex { get; set; }
        public string BuildingId { get; set; }
        public double RawDemandPct { get; set; }
        public double EffectiveDutyPct { get; set; }
        public bool AutoDutyActive { get; set; }
        public string AutoDutyMode { get; set; } // "supply" | "demand" | null
        public string AutoDutyBasis { get; set; }
        public string AutoDutyTargetMaterialId { get; set; }
        public double? FlowSuggestedDutyPct { get; set; }
        public string LimitingMaterialId { get; set; }
        public double AvgPowerW { get; set; }
        public double EffectiveHeatKdtu { get; set; }
    }

    public class BuildingRuntimeDetail
    {
        public double EffectiveDutyPct { get; set; }
        public double RawTotalDemandPct { get; set; }
        public double OverloadScale { get; set; } = 1.0;
        public bool AutoDutyActive { get; set; }
        public string AutoDutyMode { get; set; } // "supply" | "demand" | "logistics" | null
        public string AutoDutyBasis { get; set; } // "supply" | "demand" | null
        public string AutoDutyTargetMaterialId { get; set; }
        public bool IsUnlimitedPhaseChange { get; set; }
        public double? FlowSuggestedDutyPct { get; set; }
        public double? DemandSuggestedDutyPct { get; set; }
        public string DemandLimitingMaterialId { get; set; }
        public string LimitingMaterialId { get; set; }
        public string ByproductConflictHint { get; set; }
        public bool Overloaded { get; set; }
        public int RecommendedCount { get; set; }
        public string OverloadReason { get; set; }
        public double AvgPowerW { get; set; }
        public double PeakPowerW { get; set; }
        public double EffectiveHeatKdtu { get; set; }
        public bool IsGenerator { get; set; }
        public bool IsStochastic { get; set; }
        public List<BuildingSlotRuntimeDetail> SlotDetails { get; set; }
    }

    public class PresetFlowStatus
    {
        public string Id { get; set; }
        public string Direction { get; set; } // "input" | "output"
        public string MaterialId { get; set; }
        public double TargetPerCycle { get; set; }
        public double ActualPerCycle { get; set; }
        public double RemainingPerCycle { get; set; }
        public string Status { get; set; } // "met" | "under" | "over"
    }

    public class PresetUnitCandidate
    {
        public string Key { get; set; }
        public string Kind { get; set; } // "building" | "critter" | "plant"
        public string Id { get; set; }
        public string Name { get; set; }
        public string Subtitle { get; set; }
        public string Dlc { get; set; }
        public double RatePerUnitPerCycle { get; set; }
        public int SuggestedCount { get; set; }
        public double PowerW { get; set; }
        public bool IsMultiIoForDirection { get; set; }
        public string DietId { get; set; }
        public string DietLabel { get; set; }
        public bool WildOnly { get; set; }
    }

    public class SolverDiagnostics
    {
        public int Iterations { get; set; }
        public int MaxIterations { get; set; } = 30;
        public bool Converged { get; set; } = true;
        public bool Damped { get; set; }
        public List<string> OscillatingSlotKeys { get; set; } = new List<string>();
        public double MaxResidualPct { get; set; }
    }

    public class SapTreeFoodConsumptionRow
    {
        public string BuildingId { get; set; }
        public string FoodName { get; set; }
        public string MaterialId { get; set; }
        public string IconKey { get; set; }
        public double KcalPerKg { get; set; }
        public double MassKgPerCycle { get; set; }
        public double KcalPerCycle { get; set; }
        public double SapKgPerCycle { get; set; }
        public bool IsRawMaterial { get; set; }
    }

    public class WorkbenchAnalysis
    {
        public List<WorkbenchFlowRow> NetInputs { get; set; } = new List<WorkbenchFlowRow>();
        public List<WorkbenchFlowRow> NetOutputs { get; set; } = new List<WorkbenchFlowRow>();
        public List<WorkbenchFlowRow> InternalFlows { get; set; } = new List<WorkbenchFlowRow>();
        public List<LiveGrazingLoopRow> LiveGrazingLoops { get; set; } = new List<LiveGrazingLoopRow>();
        public List<LivePredationLoopRow> LivePredationLoops { get; set; } = new List<LivePredationLoopRow>();
        public List<WorkbenchFlowRow> AllRows { get; set; } = new List<WorkbenchFlowRow>();
        public List<PresetFlowStatus> PresetFlowStatuses { get; set; } = new List<PresetFlowStatus>();
        public Dictionary<string, BuildingRuntimeDetail> BuildingDetails { get; set; } = new Dictionary<string, BuildingRuntimeDetail>();
        public double PowerProducedW { get; set; }
        public double PowerProducedPeakW { get; set; }
        public double PowerConsumedW { get; set; }
        public double PowerConsumedMinW { get; set; }
        public double PowerConsumedPeakW { get; set; }
        public double NetPowerW { get; set; }
        public double NetHeatKdtu { get; set; }
        public double PotentialTurbineW { get; set; }
        public WireTierRecommendation WireTier { get; set; }
        public List<LogisticsChannelEstimate> LogisticsChannels { get; set; } = new List<LogisticsChannelEstimate>();
        public double MissingExtraAvgW { get; set; }
        public double MissingExtraPeakW { get; set; }
        public ModuleCritterSummary CritterSummary { get; set; } = new ModuleCritterSummary();
        public List<BomRow> Bom { get; set; } = new List<BomRow>();
        public bool HasStochasticBuildings { get; set; }
        public ModuleCoolingAnalysis CoolingAnalysis { get; set; } = new ModuleCoolingAnalysis();
        public SolverDiagnostics SolverDiagnostics { get; set; } = new SolverDiagnostics();
        public List<SapTreeFoodConsumptionRow> SapTreeFoodConsumptions { get; set; } = new List<SapTreeFoodConsumptionRow>();
    }

    public class CoolingHeatItem
    {
        public string SourceKind { get; set; } // "building" | "geyser"
        public string SourceId { get; set; }
        public string SourceName { get; set; }
        public string MaterialId { get; set; }
        public double AmountPerCycle { get; set; }
        public double MassGs { get; set; }
        public double Shc { get; set; }
        public double OutputTempC { get; set; }
        public double TargetTempC { get; set; }
        public double HeatKdtu { get; set; }
        public double HighTempHeatKdtu { get; set; }
        public double LowTempHeatKdtu { get; set; }
    }

    public class ModuleCoolingAnalysis
    {
        public double TargetTempC { get; set; } = 35.0;
        public bool HasHotSources { get; set; }
        public double TotalHeatKdtu { get; set; }
        public double HighTempHeatKdtu { get; set; }
        public double LowTempHeatKdtu { get; set; }
        public double CoolantHeatKdtu { get; set; }
        public double TurbineSelfHeatKdtu { get; set; }
        public double AquatunerLoadKdtu { get; set; }
        public double ExactTurbines { get; set; }
        public int RecommendedTurbines { get; set; }
        public double EstimatedTurbinePowerW { get; set; }
        public double ExactAquatuners { get; set; }
        public int RecommendedAquatuners { get; set; }
        public double ExistingTurbines { get; set; }
        public double ExistingAquatuners { get; set; }
        public bool HasOpenSteamSource { get; set; }
        public List<CoolingHeatItem> Items { get; set; } = new List<CoolingHeatItem>();
    }

    public static class WorkbenchCalculator
    {
        public const double DefaultCoolingTargetTempC = 35.0;
        public const double HotSourceThresholdC = 60.0;
        public const double SteamTurbineMaxHeatKdtu = 877.59;
        public const double SteamTurbineSelfHeatKdtu = 4.0 + 0.1 * SteamTurbineMaxHeatKdtu;
        public const double SteamTurbineNetHeatKdtu = SteamTurbineMaxHeatKdtu - SteamTurbineSelfHeatKdtu;
        public const double AquatunerPwaterHeatKdtu = 585.06;

        private static readonly HashSet<string> NonPottablePlants = new HashSet<string>
        {
            "plant_bonbon_tree",
            "plant_arbor_tree"
        };

        private static readonly CritterLifecycleSpec DefaultLifecycle = new CritterLifecycleSpec
        {
            LifespanCycles = 100,
            IncubationCycles = 20,
            BabyCycles = 5,
            StarveCycles = 10,
            CanDrown = true
        };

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

        public static List<string> ResolveEnabledStageIds(BuildingRecipe recipe, BuildingEntry entry = null)
        {
            var result = new List<string>();
            if (recipe == null || recipe.Stages == null || recipe.Stages.Count == 0)
                return result;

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

        public static double ComputeCritterMetabolismMultPublic(bool isAquatic, bool tameHappy, bool aquaticGroomed)
        {
            return ComputeCritterMetabolismMult(isAquatic, tameHappy, aquaticGroomed);
        }

        private static double ComputeCritterMetabolismMult(bool isAquatic, bool tameHappy, bool aquaticGroomed)
        {
            if (isAquatic)
            {
                if (tameHappy && aquaticGroomed) return 1.0;
                if (tameHappy) return 0.2; // Glum (-1 happiness): -80% metabolism
                return 0.25;
            }
            return tameHappy ? 1.0 : 0.25;
        }

        private static double ComputeEggsPerCycle(CritterSpec critter, bool tameHappy, bool aquaticGroomed, double happinessBonus)
        {
            double safeBonus = Math.Max(0, Math.Min(8, happinessBonus));
            double totalHappiness = 4 + safeBonus;
            double scaledHappyRate;
            if (safeBonus == 0)
            {
                scaledHappyRate = critter.EggsPerCycleHappy;
            }
            else if (critter.EggsPerCycleWild > 0 && Math.Abs(critter.EggsPerCycleHappy / critter.EggsPerCycleWild - 10) < 0.05)
            {
                scaledHappyRate = critter.EggsPerCycleWild * (1 + 2.25 * totalHappiness);
            }
            else
            {
                scaledHappyRate = critter.EggsPerCycleHappy * ((1 + 2.25 * totalHappiness) / 10.0);
            }

            if (critter.IsAquatic)
            {
                if (tameHappy && aquaticGroomed) return scaledHappyRate;
                if (tameHappy) return critter.EggsPerCycleWild; // Glum (-1 happiness): 1x wild rate
                return critter.EggsPerCycleWild;
            }
            return tameHappy ? scaledHappyRate : critter.EggsPerCycleWild;
        }

        private static string ResolveEggOutputMode(string rawMode, bool canLayEggs, CritterLifecycleSpec lifecycle)
        {
            if (!canLayEggs) return "hatch_starve";
            switch (rawMode)
            {
                case "hatch_drown":
                    return lifecycle.CanDrown ? "hatch_drown" : "hatch_starve";
                case "hatch_starve":
                    return "hatch_starve";
                case "hatch_live_prey":
                    return "hatch_live_prey";
                case "bin_heat_omelette":
                    return "bin_heat_omelette";
                case "crack_grill_omelette":
                case "crack_egg":
                    return "crack_grill_omelette";
                case "hatch_meat":
                default:
                    return lifecycle.CanDrown ? "hatch_drown" : "hatch_starve";
            }
        }

        public static ComputedCritterMetrics ComputeCritterMetricsForItem(
            CatalogRepository catalog,
            CritterSpec spec,
            double count,
            bool tameHappy,
            bool aquaticGroomed,
            string eggMode,
            string incubationBoost,
            string seaquineMilkMode,
            double happinessBonus)
        {
            double safeCount = Math.Max(0, count);
            bool canLayEggs = spec.EggsPerCycleHappy > 0;
            var lifecycle = GetCritterLifecycle(catalog, spec.Id);
            string resolvedMode = ResolveEggOutputMode(eggMode, canLayEggs, lifecycle);
            double effectiveBonus = tameHappy && (!spec.IsAquatic || aquaticGroomed)
                ? Math.Max(0, Math.Min(8, happinessBonus))
                : 0;

            double adultBaseEggs = ComputeEggsPerCycle(spec, tameHappy, aquaticGroomed, effectiveBonus);
            double adultLifespan = Math.Max(1, lifecycle.LifespanCycles - lifecycle.BabyCycles);
            double adultFraction = lifecycle.LifespanCycles > 0 && lifecycle.LifespanCycles < 999
                ? adultLifespan / lifecycle.LifespanCycles
                : 1.0;
            double slotBaseEggs = adultBaseEggs * adultFraction;
            double requiredRepPerCritter = canLayEggs && lifecycle.LifespanCycles > 0 && lifecycle.LifespanCycles < 999
                ? 1.0 / lifecycle.LifespanCycles
                : 0.0;

            double eggsPerCritter = slotBaseEggs;
            double seaquineOvoleneKg = 0;
            string milkMode = string.IsNullOrEmpty(seaquineMilkMode) ? "sustain_milk" : seaquineMilkMode;
            if (spec.Id == "seaquine" && safeCount > 0)
            {
                if (milkMode == "full_milk")
                {
                    eggsPerCritter = 0;
                    seaquineOvoleneKg = safeCount * slotBaseEggs * 200;
                }
                else if (milkMode == "sustain_milk")
                {
                    double reserved = Math.Min(slotBaseEggs, requiredRepPerCritter);
                    double milkable = Math.Max(0, slotBaseEggs - reserved);
                    eggsPerCritter = reserved;
                    seaquineOvoleneKg = safeCount * milkable * 200;
                }
                else
                {
                    eggsPerCritter = slotBaseEggs;
                    seaquineOvoleneKg = 0;
                }
            }

            double totalEggs = eggsPerCritter * safeCount;
            double requiredRep = canLayEggs ? safeCount * requiredRepPerCritter : 0;
            double repEggs = canLayEggs ? Math.Min(totalEggs, requiredRep) : 0;
            double excessEggs = Math.Max(0, totalEggs - repEggs);

            double effectiveStarveLife = Math.Min(lifecycle.LifespanCycles, lifecycle.StarveCycles);
            double starvationLiveCount = resolvedMode == "hatch_starve" && excessEggs > 0
                ? excessEggs * effectiveStarveLife
                : 0;

            bool isCrackMode = resolvedMode == "crack_grill_omelette";
            bool isOmelette = resolvedMode == "bin_heat_omelette" || isCrackMode;
            bool isLivePrey = resolvedMode == "hatch_live_prey";

            double rawEggPerEggKg = spec.GetRawEggKgPerEgg();
            double crackRawEggPerEggKg = spec.GetCrackRawEggKgPerEgg();
            double crackShellPerEggKg = spec.GetCrackEggShellKgPerEgg();
            string meatMatId = LivePredationResolver.GetMeatMaterialId(spec);

            double excessRawEggUnitKg = isCrackMode ? crackRawEggPerEggKg : rawEggPerEggKg;
            double excessShellUnitKg = isCrackMode ? crackShellPerEggKg : spec.EggShellKgPerEgg;

            double hatchMeat = totalEggs > 0 && spec.MeatKgPerDeath > 0 ? totalEggs * spec.MeatKgPerDeath : 0;
            double hatchShell = totalEggs > 0 && spec.EggShellKgPerEgg > 0 ? totalEggs * spec.EggShellKgPerEgg : 0;
            double crackRawEgg = excessEggs > 0 && excessRawEggUnitKg > 0 ? excessEggs * excessRawEggUnitKg : 0;
            double repMeat = repEggs > 0 && spec.MeatKgPerDeath > 0 ? repEggs * spec.MeatKgPerDeath : 0;
            double crackShell =
                repEggs * Math.Max(0, spec.EggShellKgPerEgg) +
                excessEggs * Math.Max(0, excessShellUnitKg);

            double livePreyHeads = isLivePrey ? excessEggs : 0;
            double effIncubCycles = lifecycle.IncubationCycles / Math.Max(1.0, LivePredationResolver.GetIncubationSpeedMultiplier(incubationBoost));
            double livePreyEggBuffer = isLivePrey && excessEggs > 0 ? excessEggs * effIncubCycles : 0;

            double meatKg = (isOmelette || isLivePrey) ? repMeat : hatchMeat;
            double rawEggKg = isOmelette ? crackRawEgg : 0;
            double eggShellKg = isOmelette ? crackShell : hatchShell;

            int maxPer96 = spec.TilesPerCritter > 0 ? Math.Max(1, (int)Math.Floor(96.0 / spec.TilesPerCritter)) : 99;
            double metaMult = ComputeCritterMetabolismMult(spec.IsAquatic, tameHappy, aquaticGroomed);
            double scale = safeCount * metaMult;

            var fixedRaw = new List<(string MaterialId, double Amount)>();
            if (resolvedMode == "hatch_starve" && lifecycle.StarvationPassiveOutput != null && starvationLiveCount > 0.01)
            {
                double passiveAmt = starvationLiveCount * lifecycle.StarvationPassiveOutput.AmountPerCycle;
                if (passiveAmt > 0)
                    fixedRaw.Add((lifecycle.StarvationPassiveOutput.MaterialId, passiveAmt));
            }
            if (spec.ShearingOutputs != null)
            {
                foreach (var sh in spec.ShearingOutputs)
                {
                    if (spec.Id == "seaquine" && sh.MaterialId == "ovolene")
                    {
                        if (seaquineOvoleneKg > 0)
                            fixedRaw.Add(("ovolene", seaquineOvoleneKg));
                        continue;
                    }
                    fixedRaw.Add((sh.MaterialId, sh.AmountPerCycle * scale));
                }
            }
            if (eggShellKg > 0)
                fixedRaw.Add(("egg_shell", eggShellKg));
            if (resolvedMode == "crack_grill_omelette" && excessEggs > 0 && spec.CrackBonusOutputsPerEgg != null)
            {
                foreach (var bonus in spec.CrackBonusOutputsPerEgg)
                {
                    if (bonus.AmountPerEgg > 0)
                        fixedRaw.Add((bonus.MaterialId, excessEggs * bonus.AmountPerEgg));
                }
            }
            double deathCount = (isOmelette || isLivePrey) ? repEggs : totalEggs;
            if (deathCount > 0 && spec.DeathDropOutputs != null)
            {
                foreach (var drop in spec.DeathDropOutputs)
                {
                    if (drop.AmountPerDeath > 0)
                        fixedRaw.Add((drop.MaterialId, deathCount * drop.AmountPerDeath));
                }
            }

            return new ComputedCritterMetrics
            {
                ResolvedEggMode = resolvedMode,
                MeatMaterialId = meatMatId,
                TotalEggsPerCycle = totalEggs,
                ReplacementEggsPerCycle = repEggs,
                ExcessEggsPerCycle = excessEggs,
                StarvationLiveCount = starvationLiveCount,
                LivePreyHeadsPerCycle = livePreyHeads,
                LivePreyEggBufferCount = livePreyEggBuffer,
                SeaquineOvoleneKgPerCycle = seaquineOvoleneKg,
                ReplacementMeatKgPerCycle = repMeat,
                MeatKgPerCycle = meatKg,
                RawEggKgPerCycle = rawEggKg,
                EggShellKgPerCycle = eggShellKg,
                TotalTilesNeeded = safeCount * spec.TilesPerCritter,
                RoomsNeeded96 = safeCount > 0 && spec.TilesPerCritter > 0 ? (int)Math.Ceiling(safeCount / maxPer96) : 0,
                FixedRawByproducts = fixedRaw
            };
        }

        public static CritterLifecycleSpec GetCritterLifecycle(CatalogRepository catalog, string critterId)
        {
            if (catalog?.CritterLifecycles != null && !string.IsNullOrEmpty(critterId) &&
                catalog.CritterLifecycles.TryGetValue(critterId, out var lc) && lc != null)
            {
                return lc;
            }
            return DefaultLifecycle;
        }

        public static bool CanPlantUseFlowerPot(CatalogRepository catalog, PlantSpec plant)
        {
            if (plant.WildOnly || NonPottablePlants.Contains(plant.Id))
                return false;
            if (plant.Inputs == null || plant.Inputs.Count == 0)
                return false;

            bool hasSolid = false;
            foreach (var inp in plant.Inputs)
            {
                if (!catalog.AllMaterials.TryGetValue(inp.MaterialId, out var mat))
                    continue;
                if (mat.State == "liquid")
                    return false;
                if (mat.State == "solid")
                    hasSolid = true;
            }
            return hasSolid;
        }

        public sealed class ComputedPlantRates
        {
            public bool WildOnly { get; set; }
            public bool CanFlowerPot { get; set; }
            public bool CanMutate { get; set; }
            public bool EffectiveWild { get; set; }
            public bool EffectiveFlowerPot { get; set; }
            public bool EffectiveFarmerTouch { get; set; }
            public string EffectiveMutationId { get; set; } = "original";
            public PlantMutationSpec MutationSpec { get; set; }
            public double BaseGrowthCycles { get; set; }
            public double EffectiveGrowthCycles { get; set; }
            public double GrowthSpeedFraction { get; set; }
            public double HarvestFrequencyMultiplier { get; set; }
            public double YieldFactor { get; set; }
            public double FertilizerMultiplier { get; set; }
            public double OutputMultiplier { get; set; }
            public List<(string MaterialId, double AmountPerCycle)> Inputs { get; set; } = new List<(string, double)>();
            public List<(string MaterialId, double AmountPerCycle)> Outputs { get; set; } = new List<(string, double)>();
        }

        public static bool CanPlantMutate(PlantSpec plant)
        {
            return plant != null && (plant.Mutatable ?? false);
        }

        public static string NormalizePlantMutation(CatalogRepository catalog, PlantSpec plant, string mutationId, bool spacedOutEnabled)
        {
            if (!spacedOutEnabled || !CanPlantMutate(plant)) return "original";
            if (string.IsNullOrEmpty(mutationId) || string.Equals(mutationId, "original", StringComparison.OrdinalIgnoreCase))
                return "original";
            return catalog?.PlantMutations != null && catalog.PlantMutations.ContainsKey(mutationId)
                ? mutationId
                : "original";
        }

        public static ComputedPlantRates ComputePlantEffectiveRates(
            CatalogRepository catalog,
            PlantSpec spec,
            double count,
            bool wild,
            bool? flowerPot,
            string critterBoost,
            bool? farmerTouch,
            string mutationId,
            bool spacedOutEnabled)
        {
            double cnt = Math.Max(0, count);
            bool wildOnly = spec.WildOnly;
            bool canPot = CanPlantUseFlowerPot(catalog, spec);
            bool canMutate = CanPlantMutate(spec);
            string effMutId = NormalizePlantMutation(catalog, spec, mutationId, spacedOutEnabled);
            var mutSpec = catalog.GetPlantMutation(effMutId);

            bool effWild = wildOnly || wild;
            bool effPot = !effWild && canPot && (flowerPot ?? false);
            double critterBonus = GetPlantCritterBonus(critterBoost);
            bool effFarmer = !effWild && (farmerTouch ?? false);
            double farmerBonus = effFarmer ? 1.0 : 0.0;

            double baseSpeed = effWild ? 0.25 : 1.0;
            double growthSpeed = baseSpeed + critterBonus + farmerBonus;

            double maturityFactor = Math.Max(0.05, 1.0 + mutSpec.MaturityMaxMod);
            double yieldFactor = Math.Max(0.0, 1.0 + mutSpec.YieldAmountMod);
            double fertMult = Math.Max(0.0, 1.0 + mutSpec.FertilizerUsageMod);

            double baseCycles = Math.Max(0.5, spec.GrowthCycles ?? 4.0);
            double effCycles = (baseCycles * maturityFactor) / growthSpeed;

            double harvestFreqMult = wildOnly
                ? (growthSpeed / 0.25) / maturityFactor
                : growthSpeed / maturityFactor;
            double outMult = harvestFreqMult * yieldFactor;

            var inputMap = new Dictionary<string, double>();
            void AddIn(string matId, double amt)
            {
                if (amt <= 0 || string.IsNullOrEmpty(matId)) return;
                inputMap[matId] = inputMap.TryGetValue(matId, out var cur) ? cur + amt : amt;
            }

            if (!effWild && cnt > 0 && spec.Inputs != null)
            {
                foreach (var inp in spec.Inputs)
                {
                    MaterialItem mat = null;
                    catalog.AllMaterials.TryGetValue(inp.MaterialId, out mat);
                    if (effPot && mat != null && mat.State == "solid")
                        continue;
                    bool isFertOrIrrig = mat == null || mat.State == "solid" || mat.State == "liquid";
                    double scale = isFertOrIrrig ? fertMult : 1.0;
                    AddIn(inp.MaterialId, inp.AmountPerCycle * cnt * scale);
                }
                if (effFarmer)
                {
                    AddIn("fertilizer", 5.0 * cnt);
                }
            }

            var outputMap = new Dictionary<string, double>();
            void AddOut(string matId, double amt)
            {
                if (amt <= 0 || string.IsNullOrEmpty(matId)) return;
                outputMap[matId] = outputMap.TryGetValue(matId, out var cur) ? cur + amt : amt;
            }

            if (cnt > 0 && spec.Outputs != null)
            {
                foreach (var o in spec.Outputs)
                    AddOut(o.MaterialId, o.AmountPerCycle * cnt * outMult);
            }

            if (mutSpec.BonusCrop != null && cnt > 0 && effCycles > 0)
            {
                double bonusAmt = (mutSpec.BonusCrop.AmountPerHarvest * cnt) / effCycles;
                AddOut(mutSpec.BonusCrop.MaterialId, bonusAmt);
            }

            return new ComputedPlantRates
            {
                WildOnly = wildOnly,
                CanFlowerPot = canPot,
                CanMutate = canMutate,
                EffectiveWild = effWild,
                EffectiveFlowerPot = effPot,
                EffectiveFarmerTouch = effFarmer,
                EffectiveMutationId = effMutId,
                MutationSpec = mutSpec,
                BaseGrowthCycles = baseCycles,
                EffectiveGrowthCycles = effCycles,
                GrowthSpeedFraction = growthSpeed,
                HarvestFrequencyMultiplier = harvestFreqMult,
                YieldFactor = yieldFactor,
                FertilizerMultiplier = fertMult,
                OutputMultiplier = outMult,
                Inputs = inputMap.Select(kv => (kv.Key, kv.Value)).ToList(),
                Outputs = outputMap.Select(kv => (kv.Key, kv.Value)).ToList()
            };
        }

        public static string FormatEffectivePlantEnvSummary(CatalogRepository catalog, PlantSpec spec, string mutationId, bool spacedOutEnabled)
        {
            if (catalog?.Raw?.PlantEnvSpecs == null || spec == null || !catalog.Raw.PlantEnvSpecs.TryGetValue(spec.Id, out var env))
                return "";

            string effMutId = NormalizePlantMutation(catalog, spec, mutationId, spacedOutEnabled);
            var mut = catalog.GetPlantMutation(effMutId);
            double minT = env.MinTempC;
            double maxT = env.MaxTempC;
            string light = env.LightLux;
            var extras = new List<string>();

            if (effMutId != "original")
            {
                if (Math.Abs(mut.TempRangeMod) > 1e-6)
                {
                    double mid = (minT + maxT) / 2.0;
                    double half = Math.Max(0.5, ((maxT - minT) / 2.0) * (1.0 + mut.TempRangeMod));
                    minT = Math.Round(mid - half, 1);
                    maxT = Math.Round(mid + half, 1);
                }
                if (mut.LightOverride != null)
                {
                    if (mut.LightOverride.Mode == "darkness")
                        light = "强制黑暗 (0 勒克斯)";
                    else if (!string.IsNullOrEmpty(mut.LightOverride.Label))
                        light = mut.LightOverride.Label;
                }
                if (mut.MinRadiationRads > 0)
                    extras.Add($"辐射 ≥{mut.MinRadiationRads:0} 拉德/周期");
                if (mut.DecorBonus > 0)
                    extras.Add($"装饰 +{mut.DecorBonus:0}");
                if (mut.HarvestTimeMod > 0)
                    extras.Add($"采摘耗时 ×{(1.0 + mut.HarvestTimeMod):0.#}");
                if (mut.SelfHarvestOnGrown)
                    extras.Add("成熟立即自动掉落");
                if (!string.IsNullOrEmpty(mut.GermsNote))
                    extras.Add(mut.GermsNote);
                extras.Add("不育(不掉种)");
            }

            var parts = new List<string> { $"{minT:0.#}~{maxT:0.#}°C", env.Medium };
            if (!string.IsNullOrEmpty(light) && light != "无要求")
                parts.Add(light);
            parts.AddRange(extras);
            return string.Join(" · ", parts);
        }

        public static PlantSpec ResolveLivePlantSpec(CatalogRepository catalog, LivePlantGrazing lp)
        {
            if (catalog == null || lp == null)
                return null;
            if (!string.IsNullOrEmpty(lp.PlantId) && catalog.Plants.TryGetValue(lp.PlantId, out var exact))
                return exact;
            foreach (var ps in catalog.Plants.Values)
            {
                string pClean = ps.Name.Split('(')[0].Trim();
                if (!string.IsNullOrEmpty(lp.PlantName) &&
                    (ps.Name.Contains(lp.PlantName) || lp.PlantName.Contains(pClean)))
                    return ps;
                if (!string.IsNullOrEmpty(lp.EnPlantName) && !string.IsNullOrEmpty(ps.EnName) &&
                    ps.EnName.IndexOf(lp.EnPlantName, StringComparison.OrdinalIgnoreCase) >= 0)
                    return ps;
            }
            return null;
        }

        private static double GetPlantCritterBonus(string critterBoost)
        {
            switch (critterBoost)
            {
                case "sweetle": return 0.05;
                case "mimika": return 0.25;
                case "grubgrub": return 0.50;
                default: return 0.0;
            }
        }

        private static (string MaterialId, double TempBoostPerTunerC) GetGeotunerProfile(GeyserSpec spec)
        {
            if (spec.Category == "water") return ("bleach_stone", 20);
            if (spec.Category == "metal_volcano") return ("phosphorite", 50);
            if (spec.Category == "volcano_oil")
            {
                if (spec.Id == "sulfur_geyser") return ("salt", 50);
                if (spec.Id == "leaky_oil_fissure") return ("abyssalite", 50);
                return ("abyssalite", 75);
            }
            if (spec.OutputMaterialId == "chlorine") return ("salt", 15);
            if (spec.OutputMaterialId == "hydrogen") return ("abyssalite", 15);
            if (spec.OutputMaterialId == "carbon_dioxide" || spec.OutputMaterialId == "liquid_co2") return ("bleach_stone", 15);
            return ("phosphorite", 15);
        }

        private static WireTierRecommendation GetWireTier(double peakLoadW, double avgLoadW)
        {
            bool needTransformer = peakLoadW > 2000 && avgLoadW < 1800;
            if (peakLoadW <= 1000)
                return new WireTierRecommendation { Label = "普通电线 (1 kW)", MaxW = 1000, NeedTransformerHint = false };
            if (peakLoadW <= 2000)
                return new WireTierRecommendation { Label = "导线 (2 kW)", MaxW = 2000, NeedTransformerHint = false };
            if (peakLoadW <= 20000)
                return new WireTierRecommendation { Label = "高负荷电线 (20 kW)", MaxW = 20000, NeedTransformerHint = needTransformer };
            return new WireTierRecommendation { Label = "高负荷导线 (50 kW)", MaxW = 50000, NeedTransformerHint = needTransformer };
        }

        public static bool IsGeyserVisibleForSave(GeyserInstance geyser, string currentSaveId)
        {
            if (geyser == null)
                return false;
            if (string.IsNullOrEmpty(geyser.SourceSaveId))
                return true;
            if (string.IsNullOrEmpty(currentSaveId))
                return false;
            return string.Equals(geyser.SourceSaveId, currentSaveId, StringComparison.Ordinal);
        }

        public static WorkbenchAnalysis Analyze(
            CatalogRepository catalog,
            UserCustomModule mod,
            IEnumerable<string> enabledDlcs = null,
            double pipeWireFactor = 1.0,
            string currentSaveId = null,
            string stochasticYieldMode = "expected")
        {
            string yieldMode = NormalizeStochasticYieldMode(stochasticYieldMode);
            var bldMap = enabledDlcs != null
                ? catalog.GetActiveBuildingMap(enabledDlcs)
                : catalog.IrMergedBuildings;

            var prodMap = new Dictionary<string, double>();
            var consMap = new Dictionary<string, double>();
            var prodMinMap = new Dictionary<string, double>();
            var prodExpMap = new Dictionary<string, double>();
            var prodMaxMap = new Dictionary<string, double>();
            var tempWeightedMap = new Dictionary<string, double>();
            var tempMassMap = new Dictionary<string, double>();
            var tempMinMap = new Dictionary<string, double>();
            var tempMaxMap = new Dictionary<string, double>();
            var stochasticMatSet = new HashSet<string>();
            var staticProd = new Dictionary<string, double>();
            var staticCons = new Dictionary<string, double>();
            var bomMap = new Dictionary<string, double>();
            bool hasStochasticBuildings = false;

            void AddProd(string matId, double amt, double? minAmt = null, double? expAmt = null, double? maxAmt = null, bool isStochastic = false, double? outputTempC = null)
            {
                if (string.IsNullOrEmpty(matId)) return;
                if (amt > 0)
                {
                    prodMap[matId] = prodMap.TryGetValue(matId, out var cur) ? cur + amt : amt;
                    if (outputTempC.HasValue && !double.IsNaN(outputTempC.Value) && !double.IsInfinity(outputTempC.Value))
                    {
                        double t = outputTempC.Value;
                        tempWeightedMap[matId] = tempWeightedMap.TryGetValue(matId, out var cw) ? cw + amt * t : amt * t;
                        tempMassMap[matId] = tempMassMap.TryGetValue(matId, out var cm) ? cm + amt : amt;
                        tempMinMap[matId] = tempMinMap.TryGetValue(matId, out var cMin) ? Math.Min(cMin, t) : t;
                        tempMaxMap[matId] = tempMaxMap.TryGetValue(matId, out var cMax) ? Math.Max(cMax, t) : t;
                    }
                }
                double lo = minAmt ?? amt;
                double ex = expAmt ?? amt;
                double hi = maxAmt ?? amt;
                if (lo > 0) prodMinMap[matId] = prodMinMap.TryGetValue(matId, out var cLo) ? cLo + lo : lo;
                if (ex > 0) prodExpMap[matId] = prodExpMap.TryGetValue(matId, out var cEx) ? cEx + ex : ex;
                if (hi > 0) prodMaxMap[matId] = prodMaxMap.TryGetValue(matId, out var cHi) ? cHi + hi : hi;
                if (isStochastic) stochasticMatSet.Add(matId);
            }
            void AddCons(string matId, double amt)
            {
                if (amt <= 0 || string.IsNullOrEmpty(matId)) return;
                consMap[matId] = consMap.TryGetValue(matId, out var cur) ? cur + amt : amt;
            }
            void AddStaticProd(string matId, double amt)
            {
                if (amt <= 0 || string.IsNullOrEmpty(matId)) return;
                staticProd[matId] = staticProd.TryGetValue(matId, out var cur) ? cur + amt : amt;
            }
            void AddStaticCons(string matId, double amt)
            {
                if (amt <= 0 || string.IsNullOrEmpty(matId)) return;
                staticCons[matId] = staticCons.TryGetValue(matId, out var cur) ? cur + amt : amt;
            }
            void AddBom(string matId, double amt)
            {
                if (amt <= 0 || string.IsNullOrEmpty(matId)) return;
                bomMap[matId] = bomMap.TryGetValue(matId, out var cur) ? cur + amt : amt;
            }

            double powerProducedW = 0;
            double powerProducedPeakW = 0;
            double powerConsumedW = 0;
            double powerConsumedMinW = 0;
            double powerConsumedPeakW = 0;
            double baseHeatKdtu = 0;
            double potentialTurbineW = 0;

            bool hasSteamTurbine = false;
            double solidHandlingBuildings = 0;
            double totalCritters = 0;
            double totalPlants = 0;

            if (mod.ExtraBom != null)
            {
                foreach (var ex in mod.ExtraBom)
                    AddBom(ex.MaterialId, ex.AmountKg * pipeWireFactor);
            }

            // Collect external boundary preset flows (used ONLY as solver supply/demand boundary & progress tracking, never mutating real net flows)
            var presetInputByMat = new Dictionary<string, double>();
            var presetOutputByMat = new Dictionary<string, double>();
            if (mod.PresetFlows != null)
            {
                foreach (var pf in mod.PresetFlows)
                {
                    if (pf == null || string.IsNullOrEmpty(pf.MaterialId) || pf.AmountPerCycle <= 0) continue;
                    if (string.Equals(pf.Direction, "input", StringComparison.OrdinalIgnoreCase))
                        presetInputByMat[pf.MaterialId] = presetInputByMat.TryGetValue(pf.MaterialId, out var cur) ? cur + pf.AmountPerCycle : pf.AmountPerCycle;
                    else if (string.Equals(pf.Direction, "output", StringComparison.OrdinalIgnoreCase))
                        presetOutputByMat[pf.MaterialId] = presetOutputByMat.TryGetValue(pf.MaterialId, out var cur) ? cur + pf.AmountPerCycle : pf.AmountPerCycle;
                }
            }

            if (mod.Buildings != null)
            {
                foreach (var entry in mod.Buildings)
                {
                    if (entry.Count <= 0 || !bldMap.TryGetValue(entry.BuildingId, out var r))
                        continue;
                    if (r.Id == "steam_turbine" || r.Id == "steam_turbine_closed_loop" || r.Id == "steam_condenser_cycle")
                        hasSteamTurbine = true;

                    double ceilCount = Math.Ceiling(entry.Count);
                    if (r.Construction != null)
                    {
                        foreach (var c in r.Construction)
                            AddBom(c.MaterialId, c.AmountKg * ceilCount);
                    }
                }
            }

            // Critters are evaluated right after Plants, Geysers, and Manual Buildings so internal loop supply is visible to multi-diet resolution
            var critterSummary = new ModuleCritterSummary();

            // Plants
            bool spacedOutEnabled = enabledDlcs == null || enabledDlcs.Contains("spaced_out");
            if (mod.Plants != null)
            {
                foreach (var p in mod.Plants)
                {
                    if (p.Count <= 0 || !catalog.Plants.TryGetValue(p.PlantId, out var spec))
                        continue;
                    totalPlants += p.Count;

                    var pRates = ComputePlantEffectiveRates(
                        catalog,
                        spec,
                        p.Count,
                        p.Wild,
                        p.FlowerPot,
                        p.CritterBoost,
                        p.FarmerTouch,
                        p.Mutation,
                        spacedOutEnabled);

                    foreach (var inp in pRates.Inputs)
                    {
                        AddCons(inp.MaterialId, inp.AmountPerCycle);
                        AddStaticCons(inp.MaterialId, inp.AmountPerCycle);
                    }
                    foreach (var o in pRates.Outputs)
                    {
                        AddProd(o.MaterialId, o.AmountPerCycle);
                        AddStaticProd(o.MaterialId, o.AmountPerCycle);
                    }
                }
            }

            // Geysers
            double geotunerPowerW = 0;
            double geyserDrillAvgPowerW = 0;
            double geyserDrillPeakPowerW = 0;
            if (mod.Geysers != null)
            {
                foreach (var g in mod.Geysers)
                {
                    if (!IsGeyserVisibleForSave(g, currentSaveId))
                        continue;
                    if (!catalog.AllGeysers.TryGetValue(g.GeyserId, out var spec))
                        continue;

                    double count = Math.Max(1, g.Count);
                    int geotunerCount = Math.Max(0, Math.Min(5, g.GeotunerCount ?? 0));
                    double boostMult = 1.0 + 0.2 * geotunerCount;
                    var tunerProfile = GetGeotunerProfile(spec);
                    double tunedTempC = Math.Round(spec.OutputTempC + geotunerCount * tunerProfile.TempBoostPerTunerC, 1);

                    double erPeriod = Math.Max(1, g.EruptionPeriodSec);
                    double erDuty = Math.Min(1, Math.Max(0, g.EruptionDurationSec / erPeriod));
                    double totalPeriod = Math.Max(1, g.TotalPeriodCycles);
                    double actDuty = Math.Min(1, Math.Max(0, g.ActiveCycles / totalPeriod));

                    var drillSpec = spec.TwoStageDrill;
                    string stageMode = drillSpec != null ? (string.IsNullOrEmpty(g.FissureStageMode) ? "dual_cycle" : g.FissureStageMode) : null;
                    bool gasEnabled = drillSpec == null || stageMode != "drill_sulfur_only";
                    bool drillEnabled = drillSpec != null && stageMode != "gas_only";

                    double rawActiveAvgGs = g.EruptionRateGs * erDuty * count * boostMult;
                    double rawOverallAvgGs = rawActiveAvgGs * actDuty;
                    double overallAvgGs = gasEnabled ? rawOverallAvgGs : 0;
                    double overallKgPerCycle = (overallAvgGs * 600.0) / 1000.0;

                    var phaseRes = ColonyBalanceCalculator.ResolveGeyserPhaseOutputs(spec.OutputMaterialId, tunedTempC, overallKgPerCycle);
                    if (phaseRes.Outputs != null && phaseRes.Outputs.Count > 0)
                    {
                        foreach (var eff in phaseRes.Outputs)
                        {
                            if (eff.AmountPerCycle > 0)
                            {
                                AddProd(eff.MaterialId, eff.AmountPerCycle, outputTempC: tunedTempC);
                                AddStaticProd(eff.MaterialId, eff.AmountPerCycle);
                            }
                        }
                    }

                    if (drillEnabled && drillSpec != null)
                    {
                        double perOut = g.DrillOutputKgPerCycle.HasValue ? Math.Max(0, g.DrillOutputKgPerCycle.Value) : drillSpec.DefaultDrillOutputKgPerCycle;
                        double perIn = g.DrillInputKgPerCycle.HasValue ? Math.Max(0, g.DrillInputKgPerCycle.Value) : drillSpec.DefaultDrillInputKgPerCycle;
                        if (perOut * count > 0)
                        {
                            AddProd(drillSpec.DrillOutputMaterialId, perOut * count);
                            AddStaticProd(drillSpec.DrillOutputMaterialId, perOut * count);
                        }
                        if (perIn * count > 0)
                        {
                            AddCons(drillSpec.DrillInputMaterialId, perIn * count);
                            AddStaticCons(drillSpec.DrillInputMaterialId, perIn * count);
                        }
                        double drillPeak = drillSpec.DrillPeakPowerW * count;
                        double drillAvg = Math.Round(drillSpec.DrillPeakPowerW * (stageMode == "drill_sulfur_only" ? 1.0 : drillSpec.DefaultDrillDutyFraction) * count);
                        geyserDrillAvgPowerW += drillAvg;
                        geyserDrillPeakPowerW += drillPeak;
                    }

                    if (geotunerCount > 0 && gasEnabled)
                    {
                        double tunerCons = 30.0 * erDuty * actDuty * geotunerCount * count;
                        if (tunerCons > 0)
                        {
                            AddCons(tunerProfile.MaterialId, tunerCons);
                            AddStaticCons(tunerProfile.MaterialId, tunerCons);
                            geotunerPowerW += 120.0 * geotunerCount * count;
                        }
                    }

                    var steamOut = phaseRes.Outputs?.FirstOrDefault(o => o.MaterialId == "steam");
                    double extractableHeat = 0;
                    double estTurbineW = 0;
                    if (steamOut != null && steamOut.AmountPerCycle > 0 && tunedTempC >= 125.0)
                    {
                        double steamGs = (steamOut.AmountPerCycle * 1000.0) / 600.0;
                        extractableHeat = (steamGs * 4.179 * (tunedTempC - 95.0)) / 1000.0;
                        double rawW = (extractableHeat / SteamTurbineMaxHeatKdtu) * 850.0;
                        double maxCapW = (steamGs / 2000.0) * 850.0;
                        estTurbineW = tunedTempC > 200.0 ? Math.Min(rawW, maxCapW) : rawW;
                    }
                    else
                    {
                        double shc = catalog.AllMaterials.TryGetValue(spec.OutputMaterialId, out var gMat) && gMat.Shc > 0 ? gMat.Shc : 0.45;
                        double deltaT = tunedTempC > 130 ? tunedTempC - 125 : 0;
                        extractableHeat = (overallAvgGs * shc * deltaT) / 1000.0;
                        estTurbineW = extractableHeat > 0 ? (extractableHeat / SteamTurbineMaxHeatKdtu) * 850.0 : 0;
                    }
                    baseHeatKdtu += extractableHeat;
                    potentialTurbineW += estTurbineW;
                }
            }

            // PASS 1B: Manual non-logistics buildings (supporting single & concurrent multi-recipe slots)
            var slotSolverItems = new List<(string SlotKey, string EntryKey, BuildingEntry Entry, ResolvedBuildingSlot Slot, BuildingRecipe RawR, BuildingRecipe ExpR, BuildingRecipe YieldR, bool IsAuto, string Basis, string TargetMaterialId)>();
            var slotFinalDutyPct = new Dictionary<string, double>();
            var slotFinalRawPct = new Dictionary<string, double>();
            var slotFinalSuggestedPct = new Dictionary<string, double>();
            var slotFinalLimitingMat = new Dictionary<string, string>();
            var slotFinalBasis = new Dictionary<string, string>();
            var slotFinalTargetMat = new Dictionary<string, string>();

            if (mod.Buildings != null)
            {
                foreach (var entry in mod.Buildings)
                {
                    if (entry.Count <= 0 || !bldMap.TryGetValue(entry.BuildingId ?? "", out var primaryRawR) || primaryRawR.LogisticsSpec != null)
                        continue;

                    var slots = RecipeGroupingHelper.GetBuildingSlots(entry);
                    var resolved = new List<(string SlotKey, ResolvedBuildingSlot Slot, BuildingRecipe RawR, BuildingRecipe ExpR, BuildingRecipe YieldR, bool IsAuto, string Basis, string TargetMat)>();
                    bool anyAuto = false;
                    string entryKey = entry.InstanceId ?? "";

                    foreach (var sl in slots)
                    {
                        if (!bldMap.TryGetValue(sl.BuildingId ?? "", out var slRawR) || slRawR.LogisticsSpec != null)
                            continue;
                        if (IsStochasticBuilding(slRawR)) hasStochasticBuildings = true;
                        var proxy = sl.ToProxyEntry(entry);
                        var rExp = ResolveEffectiveRecipe(slRawR, proxy, "expected");
                        var rYld = ResolveEffectiveRecipe(slRawR, proxy, yieldMode);
                        string basis = (sl.AutoDutyFromFlow ?? false) ? ResolveEffectiveAutoDutyBasis(proxy, rExp) : null;
                        bool isAutoSlot = !string.IsNullOrEmpty(basis);
                        string targetMat = isAutoSlot ? ResolveEffectiveAutoDutyMaterialId(proxy, basis, rExp) : null;
                        if (isAutoSlot) anyAuto = true;
                        resolved.Add(($"{entryKey}::slot:{sl.Index}", sl, slRawR, rExp, rYld, isAutoSlot, basis, targetMat));
                    }

                    if (resolved.Count == 0) continue;

                    if (anyAuto)
                    {
                        foreach (var item in resolved)
                            slotSolverItems.Add((item.SlotKey, entryKey, entry, item.Slot, item.RawR, item.ExpR, item.YieldR, item.IsAuto, item.Basis, item.TargetMat));
                        continue;
                    }

                    // Purely manual machine (1 or N slots): apply proportional overload capping if raw sum > 100% (skip for unlimited phase-change)
                    bool allUnlimited = resolved.All(item => IsUnlimitedPhaseChange(item.YieldR));
                    double rawSum = 0;
                    foreach (var item in resolved)
                        rawSum += ClampBuildingDutyPct(item.Slot.UptimePercent, item.YieldR);
                    double overloadScale = (!allUnlimited && rawSum > 100.0) ? (100.0 / rawSum) : 1.0;
                    double mult = GetSupportMultiplier(catalog, bldMap, entry);
                    bool touchesSolid = false;

                    foreach (var item in resolved)
                    {
                        double rawPct = ClampBuildingDutyPct(item.Slot.UptimePercent, item.YieldR);
                        double effPct = rawPct * overloadScale;
                        slotFinalRawPct[item.SlotKey] = rawPct;
                        slotFinalDutyPct[item.SlotKey] = effPct;

                        double uptime = effPct / 100.0;
                        double activeScale = entry.Count * uptime;
                        double flowScale = activeScale * mult;

                        foreach (var inp in item.YieldR.Inputs)
                        {
                            AddCons(inp.MaterialId, inp.AmountPerCycle * flowScale);
                            AddStaticCons(inp.MaterialId, inp.AmountPerCycle * flowScale);
                            if (catalog.AllMaterials.TryGetValue(inp.MaterialId, out var m) && m.State == "solid") touchesSolid = true;
                        }
                        foreach (var o in item.ExpR.Outputs)
                        {
                            bool st = IsStochasticFlow(o);
                            double actAmt = ResolveStochasticFlowAmount(o, yieldMode) * flowScale;
                            double minAmt = ResolveStochasticFlowAmount(o, "conservative") * flowScale;
                            double expAmt = o.AmountPerCycle * flowScale;
                            double maxAmt = ResolveStochasticFlowAmount(o, "optimistic") * flowScale;
                            double? outTemp = o.OutputTempC ?? item.ExpR.OutputTempC ?? item.YieldR.OutputTempC;
                            AddProd(o.MaterialId, actAmt, minAmt, expAmt, maxAmt, st, outTemp);
                            AddStaticProd(o.MaterialId, expAmt);
                            if (catalog.AllMaterials.TryGetValue(o.MaterialId, out var m) && m.State == "solid") touchesSolid = true;
                        }
                        baseHeatKdtu += item.YieldR.HeatKdtu * activeScale + (item.YieldR.CoolantHeatKdtu ?? 0.0) * flowScale;
                    }
                    if (touchesSolid) solidHandlingBuildings += entry.Count;
                }
            }

            // Critters Pass 1 + Multi-Diet & Live-Prey Predation Resolver + Critters Pass 2
            var perCritterMetrics = new Dictionary<string, ComputedCritterMetrics>(StringComparer.Ordinal);
            var baselineProd = new Dictionary<string, double>(staticProd, StringComparer.Ordinal);
            var baselineCons = new Dictionary<string, double>(staticCons, StringComparer.Ordinal);
            void AddBaselineProd(string matId, double amt)
            {
                if (amt <= 0 || string.IsNullOrEmpty(matId)) return;
                baselineProd[matId] = baselineProd.TryGetValue(matId, out var cur) ? cur + amt : amt;
            }
            void AddBaselineCons(string matId, double amt)
            {
                if (amt <= 0 || string.IsNullOrEmpty(matId)) return;
                baselineCons[matId] = baselineCons.TryGetValue(matId, out var cur) ? cur + amt : amt;
            }
            void ApplyByproductsToBaseline(List<(string MaterialId, double Amount)> rawList, Dictionary<string, string> procOpts)
            {
                foreach (var item in rawList)
                {
                    if (item.Amount <= 0) continue;
                    string chosenId = null;
                    if (procOpts != null) procOpts.TryGetValue(item.MaterialId, out chosenId);
                    if (!string.IsNullOrEmpty(chosenId) && chosenId != "raw" &&
                        catalog.ByproductProcessors.TryGetValue(chosenId, out var proc) &&
                        proc.InputMaterialId == item.MaterialId)
                    {
                        if (proc.ExtraInputsPerKg != null)
                            foreach (var ex in proc.ExtraInputsPerKg)
                                AddBaselineCons(ex.MaterialId, item.Amount * ex.Ratio);
                        foreach (var o in proc.OutputsPerKg)
                            AddBaselineProd(o.MaterialId, item.Amount * o.Ratio);
                    }
                    else
                    {
                        AddBaselineProd(item.MaterialId, item.Amount);
                    }
                }
            }

            if (mod.Critters != null)
            {
                for (int ci = 0; ci < mod.Critters.Count; ci++)
                {
                    var c = mod.Critters[ci];
                    if (c == null || c.Count <= 0 || !catalog.Critters.TryGetValue(c.CritterId ?? "", out var spec))
                        continue;
                    string uid = string.IsNullOrEmpty(c.Uid) ? $"c-{ci}" : c.Uid;
                    totalCritters += c.Count;
                    var primaryDiet = spec.Diets.FirstOrDefault(d => d.Id == c.DietId) ?? spec.Diets.FirstOrDefault();
                    if (primaryDiet == null) continue;

                    double metaMult = ComputeCritterMetabolismMult(spec.IsAquatic, c.TameHappy, c.AquaticGroomed);
                    double scale = c.Count * metaMult;
                    var metrics = ComputeCritterMetricsForItem(
                        catalog, spec, c.Count, c.TameHappy, c.AquaticGroomed,
                        c.EggMode, c.IncubationBoost, c.SeaquineMilkMode, c.HappinessBonus ?? 0);
                    perCritterMetrics[uid] = metrics;

                    critterSummary.TotalTilesNeeded += metrics.TotalTilesNeeded;
                    critterSummary.TotalStables96 += metrics.RoomsNeeded96;
                    critterSummary.TotalEggsPerCycle += metrics.TotalEggsPerCycle;

                    if (metrics.MeatKgPerCycle > 0)
                        AddBaselineProd(metrics.MeatMaterialId, metrics.MeatKgPerCycle);
                    if (metrics.RawEggKgPerCycle > 0)
                        AddBaselineProd(metrics.ResolvedEggMode == "bin_heat_omelette" ? "omelette" : "raw_egg", metrics.RawEggKgPerCycle);
                    ApplyByproductsToBaseline(metrics.FixedRawByproducts, c.ProcessingOptions);

                    bool hasExtras = c.ExtraDiets != null && c.ExtraDiets.Any(ex => ex != null && !string.IsNullOrEmpty(ex.DietId) && ex.DietId != primaryDiet.Id);
                    if (!hasExtras)
                    {
                        if (primaryDiet.Input != null && primaryDiet.Input.AmountPerCycle > 0)
                            AddBaselineCons(primaryDiet.Input.MaterialId, primaryDiet.Input.AmountPerCycle * scale);
                        if (primaryDiet.Outputs != null && primaryDiet.Outputs.Count > 0)
                        {
                            var dietRaw = primaryDiet.Outputs.Select(o => (o.MaterialId, o.AmountPerCycle * scale)).ToList();
                            ApplyByproductsToBaseline(dietRaw, c.ProcessingOptions);
                        }
                    }
                }
            }
            critterSummary.TotalCritters = totalCritters;

            var availInternalSupply = new Dictionary<string, double>(StringComparer.Ordinal);
            foreach (var kv in baselineProd)
            {
                double consAmt = baselineCons.TryGetValue(kv.Key, out var cv) ? cv : 0;
                double netAvail = Math.Max(0, kv.Value - consAmt);
                if (netAvail > 1e-6) availInternalSupply[kv.Key] = netAvail;
            }

            var livePredationResult = LivePredationResolver.Resolve(
                catalog,
                mod.Critters,
                perCritterMetrics,
                mod.Plants,
                availInternalSupply,
                spacedOutEnabled);

            void AddCritterMeatSummaryStat(string matId, double kg)
            {
                if (kg <= 0) return;
                if (matId == "meat") critterSummary.MeatKgPerCycle += kg;
                else if (matId == "pacu_fillet") critterSummary.PacuFilletKgPerCycle += kg;
                else if (matId == "shellfish_meat") critterSummary.ShellfishMeatKgPerCycle += kg;
                else if (matId == "prehistoric_pacu_fillet") critterSummary.PrehistoricPacuFilletKgPerCycle += kg;
                else if (matId == "tough_meat") critterSummary.ToughMeatKgPerCycle += kg;
                else critterSummary.SquidMeatKgPerCycle += kg;
            }

            if (mod.Critters != null)
            {
                for (int ci = 0; ci < mod.Critters.Count; ci++)
                {
                    var c = mod.Critters[ci];
                    if (c == null || c.Count <= 0 || !catalog.Critters.TryGetValue(c.CritterId ?? "", out var spec))
                        continue;
                    string uid = string.IsNullOrEmpty(c.Uid) ? $"c-{ci}" : c.Uid;
                    if (!perCritterMetrics.TryGetValue(uid, out var metrics) ||
                        !livePredationResult.DietBreakdowns.TryGetValue(uid, out var breakdown))
                        continue;

                    if (metrics.MeatKgPerCycle > 0)
                    {
                        AddProd(metrics.MeatMaterialId, metrics.MeatKgPerCycle);
                        AddStaticProd(metrics.MeatMaterialId, metrics.MeatKgPerCycle);
                        AddCritterMeatSummaryStat(metrics.MeatMaterialId, metrics.MeatKgPerCycle);
                    }
                    if (metrics.RawEggKgPerCycle > 0)
                    {
                        string eggMatId = metrics.ResolvedEggMode == "bin_heat_omelette" ? "omelette" : "raw_egg";
                        AddProd(eggMatId, metrics.RawEggKgPerCycle);
                        AddStaticProd(eggMatId, metrics.RawEggKgPerCycle);
                        critterSummary.RawEggKgPerCycle += metrics.RawEggKgPerCycle;
                    }

                    var rawByproducts = new List<(string MaterialId, double Amount)>();
                    foreach (var slot in breakdown.Slots)
                    {
                        if (slot.EffectiveScale <= 1e-6) continue;
                        if (slot.Diet.Input != null && slot.Diet.Input.AmountPerCycle > 0)
                        {
                            AddCons(slot.Diet.Input.MaterialId, slot.Diet.Input.AmountPerCycle * slot.EffectiveScale);
                            AddStaticCons(slot.Diet.Input.MaterialId, slot.Diet.Input.AmountPerCycle * slot.EffectiveScale);
                        }
                        if (slot.Diet.Outputs != null)
                        {
                            double outMult = slot.OutputMultiplier > 0 ? slot.OutputMultiplier : 1.0;
                            foreach (var o in slot.Diet.Outputs)
                                rawByproducts.Add((o.MaterialId, o.AmountPerCycle * slot.EffectiveScale * outMult));
                        }
                    }
                    if (metrics.FixedRawByproducts != null && metrics.FixedRawByproducts.Count > 0)
                        rawByproducts.AddRange(metrics.FixedRawByproducts);

                    foreach (var item in rawByproducts)
                    {
                        if (item.Amount <= 0) continue;
                        string chosenId = null;
                        if (c.ProcessingOptions != null)
                            c.ProcessingOptions.TryGetValue(item.MaterialId, out chosenId);

                        if (!string.IsNullOrEmpty(chosenId) && chosenId != "raw" &&
                            catalog.ByproductProcessors.TryGetValue(chosenId, out var proc) &&
                            proc.InputMaterialId == item.MaterialId)
                        {
                            if (proc.ExtraInputsPerKg != null)
                            {
                                foreach (var ex in proc.ExtraInputsPerKg)
                                {
                                    AddCons(ex.MaterialId, item.Amount * ex.Ratio);
                                    AddStaticCons(ex.MaterialId, item.Amount * ex.Ratio);
                                }
                            }
                            foreach (var o in proc.OutputsPerKg)
                            {
                                double outAmt = item.Amount * o.Ratio;
                                AddProd(o.MaterialId, outAmt);
                                AddStaticProd(o.MaterialId, outAmt);
                                if (o.MaterialId == "egg_shell")
                                    critterSummary.EggShellKgPerCycle += outAmt;
                            }
                        }
                        else
                        {
                            AddProd(item.MaterialId, item.Amount);
                            AddStaticProd(item.MaterialId, item.Amount);
                            if (item.MaterialId == "egg_shell")
                                critterSummary.EggShellKgPerCycle += item.Amount;
                        }
                    }
                }
            }

            foreach (var ov in livePredationResult.OverflowMeatFlows)
            {
                if (ov.AmountPerCycle <= 1e-6) continue;
                AddProd(ov.MaterialId, ov.AmountPerCycle);
                AddStaticProd(ov.MaterialId, ov.AmountPerCycle);
                AddCritterMeatSummaryStat(ov.MaterialId, ov.AmountPerCycle);
            }

            // PASS 1C: Bidirectional supply/demand auto-duty non-logistics slots (with adaptive damping & joint per-machine <= 100% overload capping)
            const int MaxFlowSolverIterations = 30;
            const double FlowConvergenceEps = 1e-4;
            int solverIterations = 0;
            bool solverConverged = true;
            bool solverDamped = false;
            double solverMaxResidualPct = 0.0;
            var oscillatingSlotKeySet = new HashSet<string>();

            if (slotSolverItems.Count > 0)
            {
                var totalSupplyAutoFullDemand = new Dictionary<string, double>();
                var totalDemandAutoFullSupply = new Dictionary<string, double>();
                var itemsByEntry = new Dictionary<string, List<int>>();

                for (int idx = 0; idx < slotSolverItems.Count; idx++)
                {
                    var item = slotSolverItems[idx];
                    if (!itemsByEntry.TryGetValue(item.EntryKey, out var idxList))
                    {
                        idxList = new List<int>();
                        itemsByEntry[item.EntryKey] = idxList;
                    }
                    idxList.Add(idx);

                    double initRaw = item.IsAuto ? 0 : ClampBuildingDutyPct(item.Slot.UptimePercent, item.YieldR);
                    slotFinalDutyPct[item.SlotKey] = initRaw;
                    slotFinalRawPct[item.SlotKey] = initRaw;
                    if (item.IsAuto)
                    {
                        slotFinalSuggestedPct[item.SlotKey] = 0;
                        slotFinalBasis[item.SlotKey] = item.Basis;
                        slotFinalTargetMat[item.SlotKey] = item.TargetMaterialId;
                        double mult = GetSupportMultiplier(catalog, bldMap, item.Entry);
                        if (item.Basis == "supply")
                        {
                            foreach (var inp in item.ExpR.Inputs)
                            {
                                if (!string.IsNullOrEmpty(item.TargetMaterialId) && inp.MaterialId != item.TargetMaterialId) continue;
                                double fullDemand = inp.AmountPerCycle * item.Entry.Count * mult;
                                if (fullDemand > 0)
                                    totalSupplyAutoFullDemand[inp.MaterialId] = totalSupplyAutoFullDemand.TryGetValue(inp.MaterialId, out var cur) ? cur + fullDemand : fullDemand;
                            }
                        }
                        else
                        {
                            foreach (var o in item.ExpR.Outputs)
                            {
                                if (!string.IsNullOrEmpty(item.TargetMaterialId) && o.MaterialId != item.TargetMaterialId) continue;
                                double fullSupply = o.AmountPerCycle * item.Entry.Count * mult;
                                if (fullSupply > 0)
                                    totalDemandAutoFullSupply[o.MaterialId] = totalDemandAutoFullSupply.TryGetValue(o.MaterialId, out var cur) ? cur + fullSupply : fullSupply;
                            }
                        }
                    }
                }

                var solverStaticProd = new Dictionary<string, double>(staticProd);
                foreach (var kv in presetInputByMat)
                    solverStaticProd[kv.Key] = solverStaticProd.TryGetValue(kv.Key, out var cur) ? cur + kv.Value : kv.Value;
                var solverStaticCons = new Dictionary<string, double>(staticCons);
                foreach (var kv in presetOutputByMat)
                    solverStaticCons[kv.Key] = solverStaticCons.TryGetValue(kv.Key, out var cur) ? cur + kv.Value : kv.Value;

                double dampingAlpha = 1.0;
                double prevMaxDelta = double.PositiveInfinity;
                var prevDeltaBySlot = new Dictionary<string, double>();
                solverConverged = false;

                for (int iter = 0; iter < MaxFlowSolverIterations; iter++)
                {
                    solverIterations = iter + 1;
                    var currentProd = new Dictionary<string, double>(solverStaticProd);
                    var currentCons = new Dictionary<string, double>(solverStaticCons);
                    var participatingSupplyCons = new Dictionary<string, double>();
                    var participatingDemandProd = new Dictionary<string, double>();
                    var selfProd = new Dictionary<string, Dictionary<string, double>>();
                    var selfCons = new Dictionary<string, Dictionary<string, double>>();

                    foreach (var item in slotSolverItems)
                    {
                        double dutyFrac = slotFinalDutyPct[item.SlotKey] / 100.0;
                        double flowScale = item.Entry.Count * dutyFrac * GetSupportMultiplier(catalog, bldMap, item.Entry);
                        var smP = new Dictionary<string, double>();
                        foreach (var o in item.ExpR.Outputs)
                        {
                            double amt = o.AmountPerCycle * flowScale;
                            if (amt > 0)
                            {
                                currentProd[o.MaterialId] = currentProd.TryGetValue(o.MaterialId, out var cp) ? cp + amt : amt;
                                smP[o.MaterialId] = smP.TryGetValue(o.MaterialId, out var sp) ? sp + amt : amt;
                                if (item.IsAuto && item.Basis == "demand" && (string.IsNullOrEmpty(item.TargetMaterialId) || item.TargetMaterialId == o.MaterialId))
                                    participatingDemandProd[o.MaterialId] = participatingDemandProd.TryGetValue(o.MaterialId, out var pdp) ? pdp + amt : amt;
                            }
                        }
                        selfProd[item.SlotKey] = smP;

                        var smC = new Dictionary<string, double>();
                        foreach (var inp in item.ExpR.Inputs)
                        {
                            double amt = inp.AmountPerCycle * flowScale;
                            if (amt > 0)
                            {
                                currentCons[inp.MaterialId] = currentCons.TryGetValue(inp.MaterialId, out var cc) ? cc + amt : amt;
                                smC[inp.MaterialId] = smC.TryGetValue(inp.MaterialId, out var sc) ? sc + amt : amt;
                                if (item.IsAuto && item.Basis == "supply" && (string.IsNullOrEmpty(item.TargetMaterialId) || item.TargetMaterialId == inp.MaterialId))
                                    participatingSupplyCons[inp.MaterialId] = participatingSupplyCons.TryGetValue(inp.MaterialId, out var psc) ? psc + amt : amt;
                            }
                        }
                        selfCons[item.SlotKey] = smC;
                    }

                    var nextRawBySlot = new Dictionary<string, double>();
                    foreach (var item in slotSolverItems)
                    {
                        if (!item.IsAuto)
                        {
                            double manRaw = ClampBuildingDutyPct(item.Slot.UptimePercent, item.YieldR);
                            nextRawBySlot[item.SlotKey] = manRaw;
                            slotFinalRawPct[item.SlotKey] = manRaw;
                            continue;
                        }

                        double mult = GetSupportMultiplier(catalog, bldMap, item.Entry);
                        var smP = selfProd[item.SlotKey];
                        var smC = selfCons[item.SlotKey];
                        double? chosenRatio = null;
                        string limMat = item.TargetMaterialId;

                        if (item.Basis == "supply")
                        {
                            foreach (var inp in item.ExpR.Inputs)
                            {
                                if (!string.IsNullOrEmpty(item.TargetMaterialId) && inp.MaterialId != item.TargetMaterialId) continue;
                                double fullDemand = inp.AmountPerCycle * item.Entry.Count * mult;
                                if (fullDemand <= 0) continue;
                                double selfOut = smP.TryGetValue(inp.MaterialId, out var so) ? so : 0;
                                double totalP = currentProd.TryGetValue(inp.MaterialId, out var tp) ? tp : 0;
                                double otherProd = Math.Max(0, totalP - selfOut);
                                if (string.IsNullOrEmpty(item.TargetMaterialId) && otherProd <= 1e-6) continue;

                                double curC = currentCons.TryGetValue(inp.MaterialId, out var cc) ? cc : 0;
                                double partC = participatingSupplyCons.TryGetValue(inp.MaterialId, out var pc) ? pc : 0;
                                double nonCompeteCons = Math.Max(0, curC - partC);
                                double netAvail = Math.Max(0, otherProd - nonCompeteCons);
                                double totDem = totalSupplyAutoFullDemand.TryGetValue(inp.MaterialId, out var td) ? td : fullDemand;
                                double ratioPct = totDem > 0 ? (netAvail / totDem) * 100.0 : 0;
                                if (!chosenRatio.HasValue || ratioPct < chosenRatio.Value)
                                {
                                    chosenRatio = ratioPct;
                                    limMat = inp.MaterialId;
                                }
                            }
                        }
                        else
                        {
                            foreach (var o in item.ExpR.Outputs)
                            {
                                if (!string.IsNullOrEmpty(item.TargetMaterialId) && o.MaterialId != item.TargetMaterialId) continue;
                                double fullSupply = o.AmountPerCycle * item.Entry.Count * mult;
                                if (fullSupply <= 0) continue;
                                double selfIn = smC.TryGetValue(o.MaterialId, out var si) ? si : 0;
                                double totalC = currentCons.TryGetValue(o.MaterialId, out var tc) ? tc : 0;
                                double otherCons = Math.Max(0, totalC - selfIn);
                                if (string.IsNullOrEmpty(item.TargetMaterialId) && otherCons <= 1e-6) continue;

                                double curP = currentProd.TryGetValue(o.MaterialId, out var cp) ? cp : 0;
                                double partP = participatingDemandProd.TryGetValue(o.MaterialId, out var pp) ? pp : 0;
                                double nonCompeteProd = Math.Max(0, curP - partP);
                                double netNeeded = Math.Max(0, otherCons - nonCompeteProd);
                                double totSup = totalDemandAutoFullSupply.TryGetValue(o.MaterialId, out var ts) ? ts : fullSupply;
                                double ratioPct = totSup > 0 ? (netNeeded / totSup) * 100.0 : 0;
                                if (!chosenRatio.HasValue || ratioPct > chosenRatio.Value)
                                {
                                    chosenRatio = ratioPct;
                                    limMat = o.MaterialId;
                                }
                            }
                        }

                        double suggested = Math.Max(0, chosenRatio ?? 0);
                        slotFinalSuggestedPct[item.SlotKey] = suggested;
                        slotFinalRawPct[item.SlotKey] = suggested;
                        nextRawBySlot[item.SlotKey] = suggested;
                        if (limMat != null)
                            slotFinalLimitingMat[item.SlotKey] = limMat;
                        else
                            slotFinalLimitingMat.Remove(item.SlotKey);
                    }

                    // Compute capped target per machine and detect 2-cycle sign-flip oscillations
                    var cappedTargetByKey = new Dictionary<string, double>();
                    double rawMaxDelta = 0.0;
                    bool signFlipDetected = false;

                    foreach (var kv in itemsByEntry)
                    {
                        var idxs = kv.Value;
                        bool allUnlimited = true;
                        double rawSum = 0.0;
                        foreach (int idx in idxs)
                        {
                            var item = slotSolverItems[idx];
                            if (!IsUnlimitedPhaseChange(item.ExpR)) allUnlimited = false;
                            rawSum += Math.Max(0.0, nextRawBySlot[item.SlotKey]);
                        }
                        double scale = (!allUnlimited && rawSum > 100.0) ? (100.0 / rawSum) : 1.0;

                        foreach (int idx in idxs)
                        {
                            var item = slotSolverItems[idx];
                            double clamped = Math.Max(0.0, nextRawBySlot[item.SlotKey]) * scale;
                            cappedTargetByKey[item.SlotKey] = clamped;
                            double prev = slotFinalDutyPct[item.SlotKey];
                            double signedDelta = clamped - prev;
                            rawMaxDelta = Math.Max(rawMaxDelta, Math.Abs(signedDelta));

                            if (iter >= 2 && prevDeltaBySlot.TryGetValue(item.SlotKey, out var prevSigned) && signedDelta * prevSigned < -1e-3)
                            {
                                signFlipDetected = true;
                                oscillatingSlotKeySet.Add(item.SlotKey);
                            }
                        }
                    }

                    // Engage adaptive under-relaxation damping only if oscillation or stalled residual is detected
                    if (rawMaxDelta >= FlowConvergenceEps && (signFlipDetected || (iter >= 4 && rawMaxDelta >= prevMaxDelta * 0.96)))
                    {
                        solverDamped = true;
                        dampingAlpha = dampingAlpha > 0.66 ? 0.65 : Math.Max(0.4, dampingAlpha * 0.85);
                    }

                    double appliedMaxDelta = 0.0;
                    foreach (var item in slotSolverItems)
                    {
                        string key = item.SlotKey;
                        double prev = slotFinalDutyPct[key];
                        double target = cappedTargetByKey.TryGetValue(key, out var tv) ? tv : prev;
                        double nextVal = dampingAlpha < 0.999 ? prev + (target - prev) * dampingAlpha : target;
                        double stepDelta = nextVal - prev;
                        prevDeltaBySlot[key] = stepDelta;
                        appliedMaxDelta = Math.Max(appliedMaxDelta, Math.Abs(stepDelta));
                        slotFinalDutyPct[key] = nextVal;
                    }

                    solverMaxResidualPct = rawMaxDelta;
                    prevMaxDelta = rawMaxDelta;

                    if (rawMaxDelta < FlowConvergenceEps || (solverDamped && appliedMaxDelta < FlowConvergenceEps * 0.5))
                    {
                        solverConverged = true;
                        break;
                    }
                }

                // Commit converged flows and heat
                var solidCountedEntries = new HashSet<string>();
                foreach (var item in slotSolverItems)
                {
                    double uptime = slotFinalDutyPct[item.SlotKey] / 100.0;
                    double mult = GetSupportMultiplier(catalog, bldMap, item.Entry);
                    double activeScale = item.Entry.Count * uptime;
                    double flowScale = activeScale * mult;
                    bool touchesSolid = false;
                    foreach (var inp in item.ExpR.Inputs)
                    {
                        AddCons(inp.MaterialId, inp.AmountPerCycle * flowScale);
                        if (catalog.AllMaterials.TryGetValue(inp.MaterialId, out var m) && m.State == "solid") touchesSolid = true;
                    }
                    foreach (var o in item.ExpR.Outputs)
                    {
                        bool st = IsStochasticFlow(o);
                        double actAmt = ResolveStochasticFlowAmount(o, yieldMode) * flowScale;
                        double minAmt = ResolveStochasticFlowAmount(o, "conservative") * flowScale;
                        double expAmt = o.AmountPerCycle * flowScale;
                        double maxAmt = ResolveStochasticFlowAmount(o, "optimistic") * flowScale;
                        double? outTemp = o.OutputTempC ?? item.ExpR.OutputTempC;
                        AddProd(o.MaterialId, actAmt, minAmt, expAmt, maxAmt, st, outTemp);
                        if (catalog.AllMaterials.TryGetValue(o.MaterialId, out var m) && m.State == "solid") touchesSolid = true;
                    }
                    if (touchesSolid && solidCountedEntries.Add(item.EntryKey))
                        solidHandlingBuildings += item.Entry.Count;
                    baseHeatKdtu += item.ExpR.HeatKdtu * activeScale + (item.ExpR.CoolantHeatKdtu ?? 0.0) * flowScale;
                }
            }

            // Medium transport workloads
            double gasFlow = 0, liquidFlow = 0, solidIn = 0, solidOut = 0;
            var allMatIds = new HashSet<string>(prodMap.Keys);
            allMatIds.UnionWith(consMap.Keys);

            foreach (var matId in allMatIds)
            {
                if (!catalog.AllMaterials.TryGetValue(matId, out var mat)) continue;
                if (!string.IsNullOrEmpty(mat.UnitType) && mat.UnitType != "mass") continue;

                double prod = prodMap.TryGetValue(matId, out var pVal) ? pVal : 0;
                double cons = consMap.TryGetValue(matId, out var cVal) ? cVal : 0;

                if (mat.State == "gas")
                {
                    if (matId == "steam" && hasSteamTurbine) continue;
                    double move = Math.Max(prod, cons);
                    if (move > 0.01) gasFlow += move;
                }
                else if (mat.State == "liquid")
                {
                    double move = Math.Max(prod, cons);
                    if (move > 0.01) liquidFlow += move;
                }
                else if (mat.State == "solid")
                {
                    solidIn += cons;
                    solidOut += prod;
                }
            }
            double solidTotal = solidIn + solidOut;

            // Installed logistics capacities
            double instGasCap = 0, instGasCount = 0, instGasPeakW = 0;
            double instLiqCap = 0, instLiqCount = 0, instLiqPeakW = 0;
            double instLoadCap = 0, instLoadCount = 0, instLoadPeakW = 0;
            double instSweepCount = 0, instSweepPeakW = 0;

            if (mod.Buildings != null)
            {
                foreach (var entry in mod.Buildings)
                {
                    if (entry.Count <= 0 || !bldMap.TryGetValue(entry.BuildingId, out var r) || r.LogisticsSpec == null)
                        continue;
                    var spec = r.LogisticsSpec;
                    double cap = (spec.MaxThroughputKgPerCycle ?? 0) * entry.Count;
                    double peakW = Math.Max(0, r.PowerW) * entry.Count;
                    if (spec.Medium == "gas" && spec.Role == "pump")
                    {
                        instGasCap += cap; instGasCount += entry.Count; instGasPeakW += peakW;
                    }
                    else if (spec.Medium == "liquid" && spec.Role == "pump")
                    {
                        instLiqCap += cap; instLiqCount += entry.Count; instLiqPeakW += peakW;
                    }
                    else if (spec.Medium == "solid" && spec.Role == "loader")
                    {
                        instLoadCap += cap; instLoadCount += entry.Count; instLoadPeakW += peakW;
                    }
                    else if (spec.Medium == "solid" && spec.Role == "sweeper")
                    {
                        instSweepCount += entry.Count; instSweepPeakW += peakW;
                    }
                }
            }

            double estSweeperTrips = (solidTotal > 0 ? Math.Max(1, solidTotal / 180.0) : 0)
                + totalCritters * 1.8
                + totalPlants * 0.4;
            double totalSweeperActiveSec = estSweeperTrips * 2.8;

            // PASS 2: Per-building power & logistics heat (supporting single & concurrent multi-recipe slots)
            double logisticsHeatKdtu = 0;
            var buildingDetails = new Dictionary<string, BuildingRuntimeDetail>();
            if (mod.Buildings != null)
            {
                foreach (var entry in mod.Buildings)
                {
                    if (entry.Count <= 0 || !bldMap.TryGetValue(entry.BuildingId ?? "", out var rawR))
                        continue;

                    var slots = RecipeGroupingHelper.GetBuildingSlots(entry);
                    string entryKey = entry.InstanceId ?? "";

                    // Multi-recipe physical machine aggregation
                    if (slots.Count > 1 && rawR.LogisticsSpec == null)
                    {
                        var slotDetails = new List<BuildingSlotRuntimeDetail>();
                        double rawTotalDemandPct = 0;
                        double effTotalDutyPct = 0;
                        double maxSlotPeakUnitW = 0;
                        double totalAvgSignedW = 0;
                        double totalHeatKdtu = 0;
                        bool anyAuto = false;
                        bool anyStochastic = false;
                        bool allUnlimitedMulti = true;

                        foreach (var sl in slots)
                        {
                            if (!bldMap.TryGetValue(sl.BuildingId ?? "", out var slRawR))
                                continue;
                            if (IsStochasticBuilding(slRawR)) anyStochastic = true;
                            var proxy = sl.ToProxyEntry(entry);
                            var slR = ResolveEffectiveRecipe(slRawR, proxy);
                            if (!IsUnlimitedPhaseChange(slR)) allUnlimitedMulti = false;
                            string sk = $"{entryKey}::slot:{sl.Index}";

                            double slRaw = slotFinalRawPct.TryGetValue(sk, out var rVal)
                                ? rVal
                                : ClampBuildingDutyPct(sl.UptimePercent, slR);
                            double slEff = slotFinalDutyPct.TryGetValue(sk, out var eVal)
                                ? eVal
                                : slRaw;
                            bool slAuto = (sl.AutoDutyFromFlow ?? false) && slotFinalBasis.ContainsKey(sk);
                            if (slAuto) anyAuto = true;
                            string slBasis = slotFinalBasis.TryGetValue(sk, out var bVal)
                                ? bVal
                                : ResolveEffectiveAutoDutyBasis(proxy, slR);
                            string slTargetMat = slotFinalTargetMat.TryGetValue(sk, out var tmVal)
                                ? tmVal
                                : ResolveEffectiveAutoDutyMaterialId(proxy, slBasis, slR);
                            double? slSug = slotFinalSuggestedPct.TryGetValue(sk, out var sgVal) ? (double?)sgVal : null;
                            string slLim = slotFinalLimitingMat.TryGetValue(sk, out var lmVal) ? lmVal : null;

                            double slAvgSignedW = slR.PowerW * entry.Count * (slEff / 100.0);
                            double slHeat = slR.HeatKdtu * entry.Count * (slEff / 100.0);
                            maxSlotPeakUnitW = Math.Max(maxSlotPeakUnitW, Math.Abs(slR.PowerW));
                            totalAvgSignedW += slAvgSignedW;
                            totalHeatKdtu += slHeat;
                            rawTotalDemandPct += slRaw;
                            effTotalDutyPct += slEff;

                            slotDetails.Add(new BuildingSlotRuntimeDetail
                            {
                                SlotIndex = sl.Index,
                                BuildingId = sl.BuildingId,
                                RawDemandPct = slRaw,
                                EffectiveDutyPct = slEff,
                                AutoDutyActive = slAuto,
                                AutoDutyMode = slAuto ? slBasis : null,
                                AutoDutyBasis = slBasis,
                                AutoDutyTargetMaterialId = slTargetMat,
                                FlowSuggestedDutyPct = slSug,
                                LimitingMaterialId = slLim,
                                AvgPowerW = Math.Abs(slAvgSignedW),
                                EffectiveHeatKdtu = slHeat
                            });
                        }

                        bool isGenMulti = totalAvgSignedW < -1e-6 || (Math.Abs(totalAvgSignedW) <= 1e-6 && rawR.PowerW < 0);
                        double peakWMulti = maxSlotPeakUnitW * entry.Count;
                        double avgWMulti = Math.Abs(totalAvgSignedW);
                        double minWMulti = effTotalDutyPct < 95 ? 0 : peakWMulti;
                        bool overloadedMulti = !allUnlimitedMulti && rawTotalDemandPct > 100.5;
                        double overloadScaleMulti = (!allUnlimitedMulti && rawTotalDemandPct > 100.0) ? (100.0 / rawTotalDemandPct) : 1.0;
                        int recCountMulti = overloadedMulti
                            ? Math.Max((int)Math.Ceiling(entry.Count) + 1, (int)Math.Ceiling(entry.Count * (rawTotalDemandPct / 100.0) - 1e-6))
                            : (int)Math.Ceiling(entry.Count);
                        string overloadReasonMulti = overloadedMulti
                            ? $"同机多条配方需求效率合计 {Math.Round(rawTotalDemandPct)}%（已按比例限产至 100%），建议增配至 {recCountMulti} 台"
                            : null;

                        if (!string.IsNullOrEmpty(entryKey))
                        {
                            buildingDetails[entryKey] = new BuildingRuntimeDetail
                            {
                                EffectiveDutyPct = allUnlimitedMulti ? effTotalDutyPct : Math.Min(100.0, effTotalDutyPct),
                                RawTotalDemandPct = rawTotalDemandPct,
                                OverloadScale = overloadScaleMulti,
                                AutoDutyActive = anyAuto,
                                AutoDutyMode = anyAuto ? "supply" : null,
                                FlowSuggestedDutyPct = rawTotalDemandPct,
                                Overloaded = overloadedMulti,
                                RecommendedCount = recCountMulti,
                                OverloadReason = overloadReasonMulti,
                                AvgPowerW = avgWMulti,
                                PeakPowerW = peakWMulti,
                                EffectiveHeatKdtu = totalHeatKdtu,
                                IsGenerator = isGenMulti,
                                IsUnlimitedPhaseChange = allUnlimitedMulti,
                                IsStochastic = anyStochastic,
                                SlotDetails = slotDetails
                            };
                        }

                        if (isGenMulti)
                        {
                            powerProducedW += avgWMulti;
                            powerProducedPeakW += peakWMulti;
                        }
                        else
                        {
                            powerConsumedW += avgWMulti;
                            powerConsumedMinW += minWMulti;
                            powerConsumedPeakW += peakWMulti;
                        }
                        continue;
                    }

                    // Single-recipe building (exact original logic)
                    var r = ResolveEffectiveRecipe(rawR, entry);
                    bool isGen = r.PowerW < 0;
                    double peakW = Math.Abs(r.PowerW) * entry.Count;
                    var spec = r.LogisticsSpec;
                    double? flowSuggested = null;
                    bool autoActive = false;
                    string autoMode = null;

                    bool unlimitedPhase = IsUnlimitedPhaseChange(r);
                    string limitingMatId = null;
                    string conflictHint = null;

                    string autoBasis = null;
                    string autoTargetMat = null;
                    double? demandSuggested = null;
                    string demandLimMat = null;
                    string primarySlotKey = $"{entryKey}::slot:0";

                    if (spec != null)
                    {
                        if (spec.Medium == "gas" && spec.Role == "pump")
                            flowSuggested = instGasCap > 0 ? (gasFlow / instGasCap) * 100.0 : 0;
                        else if (spec.Medium == "gas" && (spec.Role == "filter" || spec.Role == "shutoff"))
                            flowSuggested = ((spec.MaxThroughputKgPerCycle ?? 600) * entry.Count) > 0 ? (gasFlow / ((spec.MaxThroughputKgPerCycle ?? 600) * entry.Count)) * 100.0 : 0;
                        else if (spec.Medium == "liquid" && spec.Role == "pump")
                            flowSuggested = instLiqCap > 0 ? (liquidFlow / instLiqCap) * 100.0 : 0;
                        else if (spec.Medium == "liquid" && (spec.Role == "filter" || spec.Role == "shutoff"))
                            flowSuggested = ((spec.MaxThroughputKgPerCycle ?? 6000) * entry.Count) > 0 ? (liquidFlow / ((spec.MaxThroughputKgPerCycle ?? 6000) * entry.Count)) * 100.0 : 0;
                        else if (spec.Medium == "solid" && spec.Role == "loader")
                            flowSuggested = instLoadCap > 0 ? (solidTotal / instLoadCap) * 100.0 : 0;
                        else if (spec.Medium == "solid" && (spec.Role == "filter" || spec.Role == "shutoff"))
                            flowSuggested = ((spec.MaxThroughputKgPerCycle ?? 12000) * entry.Count) > 0 ? (solidTotal / ((spec.MaxThroughputKgPerCycle ?? 12000) * entry.Count)) * 100.0 : 0;
                        else if (spec.Medium == "solid" && spec.Role == "sweeper")
                        {
                            double rawPct = instSweepCount > 0 ? (totalSweeperActiveSec / 600.0) * 100.0 / instSweepCount : 0;
                            flowSuggested = estSweeperTrips > 0 ? Math.Min(85, Math.Max(4, rawPct)) : 0;
                        }
                        else if (spec.Medium == "thermal" && spec.Role == "cooling")
                        {
                            double heatCap = r.Id == "thermo_aquatuner" ? 585.06 : 33.6;
                            flowSuggested = baseHeatKdtu > 0 ? (baseHeatKdtu / (heatCap * entry.Count)) * 100.0 : Math.Round(r.DefaultUptime * 100.0);
                        }

                        if ((entry.AutoDutyFromFlow ?? false) && flowSuggested.HasValue)
                        {
                            autoActive = true;
                            autoMode = "logistics";
                        }
                    }
                    else if ((r.Inputs != null && r.Inputs.Count > 0) || (r.Outputs != null && r.Outputs.Count > 0))
                    {
                        autoBasis = ResolveEffectiveAutoDutyBasis(entry, r);
                        autoTargetMat = ResolveEffectiveAutoDutyMaterialId(entry, autoBasis, r);

                        if ((entry.AutoDutyFromFlow ?? false) && slotFinalSuggestedPct.TryGetValue(primarySlotKey, out var sPct))
                        {
                            string resBasis = slotFinalBasis.TryGetValue(primarySlotKey, out var rb) ? rb : (autoBasis ?? "supply");
                            flowSuggested = sPct;
                            autoActive = true;
                            autoMode = resBasis;
                            autoBasis = resBasis;
                            if (slotFinalTargetMat.TryGetValue(primarySlotKey, out var rt))
                                autoTargetMat = rt;
                            if (slotFinalLimitingMat.TryGetValue(primarySlotKey, out var sLim))
                                limitingMatId = sLim;
                            if (resBasis == "demand")
                            {
                                demandSuggested = sPct;
                                demandLimMat = limitingMatId;
                            }
                        }
                        else
                        {
                            double mult = GetSupportMultiplier(catalog, bldMap, entry);
                            double curFlowScale = entry.Count * (ClampBuildingDutyPct(entry.UptimePercent, r) / 100.0) * mult;

                            double? minRatioPct = null;
                            string limInMat = null;
                            if (r.Inputs != null && r.Inputs.Count > 0)
                            {
                                string targetIn = autoBasis == "supply" ? autoTargetMat : null;
                                foreach (var inp in r.Inputs)
                                {
                                    if (!string.IsNullOrEmpty(targetIn) && inp.MaterialId != targetIn) continue;
                                    double fullDemand = inp.AmountPerCycle * entry.Count * mult;
                                    if (fullDemand <= 0) continue;
                                    double selfOut = (r.Outputs ?? new List<ResourceFlow>())
                                        .Where(o => o.MaterialId == inp.MaterialId)
                                        .Sum(o => o.AmountPerCycle * curFlowScale);
                                    double baseP = prodMap.TryGetValue(inp.MaterialId, out var pv) ? pv : 0;
                                    double presetP = presetInputByMat.TryGetValue(inp.MaterialId, out var ppv) ? ppv : 0;
                                    double totalP = Math.Max(0, baseP + presetP - selfOut);
                                    if (string.IsNullOrEmpty(targetIn) && totalP <= 1e-6) continue;

                                    double selfCons = inp.AmountPerCycle * curFlowScale;
                                    double otherCons = consMap.TryGetValue(inp.MaterialId, out var cv) ? Math.Max(0, cv - selfCons) : 0;
                                    double availForMe = Math.Max(0, totalP - otherCons);
                                    double ratioPct = (availForMe / fullDemand) * 100.0;
                                    if (!minRatioPct.HasValue || ratioPct < minRatioPct.Value)
                                    {
                                        minRatioPct = ratioPct;
                                        limInMat = inp.MaterialId;
                                    }
                                }
                            }

                            double? maxDemPct = null;
                            string limOutMat = null;
                            if (r.Outputs != null && r.Outputs.Count > 0)
                            {
                                string targetOut = autoBasis == "demand" ? autoTargetMat : null;
                                foreach (var o in r.Outputs)
                                {
                                    if (!string.IsNullOrEmpty(targetOut) && o.MaterialId != targetOut) continue;
                                    double fullSupply = o.AmountPerCycle * entry.Count * mult;
                                    if (fullSupply <= 0) continue;
                                    double selfIn = (r.Inputs ?? new List<ResourceFlow>())
                                        .Where(i => i.MaterialId == o.MaterialId)
                                        .Sum(i => i.AmountPerCycle * curFlowScale);
                                    double baseC = consMap.TryGetValue(o.MaterialId, out var cv) ? cv : 0;
                                    double presetC = presetOutputByMat.TryGetValue(o.MaterialId, out var pcv) ? pcv : 0;
                                    double totalC = Math.Max(0, baseC + presetC - selfIn);
                                    if (string.IsNullOrEmpty(targetOut) && totalC <= 1e-6) continue;

                                    double selfProd = o.AmountPerCycle * curFlowScale;
                                    double otherProd = prodMap.TryGetValue(o.MaterialId, out var pv) ? Math.Max(0, pv - selfProd) : 0;
                                    double needForMe = Math.Max(0, totalC - otherProd);
                                    double ratioPct = (needForMe / fullSupply) * 100.0;
                                    if (!maxDemPct.HasValue || ratioPct > maxDemPct.Value)
                                    {
                                        maxDemPct = ratioPct;
                                        limOutMat = o.MaterialId;
                                    }
                                }
                            }

                            if (maxDemPct.HasValue)
                            {
                                demandSuggested = maxDemPct.Value;
                                demandLimMat = limOutMat;
                            }

                            if (autoBasis == "demand" && maxDemPct.HasValue)
                            {
                                flowSuggested = maxDemPct.Value;
                                limitingMatId = limOutMat;
                            }
                            else if (minRatioPct.HasValue)
                            {
                                flowSuggested = minRatioPct.Value;
                                limitingMatId = limInMat;
                            }
                            else if (maxDemPct.HasValue)
                            {
                                flowSuggested = maxDemPct.Value;
                                limitingMatId = limOutMat;
                                autoBasis = "demand";
                            }
                        }

                        if (autoMode != "demand" && (!flowSuggested.HasValue || flowSuggested.Value <= 0.01) && mod.Critters != null && r.Inputs != null)
                        {
                            foreach (var inp in r.Inputs)
                            {
                                var conflictCrt = mod.Critters.FirstOrDefault(c =>
                                    c.Count > 0 &&
                                    c.ProcessingOptions != null &&
                                    c.ProcessingOptions.TryGetValue(inp.MaterialId, out var procId) &&
                                    !string.IsNullOrEmpty(procId) && procId != "raw");
                                if (conflictCrt != null)
                                {
                                    string cName = catalog.Critters.TryGetValue(conflictCrt.CritterId, out var cs) ? cs.Name.Split('(')[0].Trim() : conflictCrt.CritterId;
                                    string mName = catalog.GetMaterialName(inp.MaterialId);
                                    conflictHint = $"{cName}已开启内置「{mName}」副产物加工，请将其切回「原样」以交由本建筑核算使用率";
                                    break;
                                }
                            }
                        }
                    }

                    double effDutyPct = autoActive
                        ? (unlimitedPhase ? Math.Max(0, flowSuggested.Value) : Math.Min(100, Math.Max(0, flowSuggested.Value)))
                        : ClampBuildingDutyPct(entry.UptimePercent, r);

                    bool overloaded = !unlimitedPhase && flowSuggested.HasValue && flowSuggested.Value > 100.5
                        && (autoActive || (spec != null && spec.Role != "sweeper"));
                    int recCount = overloaded
                        ? Math.Max((int)Math.Ceiling(entry.Count) + 1, (int)Math.Ceiling(entry.Count * (flowSuggested.Value / 100.0) - 1e-6))
                        : (int)Math.Ceiling(entry.Count);
                    string overloadReason = null;
                    if (overloaded)
                    {
                        overloadReason = autoMode == "supply"
                            ? $"上游原料供给量达当前满载处理能力的 {Math.Round(flowSuggested.Value)}%，建议增配至 {recCount} 台以完全消化"
                            : autoMode == "demand"
                                ? $"下游消耗需求达当前满载产出的 {Math.Round(flowSuggested.Value)}%，建议增配至 {recCount} 台以满足全部消耗"
                                : $"模块对应物流/温控流量达当前满载运力的 {Math.Round(flowSuggested.Value)}%，建议增配至 {recCount} 台避免堵塞";
                    }

                    double avgW = peakW * (effDutyPct / 100.0);
                    double minW = (spec != null || effDutyPct < 95) ? 0 : peakW;
                    double effHeat = r.HeatKdtu * entry.Count * (effDutyPct / 100.0)
                        + (r.CoolantHeatKdtu ?? 0.0) * entry.Count * (effDutyPct / 100.0) * GetSupportMultiplier(catalog, bldMap, entry);
                    double rawDemandSingle = autoActive && flowSuggested.HasValue ? flowSuggested.Value : effDutyPct;

                    if (!string.IsNullOrEmpty(entryKey))
                    {
                        buildingDetails[entryKey] = new BuildingRuntimeDetail
                        {
                            EffectiveDutyPct = effDutyPct,
                            RawTotalDemandPct = rawDemandSingle,
                            OverloadScale = (!unlimitedPhase && rawDemandSingle > 100.0 && autoActive) ? (100.0 / rawDemandSingle) : 1.0,
                            AutoDutyActive = autoActive,
                            AutoDutyMode = autoMode,
                            AutoDutyBasis = autoBasis,
                            AutoDutyTargetMaterialId = autoTargetMat,
                            IsUnlimitedPhaseChange = unlimitedPhase,
                            FlowSuggestedDutyPct = flowSuggested,
                            DemandSuggestedDutyPct = demandSuggested,
                            DemandLimitingMaterialId = demandLimMat,
                            LimitingMaterialId = limitingMatId,
                            ByproductConflictHint = conflictHint,
                            Overloaded = overloaded,
                            RecommendedCount = recCount,
                            OverloadReason = overloadReason,
                            AvgPowerW = avgW,
                            PeakPowerW = peakW,
                            EffectiveHeatKdtu = effHeat,
                            IsGenerator = isGen,
                            IsStochastic = IsStochasticBuilding(rawR),
                            SlotDetails = new List<BuildingSlotRuntimeDetail>
                            {
                                new BuildingSlotRuntimeDetail
                                {
                                    SlotIndex = 0,
                                    BuildingId = entry.BuildingId,
                                    RawDemandPct = rawDemandSingle,
                                    EffectiveDutyPct = effDutyPct,
                                    AutoDutyActive = autoActive,
                                    AutoDutyMode = autoMode == "supply" || autoMode == "demand" ? autoMode : null,
                                    AutoDutyBasis = autoBasis,
                                    AutoDutyTargetMaterialId = autoTargetMat,
                                    FlowSuggestedDutyPct = flowSuggested,
                                    LimitingMaterialId = limitingMatId,
                                    AvgPowerW = avgW,
                                    EffectiveHeatKdtu = effHeat
                                }
                            }
                        };
                    }

                    if (isGen)
                    {
                        powerProducedW += avgW;
                        powerProducedPeakW += peakW;
                    }
                    else
                    {
                        powerConsumedW += avgW;
                        powerConsumedMinW += minW;
                        powerConsumedPeakW += peakW;
                    }

                    if (spec != null)
                        logisticsHeatKdtu += effHeat;
                }
            }

            if (geotunerPowerW > 0)
            {
                powerConsumedW += geotunerPowerW;
                powerConsumedMinW += geotunerPowerW;
                powerConsumedPeakW += geotunerPowerW;
            }
            if (geyserDrillAvgPowerW > 0)
            {
                powerConsumedW += geyserDrillAvgPowerW;
                powerConsumedPeakW += geyserDrillPeakPowerW;
            }

            double netHeatKdtu = baseHeatKdtu + logisticsHeatKdtu;

            // PASS 3: Logistics channels
            var channels = new List<LogisticsChannelEstimate>();
            channels.Add(BuildThroughputChannel(
                "gas_pump", "气体抽排 (气泵)", gasFlow, 0.1,
                gasFlow <= 30 ? "mini_gas_pump" : "gas_pump", 300,
                instGasCount, instGasCap, instGasPeakW, 0.5, bldMap));
            channels.Add(BuildThroughputChannel(
                "liquid_pump", "液体输送 (液泵)", liquidFlow, 0.1,
                liquidFlow <= 450 ? "mini_liquid_pump" : "liquid_pump", 6000,
                instLiqCount, instLiqCap, instLiqPeakW, 0.5, bldMap));
            channels.Add(BuildThroughputChannel(
                "conveyor_loader", "固体运载 (装载器)", solidTotal, 1.0,
                "conveyor_loader", 12000,
                instLoadCount, instLoadCap, instLoadPeakW, 1.0, bldMap));

            // Sweeper channel
            {
                bool needed = solidTotal > 1 || totalCritters > 0 || totalPlants > 0;
                int recCount = needed
                    ? Math.Max(1, Math.Min(6, (int)Math.Ceiling((solidHandlingBuildings + Math.Ceiling(totalCritters / 8.0) + Math.Ceiling(totalPlants / 12.0)) / 3.0)))
                    : 0;
                double recPower = bldMap.TryGetValue("auto_sweeper", out var sw) ? sw.PowerW : 120;
                string status = !needed ? "not_needed" : (instSweepCount == 0 ? "missing" : "ok");
                int missingCount = status == "missing" ? recCount : 0;
                double activeCount = instSweepCount > 0 ? instSweepCount : recCount;
                double duty = needed && activeCount > 0 ? Math.Min(85, Math.Max(4, (totalSweeperActiveSec / 600.0) * 100.0 / activeCount)) : 0;
                double peakW = instSweepCount > 0 ? instSweepPeakW : recCount * recPower;
                double avgW = peakW * (duty / 100.0);
                channels.Add(new LogisticsChannelEstimate
                {
                    Id = "auto_sweeper",
                    Label = "自动装填 (清扫器)",
                    FlowKgPerCycle = solidTotal,
                    RecommendedBuildingId = "auto_sweeper",
                    RecommendedCount = recCount,
                    InstalledCount = instSweepCount,
                    EstimatedDutyPct = duty,
                    AvgPowerW = avgW,
                    PeakPowerW = peakW,
                    MissingCount = missingCount,
                    MissingAvgPowerW = missingCount > 0 ? avgW : 0,
                    MissingPeakPowerW = missingCount > 0 ? missingCount * recPower : 0,
                    Status = status
                });
            }

            // Classify bio-loops (eat harvest vs fertilize plant) + live-plant grazing (maturity)
            var plantOutMats = new Dictionary<string, List<string>>();
            var plantInMats = new Dictionary<string, List<string>>();
            if (mod.Plants != null)
            {
                foreach (var p in mod.Plants)
                {
                    if (p.Count <= 0 || !catalog.Plants.TryGetValue(p.PlantId ?? "", out var ps)) continue;
                    string pShort = ps.Name.Split('(')[0].Trim();
                    var pRates = ComputePlantEffectiveRates(
                        catalog,
                        ps,
                        p.Count,
                        p.Wild,
                        p.FlowerPot,
                        p.CritterBoost,
                        p.FarmerTouch,
                        p.Mutation,
                        spacedOutEnabled);
                    foreach (var o in pRates.Outputs)
                    {
                        if (o.AmountPerCycle <= 0) continue;
                        if (!plantOutMats.TryGetValue(o.MaterialId, out var lst)) { lst = new List<string>(); plantOutMats[o.MaterialId] = lst; }
                        if (!lst.Contains(pShort)) lst.Add(pShort);
                    }
                    foreach (var inp in pRates.Inputs)
                    {
                        if (inp.AmountPerCycle <= 0) continue;
                        if (!plantInMats.TryGetValue(inp.MaterialId, out var lst)) { lst = new List<string>(); plantInMats[inp.MaterialId] = lst; }
                        if (!lst.Contains(pShort)) lst.Add(pShort);
                    }
                }
            }

            var critterInMats = new Dictionary<string, List<string>>();
            var critterOutMats = new Dictionary<string, List<string>>();
            var liveGrazingLoops = new List<LiveGrazingLoopRow>();

            if (mod.Critters != null)
            {
                for (int ci = 0; ci < mod.Critters.Count; ci++)
                {
                    var c = mod.Critters[ci];
                    if (c == null || c.Count <= 0 || !catalog.Critters.TryGetValue(c.CritterId ?? "", out var cs)) continue;
                    string uid = string.IsNullOrEmpty(c.Uid) ? $"c-{ci}" : c.Uid;
                    string cShort = cs.Name.Split('(')[0].Trim();
                    var activeSlots = livePredationResult.DietBreakdowns.TryGetValue(uid, out var bd)
                        ? bd.Slots.Where(s => s.EffectiveScale > 1e-6).ToList()
                        : new List<ResolvedDietSlotShare>();
                    if (activeSlots.Count == 0)
                    {
                        var fallbackDiet = cs.Diets?.FirstOrDefault(d => d.Id == c.DietId) ?? cs.Diets?.FirstOrDefault();
                        if (fallbackDiet != null)
                        {
                            double fallbackMeta = ComputeCritterMetabolismMult(cs.IsAquatic, c.TameHappy, c.AquaticGroomed);
                            activeSlots.Add(new ResolvedDietSlotShare { Diet = fallbackDiet, Share = 1.0, EffectiveScale = c.Count * fallbackMeta });
                        }
                    }

                    foreach (var slot in activeSlots)
                    {
                        var diet = slot.Diet;
                        if (diet.Input != null && diet.Input.AmountPerCycle > 0)
                        {
                            if (!critterInMats.TryGetValue(diet.Input.MaterialId, out var lst)) { lst = new List<string>(); critterInMats[diet.Input.MaterialId] = lst; }
                            if (!lst.Contains(cShort)) lst.Add(cShort);
                        }
                        if (diet.Outputs != null)
                        {
                            foreach (var o in diet.Outputs)
                            {
                                if (o.AmountPerCycle <= 0) continue;
                                if (!critterOutMats.TryGetValue(o.MaterialId, out var lst)) { lst = new List<string>(); critterOutMats[o.MaterialId] = lst; }
                                if (!lst.Contains(cShort)) lst.Add(cShort);
                            }
                        }
                        if (diet.LivePlant != null)
                        {
                            double meta = ComputeCritterMetabolismMult(cs.IsAquatic, c.TameHappy, c.AquaticGroomed) * slot.Share;
                            var resolvedSpec = ResolveLivePlantSpec(catalog, diet.LivePlant);
                            var matched = (mod.Plants ?? new List<ModulePlantItem>()).Where(p =>
                            {
                                if (p.Count <= 0 || !catalog.Plants.TryGetValue(p.PlantId ?? "", out var ps)) return false;
                                if (resolvedSpec != null && ps.Id == resolvedSpec.Id) return true;
                                string pClean = ps.Name.Split('(')[0].Trim();
                                return (!string.IsNullOrEmpty(diet.LivePlant.PlantName) && (ps.Name.Contains(diet.LivePlant.PlantName) || diet.LivePlant.PlantName.Contains(pClean)))
                                    || (!string.IsNullOrEmpty(diet.LivePlant.EnPlantName) && !string.IsNullOrEmpty(ps.EnName) && ps.EnName.IndexOf(diet.LivePlant.EnPlantName, StringComparison.OrdinalIgnoreCase) >= 0);
                            }).ToList();
                            double installed = matched.Sum(p => p.Count);
                            double domesticEquivInstalled = matched.Sum(p =>
                            {
                                if (!catalog.Plants.TryGetValue(p.PlantId ?? "", out var ps)) return 0;
                                var pr = ComputePlantEffectiveRates(catalog, ps, p.Count, p.Wild, p.FlowerPot, p.CritterBoost, p.FarmerTouch, p.Mutation, spacedOutEnabled);
                                return p.Count * pr.HarvestFrequencyMultiplier;
                            });
                            bool wildMode = matched.Count > 0 && matched.All(p => p.Wild);
                            double perCritter = wildMode ? diet.LivePlant.WildPerCritter : diet.LivePlant.DomesticPerCritter;
                            int req = (int)Math.Ceiling(perCritter * c.Count * meta - 1e-6);
                            double reqDomesticEquiv = diet.LivePlant.DomesticPerCritter * c.Count * meta;
                            liveGrazingLoops.Add(new LiveGrazingLoopRow
                            {
                                CritterId = cs.Id,
                                CritterName = cShort,
                                CritterCount = c.Count,
                                PlantId = matched.FirstOrDefault()?.PlantId ?? resolvedSpec?.Id,
                                PlantName = diet.LivePlant.PlantName,
                                RequiredPlants = req,
                                InstalledPlants = installed,
                                WildMode = wildMode,
                                Satisfied = matched.Count > 0 ? domesticEquivInstalled + 1e-6 >= reqDomesticEquiv : installed + 1e-6 >= req
                            });
                        }
                    }
                }
            }

            var allRows = allMatIds
                .Select(matId =>
                {
                    double prod = prodMap.TryGetValue(matId, out var p) ? p : 0;
                    double cons = consMap.TryGetValue(matId, out var c) ? c : 0;
                    double internalUsed = Math.Min(prod, cons);
                    string loopKind = null;
                    string loopNote = null;
                    if (internalUsed > 0.001)
                    {
                        if (plantOutMats.TryGetValue(matId, out var pOuts) && critterInMats.TryGetValue(matId, out var cIns))
                        {
                            loopKind = "eat_harvest";
                            loopNote = $"吃产出 · {string.Join("/", cIns)} ← {string.Join("/", pOuts)}";
                        }
                        else if (critterOutMats.TryGetValue(matId, out var cOuts) && plantInMats.TryGetValue(matId, out var pIns))
                        {
                            loopKind = "fertilize_plant";
                            loopNote = $"排泄供植 · {string.Join("/", pIns)} ← {string.Join("/", cOuts)}";
                        }
                        else
                        {
                            loopKind = "industrial";
                        }
                    }
                    bool isStoch = stochasticMatSet.Contains(matId);
                    bool hasTemp = tempMassMap.TryGetValue(matId, out var tMass) && tMass > 1e-6;
                    double? outTempC = hasTemp ? (double?)Math.Round(tempWeightedMap[matId] / tMass, 1) : null;
                    double? outTempMinC = hasTemp && tempMinMap.TryGetValue(matId, out var tMin) ? (double?)Math.Round(tMin, 1) : null;
                    double? outTempMaxC = hasTemp && tempMaxMap.TryGetValue(matId, out var tMax) ? (double?)Math.Round(tMax, 1) : null;
                    return new WorkbenchFlowRow
                    {
                        MaterialId = matId,
                        Produced = prod,
                        Consumed = cons,
                        Net = prod - cons,
                        InternalUsed = internalUsed,
                        LoopKind = loopKind,
                        LoopNote = loopNote,
                        HasStochasticSource = isStoch,
                        MinProduced = isStoch ? (double?)(prodMinMap.TryGetValue(matId, out var pMin) ? pMin : 0) : null,
                        ExpectedProduced = isStoch ? (double?)(prodExpMap.TryGetValue(matId, out var pExp) ? pExp : 0) : null,
                        MaxProduced = isStoch ? (double?)(prodMaxMap.TryGetValue(matId, out var pMax) ? pMax : 0) : null,
                        OutputTempC = outTempC,
                        OutputTempMinC = outTempMinC,
                        OutputTempMaxC = outTempMaxC
                    };
                })
                .OrderByDescending(r => Math.Abs(r.Net))
                .ToList();

            var netInputs = allRows.Where(r => r.Net < -0.001).OrderBy(r => r.Net).ToList();
            var netOutputs = allRows.Where(r => r.Net > 0.001).OrderByDescending(r => r.Net).ToList();
            var internalFlows = allRows.Where(r => r.InternalUsed > 0.001).OrderByDescending(r => r.InternalUsed).ToList();
            var bom = bomMap
                .Select(kv => new BomRow { MaterialId = kv.Key, AmountKg = kv.Value })
                .OrderByDescending(b => b.AmountKg)
                .ToList();

            var presetFlowStatuses = new List<PresetFlowStatus>();
            if (mod.PresetFlows != null)
            {
                foreach (var pf in mod.PresetFlows)
                {
                    if (pf == null || string.IsNullOrEmpty(pf.MaterialId)) continue;
                    double target = Math.Max(0, pf.AmountPerCycle);
                    double realProd = prodMap.TryGetValue(pf.MaterialId, out var rp) ? rp : 0;
                    double realCons = consMap.TryGetValue(pf.MaterialId, out var rc) ? rc : 0;
                    bool isInput = string.Equals(pf.Direction, "input", StringComparison.OrdinalIgnoreCase);
                    double actual = isInput ? Math.Max(0, realCons - realProd) : Math.Max(0, realProd - realCons);
                    double remaining = target - actual;
                    double tol = Math.Max(0.05, target * 0.002);
                    string status = "met";
                    if (target > 0)
                    {
                        if (remaining > tol) status = "under";
                        else if (remaining < -tol) status = "over";
                        else status = "met";
                    }
                    else if (actual > 0.05)
                    {
                        status = "over";
                    }
                    presetFlowStatuses.Add(new PresetFlowStatus
                    {
                        Id = pf.Id,
                        Direction = isInput ? "input" : "output",
                        MaterialId = pf.MaterialId,
                        TargetPerCycle = target,
                        ActualPerCycle = actual,
                        RemainingPerCycle = remaining,
                        Status = status
                    });
                }
            }

            // PASS 4: High-temperature output sensible heat & Steam Chamber cooling analysis (independent of NetHeatKdtu)
            double coolingTargetTempC = mod.CoolingTargetTempC.HasValue
                ? Math.Max(-50.0, Math.Min(300.0, mod.CoolingTargetTempC.Value))
                : DefaultCoolingTargetTempC;
            var coolingItems = new List<CoolingHeatItem>();
            bool hasHotCoolingSources = false;
            double existingTurbines = 0;
            double existingAquatuners = 0;
            double inModuleSteamProduced = prodMap.TryGetValue("steam", out var stProd) ? stProd : 0.0;
            double remainingCoveredSteamWater = inModuleSteamProduced;
            bool hasOpenSteamSource = inModuleSteamProduced > 0.001 || (presetInputByMat.TryGetValue("steam", out var stPre) && stPre > 0.001);

            var sapTreeFoodMap = new Dictionary<string, SapTreeFoodConsumptionRow>(StringComparer.Ordinal);
            if (mod.Buildings != null)
            {
                foreach (var entry in mod.Buildings)
                {
                    if (entry == null || entry.Count <= 0) continue;
                    if (entry.BuildingId == "steam_turbine" || entry.BuildingId == "steam_turbine_closed_loop" || entry.BuildingId == "steam_condenser_cycle")
                        existingTurbines += entry.Count;
                    else if (entry.BuildingId == "ir_steam_engine_generator")
                        existingTurbines += entry.Count / 3.0;
                    else if (entry.BuildingId == "thermo_aquatuner")
                        existingAquatuners += entry.Count;

                    buildingDetails.TryGetValue(entry.InstanceId ?? "", out var bd);
                    var slots = RecipeGroupingHelper.GetBuildingSlots(entry);
                    for (int si = 0; si < slots.Count; si++)
                    {
                        var sl = slots[si];
                        if (!bldMap.TryGetValue(sl.BuildingId ?? "", out var rawRec)) continue;
                        var proxy = sl.ToProxyEntry(entry);
                        var effRec = ResolveEffectiveRecipe(rawRec, proxy, yieldMode);
                        if (effRec == null || effRec.Outputs == null) continue;

                        double effDutyPct = (bd?.SlotDetails != null && si < bd.SlotDetails.Count)
                            ? bd.SlotDetails[si].EffectiveDutyPct
                            : (bd != null && slots.Count == 1
                                ? bd.EffectiveDutyPct
                                : ClampBuildingDutyPct(sl.UptimePercent, effRec));
                        double flowScale = entry.Count * (effDutyPct / 100.0) * GetSupportMultiplier(catalog, bldMap, entry);
                        if (flowScale <= 0) continue;

                        if (rawRec.FoodSpec != null)
                        {
                            double sapOut = (effRec.Outputs.FirstOrDefault(o => o.MaterialId == "resin")?.AmountPerCycle ?? 0.0) * flowScale;
                            string inMatId = effRec.Inputs != null && effRec.Inputs.Count > 0 ? effRec.Inputs[0].MaterialId : "food_kcal";
                            if (sapTreeFoodMap.TryGetValue(rawRec.Id, out var existingFood))
                            {
                                existingFood.MassKgPerCycle += rawRec.FoodSpec.MassKgPerCycle * flowScale;
                                existingFood.KcalPerCycle += rawRec.FoodSpec.KcalPerCycle * flowScale;
                                existingFood.SapKgPerCycle += sapOut;
                            }
                            else
                            {
                                sapTreeFoodMap[rawRec.Id] = new SapTreeFoodConsumptionRow
                                {
                                    BuildingId = rawRec.Id,
                                    FoodName = rawRec.FoodSpec.FoodName,
                                    MaterialId = inMatId,
                                    IconKey = rawRec.FoodSpec.IconKey,
                                    KcalPerKg = rawRec.FoodSpec.KcalPerKg,
                                    MassKgPerCycle = rawRec.FoodSpec.MassKgPerCycle * flowScale,
                                    KcalPerCycle = rawRec.FoodSpec.KcalPerCycle * flowScale,
                                    SapKgPerCycle = sapOut,
                                    IsRawMaterial = rawRec.FoodSpec.IsRawMaterial
                                };
                            }
                        }

                        string sourceLabel = entry.Count > 1 ? $"{rawRec.Name} ×{entry.Count:0.#}" : rawRec.Name;
                        double coolantHeat = (effRec.CoolantHeatKdtu ?? 0.0) * flowScale;
                        if (coolantHeat > 0.01)
                        {
                            hasHotCoolingSources = true;
                            var primaryOut = effRec.Outputs.FirstOrDefault();
                            double pAmt = primaryOut != null ? primaryOut.AmountPerCycle * flowScale : 0.0;
                            coolingItems.Add(new CoolingHeatItem
                            {
                                SourceKind = "coolant",
                                SourceId = (entry.InstanceId ?? rawRec.Id) + "-coolant",
                                SourceName = $"{sourceLabel} (冷却液精炼热)",
                                MaterialId = primaryOut?.MaterialId ?? "water",
                                AmountPerCycle = pAmt,
                                MassGs = (pAmt * 1000.0) / 600.0,
                                Shc = 4.179,
                                OutputTempC = 200.0,
                                TargetTempC = 125.0,
                                HeatKdtu = coolantHeat,
                                HighTempHeatKdtu = coolantHeat,
                                LowTempHeatKdtu = 0.0
                            });
                        }
                        bool isOpenSteamTurbine = sl.BuildingId == "steam_turbine"
                            || sl.BuildingId == "steam_condenser_cycle"
                            || sl.BuildingId == "ir_steam_engine_generator";
                        foreach (var o in effRec.Outputs)
                        {
                            if (o == null || string.IsNullOrEmpty(o.MaterialId)) continue;
                            double? outTemp = o.OutputTempC ?? rawRec.OutputTempC ?? effRec.OutputTempC;
                            if (!outTemp.HasValue) continue;
                            double totalAmt = o.AmountPerCycle * flowScale;
                            if (totalAmt <= 0) continue;
                            if (o.MaterialId == "water" && isOpenSteamTurbine && remainingCoveredSteamWater > 0.001)
                            {
                                double covered = Math.Min(totalAmt, remainingCoveredSteamWater);
                                remainingCoveredSteamWater -= covered;
                                totalAmt -= covered;
                                if (totalAmt <= 0.001) continue;
                            }
                            if (outTemp.Value >= HotSourceThresholdC)
                                hasHotCoolingSources = true;
                            if (outTemp.Value > coolingTargetTempC)
                            {
                                var item = BuildCoolingHeatItem(catalog, "building", entry.InstanceId ?? rawRec.Id, sourceLabel, o.MaterialId, totalAmt, outTemp.Value, coolingTargetTempC);
                                if (item != null && item.HeatKdtu > 0.01)
                                    coolingItems.Add(item);
                            }
                        }
                    }
                }
            }

            if (mod.Geysers != null)
            {
                foreach (var g in mod.Geysers)
                {
                    if (!IsGeyserVisibleForSave(g, currentSaveId)) continue;
                    var m = ColonyBalanceCalculator.ComputeGeyserMetrics(catalog, g);
                    if (m == null || m.OverallKgPerCycle <= 0) continue;
                    if (m.TunedTempC >= HotSourceThresholdC)
                        hasHotCoolingSources = true;
                    if (m.TunedTempC > coolingTargetTempC && m.EffectiveOutputs != null)
                    {
                        string baseLbl = string.IsNullOrWhiteSpace(g.CustomLabel) ? m.Spec.Name : g.CustomLabel;
                        string sourceLabel = g.Count > 1 ? $"{baseLbl} ×{g.Count:0.#}" : baseLbl;
                        foreach (var eo in m.EffectiveOutputs)
                        {
                            if (eo.AmountPerCycle <= 0) continue;
                            var item = BuildCoolingHeatItem(catalog, "geyser", g.InstanceId ?? m.Spec.Id, sourceLabel, eo.MaterialId, eo.AmountPerCycle, m.TunedTempC, coolingTargetTempC);
                            if (item != null && item.HeatKdtu > 0.01)
                                coolingItems.Add(item);
                        }
                    }
                }
            }

            var coolingAnalysis = FinalizeCoolingAnalysis(hasHotCoolingSources ? coolingItems : new List<CoolingHeatItem>(), coolingTargetTempC, hasHotCoolingSources, existingTurbines, existingAquatuners, hasOpenSteamSource);

            return new WorkbenchAnalysis
            {
                NetInputs = netInputs,
                NetOutputs = netOutputs,
                InternalFlows = internalFlows,
                LiveGrazingLoops = liveGrazingLoops,
                LivePredationLoops = livePredationResult.LivePredationLoops,
                AllRows = allRows,
                PresetFlowStatuses = presetFlowStatuses,
                BuildingDetails = buildingDetails,
                PowerProducedW = powerProducedW,
                PowerProducedPeakW = powerProducedPeakW,
                PowerConsumedW = powerConsumedW,
                PowerConsumedMinW = powerConsumedMinW,
                PowerConsumedPeakW = powerConsumedPeakW,
                NetPowerW = powerProducedW - powerConsumedW,
                NetHeatKdtu = netHeatKdtu,
                PotentialTurbineW = potentialTurbineW,
                WireTier = GetWireTier(Math.Max(powerConsumedPeakW, powerProducedPeakW), powerConsumedW),
                LogisticsChannels = channels,
                MissingExtraAvgW = channels.Sum(c => c.MissingAvgPowerW),
                MissingExtraPeakW = channels.Sum(c => c.MissingPeakPowerW),
                CritterSummary = critterSummary,
                Bom = bom,
                HasStochasticBuildings = hasStochasticBuildings,
                CoolingAnalysis = coolingAnalysis,
                SolverDiagnostics = new SolverDiagnostics
                {
                    Iterations = solverIterations,
                    MaxIterations = MaxFlowSolverIterations,
                    Converged = solverConverged,
                    Damped = solverDamped,
                    OscillatingSlotKeys = oscillatingSlotKeySet.ToList(),
                    MaxResidualPct = solverMaxResidualPct
                },
                SapTreeFoodConsumptions = sapTreeFoodMap.Values.OrderByDescending(f => f.KcalPerCycle).ToList()
            };
        }

        public static CoolingHeatItem BuildCoolingHeatItem(
            CatalogRepository catalog,
            string sourceKind,
            string sourceId,
            string sourceName,
            string materialId,
            double amountPerCycle,
            double outputTempC,
            double targetTempC)
        {
            if (amountPerCycle <= 0 || string.IsNullOrEmpty(materialId)) return null;
            MaterialItem mat = null;
            catalog?.AllMaterials?.TryGetValue(materialId, out mat);
            if (mat != null && !string.IsNullOrEmpty(mat.UnitType) && mat.UnitType != "mass")
                return null;

            double shc = (mat != null && mat.Shc > 0) ? mat.Shc : 0.45;
            double massGs = (amountPerCycle * 1000.0) / 600.0;
            double deltaT = Math.Max(0.0, outputTempC - targetTempC);
            double heatKdtu = (massGs * shc * deltaT) / 1000.0;
            double lowDeltaT = targetTempC < 125.0
                ? Math.Max(0.0, Math.Min(outputTempC, 125.0) - targetTempC)
                : 0.0;
            double lowTempHeatKdtu = (massGs * shc * lowDeltaT) / 1000.0;
            double highTempHeatKdtu = Math.Max(0.0, heatKdtu - lowTempHeatKdtu);

            return new CoolingHeatItem
            {
                SourceKind = sourceKind,
                SourceId = sourceId,
                SourceName = sourceName,
                MaterialId = materialId,
                AmountPerCycle = amountPerCycle,
                MassGs = massGs,
                Shc = shc,
                OutputTempC = outputTempC,
                TargetTempC = targetTempC,
                HeatKdtu = heatKdtu,
                HighTempHeatKdtu = highTempHeatKdtu,
                LowTempHeatKdtu = lowTempHeatKdtu
            };
        }

        public static ModuleCoolingAnalysis FinalizeCoolingAnalysis(
            List<CoolingHeatItem> items,
            double targetTempC,
            bool hasHotSources,
            double existingTurbines = 0,
            double existingAquatuners = 0,
            bool hasOpenSteamSource = false)
        {
            var sorted = (items ?? new List<CoolingHeatItem>()).OrderByDescending(i => i.HeatKdtu).ToList();
            double totalHeat = sorted.Sum(i => i.HeatKdtu);
            double highHeat = sorted.Sum(i => i.HighTempHeatKdtu);
            double lowHeat = sorted.Sum(i => i.LowTempHeatKdtu);
            double coolantHeat = sorted.Where(i => i.SourceKind == "coolant").Sum(i => i.HeatKdtu);
            double exactTurbines = totalHeat > 0 ? totalHeat / SteamTurbineNetHeatKdtu : 0.0;
            int recTurbines = totalHeat > 0.5 ? (int)Math.Ceiling(exactTurbines) : 0;
            double turbineSelfHeat = exactTurbines * SteamTurbineSelfHeatKdtu;
            double estPowerW = exactTurbines * 850.0;
            double aquatunerLoad = lowHeat + turbineSelfHeat;
            double exactAt = aquatunerLoad > 0 ? aquatunerLoad / AquatunerPwaterHeatKdtu : 0.0;
            int recAt = aquatunerLoad > 0.5 ? (int)Math.Ceiling(exactAt) : 0;

            return new ModuleCoolingAnalysis
            {
                TargetTempC = targetTempC,
                HasHotSources = hasHotSources || sorted.Count > 0,
                TotalHeatKdtu = totalHeat,
                HighTempHeatKdtu = highHeat,
                LowTempHeatKdtu = lowHeat,
                CoolantHeatKdtu = coolantHeat,
                TurbineSelfHeatKdtu = turbineSelfHeat,
                AquatunerLoadKdtu = aquatunerLoad,
                ExactTurbines = exactTurbines,
                RecommendedTurbines = recTurbines,
                EstimatedTurbinePowerW = estPowerW,
                ExactAquatuners = exactAt,
                RecommendedAquatuners = recAt,
                ExistingTurbines = existingTurbines,
                ExistingAquatuners = existingAquatuners,
                HasOpenSteamSource = hasOpenSteamSource,
                Items = sorted
            };
        }

        public static ModuleCoolingAnalysis ComputeGeyserCoolingLoad(
            CatalogRepository catalog,
            GeyserMetrics m,
            double targetTempC = DefaultCoolingTargetTempC)
        {
            double safeTarget = Math.Max(-50.0, Math.Min(300.0, targetTempC));
            if (m == null) return FinalizeCoolingAnalysis(new List<CoolingHeatItem>(), safeTarget, false);
            bool hasHot = m.TunedTempC >= HotSourceThresholdC && m.OverallKgPerCycle > 0;
            var items = new List<CoolingHeatItem>();
            if (hasHot && m.TunedTempC > safeTarget && m.EffectiveOutputs != null)
            {
                string baseLbl = string.IsNullOrWhiteSpace(m.Instance?.CustomLabel) ? m.Spec.Name : m.Instance.CustomLabel;
                string label = (m.Instance != null && m.Instance.Count > 1) ? $"{baseLbl} ×{m.Instance.Count:0.#}" : baseLbl;
                foreach (var eo in m.EffectiveOutputs)
                {
                    if (eo.AmountPerCycle <= 0) continue;
                    var item = BuildCoolingHeatItem(catalog, "geyser", m.Instance?.InstanceId ?? m.Spec.Id, label, eo.MaterialId, eo.AmountPerCycle, m.TunedTempC, safeTarget);
                    if (item != null && item.HeatKdtu > 0.01) items.Add(item);
                }
            }
            return FinalizeCoolingAnalysis(items, safeTarget, hasHot);
        }

        public static ModuleCoolingAnalysis AggregateGeysersCoolingAnalysis(
            CatalogRepository catalog,
            IEnumerable<GeyserMetrics> metricsList,
            double targetTempC = DefaultCoolingTargetTempC)
        {
            double safeTarget = Math.Max(-50.0, Math.Min(300.0, targetTempC));
            bool hasHot = false;
            var items = new List<CoolingHeatItem>();
            if (metricsList != null)
            {
                foreach (var m in metricsList)
                {
                    if (m == null || m.OverallKgPerCycle <= 0) continue;
                    if (m.TunedTempC >= HotSourceThresholdC)
                    {
                        hasHot = true;
                        if (m.TunedTempC > safeTarget && m.EffectiveOutputs != null)
                        {
                            string baseLbl = string.IsNullOrWhiteSpace(m.Instance?.CustomLabel) ? m.Spec.Name : m.Instance.CustomLabel;
                            string label = (m.Instance != null && m.Instance.Count > 1) ? $"{baseLbl} ×{m.Instance.Count:0.#}" : baseLbl;
                            foreach (var eo in m.EffectiveOutputs)
                            {
                                if (eo.AmountPerCycle <= 0) continue;
                                var item = BuildCoolingHeatItem(catalog, "geyser", m.Instance?.InstanceId ?? m.Spec.Id, label, eo.MaterialId, eo.AmountPerCycle, m.TunedTempC, safeTarget);
                                if (item != null && item.HeatKdtu > 0.01) items.Add(item);
                            }
                        }
                    }
                }
            }
            return FinalizeCoolingAnalysis(items, safeTarget, hasHot);
        }

        public static int ApplyCoolingEquipmentToModule(
            UserCustomModule mod,
            string kind,
            int targetCount,
            double exactRatioCount = 0,
            bool preferOpenSteamTurbine = false)
        {
            if (mod == null) return 0;
            if (mod.Buildings == null) mod.Buildings = new List<BuildingEntry>();
            int desired = Math.Max(1, targetCount);
            bool isTurbine = string.Equals(kind, "steam_turbine", StringComparison.OrdinalIgnoreCase);
            bool useOpenSteam = isTurbine && preferOpenSteamTurbine;

            var matching = mod.Buildings.Where(b => isTurbine
                ? (b.BuildingId == "steam_turbine_closed_loop" || b.BuildingId == "steam_turbine" || b.BuildingId == "steam_condenser_cycle")
                : b.BuildingId == "thermo_aquatuner").ToList();

            double curTotal = matching.Sum(b => Math.Max(0, b.Count));
            int delta = (int)Math.Ceiling(desired - curTotal);
            if (delta <= 0) return 0;

            if (matching.Count > 0)
            {
                var preferred = (isTurbine
                    ? (useOpenSteam
                        ? matching.FirstOrDefault(b => b.BuildingId == "steam_turbine" || b.BuildingId == "steam_condenser_cycle")
                        : matching.FirstOrDefault(b => b.BuildingId == "steam_turbine_closed_loop"))
                    : matching[0]) ?? matching[0];
                preferred.Count += delta;
                return delta;
            }

            double dutyPct = exactRatioCount > 0
                ? Math.Max(5, Math.Min(100, Math.Round((exactRatioCount / desired) * 100.0)))
                : (isTurbine ? 100.0 : 50.0);

            mod.Buildings.Add(new BuildingEntry
            {
                InstanceId = $"ub-cool-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{kind}",
                BuildingId = isTurbine ? (useOpenSteam ? "steam_turbine" : "steam_turbine_closed_loop") : "thermo_aquatuner",
                Count = desired,
                UptimePercent = dutyPct,
                AutoDutyFromFlow = useOpenSteam,
                AutoDutyBasis = useOpenSteam ? "supply" : null,
                AutoDutyMaterialId = useOpenSteam ? "steam" : null,
                SupportEnabled = false,
                SupportStacks = 1
            });
            return desired;
        }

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

        private static LogisticsChannelEstimate BuildThroughputChannel(
            string id,
            string label,
            double flowKgPerCycle,
            double minFlowThreshold,
            string recId,
            double fallbackCap,
            double instCount,
            double instCap,
            double instPeakW,
            double capTolerance,
            Dictionary<string, BuildingRecipe> bldMap)
        {
            bool needed = flowKgPerCycle > minFlowThreshold;
            bldMap.TryGetValue(recId, out var recSpec);
            double recCap = recSpec?.LogisticsSpec?.MaxThroughputKgPerCycle ?? fallbackCap;
            double recPower = recSpec?.PowerW ?? 240;
            int recCount = needed ? Math.Max(1, (int)Math.Ceiling(flowKgPerCycle / recCap)) : 0;

            string status = "not_needed";
            int missingCount = 0;
            if (needed)
            {
                if (instCount == 0)
                {
                    status = "missing";
                    missingCount = recCount;
                }
                else if (instCap < flowKgPerCycle - capTolerance)
                {
                    status = "underpowered";
                    missingCount = Math.Max(1, (int)Math.Ceiling((flowKgPerCycle - instCap) / recCap));
                }
                else
                {
                    status = "ok";
                }
            }

            double effCap = instCount > 0 ? instCap : recCount * recCap;
            double rawDuty = needed && effCap > 0 ? (flowKgPerCycle / effCap) * 100.0 : 0;
            double clampedDuty = Math.Min(100, rawDuty);
            double peakW = instCount > 0 ? instPeakW : recCount * recPower;
            double avgW = peakW * (clampedDuty / 100.0);

            double missingAvg = 0, missingPeak = 0;
            if (missingCount > 0)
            {
                double totalAfterCap = instCap + missingCount * recCap;
                double dutyAfter = Math.Min(100, (flowKgPerCycle / totalAfterCap) * 100.0);
                missingPeak = missingCount * recPower;
                double totalAfterAvg = (instPeakW + missingPeak) * (dutyAfter / 100.0);
                missingAvg = Math.Max(0, totalAfterAvg - (instCount > 0 ? avgW : 0));
            }

            return new LogisticsChannelEstimate
            {
                Id = id,
                Label = label,
                FlowKgPerCycle = flowKgPerCycle,
                RecommendedBuildingId = recId,
                RecommendedCount = recCount,
                InstalledCount = instCount,
                EstimatedDutyPct = rawDuty,
                AvgPowerW = avgW,
                PeakPowerW = peakW,
                MissingCount = missingCount,
                MissingAvgPowerW = missingAvg,
                MissingPeakPowerW = missingPeak,
                Status = status
            };
        }
    }
}
