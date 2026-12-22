using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Models;
using OniModulePlannerMod.Services;

namespace OniModulePlannerMod.Engine
{
    public static partial class WorkbenchCalculator
    {
        public const double DefaultCoolingTargetTempC = 35.0;
        public const double HotSourceThresholdC = 60.0;
        public const double SteamTurbineMaxHeatKdtu = 877.59;
        public const double SteamTurbineSelfHeatKdtu = 4.0 + 0.1 * SteamTurbineMaxHeatKdtu;
        public const double SteamTurbineNetHeatKdtu = SteamTurbineMaxHeatKdtu - SteamTurbineSelfHeatKdtu;
        public const double AquatunerPwaterHeatKdtu = 585.06;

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
    }
}
