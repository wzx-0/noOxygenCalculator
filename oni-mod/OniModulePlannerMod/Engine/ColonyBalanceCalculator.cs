using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using OniModulePlannerMod.Models;
using OniModulePlannerMod.Services;

namespace OniModulePlannerMod.Engine
{
    public class GeyserMetrics
    {
        public GeyserInstance Instance { get; set; }
        public GeyserSpec Spec { get; set; }
        public double ActiveAvgGs { get; set; }
        public double OverallAvgGs { get; set; }
        public double OverallKgPerCycle { get; set; }
        public double DormantCycles { get; set; }
        public double DormancyBufferKg { get; set; }
        public int RecommendedReservoirs { get; set; }
        public string ReservoirTypeLabel { get; set; }
        public double TunedTempC { get; set; }
        public double ExtractableHeatKdtu { get; set; }
        public double PotentialTurbineW { get; set; }
        public double GeotunerPowerW { get; set; }
        public string GeotunerMaterialId { get; set; }
        public double GeotunerConsumptionKgPerCycle { get; set; }
        public string FissureStageMode { get; set; }
        public string SecondaryOutputMaterialId { get; set; }
        public double SecondaryOutputKgPerCycle { get; set; }
        public string DrillInputMaterialId { get; set; }
        public double DrillInputKgPerCycle { get; set; }
        public double DrillAvgPowerW { get; set; }
        public double DrillPeakPowerW { get; set; }
        public bool PhaseChanged { get; set; }
        public string PhaseChangeNote { get; set; }
        public List<ResourceFlow> EffectiveOutputs { get; set; } = new List<ResourceFlow>();
        public string DownstreamAdvice { get; set; }
    }

    public class FoodConversionSummary
    {
        public double BarbecueKcalPerCycle { get; set; }
        public double CookedFishKcalPerCycle { get; set; }
        public double OmeletteKcalPerCycle { get; set; }
        public double ToughMeatKcalPerCycle { get; set; }
        public double SquidMeatKcalPerCycle { get; set; }
        public double PlantKcalPerCycle { get; set; }
        public double TotalKcalPerCycle => BarbecueKcalPerCycle + CookedFishKcalPerCycle + OmeletteKcalPerCycle + ToughMeatKcalPerCycle + SquidMeatKcalPerCycle + PlantKcalPerCycle;
        public double SupportedDuplicants => TotalKcalPerCycle / 1000.0;
    }

    public class MaterialFlowEntry
    {
        public string Label { get; set; }
        public double AmountPerCycle { get; set; }
    }

    public class ColonyMaterialRow
    {
        public string MaterialId { get; set; }
        public double ProducedPerCycle { get; set; }
        public double ConsumedPerCycle { get; set; }
        public double NetPerCycle => ProducedPerCycle - ConsumedPerCycle;
        public List<MaterialFlowEntry> Sources { get; set; } = new List<MaterialFlowEntry>();
        public List<MaterialFlowEntry> Sinks { get; set; } = new List<MaterialFlowEntry>();
        public bool HasStochasticSource { get; set; }
        public double? MinProducedPerCycle { get; set; }
        public double? ExpectedProducedPerCycle { get; set; }
        public double? MaxProducedPerCycle { get; set; }
    }

    public class ColonyBalanceResult
    {
        public List<ColonyMaterialRow> Rows { get; set; } = new List<ColonyMaterialRow>();
        public double PowerProducedW { get; set; }
        public double PowerConsumedW { get; set; }
        public double NetPowerW => PowerProducedW - PowerConsumedW;
        public double NetHeatKdtu { get; set; }
        public int DeficitCount { get; set; }
        public double OxygenNetPerCycle { get; set; }
        public double FoodKcalNetPerCycle { get; set; }
        public List<SapTreeFoodConsumptionRow> SapTreeFoodConsumptions { get; set; } = new List<SapTreeFoodConsumptionRow>();
    }

    public static class ColonyBalanceCalculator
    {
        public static string GetDownstreamReference(string outputMaterialId, double overallKgPerCycle)
        {
            switch (outputMaterialId)
            {
                case "water":
                    return $"约供 {overallKgPerCycle / 600.0:0.##} 台电解器（养活 {(overallKgPerCycle / 600.0) * 8.88:0.0} 人）或 {overallKgPerCycle / 600.0:0.##} 座油井";
                case "steam":
                    return $"冷凝得等量清水（供 {overallKgPerCycle / 600.0:0.##} 台电解器）；高温蒸汽可直接推动汽轮机";
                case "salt_water":
                    return $"脱盐可得 {overallKgPerCycle * 0.93:0} kg/c 清水 + {overallKgPerCycle * 0.07:0} kg/c 盐";
                case "brine":
                    return $"脱盐可得 {overallKgPerCycle * 0.7:0} kg/c 清水 + {overallKgPerCycle * 0.3:0} kg/c 盐";
                case "polluted_water":
                    return $"净水得 {overallKgPerCycle:0} kg/c 清水（耗沙 {overallKgPerCycle * 0.2:0} kg），或灌 {overallKgPerCycle / 160.0:0.0} 株芦苇 / {overallKgPerCycle / 70.0:0.0} 株乔木树";
                case "polluted_oxygen":
                    return $"净化得 {overallKgPerCycle * 0.9:0} kg/c 氧气（养 {overallKgPerCycle * 0.9 / 60.0:0.0} 人）+ {overallKgPerCycle * 1.43:0} kg 粘土";
                case "natural_gas":
                    return $"缓冲后全年满载 {overallKgPerCycle / 54.0:0.##} 台天然气发电机（约 {overallKgPerCycle / 54.0 * 800.0:0} W 稳定电力）";
                case "hydrogen":
                    return $"全年驱动 {overallKgPerCycle / 60.0:0.##} 台氢气发电机（约 {overallKgPerCycle / 60.0 * 800.0:0} W）或液氢燃料";
                case "chlorine":
                    return $"可供 {overallKgPerCycle / 0.5:0} 株释气草（液氯）或大规模盐藤 / 杀菌室";
                case "carbon_dioxide":
                case "liquid_co2":
                    return $"可供 {overallKgPerCycle / 20.0:0.0} 只熔岩浮油产石油，或 {overallKgPerCycle / 1.2:0} 株气囊芦荟产氧石";
                case "crude_oil":
                    return $"热裂解 1:1 产 {overallKgPerCycle:0} kg/c 石油，可满载 {overallKgPerCycle / 1200.0:0.##} 台石油发电机";
                case "sulfur":
                    return $"冷却后可喂 {overallKgPerCycle / 50.0:0.0} 只甜素甲虫产 {overallKgPerCycle * 0.5:0} kg/c 蔗糖";
                case "magma":
                    return $"固化 {overallKgPerCycle:0} kg/c 火成岩，可喂 {overallKgPerCycle / 140.0:0.0} 只石壳哈奇产 {overallKgPerCycle * 0.5:0} kg/c 煤炭";
                case "iron":
                    return $"全量炼钢产 {overallKgPerCycle / 0.7:0} kg/c 精钢（配 {overallKgPerCycle * 20.0 / 70.0:0} kg 精炼碳 + {overallKgPerCycle * 10.0 / 70.0:0} kg 石灰）";
                case "copper":
                case "gold":
                case "aluminum":
                case "cobalt":
                case "tungsten":
                case "niobium":
                case "nickel":
                    return $"永久精炼金属源：每 100 周期累计产 {RateFormatter.FormatMassShort(overallKgPerCycle * 100.0)}，建议自冷蒸汽室驯服";
                default:
                    return $"全周期平均产出 {overallKgPerCycle:0.0} kg/周期";
            }
        }

        public static GeyserMetrics ComputeGeyserMetrics(CatalogRepository catalog, GeyserInstance g)
        {
            if (g == null || !catalog.AllGeysers.TryGetValue(g.GeyserId, out var spec))
                return null;

            double count = Math.Max(1, g.Count);
            int tuners = Math.Max(0, Math.Min(5, g.GeotunerCount ?? 0));
            double boostMult = 1.0 + 0.2 * tuners;

            string tunerMat = "phosphorite";
            double tempBoost = 15;
            if (spec.Category == "water") { tunerMat = "bleach_stone"; tempBoost = 20; }
            else if (spec.Category == "metal_volcano") { tunerMat = "phosphorite"; tempBoost = 50; }
            else if (spec.Category == "volcano_oil")
            {
                if (spec.Id == "sulfur_geyser") { tunerMat = "salt"; tempBoost = 50; }
                else if (spec.Id == "leaky_oil_fissure") { tunerMat = "abyssalite"; tempBoost = 50; }
                else { tunerMat = "abyssalite"; tempBoost = 75; }
            }
            else if (spec.OutputMaterialId == "chlorine") { tunerMat = "salt"; tempBoost = 15; }
            else if (spec.OutputMaterialId == "hydrogen") { tunerMat = "abyssalite"; tempBoost = 15; }
            else if (spec.OutputMaterialId == "carbon_dioxide" || spec.OutputMaterialId == "liquid_co2") { tunerMat = "bleach_stone"; tempBoost = 15; }

            double tunedTempC = Math.Round(spec.OutputTempC + tuners * tempBoost, 1);
            double erPeriod = Math.Max(1, g.EruptionPeriodSec);
            double erDuty = Math.Min(1, Math.Max(0, g.EruptionDurationSec / erPeriod));
            double totalPeriod = Math.Max(1, g.TotalPeriodCycles);
            double actDuty = Math.Min(1, Math.Max(0, g.ActiveCycles / totalPeriod));
            double dormantCycles = Math.Max(0, totalPeriod - g.ActiveCycles);

            var drill = spec.TwoStageDrill;
            string stageMode = drill != null ? (string.IsNullOrEmpty(g.FissureStageMode) ? "dual_cycle" : g.FissureStageMode) : null;
            bool gasEnabled = drill == null || stageMode != "drill_sulfur_only";
            bool drillEnabled = drill != null && stageMode != "gas_only";

            double activeAvgGs = gasEnabled ? g.EruptionRateGs * erDuty * count * boostMult : 0;
            double overallAvgGs = activeAvgGs * actDuty;
            double overallKgPerCycle = (overallAvgGs * 600.0) / 1000.0;
            double bufferKg = overallKgPerCycle * dormantCycles;

            var phaseRes = ResolveGeyserPhaseOutputs(spec.OutputMaterialId, tunedTempC, overallKgPerCycle);

            double tankCapKg = 5000.0;
            string resLabel = "储液库 (5t)";
            catalog.AllMaterials.TryGetValue(spec.OutputMaterialId, out var mat);
            if ((mat != null && mat.State == "gas") ||
                (phaseRes.PhaseChanged && phaseRes.Outputs.Any(o => o.MaterialId == "steam" || o.MaterialId == "carbon_dioxide")))
            {
                tankCapKg = 1000.0;
                resLabel = phaseRes.Outputs.Any(o => o.MaterialId == "steam") ? "蒸汽室/涡轮直排" : "储气库 (1t)";
            }
            else if ((mat != null && mat.State == "solid") || spec.Category == "metal_volcano")
            {
                tankCapKg = 20000.0;
                resLabel = "存储箱 (20t)";
            }
            int reservoirs = bufferKg > 0 ? (int)Math.Ceiling(bufferKg / tankCapKg) : 0;

            double heatKdtu = 0;
            double turbineW = 0;
            var steamOut = phaseRes.Outputs.FirstOrDefault(o => o.MaterialId == "steam");
            if (steamOut != null && steamOut.AmountPerCycle > 0 && tunedTempC >= 125.0)
            {
                double steamGs = (steamOut.AmountPerCycle * 1000.0) / 600.0;
                heatKdtu = (steamGs * 4.179 * (tunedTempC - 95.0)) / 1000.0;
                double rawW = (heatKdtu / WorkbenchCalculator.SteamTurbineMaxHeatKdtu) * 850.0;
                double maxCapW = (steamGs / 2000.0) * 850.0;
                turbineW = tunedTempC > 200.0 ? Math.Min(rawW, maxCapW) : rawW;
            }
            else
            {
                double shc = mat != null && mat.Shc > 0 ? mat.Shc : 0.45;
                double deltaT = tunedTempC > 130 ? tunedTempC - 125 : 0;
                heatKdtu = (overallAvgGs * shc * deltaT) / 1000.0;
                turbineW = heatKdtu > 0 ? (heatKdtu / WorkbenchCalculator.SteamTurbineMaxHeatKdtu) * 850.0 : 0;
            }
            double tunerCons = (tuners > 0 && gasEnabled) ? 30.0 * erDuty * actDuty * tuners * count : 0;
            double tunerPowerW = tunerCons > 0 ? 120.0 * tuners * count : 0;

            string secMatId = null;
            double secOutKg = 0;
            string drillInMatId = null;
            double drillInKg = 0;
            double drillAvgW = 0;
            double drillPeakW = 0;
            if (drillEnabled && drill != null)
            {
                secMatId = drill.DrillOutputMaterialId;
                secOutKg = Math.Max(0, (g.DrillOutputKgPerCycle ?? drill.DefaultDrillOutputKgPerCycle) * count);
                drillInMatId = drill.DrillInputMaterialId;
                drillInKg = Math.Max(0, (g.DrillInputKgPerCycle ?? drill.DefaultDrillInputKgPerCycle) * count);
                drillPeakW = drill.DrillPeakPowerW * count;
                drillAvgW = Math.Round(drill.DrillPeakPowerW * (stageMode == "drill_sulfur_only" ? 1.0 : drill.DefaultDrillDutyFraction) * count);
            }

            string advice;
            if (phaseRes.PhaseChanged && steamOut != null)
            {
                double saltKg = phaseRes.Outputs.FirstOrDefault(o => o.MaterialId == "salt")?.AmountPerCycle ?? 0;
                int turbinesRec = Math.Max(1, (int)Math.Ceiling(steamOut.AmountPerCycle / 1200.0));
                string saltPart = saltKg > 0.1 ? $"；析出盐 {saltKg:0.#} kg/c 可配漂白石料斗自给调谐仪（需求 {tunerCons:0.#} kg/c）" : "";
                advice = $"调谐相变直出 {steamOut.AmountPerCycle:0.#} kg/c 蒸汽（推荐 {turbinesRec} 台蒸汽涡轮发电约 {turbineW:0} W 并回收等量 95°C 清水）{saltPart}";
            }
            else if (drill != null)
            {
                var parts = new List<string>();
                if (overallKgPerCycle > 0) parts.Add($"第1段：{GetDownstreamReference(spec.OutputMaterialId, overallKgPerCycle)}");
                if (secOutKg > 0) parts.Add($"第2段钻破硫：可供 {secOutKg / 20.0:0.0} 株粘胶棕榈/管虫 或 {secOutKg / 50.0:0.0} 只甜素甲虫");
                advice = string.Join("；", parts);
            }
            else
            {
                advice = GetDownstreamReference(spec.OutputMaterialId, overallKgPerCycle);
            }

            return new GeyserMetrics
            {
                Instance = g,
                Spec = spec,
                ActiveAvgGs = activeAvgGs,
                OverallAvgGs = overallAvgGs,
                OverallKgPerCycle = overallKgPerCycle,
                DormantCycles = dormantCycles,
                DormancyBufferKg = bufferKg,
                RecommendedReservoirs = reservoirs,
                ReservoirTypeLabel = resLabel,
                TunedTempC = tunedTempC,
                ExtractableHeatKdtu = heatKdtu,
                PotentialTurbineW = turbineW,
                GeotunerPowerW = tunerPowerW,
                GeotunerMaterialId = tunerMat,
                GeotunerConsumptionKgPerCycle = tunerCons,
                FissureStageMode = stageMode,
                SecondaryOutputMaterialId = secMatId,
                SecondaryOutputKgPerCycle = secOutKg,
                DrillInputMaterialId = drillInMatId,
                DrillInputKgPerCycle = drillInKg,
                DrillAvgPowerW = drillAvgW,
                DrillPeakPowerW = drillPeakW,
                PhaseChanged = phaseRes.PhaseChanged,
                PhaseChangeNote = phaseRes.PhaseChangeNote,
                EffectiveOutputs = phaseRes.Outputs,
                DownstreamAdvice = advice
            };
        }

        public static (bool PhaseChanged, string PhaseChangeNote, List<ResourceFlow> Outputs) ResolveGeyserPhaseOutputs(
            string outputMaterialId,
            double tunedTempC,
            double overallKgPerCycle)
        {
            var list = new List<ResourceFlow>();
            if (overallKgPerCycle <= 0 || string.IsNullOrEmpty(outputMaterialId))
                return (false, null, list);

            if (outputMaterialId == "salt_water" && tunedTempC >= 102.7)
            {
                list.Add(new ResourceFlow { MaterialId = "steam", AmountPerCycle = overallKgPerCycle * 0.93 });
                list.Add(new ResourceFlow { MaterialId = "salt", AmountPerCycle = overallKgPerCycle * 0.07 });
                return (true, $"调谐后 {tunedTempC:0.#}°C 超过盐水沸点 (99.7°C)，直出 93% 蒸汽 + 7% 盐", list);
            }
            if (outputMaterialId == "brine" && tunedTempC >= 105.8)
            {
                list.Add(new ResourceFlow { MaterialId = "steam", AmountPerCycle = overallKgPerCycle * 0.70 });
                list.Add(new ResourceFlow { MaterialId = "salt", AmountPerCycle = overallKgPerCycle * 0.30 });
                return (true, $"调谐后 {tunedTempC:0.#}°C 超过浓盐水沸点 (102.8°C)，直出 70% 蒸汽 + 30% 盐", list);
            }
            if (outputMaterialId == "polluted_water" && tunedTempC >= 122.4)
            {
                list.Add(new ResourceFlow { MaterialId = "steam", AmountPerCycle = overallKgPerCycle * 0.99 });
                list.Add(new ResourceFlow { MaterialId = "dirt", AmountPerCycle = overallKgPerCycle * 0.01 });
                return (true, $"调谐后 {tunedTempC:0.#}°C 超过污染水沸点 (119.4°C)，直出 99% 蒸汽 + 1% 泥土", list);
            }
            if (outputMaterialId == "water" && tunedTempC >= 102.4)
            {
                list.Add(new ResourceFlow { MaterialId = "steam", AmountPerCycle = overallKgPerCycle });
                return (true, $"调谐后 {tunedTempC:0.#}°C 超过清水沸点 (99.4°C)，直出 100% 蒸汽", list);
            }
            if (outputMaterialId == "polluted_brine" && tunedTempC >= 109.75)
            {
                list.Add(new ResourceFlow { MaterialId = "polluted_water", AmountPerCycle = overallKgPerCycle * 0.7 });
                list.Add(new ResourceFlow { MaterialId = "salt", AmountPerCycle = overallKgPerCycle * 0.3 });
                return (true, $"调谐后 {tunedTempC:0.#}°C 超过污染浓盐水沸点 (106.75°C)，直出 70% 污染水 + 30% 盐（污染水至 119.35°C 才继续沸腾）", list);
            }
            if (outputMaterialId == "liquid_co2" && tunedTempC >= -45.15)
            {
                list.Add(new ResourceFlow { MaterialId = "carbon_dioxide", AmountPerCycle = overallKgPerCycle });
                return (true, $"调谐后 {tunedTempC:0.#}°C 超过液态 CO₂ 沸点 (-48.2°C)，直出 100% 二氧化碳气体", list);
            }
            if (outputMaterialId == "crude_oil" && tunedTempC >= 402.85)
            {
                list.Add(new ResourceFlow { MaterialId = "petroleum", AmountPerCycle = overallKgPerCycle });
                return (true, $"调谐后 {tunedTempC:0.#}°C 超过原油裂解点 (399.9°C)，直出 100% 石油", list);
            }

            list.Add(new ResourceFlow { MaterialId = outputMaterialId, AmountPerCycle = overallKgPerCycle });
            return (false, null, list);
        }

        public static (WorkbenchAnalysis Analysis, FoodConversionSummary Food) ComputeRanchingAndFarming(
            CatalogRepository catalog,
            List<RanchEntry> ranches,
            List<PlantEntry> plants,
            IEnumerable<string> enabledDlcs)
        {
            var virtualMod = new UserCustomModule
            {
                Id = "colony-ranch-farm",
                Name = "种养汇总",
                Critters = (ranches ?? new List<RanchEntry>()).Select(r => new ModuleCritterItem
                {
                    Uid = r.InstanceId,
                    CritterId = r.CritterId,
                    DietId = r.DietId,
                    Count = r.Count,
                    TameHappy = r.TameHappy,
                    AquaticGroomed = r.AquaticGroomed,
                    EggMode = r.EggMode,
                    IncubationBoost = r.IncubationBoost,
                    SeaquineMilkMode = r.SeaquineMilkMode,
                    HappinessBonus = r.HappinessBonus,
                    ProcessingOptions = r.ProcessingOptions,
                    PreferredPreyCritterId = r.PreferredPreyCritterId,
                    ExtraDiets = r.ExtraDiets
                }).ToList(),
                Plants = (plants ?? new List<PlantEntry>()).Select(p => new ModulePlantItem
                {
                    Uid = p.InstanceId,
                    PlantId = p.PlantId,
                    Count = p.Count,
                    Wild = p.Wild,
                    FlowerPot = p.FlowerPot,
                    CritterBoost = p.CritterBoost,
                    FarmerTouch = p.FarmerTouch,
                    Mutation = p.Mutation,
                    PreferredPreyCritterId = p.PreferredPreyCritterId
                }).ToList()
            };

            var analysis = WorkbenchCalculator.Analyze(catalog, virtualMod, enabledDlcs);
            double GetProd(WorkbenchAnalysis a, string id) => a.AllRows.FirstOrDefault(x => x.MaterialId == id)?.Produced ?? 0;
            var food = new FoodConversionSummary
            {
                BarbecueKcalPerCycle = analysis.CritterSummary.MeatKgPerCycle * 2000.0,
                CookedFishKcalPerCycle = analysis.CritterSummary.PacuFilletKgPerCycle * 1600.0
                    + analysis.CritterSummary.ShellfishMeatKgPerCycle * 1600.0
                    + analysis.CritterSummary.PrehistoricPacuFilletKgPerCycle * (4.0 * 2800.0 / 6.0),
                OmeletteKcalPerCycle = GetProd(analysis, "omelette") * 2800.0 + GetProd(analysis, "raw_egg") * 1600.0,
                ToughMeatKcalPerCycle = analysis.CritterSummary.ToughMeatKgPerCycle * (3.2 * 5000.0 / 6.0),
                SquidMeatKcalPerCycle = analysis.CritterSummary.SquidMeatKgPerCycle * 800.0
            };

            foreach (var row in analysis.NetOutputs)
            {
                if (catalog.AllMaterials.TryGetValue(row.MaterialId, out var mat) && mat.UnitType == "kcal")
                    food.PlantKcalPerCycle += row.Net;
            }

            return (analysis, food);
        }

        public static ColonyBalanceResult ComputeColonyBalance(
            CatalogRepository catalog,
            PlannerExchangeDocument doc,
            string currentSaveId = null)
        {
            var res = new ColonyBalanceResult();
            if (doc == null) return res;

            var dlcs = doc.EnabledDlcs ?? new List<string> { "base" };
            var dlcSet = new HashSet<string>(dlcs) { "base" };
            string yieldMode = WorkbenchCalculator.NormalizeStochasticYieldMode(doc.StochasticYieldMode);
            var dupes = doc.Duplicants ?? new DuplicantConfig();
            var bldMap = catalog.GetActiveBuildingMap(dlcSet);
            var map = new Dictionary<string, ColonyMaterialRow>();

            ColonyMaterialRow Ensure(string matId)
            {
                if (!map.TryGetValue(matId, out var row))
                {
                    row = new ColonyMaterialRow { MaterialId = matId };
                    map[matId] = row;
                }
                return row;
            }

            void AddProd(string matId, double amt, string src, double? minAmt = null, double? expAmt = null, double? maxAmt = null, bool isStochastic = false)
            {
                if (string.IsNullOrEmpty(matId)) return;
                if (amt <= 0 && !isStochastic) return;
                var row = Ensure(matId);
                if (amt > 0)
                {
                    row.ProducedPerCycle += amt;
                    row.Sources.Add(new MaterialFlowEntry { Label = src, AmountPerCycle = amt });
                }
                row.MinProducedPerCycle = (row.MinProducedPerCycle ?? 0) + (minAmt ?? amt);
                row.ExpectedProducedPerCycle = (row.ExpectedProducedPerCycle ?? 0) + (expAmt ?? amt);
                row.MaxProducedPerCycle = (row.MaxProducedPerCycle ?? 0) + (maxAmt ?? amt);
                if (isStochastic) row.HasStochasticSource = true;
            }

            void AddCons(string matId, double amt, string sink)
            {
                if (amt <= 0 || string.IsNullOrEmpty(matId)) return;
                var row = Ensure(matId);
                row.ConsumedPerCycle += amt;
                row.Sinks.Add(new MaterialFlowEntry { Label = sink, AmountPerCycle = amt });
            }

            // 1. Duplicants
            if (dupes.NormalCount > 0)
            {
                AddCons("oxygen", 60.0 * dupes.NormalOxygenModifier * dupes.NormalCount, $"普通复制人 ×{dupes.NormalCount}");
                AddProd("carbon_dioxide", 1.2 * dupes.NormalCount, $"普通复制人呼吸 ×{dupes.NormalCount}");
                if (dupes.IncludeDupeFoodKcal)
                    AddCons("food_kcal", 1000.0 * dupes.NormalCount, $"普通复制人饮食 ×{dupes.NormalCount}");
            }
            if (dlcSet.Contains("bionic") && dupes.BionicCount > 0)
            {
                AddCons("oxygen", 60.0 * dupes.BionicCount, $"仿生复制人氧气罐 ×{dupes.BionicCount}");
                AddProd("carbon_dioxide", 1.2 * dupes.BionicCount, $"仿生复制人排气 ×{dupes.BionicCount}");
                AddCons("power_bank", 1.0 * dupes.BionicCount, $"仿生复制人能耗 ×{dupes.BionicCount}");
                AddCons("lubricant", 20.0 * dupes.BionicCount, $"仿生复制人润滑油 ×{dupes.BionicCount}");
                AddProd("gunk", 20.0 * dupes.BionicCount, $"仿生复制人粘渣油 ×{dupes.BionicCount}");
            }
            if (dlcSet.Contains("bionic") && dupes.FlydoCount > 0)
            {
                AddCons("power_bank", 0.25 * dupes.FlydoCount, $"飞度机器人 ×{dupes.FlydoCount}");
            }

            double powerProducedW = 0;
            double powerConsumedW = 0;
            double netHeatKdtu = 0;
            var sapTreeFoodMap = new Dictionary<string, SapTreeFoodConsumptionRow>(StringComparer.Ordinal);

            void AddSapTreeFood(SapTreeFoodConsumptionRow row, double mult = 1.0)
            {
                if (row == null || mult <= 0) return;
                if (sapTreeFoodMap.TryGetValue(row.BuildingId, out var existing))
                {
                    existing.MassKgPerCycle += row.MassKgPerCycle * mult;
                    existing.KcalPerCycle += row.KcalPerCycle * mult;
                    existing.SapKgPerCycle += row.SapKgPerCycle * mult;
                }
                else
                {
                    sapTreeFoodMap[row.BuildingId] = new SapTreeFoodConsumptionRow
                    {
                        BuildingId = row.BuildingId,
                        FoodName = row.FoodName,
                        MaterialId = row.MaterialId,
                        IconKey = row.IconKey,
                        KcalPerKg = row.KcalPerKg,
                        MassKgPerCycle = row.MassKgPerCycle * mult,
                        KcalPerCycle = row.KcalPerCycle * mult,
                        SapKgPerCycle = row.SapKgPerCycle * mult,
                        IsRawMaterial = row.IsRawMaterial
                    };
                }
            }

            // 2. Buildings (per-building source/sink attribution, supporting single & concurrent multi-recipe slots)
            if (doc.IncludeBuildingsInLoop)
            {
                foreach (var entry in doc.Buildings ?? new List<BuildingEntry>())
                {
                    if (entry.Count <= 0) continue;

                    // Parallel multi-stage building (no extraRecipes)
                    if (bldMap.TryGetValue(entry.BuildingId ?? "", out var primaryBaseR) &&
                        dlcSet.Contains(primaryBaseR.Dlc) &&
                        WorkbenchCalculator.HasParallelStages(primaryBaseR) &&
                        !RecipeGroupingHelper.HasMultipleRecipeSlots(entry))
                    {
                        var stageConfigs = WorkbenchCalculator.ResolveBuildingStageConfigs(primaryBaseR, entry);
                        double speedMultP = WorkbenchCalculator.GetSupportMultiplier(catalog, bldMap, entry);
                        string suffixP = speedMultP > 1.001 ? $" ×{entry.Count:0.#} (+{(speedMultP - 1) * 100:0}%)" : $" ×{entry.Count:0.#}";
                        string labelP = $"{primaryBaseR.Name}{suffixP}";
                        var activeStagesP = (primaryBaseR.Stages ?? new List<BuildingStageSpec>())
                            .Where(st => st != null && !string.IsNullOrEmpty(st.Id) && stageConfigs.TryGetValue(st.Id, out var c) && c.Enabled)
                            .ToList();
                        double maxUptime = 0.0;
                        foreach (var st in activeStagesP)
                        {
                            double up = Math.Max(0.0, Math.Min(100.0, stageConfigs[st.Id].UptimePercent)) / 100.0;
                            if (up > maxUptime) maxUptime = up;
                            double flowScale = entry.Count * up * speedMultP;
                            if (flowScale <= 0) continue;
                            var stEff = WorkbenchCalculator.BuildStageVirtualRecipe(primaryBaseR, st, yieldMode);
                            var stExp = WorkbenchCalculator.BuildStageVirtualRecipe(primaryBaseR, st, "expected");
                            foreach (var inp in stEff.Inputs ?? new List<ResourceFlow>())
                                AddCons(inp.MaterialId, inp.AmountPerCycle * flowScale, labelP);
                            for (int oi = 0; oi < (stEff.Outputs?.Count ?? 0); oi++)
                            {
                                var o = stEff.Outputs[oi];
                                var expO = (stExp.Outputs != null && oi < stExp.Outputs.Count) ? stExp.Outputs[oi] : o;
                                bool stFlag = WorkbenchCalculator.IsStochasticFlow(expO);
                                double act = o.AmountPerCycle * flowScale;
                                double lo = WorkbenchCalculator.ResolveStochasticFlowAmount(expO, "conservative") * flowScale;
                                double ex = expO.AmountPerCycle * flowScale;
                                double hi = WorkbenchCalculator.ResolveStochasticFlowAmount(expO, "optimistic") * flowScale;
                                AddProd(o.MaterialId, act, labelP, lo, ex, hi, stFlag);
                            }
                        }
                        if (maxUptime > 0)
                        {
                            var rated = WorkbenchCalculator.ResolveParallelMachineRatedPowerAndHeat(primaryBaseR, activeStagesP);
                            double activeScaleP = entry.Count * maxUptime;
                            if (rated.RatedPowerW < 0) powerProducedW += Math.Abs(rated.RatedPowerW) * activeScaleP;
                            else if (rated.RatedPowerW > 0) powerConsumedW += rated.RatedPowerW * activeScaleP;
                            netHeatKdtu += rated.RatedHeatKdtu * activeScaleP;
                        }
                        continue;
                    }

                    var slots = RecipeGroupingHelper.GetBuildingSlots(entry);
                    var resolvedSlots = new List<(BuildingRecipe Recipe, double RawPct)>();
                    foreach (var sl in slots)
                    {
                        if (!bldMap.TryGetValue(sl.BuildingId ?? "", out var rawSlotR)) continue;
                        if (!dlcSet.Contains(rawSlotR.Dlc)) continue;
                        var effSlotR = WorkbenchCalculator.ResolveEffectiveRecipe(rawSlotR, sl.ToProxyEntry(entry), "expected");
                        resolvedSlots.Add((effSlotR, WorkbenchCalculator.ClampBuildingDutyPct(sl.UptimePercent, effSlotR)));
                    }
                    if (resolvedSlots.Count == 0) continue;

                    bool allUnlimited = resolvedSlots.All(s => WorkbenchCalculator.IsUnlimitedPhaseChange(s.Recipe));
                    double totalRawPct = resolvedSlots.Sum(s => s.RawPct);
                    double overloadScale = (!allUnlimited && totalRawPct > 100.0) ? (100.0 / totalRawPct) : 1.0;
                    double speedMult = WorkbenchCalculator.GetSupportMultiplier(catalog, bldMap, entry);
                    string suffix = speedMult > 1.001 ? $" ×{entry.Count:0.#} (+{(speedMult - 1) * 100:0}%)" : $" ×{entry.Count:0.#}";

                    foreach (var sl in resolvedSlots)
                    {
                        var recipe = sl.Recipe;
                        double uptime = (sl.RawPct * overloadScale) / 100.0;
                        double activeScale = entry.Count * uptime;
                        double flowScale = activeScale * speedMult;
                        string label = $"{recipe.Name}{suffix}";

                        if (recipe.PowerW < 0) powerProducedW += Math.Abs(recipe.PowerW) * activeScale;
                        else if (recipe.PowerW > 0) powerConsumedW += recipe.PowerW * activeScale;
                        netHeatKdtu += recipe.HeatKdtu * activeScale + (recipe.CoolantHeatKdtu ?? 0.0) * flowScale;

                        foreach (var inp in recipe.Inputs ?? new List<ResourceFlow>())
                            AddCons(inp.MaterialId, inp.AmountPerCycle * flowScale, label);
                        foreach (var o in recipe.Outputs ?? new List<ResourceFlow>())
                        {
                            bool st = WorkbenchCalculator.IsStochasticFlow(o);
                            double act = WorkbenchCalculator.ResolveStochasticFlowAmount(o, yieldMode) * flowScale;
                            double lo = WorkbenchCalculator.ResolveStochasticFlowAmount(o, "conservative") * flowScale;
                            double ex = o.AmountPerCycle * flowScale;
                            double hi = WorkbenchCalculator.ResolveStochasticFlowAmount(o, "optimistic") * flowScale;
                            AddProd(o.MaterialId, act, label, lo, ex, hi, st);
                        }
                        if (recipe.FoodSpec != null && flowScale > 0)
                        {
                            double sapOut = (recipe.Outputs?.FirstOrDefault(o => o.MaterialId == "resin")?.AmountPerCycle ?? 0.0) * flowScale;
                            string inMatId = recipe.Inputs != null && recipe.Inputs.Count > 0 ? recipe.Inputs[0].MaterialId : "food_kcal";
                            AddSapTreeFood(new SapTreeFoodConsumptionRow
                            {
                                BuildingId = recipe.Id,
                                FoodName = recipe.FoodSpec.FoodName,
                                MaterialId = inMatId,
                                IconKey = recipe.FoodSpec.IconKey,
                                KcalPerKg = recipe.FoodSpec.KcalPerKg,
                                MassKgPerCycle = recipe.FoodSpec.MassKgPerCycle * flowScale,
                                KcalPerCycle = recipe.FoodSpec.KcalPerCycle * flowScale,
                                SapKgPerCycle = sapOut,
                                IsRawMaterial = recipe.FoodSpec.IsRawMaterial
                            });
                        }
                    }
                }
            }

            // 3A. Optional Plants (evaluated before Ranches so internal harvest supply is visible to critter ExtraDiets)
            bool spacedOutOn = dlcSet.Contains("spaced_out");
            var activePlantItems = new List<ModulePlantItem>();
            if (doc.IncludePlantsInLoop)
            {
                int pIdx = 0;
                foreach (var p in doc.Plants ?? new List<PlantEntry>())
                {
                    pIdx++;
                    if (p == null || p.Count <= 0 || !catalog.Plants.TryGetValue(p.PlantId ?? "", out var spec)) continue;
                    if (!dlcSet.Contains(spec.Dlc)) continue;

                    var pItem = new ModulePlantItem
                    {
                        Uid = string.IsNullOrEmpty(p.InstanceId) ? $"col-p-{pIdx}" : p.InstanceId,
                        PlantId = p.PlantId,
                        Count = p.Count,
                        Wild = p.Wild,
                        FlowerPot = p.FlowerPot,
                        CritterBoost = p.CritterBoost,
                        FarmerTouch = p.FarmerTouch,
                        Mutation = p.Mutation,
                        PreferredPreyCritterId = p.PreferredPreyCritterId
                    };
                    activePlantItems.Add(pItem);

                    var pRates = WorkbenchCalculator.ComputePlantEffectiveRates(
                        catalog, spec, p.Count, p.Wild, p.FlowerPot, p.CritterBoost, p.FarmerTouch, p.Mutation, spacedOutOn);
                    string effMut = pRates.EffectiveMutationId;
                    string mutTag = effMut != "original" ? $"·变异({catalog.GetPlantMutation(effMut).Name})" : "";
                    string modeLbl = (spec.WildOnly || p.Wild) ? "野生" : ((p.FlowerPot ?? false) ? "花盆" : "培育");
                    string pLabel = $"{spec.Name.Split('(')[0].Trim()} {modeLbl}{mutTag} ×{p.Count:0.#}";
                    foreach (var inp in pRates.Inputs)
                        if (inp.AmountPerCycle > 0.0001) AddCons(inp.MaterialId, inp.AmountPerCycle, pLabel);
                    foreach (var o in pRates.Outputs)
                        if (o.AmountPerCycle > 0.0001) AddProd(o.MaterialId, o.AmountPerCycle, pLabel);
                }
            }

            // 3B. Optional Ranches (resolved jointly for live-prey predation, overflow meat, and multi-diet auto-deduction)
            if (doc.IncludeRanchesInLoop)
            {
                var activeRanchPairs = new List<(RanchEntry Entry, ModuleCritterItem Item, CritterSpec Spec)>();
                var perMetrics = new Dictionary<string, ComputedCritterMetrics>(StringComparer.Ordinal);
                var baseProd = new Dictionary<string, double>(StringComparer.Ordinal);
                var baseCons = new Dictionary<string, double>(StringComparer.Ordinal);
                foreach (var kv in map)
                {
                    if (kv.Value.ProducedPerCycle > 0) baseProd[kv.Key] = kv.Value.ProducedPerCycle;
                    if (kv.Value.ConsumedPerCycle > 0) baseCons[kv.Key] = kv.Value.ConsumedPerCycle;
                }
                void AddBProd(string id, double amt) { if (amt > 0 && !string.IsNullOrEmpty(id)) baseProd[id] = baseProd.TryGetValue(id, out var c) ? c + amt : amt; }
                void AddBCons(string id, double amt) { if (amt > 0 && !string.IsNullOrEmpty(id)) baseCons[id] = baseCons.TryGetValue(id, out var c) ? c + amt : amt; }
                void ApplyByprodBase(List<(string MaterialId, double Amount)> rawList, Dictionary<string, string> procOpts)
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
                                foreach (var ex in proc.ExtraInputsPerKg) AddBCons(ex.MaterialId, item.Amount * ex.Ratio);
                            foreach (var o in proc.OutputsPerKg) AddBProd(o.MaterialId, item.Amount * o.Ratio);
                        }
                        else AddBProd(item.MaterialId, item.Amount);
                    }
                }

                int rIdx = 0;
                foreach (var r in doc.Ranches ?? new List<RanchEntry>())
                {
                    rIdx++;
                    if (r == null || r.Count <= 0 || !catalog.Critters.TryGetValue(r.CritterId ?? "", out var spec)) continue;
                    if (!dlcSet.Contains(spec.Dlc)) continue;
                    var primaryDiet = spec.Diets.FirstOrDefault(d => d.Id == r.DietId) ?? spec.Diets.FirstOrDefault();
                    if (primaryDiet == null) continue;

                    string uid = string.IsNullOrEmpty(r.InstanceId) ? $"col-r-{rIdx}" : r.InstanceId;
                    var cItem = new ModuleCritterItem
                    {
                        Uid = uid,
                        CritterId = r.CritterId,
                        DietId = primaryDiet.Id,
                        Count = r.Count,
                        TameHappy = r.TameHappy,
                        AquaticGroomed = r.AquaticGroomed,
                        EggMode = r.EggMode,
                        IncubationBoost = r.IncubationBoost,
                        SeaquineMilkMode = r.SeaquineMilkMode,
                        HappinessBonus = r.HappinessBonus,
                        ProcessingOptions = r.ProcessingOptions,
                        PreferredPreyCritterId = r.PreferredPreyCritterId,
                        ExtraDiets = r.ExtraDiets
                    };
                    activeRanchPairs.Add((r, cItem, spec));

                    var metrics = WorkbenchCalculator.ComputeCritterMetricsForItem(
                        catalog, spec, r.Count, r.TameHappy, r.AquaticGroomed,
                        r.EggMode, r.IncubationBoost, r.SeaquineMilkMode, r.HappinessBonus ?? 0);
                    perMetrics[uid] = metrics;

                    if (metrics.MeatKgPerCycle > 0) AddBProd(metrics.MeatMaterialId, metrics.MeatKgPerCycle);
                    if (metrics.RawEggKgPerCycle > 0) AddBProd(metrics.ResolvedEggMode == "bin_heat_omelette" ? "omelette" : "raw_egg", metrics.RawEggKgPerCycle);
                    ApplyByprodBase(metrics.FixedRawByproducts, r.ProcessingOptions);

                    double metMult = WorkbenchCalculator.ComputeCritterMetabolismMultPublic(spec.IsAquatic, r.TameHappy, r.AquaticGroomed);
                    double scale = r.Count * metMult;
                    bool hasExtras = r.ExtraDiets != null && r.ExtraDiets.Any(ex => ex != null && !string.IsNullOrEmpty(ex.DietId) && ex.DietId != primaryDiet.Id);
                    if (!hasExtras)
                    {
                        if (primaryDiet.Input != null && primaryDiet.Input.AmountPerCycle > 0)
                            AddBCons(primaryDiet.Input.MaterialId, primaryDiet.Input.AmountPerCycle * scale);
                        if (primaryDiet.Outputs != null && primaryDiet.Outputs.Count > 0)
                            ApplyByprodBase(primaryDiet.Outputs.Select(o => (o.MaterialId, o.AmountPerCycle * scale)).ToList(), r.ProcessingOptions);
                    }
                }

                var availInternal = new Dictionary<string, double>(StringComparer.Ordinal);
                foreach (var kv in baseProd)
                {
                    double cAmt = baseCons.TryGetValue(kv.Key, out var cv) ? cv : 0;
                    if (kv.Value - cAmt > 1e-6) availInternal[kv.Key] = kv.Value - cAmt;
                }

                var predRes = LivePredationResolver.Resolve(
                    catalog,
                    activeRanchPairs.Select(x => x.Item).ToList(),
                    perMetrics,
                    activePlantItems,
                    availInternal,
                    spacedOutOn);

                foreach (var pair in activeRanchPairs)
                {
                    var r = pair.Entry;
                    var cItem = pair.Item;
                    var spec = pair.Spec;
                    if (!perMetrics.TryGetValue(cItem.Uid, out var metrics) ||
                        !predRes.DietBreakdowns.TryGetValue(cItem.Uid, out var breakdown))
                        continue;

                    string rLabel = $"{spec.Name}养殖 ×{r.Count:0.#}";

                    if (metrics.MeatKgPerCycle > 0.0001)
                    {
                        AddProd(metrics.MeatMaterialId, metrics.MeatKgPerCycle, rLabel);
                    }
                    if (metrics.RawEggKgPerCycle > 0.0001)
                    {
                        bool isOm = metrics.ResolvedEggMode == "bin_heat_omelette";
                        AddProd(isOm ? "omelette" : "raw_egg", metrics.RawEggKgPerCycle, rLabel);
                    }

                    var rawByproducts = new List<(string MaterialId, double Amount)>();
                    foreach (var slot in breakdown.Slots)
                    {
                        if (slot.EffectiveScale <= 1e-6) continue;
                        var diet = slot.Diet;
                        if (diet.LivePlant != null && (r.PlantMode ?? "domestic") == "domestic" && diet.LivePlant.PlantFertilizer != null)
                        {
                            double plantsNeeded = Math.Ceiling(diet.LivePlant.DomesticPerCritter * slot.EffectiveScale);
                            double alreadyPlanted = 0;
                            if (doc.IncludePlantsInLoop && doc.Plants != null)
                            {
                                var lpSpec = WorkbenchCalculator.ResolveLivePlantSpec(catalog, diet.LivePlant);
                                if (lpSpec != null)
                                    alreadyPlanted = doc.Plants.Where(p => p.PlantId == lpSpec.Id && p.Count > 0).Sum(p => p.Count);
                            }
                            double shortfall = Math.Max(0, plantsNeeded - alreadyPlanted);
                            if (shortfall > 0.001)
                                AddCons(diet.LivePlant.PlantFertilizer.MaterialId, diet.LivePlant.PlantFertilizer.AmountPerCycle * shortfall, $"{diet.LivePlant.PlantName}施肥 ({shortfall:0}株)");
                        }
                        if (diet.Input != null && diet.Input.AmountPerCycle > 0)
                            AddCons(diet.Input.MaterialId, diet.Input.AmountPerCycle * slot.EffectiveScale, rLabel);
                        if (diet.Outputs != null)
                        {
                            double outMult = slot.OutputMultiplier > 0 ? slot.OutputMultiplier : 1.0;
                            foreach (var o in diet.Outputs)
                                rawByproducts.Add((o.MaterialId, o.AmountPerCycle * slot.EffectiveScale * outMult));
                        }
                    }
                    if (metrics.FixedRawByproducts != null && metrics.FixedRawByproducts.Count > 0)
                        rawByproducts.AddRange(metrics.FixedRawByproducts);

                    foreach (var item in rawByproducts)
                    {
                        if (item.Amount <= 0.0001) continue;
                        string chosenId = null;
                        if (r.ProcessingOptions != null) r.ProcessingOptions.TryGetValue(item.MaterialId, out chosenId);
                        if (!string.IsNullOrEmpty(chosenId) && chosenId != "raw" &&
                            catalog.ByproductProcessors.TryGetValue(chosenId, out var proc) &&
                            proc.InputMaterialId == item.MaterialId)
                        {
                            if (proc.ExtraInputsPerKg != null)
                                foreach (var ex in proc.ExtraInputsPerKg)
                                    AddCons(ex.MaterialId, item.Amount * ex.Ratio, rLabel);
                            foreach (var o in proc.OutputsPerKg)
                                AddProd(o.MaterialId, item.Amount * o.Ratio, rLabel);
                        }
                        else
                        {
                            AddProd(item.MaterialId, item.Amount, rLabel);
                        }
                    }
                }

                foreach (var ov in predRes.OverflowMeatFlows)
                {
                    if (ov.AmountPerCycle <= 0.0001) continue;
                    AddProd(ov.MaterialId, ov.AmountPerCycle, $"{ov.CritterName}活体溢出饿死产肉");
                }
            }

            // 4. Optional Geysers (per-geyser attribution + two-stage drill + geotuner)
            if (doc.IncludeGeysersInLoop)
            {
                foreach (var g in doc.Geysers ?? new List<GeyserInstance>())
                {
                    if (!WorkbenchCalculator.IsGeyserVisibleForSave(g, currentSaveId)) continue;
                    var m = ComputeGeyserMetrics(catalog, g);
                    if (m == null || !dlcSet.Contains(m.Spec.Dlc)) continue;

                    string baseLabel = $"{(string.IsNullOrWhiteSpace(g.CustomLabel) ? m.Spec.Name : g.CustomLabel)}{(g.Count > 1 ? $" ×{g.Count:0.#}" : "")}";
                    string tunerTag = (g.GeotunerCount ?? 0) > 0 ? $" · {g.GeotunerCount}台调谐" : "";

                    if (m.EffectiveOutputs != null && m.EffectiveOutputs.Count > 0)
                    {
                        string phaseTag = m.PhaseChanged ? " [相变直出]" : "";
                        foreach (var eff in m.EffectiveOutputs)
                        {
                            if (eff.AmountPerCycle > 0)
                                AddProd(eff.MaterialId, eff.AmountPerCycle, $"{baseLabel}{(m.Spec.TwoStageDrill != null ? " (第1段喷发)" : "")}{tunerTag}{phaseTag}");
                        }
                    }
                    if (!string.IsNullOrEmpty(m.SecondaryOutputMaterialId) && m.SecondaryOutputKgPerCycle > 0)
                        AddProd(m.SecondaryOutputMaterialId, m.SecondaryOutputKgPerCycle, $"{baseLabel} (第2段钻机破除)");
                    if (!string.IsNullOrEmpty(m.DrillInputMaterialId) && m.DrillInputKgPerCycle > 0)
                        AddCons(m.DrillInputMaterialId, m.DrillInputKgPerCycle, $"{baseLabel} {m.Spec.TwoStageDrill?.DrillBuildingName ?? "海洋钻机"}");
                    if (m.DrillAvgPowerW > 0)
                        powerConsumedW += m.DrillAvgPowerW;
                    if (m.GeotunerConsumptionKgPerCycle > 0)
                    {
                        AddCons(m.GeotunerMaterialId, m.GeotunerConsumptionKgPerCycle, $"{baseLabel} 地热调谐 ×{g.GeotunerCount}");
                        powerConsumedW += m.GeotunerPowerW;
                    }
                    if (m.ExtractableHeatKdtu > 0)
                        netHeatKdtu += m.ExtractableHeatKdtu;
                }
            }

            // 5. Independent Custom Modules linked to Colony Loop (separate per-module attribution!)
            if (doc.IncludedModules != null && doc.IncludedModules.Count > 0 && doc.CustomModules != null)
            {
                var modLookup = doc.CustomModules.GroupBy(x => x.Id).ToDictionary(g => g.Key, g => g.First());
                foreach (var link in doc.IncludedModules)
                {
                    if (link == null || !link.Enabled || link.Copies <= 0) continue;
                    if (!modLookup.TryGetValue(link.ModuleId ?? "", out var mod)) continue;

                    var wbM = WorkbenchCalculator.Analyze(catalog, mod, dlcSet, 1.0, currentSaveId, yieldMode);
                    double copies = link.Copies;
                    string mLabel = copies > 1.001 || copies < 0.999
                        ? $"[模块] {mod.Name} ×{copies:0.#}"
                        : $"[模块] {mod.Name}";

                    powerProducedW += wbM.PowerProducedW * copies;
                    powerConsumedW += wbM.PowerConsumedW * copies;
                    netHeatKdtu += wbM.NetHeatKdtu * copies;

                    foreach (var row in wbM.AllRows)
                    {
                        if (row.Net > 0.0001)
                        {
                            if (row.HasStochasticSource && row.MinProduced.HasValue && row.MaxProduced.HasValue)
                            {
                                double lo = Math.Max(0, row.MinProduced.Value - row.Consumed) * copies;
                                double ex = Math.Max(0, (row.ExpectedProduced ?? row.Produced) - row.Consumed) * copies;
                                double hi = Math.Max(0, row.MaxProduced.Value - row.Consumed) * copies;
                                AddProd(row.MaterialId, row.Net * copies, mLabel, lo, ex, hi, true);
                            }
                            else
                            {
                                AddProd(row.MaterialId, row.Net * copies, mLabel);
                            }
                        }
                        else if (row.Net < -0.0001)
                        {
                            AddCons(row.MaterialId, Math.Abs(row.Net) * copies, mLabel);
                        }
                    }

                    if (wbM.SapTreeFoodConsumptions != null)
                    {
                        foreach (var sf in wbM.SapTreeFoodConsumptions)
                            AddSapTreeFood(sf, copies);
                    }
                }
            }

            // 6. Colony-wide post-pass: fold ONLY net-surplus meat/egg/omelette into food_kcal
            // after all cooking buildings, Experiment 52B, and cross-module consumptions are settled,
            // and deduct/hide the folded amount from the source material row to prevent double counting.
            double GetRanchFoodEquivKcalPerUnit(string matId)
            {
                switch (matId)
                {
                    case "pacu_fillet":
                    case "shellfish_meat": return 1600.0;
                    case "prehistoric_pacu_fillet": return 4.0 * 2800.0 / 6.0;
                    case "tough_meat": return 3.2 * 5000.0 / 6.0;
                    case "squid_meat": return 800.0;
                    case "raw_egg": return 1600.0;
                    case "omelette": return 2800.0;
                    case "meat":
                    default: return 2000.0;
                }
            }

            var ranchFoodAutoFoldIds = new[]
            {
                "meat",
                "pacu_fillet",
                "shellfish_meat",
                "prehistoric_pacu_fillet",
                "tough_meat",
                "squid_meat",
                "raw_egg",
                "omelette",
            };

            foreach (var matId in ranchFoodAutoFoldIds)
            {
                if (!map.TryGetValue(matId, out var row)) continue;
                double netSurplus = row.ProducedPerCycle - row.ConsumedPerCycle;
                if (netSurplus <= 1e-4) continue;
                double kcalPerUnit = GetRanchFoodEquivKcalPerUnit(matId);
                double foldedKcal = netSurplus * kcalPerUnit;
                if (foldedKcal <= 1e-3) continue;

                string matName = catalog.GetMaterialName(matId);
                string foldSuffix = matId == "omelette" ? $"{matName}成品" : $"{matName}折算";

                if (row.ConsumedPerCycle <= 1e-4)
                {
                    if (row.Sources.Count > 0)
                    {
                        foreach (var src in row.Sources)
                        {
                            double srcKcal = src.AmountPerCycle * kcalPerUnit;
                            if (srcKcal > 1e-6)
                                AddProd("food_kcal", srcKcal, $"{src.Label} · {foldSuffix}");
                        }
                    }
                    else
                    {
                        AddProd("food_kcal", foldedKcal, foldSuffix);
                    }
                    map.Remove(matId);
                }
                else
                {
                    AddCons(matId, netSurplus, "净剩余折入成品食物热量");
                    string foldLabel = row.Sources.Count == 1
                        ? $"{row.Sources[0].Label} · 净剩余{foldSuffix}"
                        : $"净剩余{foldSuffix}";
                    AddProd("food_kcal", foldedKcal, foldLabel);
                }
            }

            res.PowerProducedW = powerProducedW;
            res.PowerConsumedW = powerConsumedW;
            res.NetHeatKdtu = netHeatKdtu;
            res.Rows = map.Values
                .OrderBy(r => r.NetPerCycle < -0.001 ? 0 : 1)
                .ThenByDescending(r => Math.Abs(r.NetPerCycle))
                .ToList();
            res.DeficitCount = res.Rows.Count(r => r.NetPerCycle < -0.001);
            res.OxygenNetPerCycle = map.TryGetValue("oxygen", out var o2Row) ? o2Row.NetPerCycle : 0;
            res.FoodKcalNetPerCycle = map.TryGetValue("food_kcal", out var foodRow) ? foodRow.NetPerCycle : 0;
            res.SapTreeFoodConsumptions = sapTreeFoodMap.Values.OrderByDescending(f => f.KcalPerCycle).ToList();

            return res;
        }

        public static string GenerateMarkdownReport(
            CatalogRepository catalog,
            PlannerExchangeDocument doc,
            ColonyBalanceResult balance,
            string currentSaveId = null)
        {
            var dlcs = doc.EnabledDlcs ?? new List<string> { "base" };
            var dlcNames = string.Join(" / ", catalog.Raw.Dlcs.Where(d => dlcs.Contains(d.Id)).Select(d => d.Name));
            var dupes = doc.Duplicants ?? new DuplicantConfig();
            var timeUnit = doc.TimeUnit ?? "kg_per_cycle";
            var stockpiles = doc.Stockpiles ?? new Dictionary<string, double>();
            var bldMap = catalog.GetActiveBuildingMap(dlcs);

            var sb = new StringBuilder();
            sb.AppendLine("# 缺氧 ONI U60 殖民地配比与数值报告");
            sb.AppendLine();
            sb.AppendLine($"- **启用版本/DLC**: {dlcNames}");
            sb.AppendLine($"- **显示单位**: {(timeUnit == "kg_per_cycle" ? "kg/周期 (600s)" : "g/秒")}");
            sb.AppendLine($"- **人口配置**: 普通复制人 {dupes.NormalCount} 名 · 仿生复制人 {dupes.BionicCount} 名 · 飞度机器人 {dupes.FlydoCount} 台");
            sb.AppendLine($"- **净电力**: {(balance.NetPowerW >= 0 ? "+" : "")}{Math.Round(balance.NetPowerW)} W (发电 {Math.Round(balance.PowerProducedW)} W / 耗电 {Math.Round(balance.PowerConsumedW)} W)");
            sb.AppendLine($"- **净产热**: {(balance.NetHeatKdtu >= 0 ? "+" : "")}{balance.NetHeatKdtu:0.0} kDTU/s");
            sb.AppendLine();
            sb.AppendLine("## 1. 物质收支汇总");
            sb.AppendLine("| 物质 | 总产出 | 总消耗 | 净收支 | 状态 / 剩余周期 |");
            sb.AppendLine("| :--- | ---: | ---: | ---: | :--- |");

            foreach (var row in balance.Rows)
            {
                string name = catalog.GetMaterialName(row.MaterialId);
                string prod = RateFormatter.FormatRate(catalog, row.ProducedPerCycle, row.MaterialId, timeUnit);
                string cons = RateFormatter.FormatRate(catalog, row.ConsumedPerCycle, row.MaterialId, timeUnit);
                string net = RateFormatter.FormatRate(catalog, row.NetPerCycle, row.MaterialId, timeUnit, true);
                string status = "盈余";
                if (row.NetPerCycle < -0.001)
                {
                    double stock = stockpiles.TryGetValue(row.MaterialId, out var sv) ? sv : 0;
                    string left = stock > 0 ? (stock / Math.Abs(row.NetPerCycle)).ToString("0.0") : "0.0";
                    status = $"赤字 (余 {left} 周期)";
                }
                else if (Math.Abs(row.NetPerCycle) <= 0.001)
                {
                    status = "平衡";
                }
                sb.AppendLine($"| {name} | {prod} | {cons} | {net} | {status} |");
            }

            sb.AppendLine();
            sb.AppendLine("## 2. 生产建筑清单");
            foreach (var b in doc.Buildings ?? new List<BuildingEntry>())
            {
                if (!bldMap.TryGetValue(b.BuildingId ?? "", out var r) || !dlcs.Contains(r.Dlc)) continue;
                double mult = WorkbenchCalculator.GetSupportMultiplier(catalog, bldMap, b);
                string supStr = mult > 1.001 ? $" · U60 辅助加速 +{(mult - 1) * 100:0}%" : "";
                sb.AppendLine($"- **{r.Name}** ×{b.Count:0.#} (运行效率 {b.UptimePercent:0}%{supStr})");
            }

            if (doc.Ranches != null && doc.Ranches.Count > 0)
            {
                sb.AppendLine();
                sb.AppendLine("## 3. 畜牧养殖清单");
                foreach (var r in doc.Ranches)
                {
                    if (!catalog.Critters.TryGetValue(r.CritterId ?? "", out var c) || !dlcs.Contains(c.Dlc)) continue;
                    string st = c.IsAquatic
                        ? (r.AquaticGroomed ? "驯化+水生梳理站" : r.TameHappy ? "驯化未梳理" : "野生")
                        : (r.TameHappy ? "驯化快乐" : "野生");
                    sb.AppendLine($"- **{c.Name}** ×{r.Count:0.#} ({st})");
                }
            }

            return sb.ToString().TrimEnd();
        }
    }
}
