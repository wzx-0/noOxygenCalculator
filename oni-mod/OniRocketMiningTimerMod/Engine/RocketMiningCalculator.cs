using System;
using System.Collections.Generic;
using System.Globalization;
using OniRocketMiningTimerMod.Models;

namespace OniRocketMiningTimerMod.Engine
{
    /// <summary>
    /// 火箭挖矿核心纯 C# 计算引擎（零 Unity/Assembly-CSharp 依赖）。
    /// 严格实现语雀文档《大叔追云彩》太空矿带自动化挖矿计算体系与游戏内实测机制：
    ///   Zc = C - (Rc + Wc)
    /// 其中：
    ///   C  = 矿带恢复本次开采消耗量 M_trip 所需周期
    ///   Rc = 钻头前锥在矿带开采 M_trip 所需滞留周期
    ///   Wc = 火箭星图往返总飞行周期 = Rg / V_rocket
    ///   Zc = 火箭归来后到下次发射的推荐等待间隔周期（下限受地面整备安全余量约束）
    /// </summary>
    public static class RocketMiningCalculator
    {
        public const float SecondsPerCycle = 600f;
        public const float PilotSkillBonusPerLevel = 0.025f;
        public const float RoboPilotCoPilotFactor = 1.5f;
        public const float UnmannedAutopilotMultiplier = 0.5f;
        public const float MissionControlSpeedBonus = 0.2f;
        private const float Epsilon = 1e-4f;

        /// <summary>
        /// 计算太空矿带自身的再生恢复指标（用于星图矿带详情界面）。
        /// </summary>
        public static PoiRecoveryResult CalculatePoiRecovery(PoiMiningSnapshot poi)
        {
            var result = new PoiRecoveryResult();
            if (poi == null)
                return result;

            result.PoiName = poi.Name ?? string.Empty;

            float maxCap = SanitizeNonNegative(poi.MaxCapacityKg);
            float curCap = Clamp(SanitizeNonNegative(poi.CurrentCapacityKg), 0f, maxCap);
            float rechargeSec = SanitizeNonNegative(poi.FullRechargeSeconds);

            result.MaxCapacityKg = maxCap;
            result.CurrentCapacityKg = curCap;
            result.HexCellLiberatedMassKg = SanitizeNonNegative(poi.HexCellLiberatedMassKg);
            result.IsFull = maxCap > Epsilon && (maxCap - curCap) <= 0.5f;

            NormalizeElements(poi.Elements, result);

            if (maxCap <= Epsilon || rechargeSec <= Epsilon)
            {
                result.IsValid = false;
                return result;
            }

            float fullCycles = rechargeSec / SecondsPerCycle;
            float ratePerSec = maxCap / rechargeSec;
            float ratePerCycle = ratePerSec * SecondsPerCycle;
            float missingMass = Math.Max(0f, maxCap - curCap);
            float remainingCycles = result.IsFull ? 0f : (missingMass / ratePerCycle);

            result.IsValid = true;
            result.FullRechargeCycles = fullCycles;
            result.RemainingToFullCycles = remainingCycles;
            result.RemainingToFullNewDayCycles = result.IsFull ? 0 : (int)Math.Ceiling(remainingCycles - Epsilon);
            result.RechargeRateKgPerSecond = ratePerSec;
            result.RechargeRateKgPerCycle = ratePerCycle;
            return result;
        }

        /// <summary>
        /// 计算地面停靠态火箭的有效航速倍率与来源（严格对齐 ONI Spaced Out! Clustercraft.Speed）。
        /// </summary>
        public static float ComputeGroundedSpeedMultiplier(
            bool hasHumanPilot,
            int pilotSkillLevel,
            bool hasRoboPilot,
            out RocketSpeedSource source,
            bool hasPassengerModule = true,
            bool hasMissionControlBuff = false)
        {
            int safeSkill = Math.Max(0, pilotSkillLevel);
            float skillMult = hasHumanPilot ? (1f + safeSkill * PilotSkillBonusPerLevel) : 1f;
            float mult;

            if (hasHumanPilot && hasRoboPilot)
            {
                source = RocketSpeedSource.HumanAndRoboPilot;
                mult = skillMult * RoboPilotCoPilotFactor;
            }
            else if (hasHumanPilot)
            {
                source = RocketSpeedSource.HumanPilot;
                mult = skillMult;
            }
            else if (!hasPassengerModule && hasRoboPilot)
            {
                // 严格对齐 Clustercraft.Speed：无乘员舱的纯智控火箭 AutoPilotMultiplier 默认 1f (> 0.5f)，
                // 命中 if (flag3 && flag) 分支，真实航速倍率为 1.5x。
                source = RocketSpeedSource.RoboPilotOnly;
                mult = RoboPilotCoPilotFactor;
            }
            else if (hasPassengerModule)
            {
                // 有乘员舱但无人驾驶时，RocketControlStation 进入 autopilot 置 AutoPilotMultiplier = 0.5f，
                // 命中 else if (!flag && flag2) 分支，真实航速倍率为 0.5x。
                source = RocketSpeedSource.UnmannedAutopilot;
                mult = UnmannedAutopilotMultiplier;
            }
            else
            {
                source = RocketSpeedSource.NoPilotControl;
                return 0f;
            }

            if (hasMissionControlBuff)
            {
                mult += MissionControlSpeedBonus;
            }

            return mult;
        }

        /// <summary>
        /// 计算火箭挖矿全套周期规划（四项核心时间 + 传感器推荐值 + 单次开采上限与均摊产出）。
        /// </summary>
        public static RocketMiningPlanResult CalculateRocketPlan(
            RocketMiningSnapshot rocket,
            RocketMiningCalculationOptions options = null)
        {
            options = options ?? new RocketMiningCalculationOptions();

            float margin = Clamp(SanitizeNonNegative(options.GroundPrepMarginCycles), 0f, 50f);
            int counterCount = ClampInt(options.SensorCounterCount, 1, 50);
            float singlePulse = Clamp(SanitizeNonNegative(options.SingleTimerGreenPulseCycles), 0.01f, 5f);
            float maxSegment = options.MaxTimerSegmentCycles > 1f
                ? options.MaxTimerSegmentCycles
                : RocketMiningCalculationOptions.DefaultMaxTimerSegmentCycles;

            var result = new RocketMiningPlanResult
            {
                GroundPrepMarginCycles = margin
            };

            if (rocket == null)
            {
                result.Status = RocketMiningPlanStatus.NoDrillcone;
                return result;
            }

            result.RocketName = rocket.RocketName ?? string.Empty;
            result.DrillconeCount = Math.Max(0, rocket.DrillconeCount);
            result.SolidCargoCapacityKg = SanitizeNonNegative(rocket.SolidCargoCapacityKg);
            result.LiquidCargoCapacityKg = SanitizeNonNegative(rocket.LiquidCargoCapacityKg);
            result.GasCargoCapacityKg = SanitizeNonNegative(rocket.GasCargoCapacityKg);

            float diamondRatio = rocket.DiamondConsumedPerHarvestKg > Epsilon
                ? rocket.DiamondConsumedPerHarvestKg
                : RocketMiningSnapshot.DefaultDiamondConsumedPerHarvestKg;

            float totalDiamondCap = SanitizeNonNegative(rocket.TotalDiamondCapacityKg);
            float currentDiamond = SanitizeNonNegative(rocket.CurrentDiamondLoadedKg);
            float totalHarvestSpeed = SanitizeNonNegative(rocket.TotalHarvestSpeedKgPerSec);
            if (totalHarvestSpeed <= Epsilon && result.DrillconeCount > 0)
                totalHarvestSpeed = result.DrillconeCount * RocketMiningSnapshot.DefaultDrillconeHarvestSpeedKgPerSec;

            result.TotalHarvestSpeedKgPerSec = totalHarvestSpeed;
            result.DiamondCapacityYieldKg = totalDiamondCap / diamondRatio;
            result.CurrentDiamondYieldKg = currentDiamond / diamondRatio;

            // 解析航速
            float baseSpeed = SanitizeNonNegative(rocket.BaseSpeedHexPerCycle);
            float effSpeed = SanitizeNonNegative(rocket.EffectiveSpeedHexPerCycle);
            float speedMult = SanitizeNonNegative(rocket.SpeedMultiplier);
            RocketSpeedSource speedSource = rocket.SpeedSource;

            if (effSpeed <= Epsilon && baseSpeed > Epsilon)
            {
                if (speedMult <= Epsilon)
                {
                    bool effectiveRobo = rocket.HasRoboPilot && (rocket.RoboPilotHasDataBanks ?? true);
                    bool effectivePassenger = rocket.HasPassengerModule ?? (!effectiveRobo);
                    speedMult = ComputeGroundedSpeedMultiplier(
                        rocket.HasHumanPilot,
                        rocket.PilotSkillLevel,
                        effectiveRobo,
                        out speedSource,
                        effectivePassenger,
                        rocket.HasMissionControlBuff);
                }
                effSpeed = baseSpeed * speedMult;
            }
            else if (effSpeed > Epsilon && baseSpeed > Epsilon && speedMult <= Epsilon)
            {
                speedMult = effSpeed / baseSpeed;
            }

            result.BaseSpeedHexPerCycle = baseSpeed;
            result.EffectiveSpeedHexPerCycle = effSpeed;
            result.SpeedMultiplier = speedMult;
            result.SpeedSource = speedSource;
            result.PilotSkillLevel = Math.Max(0, rocket.PilotSkillLevel);

            if (result.DrillconeCount <= 0 || totalHarvestSpeed <= Epsilon)
            {
                result.Status = RocketMiningPlanStatus.NoDrillcone;
                return result;
            }

            if (!rocket.HasDestinationPoi || rocket.TargetPoi == null)
            {
                result.Status = RocketMiningPlanStatus.NoDestinationPoi;
                return result;
            }

            var poiRecovery = CalculatePoiRecovery(rocket.TargetPoi);
            result.PoiRecovery = poiRecovery;
            result.TargetPoiName = poiRecovery.PoiName;

            if (!poiRecovery.IsValid || poiRecovery.RechargeRateKgPerCycle <= Epsilon)
            {
                result.Status = RocketMiningPlanStatus.ZeroRechargePoi;
                return result;
            }

            // 计算物态匹配货舱对应的最大矿带采掘量 M_cargo_raw 与滞留状态判定
            float cargoRawYieldKg = ComputeCargoRawYieldLimit(
                poiRecovery,
                result.SolidCargoCapacityKg,
                result.LiquidCargoCapacityKg,
                result.GasCargoCapacityKg,
                out bool hasAnyMatchingCargo,
                out bool hasUnmatchedStates);

            result.CargoRawYieldKg = cargoRawYieldKg;

            if (!hasAnyMatchingCargo || cargoRawYieldKg <= Epsilon)
            {
                result.Status = RocketMiningPlanStatus.NoMatchingCargoBay;
                return result;
            }

            if (effSpeed <= Epsilon)
            {
                result.Status = RocketMiningPlanStatus.InvalidSpeed;
                return result;
            }

            // 游戏真实机制（ResourceHarvestModule + HarvestablePOIStates + RocketClusterDestinationSelector）：
            // 1. 货舱装满不会停止钻头或触发返航，钻头会持续把矿挖入星图格背包直到钻石耗尽或矿带 poiCapacity <= 0。
            // 2. 挖矿期间一旦 poiCapacity < MaxCapacity，矿带即进入 recharging 状态并每日 NewDay 恢复 R kg/周期。
            //    因此当矿带满储 < 钻头满钻上限时，挖空过程会多挖出挖矿期间新恢复的质量：
            //    M_deplete = MaxCap / (1 - R / V_drill_per_cycle)（若 R >= V_drill 则可无限挖至钻石耗尽）。
            float drillMassPerCycle = totalHarvestSpeed * SecondsPerCycle;
            float poiDepleteLimitKg = (drillMassPerCycle > poiRecovery.RechargeRateKgPerCycle + Epsilon)
                ? (poiRecovery.MaxCapacityKg / (1f - poiRecovery.RechargeRateKgPerCycle / drillMassPerCycle))
                : float.MaxValue;
            float tripMinedKg = Math.Min(result.DiamondCapacityYieldKg, poiDepleteLimitKg);

            result.TripMinedMassKg = tripMinedKg;
            result.CurrentDiamondInsufficient = result.CurrentDiamondYieldKg + 1f < tripMinedKg;

            // 单次实际装入货舱的有效净收获量 M_net（按各物态上限截断，超出部分滞留星图格）
            float netSolid = ComputeStateNetHarvest(poiRecovery.SolidFraction, result.SolidCargoCapacityKg, tripMinedKg);
            float netLiquid = ComputeStateNetHarvest(poiRecovery.LiquidFraction, result.LiquidCargoCapacityKg, tripMinedKg);
            float netGas = ComputeStateNetHarvest(poiRecovery.GasFraction, result.GasCargoCapacityKg, tripMinedKg);
            float tripNetKg = netSolid + netLiquid + netGas;
            float leftoverKg = Math.Max(0f, tripMinedKg - tripNetKg);

            result.TripNetHarvestMassKg = tripNetKg;
            result.TripStarmapLeftoverKg = leftoverKg;
            result.HasStarmapLeftovers = hasUnmatchedStates || leftoverKg > 1f;
            result.HasWastedElementStates = result.HasStarmapLeftovers;

            // 语雀四项核心时间计算（对齐 ONI 实际飞行与并行收集机制）
            int oneWayHexes = Math.Max(0, rocket.OneWayHexDistance);
            int roundTripHexes = oneWayHexes * 2;
            // Clustercraft.Launch() 发射瞬间前进 1 格；ClusterTraveler.quickTravelToAsteroidIfInOrbit 进轨道即降落免飞 1 格
            int effectiveRoundTripHexes = Math.Max(0, oneWayHexes - 1) * 2;
            result.OneWayHexes = oneWayHexes;
            result.RoundTripHexes = roundTripHexes;
            result.EffectiveRoundTripHexes = effectiveRoundTripHexes;

            // 1. 矿带质量恢复时间 C（恢复本次开采量 M_trip 所需周期）
            float cCycles = tripMinedKg / poiRecovery.RechargeRateKgPerCycle;

            // 2. 挖矿滞留时间 Rc = max(钻头持续开采耗时, 各物态货舱并行收集耗时)
            float drillCycles = tripMinedKg / (totalHarvestSpeed * SecondsPerCycle);
            float collectSolidCycles = ComputeStateCollectCycles(netSolid, result.SolidCargoCapacityKg, rocket.SolidCollectSpeedKgPerSec);
            float collectLiquidCycles = ComputeStateCollectCycles(netLiquid, result.LiquidCargoCapacityKg, rocket.LiquidCollectSpeedKgPerSec);
            float collectGasCycles = ComputeStateCollectCycles(netGas, result.GasCargoCapacityKg, rocket.GasCollectSpeedKgPerSec);
            float maxCollectCycles = Math.Max(collectSolidCycles, Math.Max(collectLiquidCycles, collectGasCycles));
            float rcCycles = Math.Max(drillCycles, maxCollectCycles);

            // 3. 火箭最终往返时间 Wc（实际按航速计时的往返格数 / 有效航速）
            float wcCycles = effectiveRoundTripHexes / effSpeed;

            // 4. 推荐设计间隔时间 Zc = max(安全余量, C - (Rc + Wc))
            float zcRawCycles = cCycles - (rcCycles + wcCycles);
            bool clamped = zcRawCycles < margin;
            float zcCycles = clamped ? margin : zcRawCycles;

            float totalLoopCycles = wcCycles + rcCycles + zcCycles;
            float avgNetYieldPerCycle = totalLoopCycles > Epsilon ? (tripNetKg / totalLoopCycles) : 0f;

            result.PoiRecoveryTimeCycles = cCycles;
            result.DrillTimeCycles = drillCycles;
            result.CargoCollectTimeCycles = maxCollectCycles;
            result.ResidenceLimitedByCargoCollect = maxCollectCycles > drillCycles + Epsilon;
            result.MiningResidenceTimeCycles = rcCycles;
            result.RoundTripTimeCycles = wcCycles;
            result.RawIntervalCycles = zcRawCycles;
            result.RecommendedIntervalCycles = zcCycles;
            result.ClampedBySafetyMargin = clamped;
            result.TotalLoopCycles = totalLoopCycles;
            result.AvgNetYieldKgPerCycle = avgNetYieldPerCycle;

            // 3A: 时间传感器与信号计数器推荐值
            result.Sensor = CalculateSensorRecommendation(
                zcCycles,
                options.SensorMode,
                counterCount,
                singlePulse,
                maxSegment);

            // 3B: 按矿带元素拆分单次净收获与周期均摊产出速率
            PopulateElementYields(
                poiRecovery,
                result,
                netSolid,
                netLiquid,
                netGas,
                totalLoopCycles);

            result.Status = RocketMiningPlanStatus.Ready;
            return result;
        }

        /// <summary>
        /// 计算时间传感器（周期模式）与信号计数器的推荐设定值。
        /// </summary>
        public static SensorRecommendation CalculateSensorRecommendation(
            float recommendedIntervalCycles,
            AutomationSensorMode mode,
            int counterCount,
            float singleTimerGreenPulseCycles,
            float maxTimerSegmentCycles = RocketMiningCalculationOptions.DefaultMaxTimerSegmentCycles)
        {
            float safeZc = SanitizeNonNegative(recommendedIntervalCycles);
            int safeCounter = ClampInt(counterCount, 1, 50);
            float safeMax = maxTimerSegmentCycles > 1f
                ? maxTimerSegmentCycles
                : RocketMiningCalculationOptions.DefaultMaxTimerSegmentCycles;

            float singleGreen = Clamp(SanitizeNonNegative(singleTimerGreenPulseCycles), 0.01f, Math.Max(0.01f, safeZc));
            if (safeZc <= Epsilon)
                singleGreen = 0f;
            float singleRed = Math.Max(0f, safeZc - singleGreen);
            bool singleExceeds = singleRed > safeMax || singleGreen > safeMax;

            // 计数器红绿均分模式：每 1 次计数周期 = 红 + 绿 = 2 * seg，N 次计数总时长 = 2 * N * seg = Zc
            float splitSeg = safeZc / (2f * safeCounter);
            bool splitExceeds = splitSeg > safeMax;
            int minCounter = safeZc <= Epsilon
                ? 1
                : Math.Max(1, (int)Math.Ceiling(safeZc / (2f * safeMax)));

            var rec = new SensorRecommendation
            {
                Mode = mode,
                ConfiguredCounterCount = safeCounter,
                EffectiveCounterCount = mode == AutomationSensorMode.CounterSplitHalf ? safeCounter : 1,
                SuggestedMinCounterCount = minCounter,
                SingleTimerRedCycles = singleRed,
                SingleTimerGreenCycles = singleGreen,
                SingleTimerExceedsLimit = singleExceeds
            };

            if (mode == AutomationSensorMode.CounterSplitHalf)
            {
                rec.RedCycles = splitSeg;
                rec.GreenCycles = splitSeg;
                rec.ExceedsTimerLimit = splitExceeds;
            }
            else
            {
                rec.RedCycles = singleRed;
                rec.GreenCycles = singleGreen;
                rec.ExceedsTimerLimit = singleExceeds;
            }

            return rec;
        }

        private static void NormalizeElements(List<MiningElementShare> rawElements, PoiRecoveryResult target)
        {
            target.Elements.Clear();
            target.SolidFraction = 0f;
            target.LiquidFraction = 0f;
            target.GasFraction = 0f;

            if (rawElements == null || rawElements.Count == 0)
            {
                // 若未提供元素明细，默认按纯固态处理（保证纯数值测试与极简输入也能正常工作）
                target.SolidFraction = 1f;
                return;
            }

            float totalWeight = 0f;
            for (int i = 0; i < rawElements.Count; i++)
            {
                var item = rawElements[i];
                if (item == null)
                    continue;
                float w = SanitizeNonNegative(item.Weight);
                totalWeight += w;
            }

            if (totalWeight <= Epsilon)
            {
                target.SolidFraction = 1f;
                return;
            }

            for (int i = 0; i < rawElements.Count; i++)
            {
                var item = rawElements[i];
                if (item == null)
                    continue;
                float w = SanitizeNonNegative(item.Weight);
                if (w <= Epsilon)
                    continue;

                float frac = w / totalWeight;
                target.Elements.Add(new NormalizedElementShare
                {
                    ElementId = item.ElementId ?? string.Empty,
                    DisplayName = string.IsNullOrEmpty(item.DisplayName) ? (item.ElementId ?? string.Empty) : item.DisplayName,
                    State = item.State,
                    Fraction = frac
                });

                switch (item.State)
                {
                    case ElementMatterState.Solid:
                        target.SolidFraction += frac;
                        break;
                    case ElementMatterState.Liquid:
                        target.LiquidFraction += frac;
                        break;
                    case ElementMatterState.Gas:
                        target.GasFraction += frac;
                        break;
                }
            }
        }

        private static float ComputeCargoRawYieldLimit(
            PoiRecoveryResult poi,
            float solidCapKg,
            float liquidCapKg,
            float gasCapKg,
            out bool hasAnyMatchingCargo,
            out bool hasWastedStates)
        {
            hasAnyMatchingCargo = false;
            hasWastedStates = false;
            float maxRawToFillAllMatchingBays = 0f;

            EvaluateStateCargo(poi.SolidFraction, solidCapKg, ref hasAnyMatchingCargo, ref hasWastedStates, ref maxRawToFillAllMatchingBays);
            EvaluateStateCargo(poi.LiquidFraction, liquidCapKg, ref hasAnyMatchingCargo, ref hasWastedStates, ref maxRawToFillAllMatchingBays);
            EvaluateStateCargo(poi.GasFraction, gasCapKg, ref hasAnyMatchingCargo, ref hasWastedStates, ref maxRawToFillAllMatchingBays);

            // 若某种货舱比其他货舱先装满，同样会产生部分逸散
            if (hasAnyMatchingCargo && !hasWastedStates)
            {
                float firstFullRaw = float.MaxValue;
                if (poi.SolidFraction > Epsilon && solidCapKg > Epsilon)
                    firstFullRaw = Math.Min(firstFullRaw, solidCapKg / poi.SolidFraction);
                if (poi.LiquidFraction > Epsilon && liquidCapKg > Epsilon)
                    firstFullRaw = Math.Min(firstFullRaw, liquidCapKg / poi.LiquidFraction);
                if (poi.GasFraction > Epsilon && gasCapKg > Epsilon)
                    firstFullRaw = Math.Min(firstFullRaw, gasCapKg / poi.GasFraction);

                if (firstFullRaw < maxRawToFillAllMatchingBays - 1f)
                    hasWastedStates = true;
            }

            return maxRawToFillAllMatchingBays;
        }

        private static void EvaluateStateCargo(
            float stateFraction,
            float cargoCapacityKg,
            ref bool hasAnyMatchingCargo,
            ref bool hasWastedStates,
            ref float maxRawToFillAllMatchingBays)
        {
            if (stateFraction <= Epsilon)
                return;

            if (cargoCapacityKg <= Epsilon)
            {
                hasWastedStates = true;
                return;
            }

            hasAnyMatchingCargo = true;
            float rawNeededToFillState = cargoCapacityKg / stateFraction;
            if (rawNeededToFillState > maxRawToFillAllMatchingBays)
                maxRawToFillAllMatchingBays = rawNeededToFillState;
        }

        private static float ComputeStateNetHarvest(float stateFraction, float cargoCapKg, float tripMinedKg)
        {
            if (stateFraction <= Epsilon || cargoCapKg <= Epsilon || tripMinedKg <= Epsilon)
                return 0f;
            return Math.Min(cargoCapKg, tripMinedKg * stateFraction);
        }

        private static float ComputeStateCollectCycles(float netMassKg, float cargoCapKg, float collectSpeedKgPerSec)
        {
            if (netMassKg <= Epsilon || cargoCapKg <= Epsilon)
                return 0f;
            float speed = collectSpeedKgPerSec > Epsilon
                ? collectSpeedKgPerSec
                : (cargoCapKg / RocketMiningSnapshot.DefaultCargoBayFillSeconds);
            if (speed <= Epsilon)
                return 0f;
            return netMassKg / (speed * SecondsPerCycle);
        }

        private static void PopulateElementYields(
            PoiRecoveryResult poi,
            RocketMiningPlanResult result,
            float netSolidKg,
            float netLiquidKg,
            float netGasKg,
            float totalLoopCycles)
        {
            result.ElementYields.Clear();
            if (poi.Elements == null || poi.Elements.Count == 0)
                return;

            for (int i = 0; i < poi.Elements.Count; i++)
            {
                var elem = poi.Elements[i];
                float stateFrac;
                float stateNetKg;
                bool hasCargo;

                switch (elem.State)
                {
                    case ElementMatterState.Solid:
                        stateFrac = poi.SolidFraction;
                        stateNetKg = netSolidKg;
                        hasCargo = result.SolidCargoCapacityKg > Epsilon;
                        break;
                    case ElementMatterState.Liquid:
                        stateFrac = poi.LiquidFraction;
                        stateNetKg = netLiquidKg;
                        hasCargo = result.LiquidCargoCapacityKg > Epsilon;
                        break;
                    default:
                        stateFrac = poi.GasFraction;
                        stateNetKg = netGasKg;
                        hasCargo = result.GasCargoCapacityKg > Epsilon;
                        break;
                }

                float elemNetKg = (hasCargo && stateFrac > Epsilon)
                    ? stateNetKg * (elem.Fraction / stateFrac)
                    : 0f;
                float avgRate = totalLoopCycles > Epsilon ? (elemNetKg / totalLoopCycles) : 0f;

                result.ElementYields.Add(new ElementYieldRate
                {
                    ElementId = elem.ElementId,
                    DisplayName = elem.DisplayName,
                    State = elem.State,
                    Fraction = elem.Fraction,
                    HasMatchingCargoBay = hasCargo,
                    PerTripNetKg = elemNetKg,
                    AvgKgPerCycle = avgRate
                });
            }
        }

        // ---- 统一数字格式化工具（与游戏显示风格对齐）----

        public static string FormatCycles(float cycles, string unitSuffix = null)
        {
            float safe = float.IsNaN(cycles) || float.IsInfinity(cycles) ? 0f : cycles;
            string num = Math.Abs(safe) >= 100f
                ? safe.ToString("0.#", CultureInfo.InvariantCulture)
                : safe.ToString("0.##", CultureInfo.InvariantCulture);
            return string.IsNullOrEmpty(unitSuffix) ? num : $"{num} {unitSuffix}";
        }

        public static string FormatMassKgOrTons(float kg)
        {
            float safe = SanitizeNonNegative(kg);
            if (safe >= 1000f)
                return $"{(safe / 1000f).ToString("0.##", CultureInfo.InvariantCulture)} t";
            return $"{safe.ToString("0.#", CultureInfo.InvariantCulture)} kg";
        }

        public static string FormatRateKg(float kgPerUnit, string unitSuffix)
        {
            float safe = SanitizeNonNegative(kgPerUnit);
            string val = safe >= 10000f
                ? $"{(safe / 1000f).ToString("0.##", CultureInfo.InvariantCulture)} t"
                : $"{safe.ToString("0.#", CultureInfo.InvariantCulture)} kg";
            return string.IsNullOrEmpty(unitSuffix) ? val : $"{val}/{unitSuffix}";
        }

        private static float SanitizeNonNegative(float value)
        {
            if (float.IsNaN(value) || float.IsInfinity(value) || value < 0f)
                return 0f;
            return value;
        }

        private static float Clamp(float value, float min, float max)
        {
            if (value < min) return min;
            if (value > max) return max;
            return value;
        }

        private static int ClampInt(int value, int min, int max)
        {
            if (value < min) return min;
            if (value > max) return max;
            return value;
        }
    }
}
