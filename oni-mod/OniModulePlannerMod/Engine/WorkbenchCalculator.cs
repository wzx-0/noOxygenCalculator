using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Models;
using OniModulePlannerMod.Services;

namespace OniModulePlannerMod.Engine
{
    public static partial class WorkbenchCalculator
    {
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

            // PASS 1B: Manual non-logistics buildings (supporting single, concurrent multi-recipe, & parallel multi-stage slots)
            var slotSolverItems = new List<(string SlotKey, string EntryKey, BuildingEntry Entry, ResolvedBuildingSlot Slot, BuildingRecipe RawR, BuildingRecipe ExpR, BuildingRecipe YieldR, bool IsAuto, string Basis, string TargetMaterialId, string StageId, bool IsParallelStage)>();
            var parallelStagesByEntry = new Dictionary<string, List<(string SlotKey, int SlotIndex, BuildingStageSpec Stage, ResolvedBuildingSlot Slot, BuildingRecipe RawR, BuildingRecipe ExpR, BuildingRecipe YieldR)>>(StringComparer.Ordinal);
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

                    string entryKey = entry.InstanceId ?? "";

                    // Parallel multi-stage building (no extraRecipes): each enabled stage runs concurrently up to 100%,
                    // overall machine duty = max(enabled stage duties).
                    if (HasParallelStages(primaryRawR) && !RecipeGroupingHelper.HasMultipleRecipeSlots(entry))
                    {
                        var stageConfigs = ResolveBuildingStageConfigs(primaryRawR, entry);
                        var pList = new List<(string SlotKey, int SlotIndex, BuildingStageSpec Stage, ResolvedBuildingSlot Slot, BuildingRecipe RawR, BuildingRecipe ExpR, BuildingRecipe YieldR)>();
                        var resolvedParallel = new List<(string SlotKey, ResolvedBuildingSlot Slot, BuildingRecipe RawR, BuildingRecipe ExpR, BuildingRecipe YieldR, bool IsAuto, string Basis, string TargetMat, string StageId)>();
                        bool anyAutoP = false;

                        for (int sIdx = 0; sIdx < primaryRawR.Stages.Count; sIdx++)
                        {
                            var st = primaryRawR.Stages[sIdx];
                            if (st == null || string.IsNullOrEmpty(st.Id)) continue;
                            if (!stageConfigs.TryGetValue(st.Id, out var cfg) || !cfg.Enabled) continue;

                            if (IsStochasticBuilding(primaryRawR)) hasStochasticBuildings = true;
                            var stExp = BuildStageVirtualRecipe(primaryRawR, st, "expected");
                            var stYld = BuildStageVirtualRecipe(primaryRawR, st, yieldMode);
                            var slObj = new ResolvedBuildingSlot
                            {
                                Index = sIdx,
                                BuildingId = entry.BuildingId,
                                UptimePercent = cfg.UptimePercent,
                                AutoDutyFromFlow = cfg.AutoDutyFromFlow,
                                AutoDutyBasis = cfg.AutoDutyBasis,
                                AutoDutyMaterialId = cfg.AutoDutyMaterialId,
                                EnabledStages = new List<string> { st.Id },
                                SelectedFuelId = entry.SelectedFuelId
                            };
                            var proxy = slObj.ToProxyEntry(entry);
                            string basis = (cfg.AutoDutyFromFlow ?? false) ? ResolveEffectiveAutoDutyBasis(proxy, stExp) : null;
                            bool isAutoSlot = !string.IsNullOrEmpty(basis);
                            string targetMat = isAutoSlot ? ResolveEffectiveAutoDutyMaterialId(proxy, basis, stExp) : null;
                            if (isAutoSlot) anyAutoP = true;
                            string sk = $"{entryKey}::stage:{st.Id}";

                            pList.Add((sk, sIdx, st, slObj, primaryRawR, stExp, stYld));
                            resolvedParallel.Add((sk, slObj, primaryRawR, stExp, stYld, isAutoSlot, basis, targetMat, st.Id));
                        }

                        if (resolvedParallel.Count == 0) continue;
                        if (!string.IsNullOrEmpty(entryKey))
                            parallelStagesByEntry[entryKey] = pList;

                        if (anyAutoP)
                        {
                            foreach (var item in resolvedParallel)
                                slotSolverItems.Add((item.SlotKey, entryKey, entry, item.Slot, item.RawR, item.ExpR, item.YieldR, item.IsAuto, item.Basis, item.TargetMat, item.StageId, true));
                            continue;
                        }

                        double multP = GetSupportMultiplier(catalog, bldMap, entry);
                        bool touchesSolidP = false;
                        double maxParallelUptime = 0.0;
                        var activeStagesP = new List<BuildingStageSpec>();

                        foreach (var item in resolvedParallel)
                        {
                            double rawPct = ClampBuildingDutyPct(item.Slot.UptimePercent, item.YieldR);
                            slotFinalRawPct[item.SlotKey] = rawPct;
                            slotFinalDutyPct[item.SlotKey] = rawPct;

                            double uptime = rawPct / 100.0;
                            if (uptime > maxParallelUptime) maxParallelUptime = uptime;
                            double flowScale = entry.Count * uptime * multP;
                            var stSpec = pList.First(x => x.SlotKey == item.SlotKey).Stage;
                            activeStagesP.Add(stSpec);

                            foreach (var inp in item.YieldR.Inputs ?? new List<ResourceFlow>())
                            {
                                AddCons(inp.MaterialId, inp.AmountPerCycle * flowScale);
                                AddStaticCons(inp.MaterialId, inp.AmountPerCycle * flowScale);
                                if (catalog.AllMaterials.TryGetValue(inp.MaterialId, out var m) && m.State == "solid") touchesSolidP = true;
                            }
                            foreach (var o in item.ExpR.Outputs ?? new List<ResourceFlow>())
                            {
                                bool st = IsStochasticFlow(o);
                                double actAmt = ResolveStochasticFlowAmount(o, yieldMode) * flowScale;
                                double minAmt = ResolveStochasticFlowAmount(o, "conservative") * flowScale;
                                double expAmt = o.AmountPerCycle * flowScale;
                                double maxAmt = ResolveStochasticFlowAmount(o, "optimistic") * flowScale;
                                double? outTemp = o.OutputTempC ?? item.ExpR.OutputTempC ?? item.YieldR.OutputTempC;
                                AddProd(o.MaterialId, actAmt, minAmt, expAmt, maxAmt, st, outTemp);
                                AddStaticProd(o.MaterialId, expAmt);
                                if (catalog.AllMaterials.TryGetValue(o.MaterialId, out var m) && m.State == "solid") touchesSolidP = true;
                            }
                        }

                        if (maxParallelUptime > 0)
                        {
                            var rated = ResolveParallelMachineRatedPowerAndHeat(primaryRawR, activeStagesP);
                            baseHeatKdtu += rated.RatedHeatKdtu * entry.Count * maxParallelUptime;
                        }
                        if (touchesSolidP) solidHandlingBuildings += entry.Count;
                        continue;
                    }

                    var slots = RecipeGroupingHelper.GetBuildingSlots(entry);
                    var resolved = new List<(string SlotKey, ResolvedBuildingSlot Slot, BuildingRecipe RawR, BuildingRecipe ExpR, BuildingRecipe YieldR, bool IsAuto, string Basis, string TargetMat)>();
                    bool anyAuto = false;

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
                            slotSolverItems.Add((item.SlotKey, entryKey, entry, item.Slot, item.RawR, item.ExpR, item.YieldR, item.IsAuto, item.Basis, item.TargetMat, null, false));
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
                        bool isParallel = idxs.Count > 0;
                        double rawSum = 0.0;
                        foreach (int idx in idxs)
                        {
                            var item = slotSolverItems[idx];
                            if (!IsUnlimitedPhaseChange(item.ExpR)) allUnlimited = false;
                            if (!item.IsParallelStage) isParallel = false;
                            if (!isParallel) rawSum += Math.Max(0.0, nextRawBySlot[item.SlotKey]);
                        }
                        if (!isParallel)
                        {
                            rawSum = 0.0;
                            foreach (int idx in idxs)
                                rawSum += Math.Max(0.0, nextRawBySlot[slotSolverItems[idx].SlotKey]);
                        }
                        double scale = (!isParallel && !allUnlimited && rawSum > 100.0) ? (100.0 / rawSum) : 1.0;

                        foreach (int idx in idxs)
                        {
                            var item = slotSolverItems[idx];
                            double rawVal = Math.Max(0.0, nextRawBySlot[item.SlotKey]);
                            double clamped = isParallel
                                ? (allUnlimited ? rawVal : Math.Min(100.0, rawVal))
                                : rawVal * scale;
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
                var parallelMaxByEntry = new Dictionary<string, (BuildingEntry Entry, BuildingRecipe BaseRecipe, double MaxUptime, HashSet<string> StageIds)>(StringComparer.Ordinal);
                foreach (var item in slotSolverItems)
                {
                    double uptime = slotFinalDutyPct[item.SlotKey] / 100.0;
                    double mult = GetSupportMultiplier(catalog, bldMap, item.Entry);
                    double activeScale = item.Entry.Count * uptime;
                    double flowScale = activeScale * mult;
                    bool touchesSolid = false;
                    foreach (var inp in item.ExpR.Inputs ?? new List<ResourceFlow>())
                    {
                        AddCons(inp.MaterialId, inp.AmountPerCycle * flowScale);
                        if (catalog.AllMaterials.TryGetValue(inp.MaterialId, out var m) && m.State == "solid") touchesSolid = true;
                    }
                    foreach (var o in item.ExpR.Outputs ?? new List<ResourceFlow>())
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

                    if (item.IsParallelStage)
                    {
                        if (!parallelMaxByEntry.TryGetValue(item.EntryKey, out var rec))
                        {
                            rec = (item.Entry, item.RawR, 0.0, new HashSet<string>(StringComparer.Ordinal));
                        }
                        if (uptime > rec.MaxUptime) rec.MaxUptime = uptime;
                        if (!string.IsNullOrEmpty(item.StageId)) rec.StageIds.Add(item.StageId);
                        parallelMaxByEntry[item.EntryKey] = rec;
                    }
                    else
                    {
                        baseHeatKdtu += item.ExpR.HeatKdtu * activeScale + (item.ExpR.CoolantHeatKdtu ?? 0.0) * flowScale;
                    }
                }
                foreach (var pm in parallelMaxByEntry.Values)
                {
                    if (pm.MaxUptime <= 0) continue;
                    var activeStages = (pm.BaseRecipe.Stages ?? new List<BuildingStageSpec>())
                        .Where(st => st != null && pm.StageIds.Contains(st.Id))
                        .ToList();
                    var rated = ResolveParallelMachineRatedPowerAndHeat(pm.BaseRecipe, activeStages);
                    baseHeatKdtu += rated.RatedHeatKdtu * pm.Entry.Count * pm.MaxUptime;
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
            double closedTurbineHeatDeltaKdtu = 0;
            double equipPositiveHeatKdtu = 0;
            double directSteamHeatKdtu = 0;
            if (mod.Geysers != null)
            {
                foreach (var g in mod.Geysers)
                {
                    if (!IsGeyserVisibleForSave(g, currentSaveId)) continue;
                    var gm = ColonyBalanceCalculator.ComputeGeyserMetrics(catalog, g);
                    if (gm != null && gm.Spec.OutputMaterialId != "steam" && gm.ExtractableHeatKdtu > 0)
                        directSteamHeatKdtu += gm.ExtractableHeatKdtu;
                }
            }
            var deferredThermalCooling = new List<(BuildingEntry Entry, BuildingRecipe RawR, BuildingRecipe EffR)>();
            var deferredClosedTurbines = new List<(BuildingEntry Entry, BuildingRecipe RawR, BuildingRecipe EffR)>();
            var buildingDetails = new Dictionary<string, BuildingRuntimeDetail>();
            if (mod.Buildings != null)
            {
                foreach (var entry in mod.Buildings)
                {
                    if (entry.Count <= 0 || !bldMap.TryGetValue(entry.BuildingId ?? "", out var rawR))
                        continue;

                    var slots = RecipeGroupingHelper.GetBuildingSlots(entry);
                    string entryKey = entry.InstanceId ?? "";

                    if (rawR.LogisticsSpec != null && rawR.LogisticsSpec.Medium == "thermal" && rawR.LogisticsSpec.Role == "cooling")
                    {
                        deferredThermalCooling.Add((entry, rawR, ResolveEffectiveRecipe(rawR, entry)));
                        continue;
                    }
                    if (slots.Count == 1 && rawR.LogisticsSpec == null && entry.BuildingId == "steam_turbine_closed_loop")
                    {
                        deferredClosedTurbines.Add((entry, rawR, ResolveEffectiveRecipe(rawR, entry)));
                        continue;
                    }

                    // Parallel multi-stage physical machine aggregation (overall duty = max of enabled stages)
                    if (!string.IsNullOrEmpty(entryKey) && parallelStagesByEntry.TryGetValue(entryKey, out var pStages) && pStages.Count > 0)
                    {
                        var slotDetailsP = new List<BuildingSlotRuntimeDetail>();
                        double rawMaxPct = 0.0;
                        double effMaxPct = 0.0;
                        bool anyAutoP = false;
                        bool anyStochP = false;
                        bool allUnlimP = true;
                        var activeStageSpecs = new List<BuildingStageSpec>();

                        foreach (var ps in pStages)
                        {
                            if (IsStochasticBuilding(ps.RawR)) anyStochP = true;
                            if (!IsUnlimitedPhaseChange(ps.YieldR)) allUnlimP = false;
                            activeStageSpecs.Add(ps.Stage);
                            var proxy = ps.Slot.ToProxyEntry(entry);
                            double slRaw = slotFinalRawPct.TryGetValue(ps.SlotKey, out var rVal)
                                ? rVal
                                : ClampBuildingDutyPct(ps.Slot.UptimePercent, ps.YieldR);
                            double slEff = slotFinalDutyPct.TryGetValue(ps.SlotKey, out var eVal)
                                ? eVal
                                : slRaw;
                            bool slAuto = (ps.Slot.AutoDutyFromFlow ?? false) && slotFinalBasis.ContainsKey(ps.SlotKey);
                            if (slAuto) anyAutoP = true;
                            string slBasis = slotFinalBasis.TryGetValue(ps.SlotKey, out var bVal)
                                ? bVal
                                : ResolveEffectiveAutoDutyBasis(proxy, ps.ExpR);
                            string slTargetMat = slotFinalTargetMat.TryGetValue(ps.SlotKey, out var tmVal)
                                ? tmVal
                                : ResolveEffectiveAutoDutyMaterialId(proxy, slBasis, ps.ExpR);
                            double? slSug = slotFinalSuggestedPct.TryGetValue(ps.SlotKey, out var sgVal) ? (double?)sgVal : null;
                            string slLim = slotFinalLimitingMat.TryGetValue(ps.SlotKey, out var lmVal) ? lmVal : null;
                            if (slAuto && slSug.HasValue) slRaw = slSug.Value;

                            if (slRaw > rawMaxPct) rawMaxPct = slRaw;
                            if (slEff > effMaxPct) effMaxPct = slEff;

                            slotDetailsP.Add(new BuildingSlotRuntimeDetail
                            {
                                SlotIndex = ps.SlotIndex,
                                BuildingId = ps.Slot.BuildingId,
                                StageId = ps.Stage.Id,
                                IsParallelStage = true,
                                RawDemandPct = slRaw,
                                EffectiveDutyPct = slEff,
                                AutoDutyActive = slAuto,
                                AutoDutyMode = slAuto ? slBasis : null,
                                AutoDutyBasis = slBasis,
                                AutoDutyTargetMaterialId = slTargetMat,
                                FlowSuggestedDutyPct = slSug,
                                LimitingMaterialId = slLim,
                                AvgPowerW = Math.Abs(ps.YieldR.PowerW) * entry.Count * (slEff / 100.0),
                                EffectiveHeatKdtu = ps.YieldR.HeatKdtu * entry.Count * (slEff / 100.0)
                            });
                        }

                        var rated = ResolveParallelMachineRatedPowerAndHeat(rawR, activeStageSpecs);
                        double peakWP = Math.Abs(rated.RatedPowerW) * entry.Count;
                        double avgWP = peakWP * (effMaxPct / 100.0);
                        double heatP = rated.RatedHeatKdtu * entry.Count * (effMaxPct / 100.0);
                        if (heatP > 0) equipPositiveHeatKdtu += heatP;

                        bool isGenP = rated.RatedPowerW < 0;
                        double minWP = (!isGenP && effMaxPct >= 95.0) ? peakWP : 0.0;
                        bool overloadedP = !allUnlimP && rawMaxPct > 100.5;
                        double overloadScaleP = (!allUnlimP && rawMaxPct > 100.0) ? (100.0 / rawMaxPct) : 1.0;
                        int recCountP = overloadedP
                            ? Math.Max((int)Math.Ceiling(entry.Count) + 1, (int)Math.Ceiling(entry.Count * (rawMaxPct / 100.0) - 1e-6))
                            : (int)Math.Ceiling(entry.Count);

                        buildingDetails[entryKey] = new BuildingRuntimeDetail
                        {
                            EffectiveDutyPct = effMaxPct,
                            RawTotalDemandPct = rawMaxPct,
                            OverloadScale = overloadScaleP,
                            AutoDutyActive = anyAutoP,
                            AutoDutyMode = slotDetailsP[0].AutoDutyMode,
                            AutoDutyBasis = slotDetailsP[0].AutoDutyBasis,
                            AutoDutyTargetMaterialId = slotDetailsP[0].AutoDutyTargetMaterialId,
                            LimitingMaterialId = slotDetailsP[0].LimitingMaterialId,
                            FlowSuggestedDutyPct = rawMaxPct,
                            Overloaded = overloadedP,
                            RecommendedCount = recCountP,
                            AvgPowerW = avgWP,
                            PeakPowerW = peakWP,
                            EffectiveHeatKdtu = heatP,
                            IsGenerator = isGenP,
                            IsUnlimitedPhaseChange = allUnlimP,
                            IsParallelMultiStage = true,
                            IsStochastic = anyStochP,
                            SlotDetails = slotDetailsP
                        };

                        if (isGenP)
                        {
                            powerProducedW += avgWP;
                            powerProducedPeakW += peakWP;
                        }
                        else if (rated.RatedPowerW > 0)
                        {
                            powerConsumedW += avgWP;
                            powerConsumedMinW += minWP;
                            powerConsumedPeakW += peakWP;
                        }
                        continue;
                    }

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
                            double slEquipHeat = slR.HeatKdtu * entry.Count * (slEff / 100.0);
                            double slCoolantHeat = (slR.CoolantHeatKdtu ?? 0.0) * entry.Count * (slEff / 100.0) * GetSupportMultiplier(catalog, bldMap, entry);
                            double slHeat = slEquipHeat + slCoolantHeat;
                            if (slEquipHeat > 0) equipPositiveHeatKdtu += slEquipHeat;
                            if (slCoolantHeat > 0) directSteamHeatKdtu += slCoolantHeat;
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
                    double equipHeat = r.HeatKdtu * entry.Count * (effDutyPct / 100.0);
                    double coolantHeat = (r.CoolantHeatKdtu ?? 0.0) * entry.Count * (effDutyPct / 100.0) * GetSupportMultiplier(catalog, bldMap, entry);
                    double effHeat = equipHeat + coolantHeat;
                    if (equipHeat > 0 && (spec == null || spec.Role != "heating"))
                        equipPositiveHeatKdtu += equipHeat;
                    if (coolantHeat > 0)
                        directSteamHeatKdtu += coolantHeat;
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

                // Deferred Pass B: Thermal cooling (Thermo Aquatuner / Thermo Regulator)
                bool hasClosedLoopTurbines = deferredClosedTurbines.Count > 0;
                double totalCoolingCapKdtu = 0;
                foreach (var item in deferredThermalCooling)
                {
                    double heatCap = item.EffR.Id == "thermo_aquatuner" ? 585.06 : 33.6;
                    totalCoolingCapKdtu += heatCap * item.Entry.Count;
                }
                double aquatunerLoadKdtu = hasClosedLoopTurbines
                    ? (equipPositiveHeatKdtu + 0.1 * directSteamHeatKdtu) / 0.9
                    : equipPositiveHeatKdtu + directSteamHeatKdtu;

                double aquatunerRejectedHeatKdtu = 0;
                foreach (var item in deferredThermalCooling)
                {
                    var entry = item.Entry;
                    var rawR = item.RawR;
                    var r = item.EffR;
                    string entryKey = entry.InstanceId ?? "";
                    bool isGen = r.PowerW < 0;
                    double peakW = Math.Abs(r.PowerW) * entry.Count;
                    double heatCap = r.Id == "thermo_aquatuner" ? 585.06 : 33.6;
                    double flowSuggested = totalCoolingCapKdtu > 0 && aquatunerLoadKdtu > 0.001
                        ? (aquatunerLoadKdtu / totalCoolingCapKdtu) * 100.0
                        : 0;
                    bool autoActive = entry.AutoDutyFromFlow ?? false;
                    double effDutyPct = autoActive
                        ? Math.Min(100, Math.Max(0, flowSuggested))
                        : ClampBuildingDutyPct(entry.UptimePercent, r);
                    bool overloaded = flowSuggested > 100.5;
                    int recCount = overloaded
                        ? Math.Max((int)Math.Ceiling(entry.Count) + 1, (int)Math.Ceiling(entry.Count * (flowSuggested / 100.0) - 1e-6))
                        : (int)Math.Ceiling(entry.Count);
                    double avgW = peakW * (effDutyPct / 100.0);
                    double effHeat = r.HeatKdtu * entry.Count * (effDutyPct / 100.0);
                    aquatunerRejectedHeatKdtu += heatCap * entry.Count * (effDutyPct / 100.0);

                    if (!string.IsNullOrEmpty(entryKey))
                    {
                        buildingDetails[entryKey] = new BuildingRuntimeDetail
                        {
                            EffectiveDutyPct = effDutyPct,
                            RawTotalDemandPct = autoActive ? flowSuggested : effDutyPct,
                            OverloadScale = (overloaded && autoActive) ? (100.0 / flowSuggested) : 1.0,
                            AutoDutyActive = autoActive,
                            AutoDutyMode = autoActive ? "logistics" : null,
                            FlowSuggestedDutyPct = flowSuggested,
                            Overloaded = overloaded,
                            RecommendedCount = recCount,
                            AvgPowerW = avgW,
                            PeakPowerW = peakW,
                            EffectiveHeatKdtu = effHeat,
                            IsGenerator = isGen,
                            IsStochastic = false,
                            SlotDetails = new List<BuildingSlotRuntimeDetail>
                            {
                                new BuildingSlotRuntimeDetail
                                {
                                    SlotIndex = 0,
                                    BuildingId = entry.BuildingId,
                                    RawDemandPct = autoActive ? flowSuggested : effDutyPct,
                                    EffectiveDutyPct = effDutyPct,
                                    AutoDutyActive = autoActive,
                                    FlowSuggestedDutyPct = flowSuggested,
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
                        powerConsumedPeakW += peakW;
                    }
                    logisticsHeatKdtu += effHeat;
                }

                // Deferred Pass C: Closed-loop Steam Turbines coupled to real steam-chamber heat input
                double totalClosedTurbineCount = deferredClosedTurbines.Sum(x => x.Entry.Count);
                double steamChamberHeatKdtu = directSteamHeatKdtu + aquatunerRejectedHeatKdtu;
                foreach (var item in deferredClosedTurbines)
                {
                    var entry = item.Entry;
                    var r = item.EffR;
                    string entryKey = entry.InstanceId ?? "";
                    double peakW = Math.Abs(r.PowerW) * entry.Count;
                    double flowSuggested = totalClosedTurbineCount > 0 && steamChamberHeatKdtu > 0.001
                        ? (steamChamberHeatKdtu / (877.59 * totalClosedTurbineCount)) * 100.0
                        : 0;
                    bool autoActive = entry.AutoDutyFromFlow ?? false;
                    double manualStage1Pct = ClampBuildingDutyPct(entry.UptimePercent, r);
                    double rawDemand = autoActive ? flowSuggested : manualStage1Pct;
                    double effDutyPct = autoActive
                        ? Math.Min(100, Math.Max(0, flowSuggested))
                        : manualStage1Pct;
                    bool overloaded = rawDemand > 100.5;
                    int recCount = overloaded
                        ? Math.Max((int)Math.Ceiling(entry.Count) + 1, (int)Math.Ceiling(entry.Count * (rawDemand / 100.0) - 1e-6))
                        : (int)Math.Ceiling(entry.Count);
                    double avgW = peakW * (effDutyPct / 100.0);
                    double actualHeat = r.HeatKdtu * entry.Count * (effDutyPct / 100.0);
                    double stage1Heat = r.HeatKdtu * entry.Count * (manualStage1Pct / 100.0);
                    if (autoActive)
                        closedTurbineHeatDeltaKdtu += actualHeat - stage1Heat;

                    if (!string.IsNullOrEmpty(entryKey))
                    {
                        buildingDetails[entryKey] = new BuildingRuntimeDetail
                        {
                            EffectiveDutyPct = effDutyPct,
                            RawTotalDemandPct = rawDemand,
                            OverloadScale = (overloaded && autoActive) ? (100.0 / rawDemand) : 1.0,
                            AutoDutyActive = autoActive,
                            AutoDutyMode = autoActive ? "logistics" : null,
                            FlowSuggestedDutyPct = flowSuggested,
                            Overloaded = overloaded,
                            RecommendedCount = recCount,
                            AvgPowerW = avgW,
                            PeakPowerW = peakW,
                            EffectiveHeatKdtu = actualHeat,
                            IsGenerator = true,
                            IsStochastic = false,
                            SlotDetails = new List<BuildingSlotRuntimeDetail>
                            {
                                new BuildingSlotRuntimeDetail
                                {
                                    SlotIndex = 0,
                                    BuildingId = entry.BuildingId,
                                    RawDemandPct = rawDemand,
                                    EffectiveDutyPct = effDutyPct,
                                    AutoDutyActive = autoActive,
                                    FlowSuggestedDutyPct = flowSuggested,
                                    AvgPowerW = avgW,
                                    EffectiveHeatKdtu = actualHeat
                                }
                            }
                        };
                    }

                    powerProducedW += avgW;
                    powerProducedPeakW += peakW;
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

            double netHeatKdtu = baseHeatKdtu + logisticsHeatKdtu + closedTurbineHeatDeltaKdtu;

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
