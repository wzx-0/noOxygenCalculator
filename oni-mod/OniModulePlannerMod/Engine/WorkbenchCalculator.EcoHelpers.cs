using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Models;
using OniModulePlannerMod.Services;

namespace OniModulePlannerMod.Engine
{
    public static partial class WorkbenchCalculator
    {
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

        /// <summary>Standard critters cap at +6 extra happiness; Beakon gains +2 from SurfaceAirConsumed (surface O2) so caps at +8.</summary>
        public static int GetMaxHappinessBonus(string critterId)
        {
            return string.Equals(critterId, "beakon", StringComparison.OrdinalIgnoreCase) ? 8 : 6;
        }

        private static double ComputeEggsPerCycle(CritterSpec critter, bool tameHappy, bool aquaticGroomed, double happinessBonus)
        {
            double safeBonus = Math.Max(0, Math.Min(GetMaxHappinessBonus(critter.Id), happinessBonus));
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
                ? Math.Max(0, Math.Min(GetMaxHappinessBonus(spec.Id), happinessBonus))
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
    }
}
