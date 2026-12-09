using System;
using System.Collections.Generic;
using System.Linq;

namespace OniModulePlannerMod.Engine
{
    public class NuclearCalcInput
    {
        public string ReactorType { get; set; } = "research_reactor"; // research_reactor | ir_abwr_reactor
        public int ReactorCount { get; set; } = 1;
        public double WaterFlowPerReactorGs { get; set; } = 4000.0;
        public double WaterInletTempC { get; set; } = 30.0;
        public double SteamRoomTempC { get; set; } = 200.0;
        public string TurbineType { get; set; } = "steam_turbine"; // steam_turbine | ir_steam_engine_generator
        public bool UseAquatunerCooling { get; set; } = true;
        public string CoolantType { get; set; } = "polluted_water"; // polluted_water | nuclear_waste | super_coolant

        public NuclearCalcInput Clone()
        {
            return new NuclearCalcInput
            {
                ReactorType = ReactorType,
                ReactorCount = ReactorCount,
                WaterFlowPerReactorGs = WaterFlowPerReactorGs,
                WaterInletTempC = WaterInletTempC,
                SteamRoomTempC = SteamRoomTempC,
                TurbineType = TurbineType,
                UseAquatunerCooling = UseAquatunerCooling,
                CoolantType = CoolantType
            };
        }
    }

    public class AquatunerCoolantSpec
    {
        public string Id { get; set; }
        public string Name { get; set; }
        public string ShortName { get; set; }
        public double Shc { get; set; }
        public double CoolingKdtuPerUnit { get; set; }
        public double MaxTurbinesPerUnit { get; set; }
        public int SafeTurbinesPerUnit { get; set; }
        public double UnitsNeededExact { get; set; }
        public int UnitsNeededCeil { get; set; }
        public string TempRangeNote { get; set; }
    }

    public class WikiTempCalibrationRow
    {
        public int SteamTempC { get; set; }
        public double HeatKdtu { get; set; }
        public double PureVanillaTurbines { get; set; }
        public double LoopVanillaTurbines { get; set; }
        public double PureGrossPowerW { get; set; }
        public double WastedHeatPercent { get; set; }
    }

    public class NuclearPerReactorResult
    {
        public double EnrichedUraniumKgPerCycle { get; set; }
        public double WaterSetGs { get; set; }
        public double FullWaterFlowGs { get; set; }
        public double WaterInGs { get; set; }
        public double WaterInKgPerCycle { get; set; }
        public bool IsPipeBackedUp { get; set; }
        public double ReactedWaterGs { get; set; }
        public double SteamOutGs { get; set; }
        public double SteamOutKgPerCycle { get; set; }
        public double NuclearWasteGs { get; set; }
        public double NuclearWasteKgPerCycle { get; set; }
        public double CoreTempC { get; set; }
        public double SteamExhaustTempC { get; set; }
        public double SteamHeatKdtu { get; set; }
        public double WasteHeatKdtu { get; set; }
        public double TotalHeatKdtu { get; set; }
        public double MeltdownMarginC { get; set; }
        public bool WasteBoilingWarning { get; set; }
        public string Stability { get; set; } // safe | caution | clrr_optimal | high_risk | meltdown
        public string StabilityLabel { get; set; }
        public string StabilityAdvice { get; set; }
    }

    public class TurbineSizingSummary
    {
        public string TurbineId { get; set; }
        public string Name { get; set; }
        public string Footprint { get; set; }
        public int WidthTiles { get; set; }
        public double RatedPowerW { get; set; }
        public double EffectivePowerPerUnitW { get; set; }
        public double MaxSteamGs { get; set; }
        public double HeatDeletionPerUnitKdtu { get; set; }
        public double SelfHeatPerUnitKdtu { get; set; }
        public double PureCountByHeat { get; set; }
        public double ExactCountByHeat { get; set; }
        public double ExactCountBySteam { get; set; }
        public int RecommendedCount { get; set; }
        public int TotalWidthTiles { get; set; }
        public double GrossPowerW { get; set; }
        public double TotalSelfHeatKdtu { get; set; }
        public bool UseAquatunerCooling { get; set; }
        public double AquatunerCoolingPerUnitKdtu { get; set; }
        public double MaxTurbinesPerAquatuner { get; set; }
        public int SafeTurbinesPerAquatuner { get; set; }
        public double AquatunerExact { get; set; }
        public int AquatunerCount { get; set; }
        public double AquatunerLoadPercent { get; set; }
        public double AquatunerAvgPowerW { get; set; }
        public double NetPowerW { get; set; }
        public double RefinedMetalKg { get; set; }
        public string SecondaryMatName { get; set; }
        public double SecondaryMatKg { get; set; }
        public double WastedHeatPercent { get; set; }
        public List<AquatunerCoolantSpec> AquatunerMatrix { get; set; } = new List<AquatunerCoolantSpec>();
    }

    public class UraniumSupplyRoute
    {
        public string Id { get; set; }
        public string Name { get; set; }
        public string Dlc { get; set; }
        public string YieldLabel { get; set; }
        public string BuildingsSummary { get; set; }
        public string ExactUnitsText { get; set; }
        public double AvgPowerW { get; set; }
        public double PeakPowerW { get; set; }
        public double UraniumOreKgPerCycle { get; set; }
        public List<string> ExtraInputs { get; set; } = new List<string>();
        public List<string> Byproducts { get; set; } = new List<string>();
        public string ConstructionMats { get; set; }
        public string Highlights { get; set; }
        public bool AvailableWithDlcs { get; set; }
    }

    public class NuclearTotalResult
    {
        public double EnrichedUraniumKgPerCycle { get; set; }
        public double WaterInGs { get; set; }
        public double WaterInKgPerCycle { get; set; }
        public double SteamOutGs { get; set; }
        public double SteamOutKgPerCycle { get; set; }
        public double NuclearWasteGs { get; set; }
        public double NuclearWasteKgPerCycle { get; set; }
        public double TotalHeatKdtu { get; set; }
        public TurbineSizingSummary SelectedTurbine { get; set; }
        public TurbineSizingSummary VanillaTurbine { get; set; }
        public TurbineSizingSummary IrSmallTurbine { get; set; }
        public double NetWaterMakeupGs { get; set; }
        public double NetWaterMakeupKgPerCycle { get; set; }
        public double PeakSafeWaterFlowGs { get; set; }
        public double PeakSafeHeatKdtuPerReactor { get; set; }
        public double PeakSafeGrossPowerWPerReactor { get; set; }
    }

    public class NuclearCalcResult
    {
        public NuclearCalcInput Input { get; set; }
        public NuclearPerReactorResult PerReactor { get; set; }
        public NuclearTotalResult Total { get; set; }
        public List<UraniumSupplyRoute> UraniumRoutes { get; set; } = new List<UraniumSupplyRoute>();
        public List<WikiTempCalibrationRow> WikiCalibrationRows { get; set; } = new List<WikiTempCalibrationRow>();
    }

    public class NuclearPreset
    {
        public string Id { get; set; }
        public string Label { get; set; }
        public string Subtitle { get; set; }
        public string ReactorType { get; set; }
        public int ReactorCount { get; set; }
        public double WaterFlowPerReactorGs { get; set; }
        public double WaterInletTempC { get; set; }
        public double SteamRoomTempC { get; set; }
        public bool? UseAquatunerCooling { get; set; }
        public string CoolantType { get; set; }
        public string TurbineType { get; set; }
    }

    public static class NuclearPowerEngine
    {
        public const double MeltdownTempC = 2726.85; // 3000 K in ONI
        public const double WasteBoilingTempC = 526.85; // 800 K: Liquid Nuclear Waste -> Nuclear Fallout
        public const double ReactorOverpressureKg = 150.0;
        private const double WaterShc = 4.179;
        private const double WasteShc = 7.44;
        private const double SuperCoolantShc = 8.44;
        private const double TurbineReturnTempC = 95.0;
        private const double SecondsPerCycle = 600.0;
        private const double ResearchReactorFissionKdtu = 5882.0;
        private const double ResearchReactorWasteKgPerCycle = 1000.0;
        private const double ResearchReactorWasteGs = (ResearchReactorWasteKgPerCycle * 1000.0) / SecondsPerCycle;

        public static readonly List<NuclearPreset> Presets = new List<NuclearPreset>
        {
            new NuclearPreset
            {
                Id = "wiki_30c_full",
                Label = "Wiki基准(30°C)",
                Subtitle = "30°C满水(~3,804 g/s)·裸堆8.99台/闭环10台",
                ReactorType = "research_reactor",
                ReactorCount = 1,
                WaterFlowPerReactorGs = 4000,
                WaterInletTempC = 30,
                SteamRoomTempC = 200,
                UseAquatunerCooling = true,
                CoolantType = "polluted_water"
            },
            new NuclearPreset
            {
                Id = "closed_loop_95c",
                Label = "95°C闭环满水",
                Subtitle = "95°C回水(~4,615 g/s,净补水0)·约12台蒸汽机",
                ReactorType = "research_reactor",
                ReactorCount = 1,
                WaterFlowPerReactorGs = 5000,
                WaterInletTempC = 95,
                SteamRoomTempC = 200,
                UseAquatunerCooling = true,
                CoolantType = "nuclear_waste"
            },
            new NuclearPreset
            {
                Id = "clrr_safe",
                Label = "稳健CLRR",
                Subtitle = "95°C回水1,500 g/s·堆芯~1,393°C·~20kW净",
                ReactorType = "research_reactor",
                ReactorCount = 1,
                WaterFlowPerReactorGs = 1500,
                WaterInletTempC = 95,
                SteamRoomTempC = 200,
                UseAquatunerCooling = true,
                CoolantType = "nuclear_waste"
            },
            new NuclearPreset
            {
                Id = "clrr_high",
                Label = "高压CLRR",
                Subtitle = "95°C回水1,050 g/s·堆芯~2,130°C·~28kW净",
                ReactorType = "research_reactor",
                ReactorCount = 1,
                WaterFlowPerReactorGs = 1050,
                WaterInletTempC = 95,
                SteamRoomTempC = 200,
                UseAquatunerCooling = true,
                CoolantType = "super_coolant"
            },
            new NuclearPreset
            {
                Id = "ir_abwr_compact",
                Label = "ABWR 堆",
                Subtitle = "6,000 g/s · 工业革命紧凑型",
                ReactorType = "ir_abwr_reactor",
                ReactorCount = 1,
                WaterFlowPerReactorGs = 6000,
                WaterInletTempC = 95,
                SteamRoomTempC = 200,
                UseAquatunerCooling = true,
                CoolantType = "polluted_water",
                TurbineType = "ir_steam_engine_generator"
            }
        };

        private static double Clamp(double v, double min, double max) => Math.Max(min, Math.Min(max, v));

        public static double GetResearchReactorFullWaterGs(double waterInletTempC)
        {
            double inlet = Clamp(waterInletTempC, 5.0, 95.0);
            return ResearchReactorFissionKdtu / ((WaterShc * Math.Max(50.0, 400.0 - inlet)) / 1000.0);
        }

        private static (double steamExhaustTempC, double coreTempC, double ratio) ComputeResearchReactorTemps(
            double waterInGs,
            double fullWaterGs,
            double inlet)
        {
            double ratio = Clamp(waterInGs / Math.Max(1.0, fullWaterGs), 0.14, 1.0);
            if (waterInGs >= fullWaterGs - 0.5)
            {
                return (400.0, 445.0, ratio);
            }
            double steamTemp = Math.Min(
                MeltdownTempC,
                inlet + ResearchReactorFissionKdtu / ((waterInGs * WaterShc) / 1000.0));
            double coreTemp = steamTemp + 45.0 / Math.Pow(ratio, 1.85);
            return (steamTemp, coreTemp, ratio);
        }

        public static double GetSafeMinClrrWaterGs(double waterInletTempC)
        {
            double inlet = Clamp(waterInletTempC, 5.0, 95.0);
            double fullW = GetResearchReactorFullWaterGs(inlet);
            double lo = 700.0;
            double hi = fullW;
            for (int i = 0; i < 24; i++)
            {
                double mid = (lo + hi) / 2.0;
                var temps = ComputeResearchReactorTemps(Math.Min(mid, fullW), fullW, inlet);
                if (temps.coreTempC > 2450.0) lo = mid;
                else hi = mid;
            }
            return Math.Ceiling(hi / 10.0) * 10.0;
        }

        private static NuclearPerReactorResult EvaluateSingleReactor(
            string reactorType,
            double waterFlowGsRaw,
            double waterInletTempC,
            double steamRoomTempC)
        {
            double inlet = Clamp(waterInletTempC, 5.0, 95.0);
            double tRoom = Clamp(steamRoomTempC, 125.0, 350.0);

            if (reactorType == "ir_abwr_reactor")
            {
                double w = Clamp(waterFlowGsRaw, 1200.0, 6000.0);
                double reactedWaterGs = 100.0;
                double steamOutGs = Math.Max(0.0, w - reactedWaterGs);
                double nuclearWasteGs = 70000.0 / SecondsPerCycle;
                double loadRatio = (6000.0 - w) / (6000.0 - 1200.0);
                double coreTempC = 385.0 + 195.0 * loadRatio + (inlet - 30.0) * 0.25;
                double steamExhaustTempC = 345.0 + 145.0 * loadRatio + (inlet - 30.0) * 0.2;
                double steamHeatKdtu = (steamOutGs * WaterShc * Math.Max(0.0, steamExhaustTempC - TurbineReturnTempC)) / 1000.0;
                double wasteHeatKdtu = (nuclearWasteGs * WasteShc * Math.Max(0.0, coreTempC - tRoom)) / 1000.0;
                double totalHeatKdtu = steamHeatKdtu + wasteHeatKdtu + 120.0;

                return new NuclearPerReactorResult
                {
                    EnrichedUraniumKgPerCycle = 10.0,
                    WaterSetGs = w,
                    FullWaterFlowGs = 6000.0,
                    WaterInGs = w,
                    WaterInKgPerCycle = (w * SecondsPerCycle) / 1000.0,
                    IsPipeBackedUp = false,
                    ReactedWaterGs = reactedWaterGs,
                    SteamOutGs = steamOutGs,
                    SteamOutKgPerCycle = (steamOutGs * SecondsPerCycle) / 1000.0,
                    NuclearWasteGs = nuclearWasteGs,
                    NuclearWasteKgPerCycle = 70.0,
                    CoreTempC = coreTempC,
                    SteamExhaustTempC = steamExhaustTempC,
                    SteamHeatKdtu = steamHeatKdtu,
                    WasteHeatKdtu = wasteHeatKdtu,
                    TotalHeatKdtu = totalHeatKdtu,
                    MeltdownMarginC = MeltdownTempC - coreTempC,
                    WasteBoilingWarning = coreTempC > WasteBoilingTempC,
                    Stability = "safe",
                    StabilityLabel = "加压稳态（安全）",
                    StabilityAdvice = "ABWR 沸水堆自带加压稳态控温，无需限流卡温；供水越接近 6,000 g/s 总发热量与蒸汽产量越高。"
                };
            }

            // Official ONI Wiki Research Reactor First-Law Model
            double waterSetGs = Clamp(waterFlowGsRaw, 700.0, 5000.0);
            double fullWaterGs = GetResearchReactorFullWaterGs(inlet);
            double waterInGs = Math.Min(waterSetGs, fullWaterGs);
            bool isBackedUp = waterSetGs > fullWaterGs + 5.0;
            double rReacted = 0.0;
            double rSteamOut = waterInGs;

            var (rSteamTemp, rCoreTemp, ratio) = ComputeResearchReactorTemps(waterInGs, fullWaterGs, inlet);

            double rSteamHeat = (rSteamOut * WaterShc * Math.Max(0.0, rSteamTemp - TurbineReturnTempC)) / 1000.0;
            double rWasteHeat = (ResearchReactorWasteGs * WasteShc * Math.Max(0.0, rCoreTemp - tRoom)) / 1000.0;
            double rTotalHeat = rSteamHeat + rWasteHeat;

            string stability;
            string stabilityLabel;
            string stabilityAdvice;
            if (rCoreTemp >= MeltdownTempC - 20.0)
            {
                stability = "meltdown";
                stabilityLabel = "熔毁红线（禁止直连）";
                stabilityAdvice = $"堆芯温度已触及 2,726.85°C (3000K) 熔毁阈值！在 {inlet:0}°C 进水下须将供水提至 ≥{GetSafeMinClrrWaterGs(inlet):0} g/s，并防止周围气压 >{ReactorOverpressureKg:0} kg/格。";
            }
            else if (rCoreTemp >= 2300.0)
            {
                stability = "high_risk";
                stabilityLabel = "极限高压限流（需双液库防断水）";
                stabilityAdvice = $"堆芯裕度不足 430°C，断水或气压 >{ReactorOverpressureKg:0} kg/格易熔毁；核废料 {rCoreTemp:0}°C 远超 526.85°C 沸点，须落入蒸汽室速冷防气化。";
            }
            else if (rCoreTemp >= 1100.0)
            {
                stability = "clrr_optimal";
                stabilityLabel = "限流高效区（CLRR 推荐）";
                stabilityAdvice = $"处于限流水热倍增高效区（实耗 {waterInGs:0} g/s），1,667 g/s 高比热容核废料携出 {rWasteHeat / 1000.0:0.0} MDTU/s 热能；底部用网格砖悬空滴入蒸汽室防废料气化。";
            }
            else if (!isBackedUp && ratio < 0.96)
            {
                stability = "caution";
                stabilityLabel = "轻度限流（稳健增益）";
                stabilityAdvice = $"堆芯安全裕度 >1,600°C，95°C 蒸汽机回水闭环净补水 0 g/s。保持周围气压 <{ReactorOverpressureKg:0} kg/格。";
            }
            else
            {
                stability = "safe";
                stabilityLabel = "标准满水稳态（官方 Wiki 基准）";
                stabilityAdvice = $"{inlet:0}°C 进水已达满水自平衡（实耗 {fullWaterGs:0} g/s{(isBackedUp ? "，超出流量在管内背压排队" : "")}），堆芯恒定约 445°C、核废料不气化，容错率最高。";
            }

            return new NuclearPerReactorResult
            {
                EnrichedUraniumKgPerCycle = 10.0,
                WaterSetGs = waterSetGs,
                FullWaterFlowGs = fullWaterGs,
                WaterInGs = waterInGs,
                WaterInKgPerCycle = (waterInGs * SecondsPerCycle) / 1000.0,
                IsPipeBackedUp = isBackedUp,
                ReactedWaterGs = rReacted,
                SteamOutGs = rSteamOut,
                SteamOutKgPerCycle = (rSteamOut * SecondsPerCycle) / 1000.0,
                NuclearWasteGs = ResearchReactorWasteGs,
                NuclearWasteKgPerCycle = ResearchReactorWasteKgPerCycle,
                CoreTempC = rCoreTemp,
                SteamExhaustTempC = rSteamTemp,
                SteamHeatKdtu = rSteamHeat,
                WasteHeatKdtu = rWasteHeat,
                TotalHeatKdtu = rTotalHeat,
                MeltdownMarginC = MeltdownTempC - rCoreTemp,
                WasteBoilingWarning = rCoreTemp > WasteBoilingTempC,
                Stability = stability,
                StabilityLabel = stabilityLabel,
                StabilityAdvice = stabilityAdvice
            };
        }

        private static TurbineSizingSummary BuildTurbineSummary(
            string turbineId,
            double totalHeatKdtu,
            double totalSteamOutGs,
            double steamRoomTempC,
            bool useAquatunerCooling,
            string coolantType)
        {
            double tRoom = Clamp(steamRoomTempC, 125.0, 350.0);
            double deltaT = Math.Max(30.0, tRoom - TurbineReturnTempC);
            bool isSmall = turbineId == "ir_steam_engine_generator";

            double maxSteamGs = isSmall ? 2000.0 / 3.0 : 2000.0;
            double ratedPowerW = isSmall ? 850.0 / 3.0 : 850.0;
            double baseSelfHeat = isSmall ? 1.5 : 4.0;
            double heatDeletionPerUnit = (maxSteamGs * WaterShc * deltaT) / 1000.0;
            double effectivePowerPerUnit = Math.Min(ratedPowerW, ratedPowerW * (deltaT / 105.0));
            double selfHeatPerUnit = baseSelfHeat + 0.1 * heatDeletionPerUnit;

            double pureByHeat = totalHeatKdtu / Math.Max(1e-3, heatDeletionPerUnit);
            double netRemovalInLoop = Math.Max(1e-3, 0.9 * heatDeletionPerUnit - baseSelfHeat);
            double exactByHeat = useAquatunerCooling ? totalHeatKdtu / netRemovalInLoop : pureByHeat;
            double exactBySteam = totalSteamOutGs / maxSteamGs;
            double exactCount = Math.Max(exactByHeat, exactBySteam);
            int recCount = Math.Max(1, (int)Math.Ceiling(exactCount - 1e-4));

            double grossPowerW = exactByHeat * effectivePowerPerUnit;
            double totalSelfHeat = exactCount * selfHeatPerUnit;

            var coolantDefs = new[]
            {
                new { Id = "polluted_water", Name = "污染水 / 清水", ShortName = "污/清水", Shc = WaterShc, Note = "-20~119°C 通用" },
                new { Id = "nuclear_waste", Name = "液态核废料(自产)", ShortName = "核废料", Shc = WasteShc, Note = "26.9~526.8°C 免费高比热" },
                new { Id = "super_coolant", Name = "超级冷却剂", ShortName = "超冷", Shc = SuperCoolantShc, Note = "-271~436°C 极限能效" }
            };

            var matrix = new List<AquatunerCoolantSpec>();
            foreach (var cd in coolantDefs)
            {
                double coolKdtu = 140.0 * cd.Shc;
                double maxTurb = coolKdtu / Math.Max(1e-3, selfHeatPerUnit);
                int safeTurb = Math.Max(1, (int)Math.Floor(maxTurb));
                double unitsExact = useAquatunerCooling ? totalSelfHeat / coolKdtu : 0.0;
                int unitsCeil = useAquatunerCooling ? Math.Max(1, (int)Math.Ceiling(unitsExact - 1e-4)) : 0;
                matrix.Add(new AquatunerCoolantSpec
                {
                    Id = cd.Id,
                    Name = cd.Name,
                    ShortName = cd.ShortName,
                    Shc = cd.Shc,
                    CoolingKdtuPerUnit = coolKdtu,
                    MaxTurbinesPerUnit = maxTurb,
                    SafeTurbinesPerUnit = safeTurb,
                    UnitsNeededExact = unitsExact,
                    UnitsNeededCeil = unitsCeil,
                    TempRangeNote = cd.Note
                });
            }

            var activeAq = matrix.FirstOrDefault(m => m.Id == coolantType) ?? matrix[0];
            double aqExact = activeAq.UnitsNeededExact;
            int aqCount = activeAq.UnitsNeededCeil;
            double aqLoadPct = aqCount > 0 ? Math.Min(100.0, (aqExact / aqCount) * 100.0) : 0.0;
            double aqAvgW = useAquatunerCooling ? aqExact * 1200.0 : 0.0;
            double netPowerW = grossPowerW - aqAvgW;

            int widthTiles = isSmall ? 1 : 5;
            double wastedPct = tRoom > 200.0 ? ((tRoom - 200.0) / deltaT) * 100.0 : 0.0;

            return new TurbineSizingSummary
            {
                TurbineId = turbineId,
                Name = isSmall ? "小型蒸汽机 (工业革命)" : "原版蒸汽涡轮机",
                Footprint = isSmall ? "1×5 (单格宽)" : "5×3",
                WidthTiles = widthTiles,
                RatedPowerW = ratedPowerW,
                EffectivePowerPerUnitW = effectivePowerPerUnit,
                MaxSteamGs = maxSteamGs,
                HeatDeletionPerUnitKdtu = heatDeletionPerUnit,
                SelfHeatPerUnitKdtu = selfHeatPerUnit,
                PureCountByHeat = pureByHeat,
                ExactCountByHeat = exactByHeat,
                ExactCountBySteam = exactBySteam,
                RecommendedCount = recCount,
                TotalWidthTiles = recCount * widthTiles,
                GrossPowerW = grossPowerW,
                TotalSelfHeatKdtu = totalSelfHeat,
                UseAquatunerCooling = useAquatunerCooling,
                AquatunerCoolingPerUnitKdtu = activeAq.CoolingKdtuPerUnit,
                MaxTurbinesPerAquatuner = activeAq.MaxTurbinesPerUnit,
                SafeTurbinesPerAquatuner = activeAq.SafeTurbinesPerUnit,
                AquatunerExact = aqExact,
                AquatunerCount = aqCount,
                AquatunerLoadPercent = aqLoadPct,
                AquatunerAvgPowerW = aqAvgW,
                NetPowerW = netPowerW,
                RefinedMetalKg = recCount * (isSmall ? 250.0 : 800.0),
                SecondaryMatName = isSmall ? "硫化橡胶" : "塑料",
                SecondaryMatKg = recCount * (isSmall ? 1.0 : 200.0),
                WastedHeatPercent = wastedPct,
                AquatunerMatrix = matrix
            };
        }

        private static List<UraniumSupplyRoute> BuildUraniumRoutes(
            double requiredEnrichedKgPerCycle,
            double reactorWasteKgPerCycle,
            HashSet<string> dlcSet)
        {
            bool hasSO = dlcSet.Contains("spaced_out");
            bool hasIR = dlcSet.Contains("industrial_rev");

            double centExact = requiredEnrichedKgPerCycle / 30.0;
            int centUnits = Math.Max(1, (int)Math.Ceiling(centExact - 1e-4));
            double centOre = requiredEnrichedKgPerCycle * 5.0;
            double centDepleted = requiredEnrichedKgPerCycle * 4.0;

            double beetaExact = requiredEnrichedKgPerCycle / 9.0;
            int beetaUnits = Math.Max(1, (int)Math.Ceiling(beetaExact - 1e-4));
            double beetaOre = requiredEnrichedKgPerCycle / 0.9;

            double irYellowcake = requiredEnrichedKgPerCycle / 0.7;
            double irCalcExact = irYellowcake / 750.0;
            int irCalcUnits = Math.Max(1, (int)Math.Ceiling(irCalcExact - 1e-4));
            double irZippeExact = requiredEnrichedKgPerCycle / 21.0;
            int irZippeUnits = Math.Max(1, (int)Math.Ceiling(irZippeExact - 1e-4));
            double irRadbolts = (irYellowcake / 750.0) * 150.0;
            double irDepleted = requiredEnrichedKgPerCycle * (9.0 / 21.0);

            double repCalcExact = irYellowcake / 750.0;
            int repCalcUnits = Math.Max(1, (int)Math.Ceiling(repCalcExact - 1e-4));
            double repZippeExact = requiredEnrichedKgPerCycle / 21.0;
            int repZippeUnits = Math.Max(1, (int)Math.Ceiling(repZippeExact - 1e-4));
            double repWasteNeeded = repCalcExact * 500.25;
            double repDepletedNeeded = repCalcExact * 249.75;
            double repDepletedFromZippe = repZippeExact * 9.0;
            double repDepletedNet = Math.Max(0.0, repDepletedNeeded - repDepletedFromZippe);
            double repRadbolts = repCalcExact * 375.0;
            double wasteSurplus = Math.Max(0.0, reactorWasteKgPerCycle - repWasteNeeded);
            double wasteSharePct = Math.Min(100.0, (repWasteNeeded / Math.Max(1.0, reactorWasteKgPerCycle)) * 100.0);

            return new List<UraniumSupplyRoute>
            {
                new UraniumSupplyRoute
                {
                    Id = "centrifuge",
                    Name = "原版铀素离心机",
                    Dlc = "spaced_out",
                    YieldLabel = "20% 提纯率（最简搭建）",
                    BuildingsSummary = $"{centUnits} 台铀素离心机",
                    ExactUnitsText = $"需 {centUnits} 台（实需 {centExact:0.00} 台，稼动 {Math.Min(100, (int)Math.Round((centExact / centUnits) * 100.0))}%）",
                    AvgPowerW = centExact * 480.0,
                    PeakPowerW = centUnits * 480.0,
                    UraniumOreKgPerCycle = centOre,
                    Byproducts = new List<string> { $"贫铀 {centDepleted:0.#} kg/c" },
                    ConstructionMats = $"{centUnits * 800:N0} kg 精炼金属",
                    Highlights = "无需低温与辐射粒子，随时可建；铀矿消耗高（5倍浓缩铀需求）。",
                    AvailableWithDlcs = hasSO
                },
                new UraniumSupplyRoute
                {
                    Id = "beeta",
                    Name = "辐射蜂巢生物提纯",
                    Dlc = "spaced_out",
                    YieldLabel = "90% 提纯率（0W 极省矿）",
                    BuildingsSummary = $"{beetaUnits} 个辐射蜂巢",
                    ExactUnitsText = $"需 {beetaUnits} 个蜂巢（实需 {beetaExact:0.00} 个，低温 <0°C）",
                    AvgPowerW = 0.0,
                    PeakPowerW = 0.0,
                    UraniumOreKgPerCycle = beetaOre,
                    ExtraInputs = new List<string> { "<0°C 低温室 + 防辐射采集" },
                    Byproducts = new List<string> { $"核废料约 {beetaExact:0.#} kg/c" },
                    ConstructionMats = "0 建筑耗材（需自动清扫器+冷却）",
                    Highlights = "原版最高铀矿利用率（比离心机省 77.8% 铀矿）且零耗电。",
                    AvailableWithDlcs = hasSO
                },
                new UraniumSupplyRoute
                {
                    Id = "ir_primary",
                    Name = "工业革命一次线（煅烧 + 齐佩）",
                    Dlc = "industrial_rev",
                    YieldLabel = "70% 提纯率（大产能工业线）",
                    BuildingsSummary = $"{irCalcUnits} 煅烧炉 + {irZippeUnits} 齐佩离心机",
                    ExactUnitsText = $"煅烧 {irCalcUnits} 台({irCalcExact * 100.0:0.#}%) + 齐佩 {irZippeUnits} 台({Math.Min(100, (int)Math.Round((irZippeExact / irZippeUnits) * 100.0))}%)",
                    AvgPowerW = irCalcExact * 3000.0 + irZippeExact * 800.0,
                    PeakPowerW = irCalcUnits * 3000.0 + irZippeUnits * 800.0,
                    UraniumOreKgPerCycle = irYellowcake,
                    ExtraInputs = new List<string> { $"氧石 {irYellowcake:0.#} kg/c", $"辐射粒子 {irRadbolts:0.#} 颗/c" },
                    Byproducts = new List<string> { $"贫铀 {irDepleted:0.#} kg/c" },
                    ConstructionMats = $"{irCalcUnits}×煅烧炉 + {irZippeUnits}×齐佩（钢/精炼金属/塑料）",
                    Highlights = "无需低温蜂巢即可实现 70% 高提纯率，适合常温工业区量产。",
                    AvailableWithDlcs = hasIR
                },
                new UraniumSupplyRoute
                {
                    Id = "ir_reprocess",
                    Name = "工业革命核废料再生闭环",
                    Dlc = "industrial_rev",
                    YieldLabel = "近零铀矿闭环（废料自循环）",
                    BuildingsSummary = $"{repCalcUnits} 废料煅烧炉 + {repZippeUnits} 齐佩",
                    ExactUnitsText = $"废料煅烧 {repCalcUnits} 台({repCalcExact * 100.0:0.#}%) + 齐佩 {repZippeUnits} 台({Math.Min(100, (int)Math.Round((repZippeExact / repZippeUnits) * 100.0))}%)",
                    AvgPowerW = repCalcExact * 3000.0 + repZippeExact * 800.0,
                    PeakPowerW = repCalcUnits * 3000.0 + repZippeUnits * 800.0,
                    UraniumOreKgPerCycle = 0.0,
                    ExtraInputs = new List<string>
                    {
                        $"回用核废料 {repWasteNeeded:0.#} kg/c (仅占产出 {wasteSharePct:0.00}%)",
                        $"净补贫铀 {repDepletedNet:0.00} kg/c",
                        $"氧石 {irYellowcake:0.#} kg/c + 粒子 {repRadbolts:0.#} 颗/c"
                    },
                    Byproducts = new List<string> { $"剩余核废料 {wasteSurplus:0.#} kg/c" },
                    ConstructionMats = $"{repCalcUnits}×废料煅烧炉 + {repZippeUnits}×齐佩（钢/精炼金属/塑料）",
                    Highlights = $"单堆产 1,000 kg/c 核废料，仅需回用 {wasteSharePct:0.#}% 即可反哺 100% 浓缩铀，几乎零铀矿消耗！",
                    AvailableWithDlcs = hasIR
                }
            };
        }

        private static List<WikiTempCalibrationRow> BuildWikiCalibrationRows()
        {
            var rows = new List<WikiTempCalibrationRow>();
            foreach (int t in new[] { 250, 225, 200, 175 })
            {
                var p = EvaluateSingleReactor("research_reactor", 5000.0, 30.0, t);
                var tPure = BuildTurbineSummary("steam_turbine", p.TotalHeatKdtu, p.SteamOutGs, t, false, "polluted_water");
                var tLoop = BuildTurbineSummary("steam_turbine", p.TotalHeatKdtu, p.SteamOutGs, t, true, "polluted_water");
                rows.Add(new WikiTempCalibrationRow
                {
                    SteamTempC = t,
                    HeatKdtu = p.TotalHeatKdtu,
                    PureVanillaTurbines = tPure.PureCountByHeat,
                    LoopVanillaTurbines = tLoop.ExactCountByHeat,
                    PureGrossPowerW = tPure.GrossPowerW,
                    WastedHeatPercent = tPure.WastedHeatPercent
                });
            }
            return rows;
        }

        public static NuclearCalcResult Compute(NuclearCalcInput rawInput, IEnumerable<string> enabledDlcs)
        {
            var dlcSet = new HashSet<string>(enabledDlcs ?? new[] { "base" }, StringComparer.OrdinalIgnoreCase);
            var safeInput = (rawInput ?? new NuclearCalcInput()).Clone();
            safeInput.ReactorCount = Math.Max(1, Math.Min(20, safeInput.ReactorCount));
            double maxWater = safeInput.ReactorType == "ir_abwr_reactor" ? 6000.0 : 5000.0;
            double minWater = safeInput.ReactorType == "ir_abwr_reactor" ? 1200.0 : 700.0;
            safeInput.WaterFlowPerReactorGs = Clamp(safeInput.WaterFlowPerReactorGs, minWater, maxWater);
            safeInput.WaterInletTempC = Clamp(safeInput.WaterInletTempC, 5.0, 95.0);
            safeInput.SteamRoomTempC = Clamp(safeInput.SteamRoomTempC, 125.0, 350.0);

            var perReactor = EvaluateSingleReactor(
                safeInput.ReactorType,
                safeInput.WaterFlowPerReactorGs,
                safeInput.WaterInletTempC,
                safeInput.SteamRoomTempC);
            double totalHeat = perReactor.TotalHeatKdtu * safeInput.ReactorCount;
            double totalSteamOutGs = perReactor.SteamOutGs * safeInput.ReactorCount;
            double totalEnriched = perReactor.EnrichedUraniumKgPerCycle * safeInput.ReactorCount;
            double totalWaste = perReactor.NuclearWasteKgPerCycle * safeInput.ReactorCount;

            var vanillaT = BuildTurbineSummary(
                "steam_turbine",
                totalHeat,
                totalSteamOutGs,
                safeInput.SteamRoomTempC,
                safeInput.UseAquatunerCooling,
                safeInput.CoolantType);
            var irSmallT = BuildTurbineSummary(
                "ir_steam_engine_generator",
                totalHeat,
                totalSteamOutGs,
                safeInput.SteamRoomTempC,
                safeInput.UseAquatunerCooling,
                safeInput.CoolantType);
            var selectedT = safeInput.TurbineType == "ir_steam_engine_generator" ? irSmallT : vanillaT;

            double peakSafeWater = safeInput.ReactorType == "ir_abwr_reactor"
                ? 6000.0
                : GetSafeMinClrrWaterGs(safeInput.WaterInletTempC);
            var peakPhys = EvaluateSingleReactor(
                safeInput.ReactorType,
                peakSafeWater,
                safeInput.WaterInletTempC,
                safeInput.SteamRoomTempC);
            var peakT = BuildTurbineSummary(
                safeInput.TurbineType,
                peakPhys.TotalHeatKdtu,
                peakPhys.SteamOutGs,
                safeInput.SteamRoomTempC,
                safeInput.UseAquatunerCooling,
                safeInput.CoolantType);

            return new NuclearCalcResult
            {
                Input = safeInput,
                PerReactor = perReactor,
                Total = new NuclearTotalResult
                {
                    EnrichedUraniumKgPerCycle = totalEnriched,
                    WaterInGs = perReactor.WaterInGs * safeInput.ReactorCount,
                    WaterInKgPerCycle = perReactor.WaterInKgPerCycle * safeInput.ReactorCount,
                    SteamOutGs = totalSteamOutGs,
                    SteamOutKgPerCycle = perReactor.SteamOutKgPerCycle * safeInput.ReactorCount,
                    NuclearWasteGs = perReactor.NuclearWasteGs * safeInput.ReactorCount,
                    NuclearWasteKgPerCycle = totalWaste,
                    TotalHeatKdtu = totalHeat,
                    SelectedTurbine = selectedT,
                    VanillaTurbine = vanillaT,
                    IrSmallTurbine = irSmallT,
                    NetWaterMakeupGs = perReactor.ReactedWaterGs * safeInput.ReactorCount,
                    NetWaterMakeupKgPerCycle = ((perReactor.ReactedWaterGs * SecondsPerCycle) / 1000.0) * safeInput.ReactorCount,
                    PeakSafeWaterFlowGs = peakSafeWater,
                    PeakSafeHeatKdtuPerReactor = peakPhys.TotalHeatKdtu,
                    PeakSafeGrossPowerWPerReactor = peakT.GrossPowerW
                },
                UraniumRoutes = BuildUraniumRoutes(totalEnriched, totalWaste, dlcSet),
                WikiCalibrationRows = BuildWikiCalibrationRows()
            };
        }

        public static NuclearCalcInput SolveForTargetNetPower(
            double targetNetPowerW,
            NuclearCalcInput currentInput,
            IEnumerable<string> enabledDlcs)
        {
            double safeTarget = Clamp(targetNetPowerW, 1000.0, 600000.0);
            var baseInput = (currentInput ?? new NuclearCalcInput()).Clone();

            if (baseInput.ReactorType == "ir_abwr_reactor")
            {
                var probeMax = baseInput.Clone(); probeMax.ReactorCount = 1; probeMax.WaterFlowPerReactorGs = 6000.0;
                double maxOne = Compute(probeMax, enabledDlcs).Total.SelectedTurbine.NetPowerW;
                var probeMin = baseInput.Clone(); probeMin.ReactorCount = 1; probeMin.WaterFlowPerReactorGs = 1200.0;
                double minOne = Compute(probeMin, enabledDlcs).Total.SelectedTurbine.NetPowerW;

                int count = Math.Max(1, Math.Min(20, (int)Math.Ceiling(safeTarget / Math.Max(1.0, maxOne))));
                double perTarget = safeTarget / count;
                baseInput.ReactorCount = count;
                if (perTarget <= minOne) { baseInput.WaterFlowPerReactorGs = 1200.0; return baseInput; }
                if (perTarget >= maxOne) { baseInput.WaterFlowPerReactorGs = 6000.0; return baseInput; }

                double lo = 1200.0, hi = 6000.0;
                for (int i = 0; i < 24; i++)
                {
                    double mid = (lo + hi) / 2.0;
                    var probe = baseInput.Clone(); probe.ReactorCount = 1; probe.WaterFlowPerReactorGs = mid;
                    double p = Compute(probe, enabledDlcs).Total.SelectedTurbine.NetPowerW;
                    if (p < perTarget) lo = mid;
                    else hi = mid;
                }
                baseInput.WaterFlowPerReactorGs = Math.Round((lo + hi) / 2.0);
                return baseInput;
            }

            double safeMinW = GetSafeMinClrrWaterGs(baseInput.WaterInletTempC);
            double fullWaterW = Math.Ceiling(GetResearchReactorFullWaterGs(baseInput.WaterInletTempC));

            var pPeak = baseInput.Clone(); pPeak.ReactorCount = 1; pPeak.WaterFlowPerReactorGs = safeMinW;
            double peakOne = Compute(pPeak, enabledDlcs).Total.SelectedTurbine.NetPowerW;
            var pFull = baseInput.Clone(); pFull.ReactorCount = 1; pFull.WaterFlowPerReactorGs = fullWaterW;
            double fullWaterOne = Compute(pFull, enabledDlcs).Total.SelectedTurbine.NetPowerW;

            int reactorCount = Math.Max(1, Math.Min(20, (int)Math.Ceiling(safeTarget / Math.Max(1.0, peakOne))));
            double targetPerReactor = safeTarget / reactorCount;
            baseInput.ReactorCount = reactorCount;
            if (targetPerReactor <= fullWaterOne) { baseInput.WaterFlowPerReactorGs = fullWaterW; return baseInput; }
            if (targetPerReactor >= peakOne) { baseInput.WaterFlowPerReactorGs = safeMinW; return baseInput; }

            double low = safeMinW, high = fullWaterW;
            for (int i = 0; i < 24; i++)
            {
                double mid = (low + high) / 2.0;
                var probe = baseInput.Clone(); probe.ReactorCount = 1; probe.WaterFlowPerReactorGs = mid;
                double p = Compute(probe, enabledDlcs).Total.SelectedTurbine.NetPowerW;
                if (p > targetPerReactor) low = mid;
                else high = mid;
            }
            baseInput.WaterFlowPerReactorGs = Math.Round((low + high) / 2.0);
            return baseInput;
        }
    }
}
