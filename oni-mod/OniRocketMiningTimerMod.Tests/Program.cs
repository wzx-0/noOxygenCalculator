using System;
using System.Collections.Generic;
using OniRocketMiningTimerMod.Engine;
using OniRocketMiningTimerMod.Models;

namespace OniRocketMiningTimerMod.Tests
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

        private static bool Near(float actual, float expected, float tol = 0.01f)
        {
            return Math.Abs(actual - expected) <= tol;
        }

        private static int Main()
        {
            // 1. 太空矿带恢复计算（满储恢复、当前回满剩余、每周期恢复速率、物态归一化）
            var gildedPoi = new PoiMiningSnapshot
            {
                Name = "金质小行星带",
                MaxCapacityKg = 45000f,
                CurrentCapacityKg = 33750f, // 75% 储量
                FullRechargeSeconds = 45f * 600f, // 45 周期满储 => 1000 kg/周期
                Elements = new List<MiningElementShare>
                {
                    new MiningElementShare("Fullerene", "富勒烯", ElementMatterState.Solid, 0.25f),
                    new MiningElementShare("Gold", "金", ElementMatterState.Solid, 0.50f),
                    new MiningElementShare("Regolith", "浮土", ElementMatterState.Solid, 0.25f)
                }
            };

            var poiRes = RocketMiningCalculator.CalculatePoiRecovery(gildedPoi);
            Assert(poiRes.IsValid, "POI: valid regenerative asteroid field");
            Assert(Near(poiRes.FullRechargeCycles, 45f), "POI: full recharge = 45 cycles");
            Assert(Near(poiRes.RechargeRateKgPerCycle, 1000f), "POI: recharge rate = 1000 kg/cycle");
            Assert(Near(poiRes.RechargeRateKgPerSecond, 1000f / 600f, 0.005f), "POI: recharge rate = 1.667 kg/s");
            Assert(Near(poiRes.RemainingToFullCycles, 11.25f), "POI: 75% full -> 11.25 cycles remaining");
            Assert(poiRes.RemainingToFullNewDayCycles == 12, "POI: NewDay discrete recharge rounds up to 12 cycles");
            Assert(!poiRes.IsFull, "POI: 75% is not full");
            Assert(Near(poiRes.SolidFraction, 1f), "POI: 100% solid fraction");

            var fullPoi = new PoiMiningSnapshot
            {
                Name = "满载矿带",
                MaxCapacityKg = 30000f,
                CurrentCapacityKg = 30000f,
                FullRechargeSeconds = 30f * 600f
            };
            var fullPoiRes = RocketMiningCalculator.CalculatePoiRecovery(fullPoi);
            Assert(fullPoiRes.IsFull && Near(fullPoiRes.RemainingToFullCycles, 0f), "POI: full capacity reports IsFull=true and 0 remaining");

            // 2. 核心公式严格校验：Zc = C - (Rc + Wc)（对齐 U60 真实源码 Clustercraft.Speed 与飞行格数）
            // 单钻头（1000kg 钻石 => 20t 采掘上限，7.5 kg/s = 4500 kg/周期），大型固态货舱 27t（吸速 7.5 kg/s）
            // 矿带 1000 kg/周期 => C = 20000 / 1000 = 20 周期
            // 滞留时间 Rc = max(20000 / 4500, 20000 / 4500) = 4.4444 周期
            // 单程 5 格 => 航线往返 10 格，发射+进轨道降落各免飞 1 格 => 有效飞行 8 格
            // 基础速度 2.0 格/周期 × 纯智控 1.5x (Clustercraft.AutoPilotMultiplier=1f) => 有效速度 3.0 格/周期 => Wc = 8 / 3.0 = 2.6667 周期
            // Zc = 20 - (4.4444 + 2.6667) = 12.8889 周期
            var classicRocket = new RocketMiningSnapshot
            {
                RocketName = "自动采矿一号",
                DrillconeCount = 1,
                TotalDiamondCapacityKg = 1000f,
                CurrentDiamondLoadedKg = 1000f,
                TotalHarvestSpeedKgPerSec = 7.5f,
                SolidCargoCapacityKg = 27000f,
                BaseSpeedHexPerCycle = 2.0f,
                HasRoboPilot = true,
                HasHumanPilot = false,
                HasPassengerModule = false,
                OneWayHexDistance = 5,
                HasDestinationPoi = true,
                TargetPoi = gildedPoi
            };

            var defaultOpts = new RocketMiningCalculationOptions(); // margin 0.5, counter 10 (÷20)
            var classicPlan = RocketMiningCalculator.CalculateRocketPlan(classicRocket, defaultOpts);

            Assert(classicPlan.Status == RocketMiningPlanStatus.Ready, "Classic plan: Ready");
            Assert(Near(classicPlan.TripMinedMassKg, 20000f), "Classic: M_trip capped at 20,000 kg by 1000kg diamond");
            Assert(Near(classicPlan.TripNetHarvestMassKg, 20000f), "Classic: M_net equals M_trip when all solid covered");
            Assert(!classicPlan.HasWastedElementStates, "Classic: no wasted states");
            Assert(!classicPlan.CurrentDiamondInsufficient, "Classic: loaded diamond is sufficient");
            Assert(Near(classicPlan.PoiRecoveryTimeCycles, 20f), "Classic: C = 20 cycles");
            Assert(Near(classicPlan.MiningResidenceTimeCycles, 20000f / 4500f, 0.01f), "Classic: Rc = 4.44 cycles");
            Assert(classicPlan.RoundTripHexes == 10 && classicPlan.EffectiveRoundTripHexes == 8, "Classic: 10 route hexes -> 8 effective flight hexes");
            Assert(Near(classicPlan.SpeedMultiplier, 1.5f) && classicPlan.SpeedSource == RocketSpeedSource.RoboPilotOnly, "Classic: Pure Robo-Pilot uses 1.5x speed multiplier (U60 Clustercraft.Speed)");
            Assert(Near(classicPlan.RoundTripTimeCycles, 8f / 3f, 0.01f), "Classic: Wc = 2.67 cycles (8 effective hexes / 3.0)");
            Assert(Near(classicPlan.RawIntervalCycles, 20f - (20000f / 4500f + 8f / 3f), 0.01f), "Classic: Zc_raw = C - (Rc + Wc) = 12.89 cycles");
            Assert(Near(classicPlan.RecommendedIntervalCycles, classicPlan.RawIntervalCycles, 0.01f), "Classic: Zc not clamped");
            Assert(!classicPlan.ClampedBySafetyMargin, "Classic: ClampedBySafetyMargin = false");
            Assert(Near(classicPlan.TotalLoopCycles, 20f, 0.01f), "Classic: T_loop = Wc + Rc + Zc == C (20 cycles)");
            Assert(Near(classicPlan.AvgNetYieldKgPerCycle, 1000f, 0.5f), "Classic: amortized output matches POI rate 1000 kg/cycle");

            // 3A. 语雀经典传感器换算（计数器 N=10 => 红=绿=Zc/20）
            Assert(classicPlan.Sensor != null, "Sensor: recommendation exists");
            Assert(classicPlan.Sensor.EffectiveCounterCount == 10, "Sensor: default counter N = 10");
            Assert(Near(classicPlan.Sensor.RedCycles, classicPlan.RecommendedIntervalCycles / 20f, 0.005f), "Sensor: Red = Zc / 20");
            Assert(Near(classicPlan.Sensor.GreenCycles, classicPlan.Sensor.RedCycles, 0.0001f), "Sensor: Green == Red");
            Assert(!classicPlan.Sensor.ExceedsTimerLimit, "Sensor: within 200-cycle limit");

            // 3B. 元素均摊产出汇总校验（25% 富勒烯 = 250, 50% 金 = 500, 25% 浮土 = 250）
            Assert(classicPlan.ElementYields.Count == 3, "Element yields: 3 entries");
            float sumAvg = 0f;
            for (int i = 0; i < classicPlan.ElementYields.Count; i++)
                sumAvg += classicPlan.ElementYields[i].AvgKgPerCycle;
            Assert(Near(sumAvg, classicPlan.AvgNetYieldKgPerCycle, 0.5f), "Element yields: sum equals total AvgNetYieldKgPerCycle");
            Assert(Near(classicPlan.ElementYields[0].AvgKgPerCycle, 250f, 0.5f), "Element yield: Fullerene 250 kg/cycle");
            Assert(Near(classicPlan.ElementYields[1].AvgKgPerCycle, 500f, 0.5f), "Element yield: Gold 500 kg/cycle");

            // 3. 混合固/液/气矿带 + 仅装固态货舱（精确区分 M_trip 矿带扣除量 vs M_net 净收获量）
            var mixedPoi = new PoiMiningSnapshot
            {
                Name = "气态富氧矿带",
                MaxCapacityKg = 60000f,
                CurrentCapacityKg = 60000f,
                FullRechargeSeconds = 60f * 600f, // 1000 kg/周期
                Elements = new List<MiningElementShare>
                {
                    new MiningElementShare("Ice", "冰", ElementMatterState.Solid, 0.50f),
                    new MiningElementShare("Oxygen", "氧气", ElementMatterState.Gas, 0.50f)
                }
            };
            var solidOnlyRocket = new RocketMiningSnapshot
            {
                RocketName = "单固态舱火箭",
                DrillconeCount = 1,
                TotalDiamondCapacityKg = 1000f,
                CurrentDiamondLoadedKg = 500f, // 实装钻石仅够 10t，触发不足提示
                TotalHarvestSpeedKgPerSec = 7.5f,
                SolidCargoCapacityKg = 12000f, // 装满固态需采掘 12000 / 0.5 = 24000 kg，受 20t 钻石上限截断
                GasCargoCapacityKg = 0f,
                BaseSpeedHexPerCycle = 2.0f,
                HasRoboPilot = true,
                OneWayHexDistance = 3,
                HasDestinationPoi = true,
                TargetPoi = mixedPoi
            };
            var mixedPlan = RocketMiningCalculator.CalculateRocketPlan(solidOnlyRocket, defaultOpts);
            Assert(mixedPlan.Status == RocketMiningPlanStatus.Ready, "Mixed POI: Ready");
            Assert(Near(mixedPlan.TripMinedMassKg, 20000f), "Mixed POI: M_trip = 20,000 kg (diamond cap < 24,000 kg cargo raw)");
            Assert(Near(mixedPlan.TripNetHarvestMassKg, 10000f), "Mixed POI: M_net = 10,000 kg (50% solid kept, 50% gas left in hex)");
            Assert(Near(mixedPlan.TripStarmapLeftoverKg, 10000f), "Mixed POI: 10,000 kg remains in starmap hex inventory");
            Assert(mixedPlan.HasStarmapLeftovers, "Mixed POI: flags HasStarmapLeftovers=true");
            Assert(mixedPlan.HasWastedElementStates, "Mixed POI: flags HasWastedElementStates=true (compat alias)");
            Assert(mixedPlan.CurrentDiamondInsufficient, "Mixed POI: flags CurrentDiamondInsufficient=true (500kg < 1000kg needed)");
            Assert(mixedPlan.ElementYields[0].HasMatchingCargoBay && Near(mixedPlan.ElementYields[0].PerTripNetKg, 10000f), "Mixed POI: Ice kept 10t");
            Assert(!mixedPlan.ElementYields[1].HasMatchingCargoBay && Near(mixedPlan.ElementYields[1].PerTripNetKg, 0f), "Mixed POI: Oxygen left in hex (0t stored)");

            // 4. 多钻头前锥 + 小货舱（货舱满不停止钻头：仍采掘 40t，滞留时间受小货舱 3.33 kg/s 收集速度限制为 6 周期）
            // 航速：人工 Lv.20 (1.5x) × 智控 (1.5x) = 2.25x => 2.5 * 2.25 = 5.625 格/周期
            // 单程 4 格 => 有效往返 2 * (4 - 1) = 6 格 => Wc = 6 / 5.625 = 1.0667 周期
            var dualDrillRocket = new RocketMiningSnapshot
            {
                RocketName = "双钻头快艇",
                DrillconeCount = 2,
                TotalDiamondCapacityKg = 2000f,
                CurrentDiamondLoadedKg = 2000f,
                TotalHarvestSpeedKgPerSec = 15f,
                SolidCargoCapacityKg = 12000f,
                BaseSpeedHexPerCycle = 2.5f,
                HasHumanPilot = true,
                PilotSkillLevel = 20, // 1 + 20*0.025 = 1.5x
                HasRoboPilot = true,  // × 1.5x => 2.25x => 5.625 格/周期
                OneWayHexDistance = 4,
                HasDestinationPoi = true,
                TargetPoi = gildedPoi
            };
            var dualPlan = RocketMiningCalculator.CalculateRocketPlan(dualDrillRocket, defaultOpts);
            Assert(Near(dualPlan.TripMinedMassKg, 40000f), "Dual drill + 12t bay: M_trip = 40,000 kg (full cargo does not stop drill)");
            Assert(Near(dualPlan.TripNetHarvestMassKg, 12000f), "Dual drill + 12t bay: M_net capped at 12,000 kg");
            Assert(Near(dualPlan.TripStarmapLeftoverKg, 28000f), "Dual drill + 12t bay: 28,000 kg left in starmap hex");
            Assert(Near(dualPlan.DrillTimeCycles, 40000f / (15f * 600f), 0.01f), "Dual drill: drill time = 4.44 cycles at 15 kg/s");
            Assert(Near(dualPlan.CargoCollectTimeCycles, 6f, 0.01f), "Dual drill + 12t bay: cargo collection takes 6.0 cycles");
            Assert(dualPlan.ResidenceLimitedByCargoCollect && Near(dualPlan.MiningResidenceTimeCycles, 6f, 0.01f), "Dual drill + 12t bay: Rc = max(4.44, 6.0) = 6.0 cycles");
            Assert(Near(dualPlan.SpeedMultiplier, 2.25f), "Pilot Lv.20 * Robo-Pilot => 2.25x speed multiplier");
            Assert(dualPlan.SpeedSource == RocketSpeedSource.HumanAndRoboPilot, "SpeedSource = HumanAndRoboPilot");
            Assert(Near(dualPlan.RoundTripTimeCycles, 6f / 5.625f, 0.01f), "Dual drill: Wc = 6 effective hexes / 5.625 = 1.07 cycles");

            // 5. 高速再生矿带触发地面整备安全余量兜底（Zc_raw < margin）
            var fastPoi = new PoiMiningSnapshot
            {
                Name = "超高速矿带",
                MaxCapacityKg = 50000f,
                CurrentCapacityKg = 50000f,
                FullRechargeSeconds = 5f * 600f // 10000 kg/周期 => 20t 仅需 2 周期恢复，远快于往返
            };
            var fastRocket = new RocketMiningSnapshot
            {
                RocketName = "长途采矿船",
                DrillconeCount = 1,
                TotalDiamondCapacityKg = 1000f,
                CurrentDiamondLoadedKg = 1000f,
                TotalHarvestSpeedKgPerSec = 7.5f,
                SolidCargoCapacityKg = 27000f,
                BaseSpeedHexPerCycle = 1.5f,
                HasRoboPilot = false,
                HasHumanPilot = false, // 无控 0.5x => 0.75 格/周期
                OneWayHexDistance = 6, // 往返 12 格 => Wc = 16 周期
                HasDestinationPoi = true,
                TargetPoi = fastPoi
            };
            var marginOpts = new RocketMiningCalculationOptions { GroundPrepMarginCycles = 0.8f };
            var fastPlan = RocketMiningCalculator.CalculateRocketPlan(fastRocket, marginOpts);
            Assert(fastPlan.RawIntervalCycles < 0f, "Fast POI: Zc_raw is negative");
            Assert(fastPlan.ClampedBySafetyMargin, "Fast POI: ClampedBySafetyMargin = true");
            Assert(Near(fastPlan.RecommendedIntervalCycles, 0.8f), "Fast POI: Zc clamped to custom 0.8 cycles margin");
            Assert(fastPlan.SpeedSource == RocketSpeedSource.UnmannedAutopilot && Near(fastPlan.SpeedMultiplier, 0.5f), "Unmanned rocket uses 0.5x autopilot");

            // 6. 单时间传感器直连模式 & 超 200 周期上限告警检测
            var singleOpts = new RocketMiningCalculationOptions
            {
                SensorMode = AutomationSensorMode.SingleTimerPulse,
                SingleTimerGreenPulseCycles = 0.15f
            };
            var singlePlan = RocketMiningCalculator.CalculateRocketPlan(classicRocket, singleOpts);
            Assert(singlePlan.Sensor.Mode == AutomationSensorMode.SingleTimerPulse, "SingleTimerPulse mode selected");
            Assert(Near(singlePlan.Sensor.GreenCycles, 0.15f), "SingleTimerPulse: green pulse = 0.15");
            Assert(Near(singlePlan.Sensor.RedCycles, singlePlan.RecommendedIntervalCycles - 0.15f, 0.01f), "SingleTimerPulse: red = Zc - 0.15");

            var hugeSensor = RocketMiningCalculator.CalculateSensorRecommendation(
                recommendedIntervalCycles: 500f,
                mode: AutomationSensorMode.CounterSplitHalf,
                counterCount: 1,
                singleTimerGreenPulseCycles: 0.1f,
                maxTimerSegmentCycles: 200f);
            Assert(hugeSensor.ExceedsTimerLimit, "Overflow: Zc=500 with N=1 => 250 > 200 triggers limit warning");
            Assert(hugeSensor.SuggestedMinCounterCount == 2, "Overflow: suggests min counter N >= 2");

            // 7. 边界异常态校验（未设目标 / 无匹配货舱 / 零航速 / 不可再生矿带 / NaN 清洗）
            var noDestRocket = new RocketMiningSnapshot
            {
                DrillconeCount = 1,
                TotalDiamondCapacityKg = 1000f,
                SolidCargoCapacityKg = 27000f,
                BaseSpeedHexPerCycle = 2f,
                HasDestinationPoi = false
            };
            Assert(RocketMiningCalculator.CalculateRocketPlan(noDestRocket).Status == RocketMiningPlanStatus.NoDestinationPoi,
                "Boundary: NoDestinationPoi");

            var noMatchCargoRocket = new RocketMiningSnapshot
            {
                DrillconeCount = 1,
                TotalDiamondCapacityKg = 1000f,
                SolidCargoCapacityKg = 0f,
                LiquidCargoCapacityKg = 27000f,
                BaseSpeedHexPerCycle = 2f,
                HasDestinationPoi = true,
                TargetPoi = gildedPoi // 纯固态矿带
            };
            Assert(RocketMiningCalculator.CalculateRocketPlan(noMatchCargoRocket).Status == RocketMiningPlanStatus.NoMatchingCargoBay,
                "Boundary: NoMatchingCargoBay on solid POI with liquid-only rocket");

            var zeroSpeedRocket = new RocketMiningSnapshot
            {
                DrillconeCount = 1,
                TotalDiamondCapacityKg = 1000f,
                SolidCargoCapacityKg = 27000f,
                BaseSpeedHexPerCycle = 0f,
                HasDestinationPoi = true,
                TargetPoi = gildedPoi
            };
            Assert(RocketMiningCalculator.CalculateRocketPlan(zeroSpeedRocket).Status == RocketMiningPlanStatus.InvalidSpeed,
                "Boundary: InvalidSpeed when engine power is 0");

            // 8. Clustercraft.Speed 特殊控制分支校验（无控无乘员舱 / 智控缺数据盘 / 任务控制站 Buff / 1 格往返）
            var noControlRocket = new RocketMiningSnapshot
            {
                DrillconeCount = 1,
                TotalDiamondCapacityKg = 1000f,
                SolidCargoCapacityKg = 27000f,
                BaseSpeedHexPerCycle = 2f,
                HasPassengerModule = false,
                HasRoboPilot = false,
                HasDestinationPoi = true,
                TargetPoi = gildedPoi
            };
            var noControlPlan = RocketMiningCalculator.CalculateRocketPlan(noControlRocket);
            Assert(noControlPlan.Status == RocketMiningPlanStatus.InvalidSpeed && noControlPlan.SpeedSource == RocketSpeedSource.NoPilotControl,
                "Speed: no passenger module and no robo-pilot => 0 speed (NoPilotControl)");

            var emptyRoboRocket = new RocketMiningSnapshot
            {
                DrillconeCount = 1,
                TotalDiamondCapacityKg = 1000f,
                SolidCargoCapacityKg = 27000f,
                BaseSpeedHexPerCycle = 2f,
                HasPassengerModule = false,
                HasRoboPilot = true,
                RoboPilotHasDataBanks = false,
                HasDestinationPoi = true,
                TargetPoi = gildedPoi
            };
            var emptyRoboPlan = RocketMiningCalculator.CalculateRocketPlan(emptyRoboRocket);
            Assert(emptyRoboPlan.Status == RocketMiningPlanStatus.InvalidSpeed && emptyRoboPlan.SpeedSource == RocketSpeedSource.NoPilotControl,
                "Speed: robo-pilot without data banks (>1) and no passenger module => 0 speed");

            var missionControlRocket = new RocketMiningSnapshot
            {
                DrillconeCount = 1,
                TotalDiamondCapacityKg = 1000f,
                SolidCargoCapacityKg = 27000f,
                BaseSpeedHexPerCycle = 2f,
                HasPassengerModule = false,
                HasRoboPilot = true,
                RoboPilotHasDataBanks = true,
                HasMissionControlBuff = true,
                OneWayHexDistance = 1,
                HasDestinationPoi = true,
                TargetPoi = gildedPoi
            };
            var mcPlan = RocketMiningCalculator.CalculateRocketPlan(missionControlRocket);
            Assert(Near(mcPlan.SpeedMultiplier, 1.7f), "Speed: Pure Robo-Pilot (1.5x) + Mission Control buff (+0.2x) => 1.7x");
            Assert(mcPlan.EffectiveRoundTripHexes == 0 && Near(mcPlan.RoundTripTimeCycles, 0f), "Distance: 1-hex POI skips launch & landing => 0 flight time");

            // 9. 有乘员舱但无人驾驶 + 智控 => 0.5x；小储量矿带挖矿期间再生计入；星图格游离库存透出
            var unpilotedCrewWithRobo = new RocketMiningSnapshot
            {
                DrillconeCount = 1,
                TotalDiamondCapacityKg = 1000f,
                SolidCargoCapacityKg = 27000f,
                BaseSpeedHexPerCycle = 2f,
                HasPassengerModule = true,
                HasHumanPilot = false,
                HasRoboPilot = true,
                RoboPilotHasDataBanks = true,
                OneWayHexDistance = 3,
                HasDestinationPoi = true,
                TargetPoi = gildedPoi
            };
            var unpilotedCrewPlan = RocketMiningCalculator.CalculateRocketPlan(unpilotedCrewWithRobo);
            Assert(Near(unpilotedCrewPlan.SpeedMultiplier, 0.5f) && unpilotedCrewPlan.SpeedSource == RocketSpeedSource.UnmannedAutopilot,
                "Speed: Passenger module without human pilot + Robo-Pilot => 0.5x autopilot");

            var smallGasPoi = new PoiMiningSnapshot
            {
                Name = "爆炸的气体巨星",
                MaxCapacityKg = 15000f,
                CurrentCapacityKg = 15000f,
                FullRechargeSeconds = (15000f / 450f) * 600f, // 450 kg/周期 (恰为单钻头 4500 kg/周期的 10%)
                HexCellLiberatedMassKg = 58400f
            };
            var smallPoiRes = RocketMiningCalculator.CalculatePoiRecovery(smallGasPoi);
            Assert(Near(smallPoiRes.HexCellLiberatedMassKg, 58400f), "POI: exposes StarmapHexCellInventory liberated mass");
            var smallPoiRocket = new RocketMiningSnapshot
            {
                DrillconeCount = 1,
                TotalDiamondCapacityKg = 1000f,
                CurrentDiamondLoadedKg = 1000f,
                TotalHarvestSpeedKgPerSec = 7.5f,
                SolidCargoCapacityKg = 27000f,
                BaseSpeedHexPerCycle = 2f,
                HasPassengerModule = false,
                HasRoboPilot = true,
                OneWayHexDistance = 4,
                HasDestinationPoi = true,
                TargetPoi = smallGasPoi
            };
            var smallPoiPlan = RocketMiningCalculator.CalculateRocketPlan(smallPoiRocket);
            // M_deplete = 15000 / (1 - 450 / 4500) = 15000 / 0.9 = 16666.67 kg (< 20000 kg diamond cap)
            Assert(Near(smallPoiPlan.TripMinedMassKg, 15000f / 0.9f, 1f),
                "Small POI: M_trip accounts for POI regeneration during drilling (16,666.7 kg)");

            var nanPoi = new PoiMiningSnapshot
            {
                Name = "异常矿带",
                MaxCapacityKg = float.NaN,
                CurrentCapacityKg = -100f,
                FullRechargeSeconds = 0f
            };
            Assert(!RocketMiningCalculator.CalculatePoiRecovery(nanPoi).IsValid,
                "Boundary: sanitizes NaN/negative POI to invalid cleanly");

            Console.WriteLine($"\nSummary: {passed} passed, {failed} failed.");
            return failed == 0 ? 0 : 1;
        }
    }
}
