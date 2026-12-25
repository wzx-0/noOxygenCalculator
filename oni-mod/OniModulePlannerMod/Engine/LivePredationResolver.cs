using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Models;
using OniModulePlannerMod.Services;

namespace OniModulePlannerMod.Engine
{
    public class LivePredationLoopRow
    {
        public string PredatorUid { get; set; }
        public string PredatorKind { get; set; } // "critter" | "plant"
        public string PredatorId { get; set; }
        public string PredatorName { get; set; }
        public double PredatorCount { get; set; }
        public double PredatorDietShare { get; set; }
        public string PreyGroup { get; set; }
        public string ConsumptionUnit { get; set; } // "kcal" | "count"
        public string PreferredPreyCritterId { get; set; }
        public string PreferredPreyName { get; set; }
        public double RequiredHeadsPerCycle { get; set; }
        public double RequiredKcalPerCycle { get; set; }
        public double SuppliedHeadsPerCycle { get; set; }
        public double DeficitHeadsPerCycle { get; set; }
        public int SuggestedExtraBreeders { get; set; }
        public int TotalRecommendedBreeders { get; set; }
        public List<string> DonorSpeciesNames { get; set; } = new List<string>();
        public double EggBufferCount { get; set; }
        public double OverkillDeadMeatKgPerKill { get; set; }
        public double EffectiveOutputMultiplier { get; set; } = 1.0;
        public bool IsBabyOnlyPreferredPrey { get; set; }
        public bool Satisfied { get; set; }
    }

    public class LivePreySupplyStatus
    {
        public string Uid { get; set; }
        public string CritterId { get; set; }
        public string CritterName { get; set; }
        public double SuppliedHeadsPerCycle { get; set; }
        public double ConsumedHeadsPerCycle { get; set; }
        public double OverflowHeadsPerCycle { get; set; }
        public string OverflowMeatMaterialId { get; set; }
        public double OverflowMeatKgPerCycle { get; set; }
        public double EggBufferCount { get; set; }
    }

    public class OverflowMeatFlow
    {
        public string CritterUid { get; set; }
        public string CritterId { get; set; }
        public string CritterName { get; set; }
        public string MaterialId { get; set; }
        public double AmountPerCycle { get; set; }
        public double OverflowHeads { get; set; }
    }

    public class ResolvedDietSlotShare
    {
        public int SlotIndex { get; set; }
        public string DietId { get; set; }
        public CritterDietOption Diet { get; set; }
        public bool IsPrimary { get; set; }
        public double Share { get; set; }
        public double EffectiveScale { get; set; }
        public double OutputMultiplier { get; set; } = 1.0;
        public string PreferredPreyCritterId { get; set; }
        public double? InternalConsumedAmount { get; set; }
        public string InternalConsumedMaterialId { get; set; }
        public string InternalConsumedPreyId { get; set; }
    }

    public class ResolvedCritterDietBreakdown
    {
        public string Uid { get; set; }
        public string CritterId { get; set; }
        public double TotalScale { get; set; }
        public bool HasExtraDiets { get; set; }
        public double PrimaryShare { get; set; }
        public List<ResolvedDietSlotShare> Slots { get; set; } = new List<ResolvedDietSlotShare>();
    }

    public class ComputedCritterMetrics
    {
        public string ResolvedEggMode { get; set; }
        public string MeatMaterialId { get; set; }
        public double TotalEggsPerCycle { get; set; }
        public double ReplacementEggsPerCycle { get; set; }
        public double ExcessEggsPerCycle { get; set; }
        public double StarvationLiveCount { get; set; }
        public double LivePreyHeadsPerCycle { get; set; }
        public double LivePreyEggBufferCount { get; set; }
        public double SeaquineOvoleneKgPerCycle { get; set; }
        public double ReplacementMeatKgPerCycle { get; set; }
        public double MeatKgPerCycle { get; set; }
        public double RawEggKgPerCycle { get; set; }
        public double EggShellKgPerCycle { get; set; }
        public double TotalTilesNeeded { get; set; }
        public int RoomsNeeded96 { get; set; }
        public List<(string MaterialId, double Amount)> FixedRawByproducts { get; set; } = new List<(string, double)>();
    }

    public class LivePredationResolutionResult
    {
        public Dictionary<string, ResolvedCritterDietBreakdown> DietBreakdowns { get; set; } = new Dictionary<string, ResolvedCritterDietBreakdown>();
        public List<LivePredationLoopRow> LivePredationLoops { get; set; } = new List<LivePredationLoopRow>();
        public Dictionary<string, LivePreySupplyStatus> PreySupplyStatuses { get; set; } = new Dictionary<string, LivePreySupplyStatus>();
        public List<OverflowMeatFlow> OverflowMeatFlows { get; set; } = new List<OverflowMeatFlow>();
    }

    public static class LivePredationResolver
    {
        public const string LivePreyVirtualPrefix = "live_prey:";

        public static readonly Dictionary<string, (string Label, string ShortLabel, string UnitLabel, string ConsumptionUnit)> GroupMeta =
            new Dictionary<string, (string, string, string, string)>(StringComparer.Ordinal)
            {
                { "rhex_land_prey", ("活体陆生猎物 (霸王鹦捕食)", "陆生活体猎物", "kcal", "kcal") },
                { "aquatic_pacu", ("活体帕库鱼类 (颚鱼捕食)", "活体帕库", "kcal", "kcal") },
                { "flying_critter", ("活体飞行小动物 (露饵花捕食)", "飞行活体", "只", "count") }
            };

        public static string GetVirtualMaterialId(string group)
        {
            return LivePreyVirtualPrefix + group;
        }

        public static string ParseGroupFromMaterialId(string materialId)
        {
            if (string.IsNullOrEmpty(materialId) || !materialId.StartsWith(LivePreyVirtualPrefix, StringComparison.Ordinal))
                return null;
            string raw = materialId.Substring(LivePreyVirtualPrefix.Length);
            return GroupMeta.ContainsKey(raw) ? raw : null;
        }

        public static string GetVirtualLabel(string materialId)
        {
            string group = ParseGroupFromMaterialId(materialId);
            return group != null && GroupMeta.TryGetValue(group, out var meta) ? meta.Label : null;
        }

        public static double GetCritterLivePreyKcalPerHead(CritterSpec spec)
        {
            if (spec == null || spec.MeatKgPerDeath <= 0) return 0;
            double kcalPerKg = 1600.0;
            if (spec.MeatType == "pacu_fillet" ||
                spec.MeatType == "shellfish_meat" ||
                spec.MeatType == "prehistoric_pacu_fillet")
            {
                kcalPerKg = 1000.0;
            }
            else if (spec.MeatType == "squid_meat")
            {
                kcalPerKg = 800.0;
            }
            return spec.MeatKgPerDeath * kcalPerKg;
        }

        public static string ResolvePreferredPreyCritterId(CatalogRepository catalog, LivePreySpec lp, string preferredId)
        {
            if (lp == null) return null;
            if (!string.IsNullOrEmpty(preferredId) &&
                lp.CompatiblePreyIds != null &&
                lp.CompatiblePreyIds.Contains(preferredId) &&
                catalog != null &&
                catalog.Critters.ContainsKey(preferredId))
            {
                return preferredId;
            }
            return lp.DefaultPreyCritterId;
        }

        public static double GetCritterEffectivePreyKcal(CatalogRepository catalog, LivePreySpec lp, string preyId)
        {
            if (lp == null || lp.ConsumptionUnit != "kcal") return 1.0;
            if (!string.IsNullOrEmpty(preyId) &&
                lp.PreyKcalOverrides != null &&
                lp.PreyKcalOverrides.TryGetValue(preyId, out var ov) &&
                ov > 0)
            {
                return ov;
            }
            if (catalog == null || string.IsNullOrEmpty(preyId) || !catalog.Critters.TryGetValue(preyId, out var preySpec))
                return 0;
            return GetCritterLivePreyKcalPerHead(preySpec);
        }

        public static (bool IsOverkill, double DeadMeatKgPerKill, double OutputMultiplier) GetOverkillMetrics(
            CatalogRepository catalog, LivePreySpec lp, string preyId)
        {
            if (lp == null || lp.ConsumptionUnit != "kcal" || !lp.MaxMealKcal.HasValue || lp.MaxMealKcal.Value <= 0)
                return (false, 0, 1.0);
            if (catalog == null || string.IsNullOrEmpty(preyId) || !catalog.Critters.TryGetValue(preyId, out var preySpec))
                return (false, 0, 1.0);
            double kcalPerHead = GetCritterEffectivePreyKcal(catalog, lp, preyId);
            if (kcalPerHead <= lp.MaxMealKcal.Value + 1e-6)
                return (false, 0, 1.0);
            double liveFrac = Math.Min(1.0, lp.MaxMealKcal.Value / kcalPerHead);
            double deadFrac = Math.Max(0, 1.0 - liveFrac);
            double deadRateRatio = lp.OverkillDeadRateRatio ?? 1.0;
            double outMult = liveFrac + deadFrac * deadRateRatio;
            double deadDropKg = preySpec.MeatKgPerDeath > 0 ? preySpec.MeatKgPerDeath * deadFrac : 0;
            return (true, deadDropKg, outMult);
        }

        public static double GetRequiredHeadsPerPredatorUnit(CatalogRepository catalog, LivePreySpec lp, string preyId)
        {
            if (lp == null || lp.AmountPerCycle <= 0) return 0;
            if (lp.ConsumptionUnit == "count")
                return lp.AmountPerCycle;
            double kcalPerHead = GetCritterEffectivePreyKcal(catalog, lp, preyId);
            return kcalPerHead > 0 ? lp.AmountPerCycle / kcalPerHead : 0;
        }

        public static string GetMeatMaterialId(CritterSpec spec)
        {
            if (spec == null) return "meat";
            switch (spec.MeatType)
            {
                case "pacu_fillet": return "pacu_fillet";
                case "shellfish_meat": return "shellfish_meat";
                case "prehistoric_pacu_fillet": return "prehistoric_pacu_fillet";
                case "tough_meat": return "tough_meat";
                case "squid_meat": return "squid_meat";
                default: return "meat";
            }
        }

        public static double GetIncubationSpeedMultiplier(string boost)
        {
            if (string.Equals(boost, "lullabied", StringComparison.OrdinalIgnoreCase))
                return 5.0;
            return 1.0;
        }

        public sealed class PlantLivePreySpawnerSpec
        {
            public string PlantId;
            public string CritterId;
            public double HeadsPerHarvest;
            public double BaseGrowthCycles;
        }

        private static readonly Dictionary<string, PlantLivePreySpawnerSpec> PlantLivePreySpawners =
            new Dictionary<string, PlantLivePreySpawnerSpec>(StringComparer.Ordinal)
            {
                ["plant_mimika_bud"] = new PlantLivePreySpawnerSpec
                {
                    PlantId = "plant_mimika_bud",
                    CritterId = "mimika",
                    HeadsPerHarvest = 1.0,
                    BaseGrowthCycles = 5.0
                }
            };

        public static PlantLivePreySpawnerSpec GetPlantSpawnerForCritter(string critterId)
        {
            if (string.IsNullOrEmpty(critterId)) return null;
            foreach (var sp in PlantLivePreySpawners.Values)
            {
                if (sp.CritterId == critterId) return sp;
            }
            return null;
        }

        public static double ComputePlantLivePreyHeadsPerCycle(
            CatalogRepository catalog,
            ModulePlantItem plant,
            bool spacedOutEnabled)
        {
            if (plant == null || plant.Count <= 0) return 0;
            if (!PlantLivePreySpawners.TryGetValue(plant.PlantId ?? "", out var spawner)) return 0;
            if (!catalog.Plants.TryGetValue(plant.PlantId ?? "", out var spec)) return 0;
            var rates = WorkbenchCalculator.ComputePlantEffectiveRates(
                catalog,
                spec,
                plant.Count,
                plant.Wild,
                plant.FlowerPot,
                plant.CritterBoost,
                plant.FarmerTouch,
                plant.Mutation,
                spacedOutEnabled);
            return (plant.Count * rates.HarvestFrequencyMultiplier * spawner.HeadsPerHarvest) / spawner.BaseGrowthCycles;
        }

        public static double GetLivePreyExcessRatePerBreeder(CatalogRepository catalog, string preyId)
        {
            var plantSpawner = GetPlantSpawnerForCritter(preyId);
            if (plantSpawner != null)
                return plantSpawner.HeadsPerHarvest / plantSpawner.BaseGrowthCycles;

            if (catalog == null || string.IsNullOrEmpty(preyId) || !catalog.Critters.TryGetValue(preyId, out var spec))
                return 0;
            var m = WorkbenchCalculator.ComputeCritterMetricsForItem(
                catalog,
                spec,
                1.0,
                true,
                spec.IsAquatic,
                "hatch_live_prey",
                "natural",
                "sustain_milk",
                0.0);
            return m.LivePreyHeadsPerCycle;
        }

        private sealed class SupplyBucket
        {
            public string CritterId;
            public string CritterName;
            public string MeatMaterialId;
            public double MeatKgPerDeath;
            public double KcalPerHead;
            public double TotalHeads;
            public double RemainingHeads;
            public double TotalEggBuffer;
            public List<(string Uid, double Heads, double EggBuffer, bool IsPlant)> Contributors = new List<(string, double, double, bool)>();
        }

        private sealed class PreReservedTake
        {
            public double SuppliedPrefEquiv;
            public HashSet<string> DonorSpeciesNames = new HashSet<string>();
            public double MatchedEggBuffer;
            public double WeightedOutMultSum;
        }

        private sealed class PendingPreyDemand
        {
            public string PredatorUid;
            public ResolvedDietSlotShare SlotRef;
            public string PredatorKind;
            public string PredatorId;
            public string PredatorName;
            public double PredatorCount;
            public double PredatorDietShare;
            public LivePreySpec LivePrey;
            public string PreferredPreyCritterId;
            public double RequiredHeadsPerCycle;
            public double RequiredKcalPerCycle;
            public double PrefKcalPerHead;
            public double SuppliedHeadsPerCycle;
            public HashSet<string> DonorSpeciesNames = new HashSet<string>();
            public double MatchedEggBuffer;
            public double WeightedOutMultSum;
            public bool IsPreReserved;
        }

        public static LivePredationResolutionResult Resolve(
            CatalogRepository catalog,
            List<ModuleCritterItem> critters,
            Dictionary<string, ComputedCritterMetrics> critterMetrics,
            List<ModulePlantItem> plants,
            Dictionary<string, double> availableInternalMaterialSupply,
            bool spacedOutEnabled)
        {
            var result = new LivePredationResolutionResult();
            var safeCritters = critters ?? new List<ModuleCritterItem>();
            var safePlants = plants ?? new List<ModulePlantItem>();

            var availMat = new Dictionary<string, double>(StringComparer.Ordinal);
            if (availableInternalMaterialSupply != null)
            {
                foreach (var kv in availableInternalMaterialSupply)
                {
                    if (kv.Value > 1e-6) availMat[kv.Key] = kv.Value;
                }
            }

            var supplyBuckets = new Dictionary<string, SupplyBucket>(StringComparer.Ordinal);
            var preReservedBySlotKey = new Dictionary<string, PreReservedTake>(StringComparer.Ordinal);

            for (int i = 0; i < safeCritters.Count; i++)
            {
                var c = safeCritters[i];
                if (c == null || c.Count <= 0 || !catalog.Critters.TryGetValue(c.CritterId ?? "", out var spec))
                    continue;
                string uid = string.IsNullOrEmpty(c.Uid) ? $"c-{i}" : c.Uid;
                if (!critterMetrics.TryGetValue(uid, out var m) || m == null) continue;
                if (m.ResolvedEggMode != "hatch_live_prey" || m.LivePreyHeadsPerCycle <= 1e-6) continue;

                if (!supplyBuckets.TryGetValue(spec.Id, out var bucket))
                {
                    bucket = new SupplyBucket
                    {
                        CritterId = spec.Id,
                        CritterName = spec.Name.Split('(')[0].Trim(),
                        MeatMaterialId = m.MeatMaterialId,
                        MeatKgPerDeath = spec.MeatKgPerDeath,
                        KcalPerHead = GetCritterLivePreyKcalPerHead(spec)
                    };
                    supplyBuckets[spec.Id] = bucket;
                }
                bucket.TotalHeads += m.LivePreyHeadsPerCycle;
                bucket.RemainingHeads += m.LivePreyHeadsPerCycle;
                bucket.TotalEggBuffer += m.LivePreyEggBufferCount;
                bucket.Contributors.Add((uid, m.LivePreyHeadsPerCycle, m.LivePreyEggBufferCount, false));
            }

            // Also collect live prey spawned by host plants (e.g. Mimika Bud -> live Mimika)
            for (int i = 0; i < safePlants.Count; i++)
            {
                var p = safePlants[i];
                if (p == null || p.Count <= 0) continue;
                if (!PlantLivePreySpawners.TryGetValue(p.PlantId ?? "", out var spawner)) continue;
                double heads = ComputePlantLivePreyHeadsPerCycle(catalog, p, spacedOutEnabled);
                if (heads <= 1e-6) continue;
                string pUid = string.IsNullOrEmpty(p.Uid) ? $"p-{i}" : p.Uid;
                catalog.Critters.TryGetValue(spawner.CritterId, out var critSpec);
                catalog.Plants.TryGetValue(p.PlantId, out var plantSpec);
                if (!supplyBuckets.TryGetValue(spawner.CritterId, out var bucket))
                {
                    bucket = new SupplyBucket
                    {
                        CritterId = spawner.CritterId,
                        CritterName = plantSpec != null ? plantSpec.Name.Split('(')[0].Trim()
                            : (critSpec != null ? critSpec.Name.Split('(')[0].Trim() : spawner.CritterId),
                        MeatMaterialId = critSpec?.MeatType ?? "meat",
                        MeatKgPerDeath = 0,
                        KcalPerHead = critSpec != null ? GetCritterLivePreyKcalPerHead(critSpec) : 0
                    };
                    supplyBuckets[spawner.CritterId] = bucket;
                }
                bucket.TotalHeads += heads;
                bucket.RemainingHeads += heads;
                bucket.Contributors.Add((pUid, heads, 0, true));
            }

            double BreederRateForPrey(string preyId)
            {
                var plantSpawner = GetPlantSpawnerForCritter(preyId);
                if (plantSpawner != null)
                {
                    double totalPlantHeads = 0;
                    double totalPlantCount = 0;
                    for (int i = 0; i < safePlants.Count; i++)
                    {
                        var mp = safePlants[i];
                        if (mp == null || mp.PlantId != plantSpawner.PlantId || mp.Count <= 0) continue;
                        totalPlantHeads += ComputePlantLivePreyHeadsPerCycle(catalog, mp, spacedOutEnabled);
                        totalPlantCount += mp.Count;
                    }
                    if (totalPlantCount > 0 && totalPlantHeads > 1e-6)
                        return totalPlantHeads / totalPlantCount;
                    return plantSpawner.HeadsPerHarvest / plantSpawner.BaseGrowthCycles;
                }

                double totalExcess = 0;
                double totalCount = 0;
                for (int i = 0; i < safeCritters.Count; i++)
                {
                    var mc = safeCritters[i];
                    if (mc == null || mc.CritterId != preyId || mc.Count <= 0) continue;
                    string uid = string.IsNullOrEmpty(mc.Uid) ? $"c-{i}" : mc.Uid;
                    if (critterMetrics.TryGetValue(uid, out var mm) && mm != null && mm.ExcessEggsPerCycle > 0)
                    {
                        totalExcess += mm.ExcessEggsPerCycle;
                        totalCount += mc.Count;
                    }
                }
                if (totalCount > 0 && totalExcess > 1e-6)
                    return totalExcess / totalCount;
                return GetLivePreyExcessRatePerBreeder(catalog, preyId);
            }

            // Step 1: Single-pass deterministic multi-diet share resolution
            for (int i = 0; i < safeCritters.Count; i++)
            {
                var c = safeCritters[i];
                if (c == null || c.Count <= 0 || !catalog.Critters.TryGetValue(c.CritterId ?? "", out var spec))
                    continue;
                string uid = string.IsNullOrEmpty(c.Uid) ? $"c-{i}" : c.Uid;
                var primaryDiet = spec.Diets.FirstOrDefault(d => d.Id == c.DietId) ?? spec.Diets.FirstOrDefault();
                if (primaryDiet == null) continue;

                double metaMult = WorkbenchCalculator.ComputeCritterMetabolismMultPublic(spec.IsAquatic, c.TameHappy, c.AquaticGroomed);
                double totalScale = c.Count * metaMult;
                var rawExtras = (c.ExtraDiets ?? new List<ExtraCritterDietSlot>())
                    .Where(ex => ex != null && !string.IsNullOrEmpty(ex.DietId) && ex.DietId != primaryDiet.Id)
                    .ToList();

                if (rawExtras.Count == 0)
                {
                    result.DietBreakdowns[uid] = new ResolvedCritterDietBreakdown
                    {
                        Uid = uid,
                        CritterId = spec.Id,
                        TotalScale = totalScale,
                        HasExtraDiets = false,
                        PrimaryShare = 1.0,
                        Slots = new List<ResolvedDietSlotShare>
                        {
                            new ResolvedDietSlotShare
                            {
                                SlotIndex = 0,
                                DietId = primaryDiet.Id,
                                Diet = primaryDiet,
                                IsPrimary = true,
                                Share = 1.0,
                                EffectiveScale = totalScale,
                                PreferredPreyCritterId = primaryDiet.LivePrey != null
                                    ? ResolvePreferredPreyCritterId(catalog, primaryDiet.LivePrey, c.PreferredPreyCritterId)
                                    : null
                            }
                        }
                    };
                    continue;
                }

                double remainingShare = 1.0;
                var seenDietIds = new HashSet<string>(StringComparer.Ordinal) { primaryDiet.Id };
                var extraResolved = new List<ResolvedDietSlotShare>();

                for (int idx = 0; idx < rawExtras.Count; idx++)
                {
                    var ex = rawExtras[idx];
                    if (seenDietIds.Contains(ex.DietId)) continue;
                    var exDiet = spec.Diets.FirstOrDefault(d => d.Id == ex.DietId);
                    if (exDiet == null) continue;
                    seenDietIds.Add(exDiet.Id);

                    double achievedShare = 0;
                    double? internalConsAmt = null;
                    string internalConsMatId = null;
                    string internalConsPreyId = null;
                    string resolvedPreyId = exDiet.LivePrey != null
                        ? ResolvePreferredPreyCritterId(catalog, exDiet.LivePrey, ex.PreferredPreyCritterId)
                        : null;

                    if (remainingShare > 1e-6 && totalScale > 1e-6)
                    {
                        if (exDiet.Input != null && exDiet.Input.AmountPerCycle > 0)
                        {
                            string matId = exDiet.Input.MaterialId;
                            double fullDemand = exDiet.Input.AmountPerCycle * totalScale;
                            double avail = availMat.TryGetValue(matId, out var av) ? av : 0;
                            if (avail > 1e-6 && fullDemand > 1e-6)
                            {
                                achievedShare = Math.Min(remainingShare, avail / fullDemand);
                                double used = achievedShare * fullDemand;
                                availMat[matId] = Math.Max(0, avail - used);
                                internalConsAmt = used;
                                internalConsMatId = matId;
                            }
                        }
                        else if (exDiet.LivePrey != null && !string.IsNullOrEmpty(resolvedPreyId))
                        {
                            var lp = exDiet.LivePrey;
                            double prefHeadsPerUnit = GetRequiredHeadsPerPredatorUnit(catalog, lp, resolvedPreyId);
                            double fullPrefHeads = prefHeadsPerUnit * totalScale;
                            if (fullPrefHeads > 1e-6)
                            {
                                var orderedIds = new List<string> { resolvedPreyId };
                                if (lp.CompatiblePreyIds != null)
                                {
                                    foreach (var cid in lp.CompatiblePreyIds)
                                    {
                                        if (cid != resolvedPreyId && !orderedIds.Contains(cid))
                                            orderedIds.Add(cid);
                                    }
                                }
                                double prefKcal = GetCritterEffectivePreyKcal(catalog, lp, resolvedPreyId);

                                double availPrefEquiv = 0;
                                foreach (var candId in orderedIds)
                                {
                                    if (!supplyBuckets.TryGetValue(candId, out var bucket) || bucket.RemainingHeads <= 1e-6) continue;
                                    double candKcal = GetCritterEffectivePreyKcal(catalog, lp, candId);
                                    double ratio = lp.ConsumptionUnit == "kcal" && prefKcal > 0
                                        ? candKcal / prefKcal
                                        : 1.0;
                                    availPrefEquiv += bucket.RemainingHeads * ratio;
                                }

                                if (availPrefEquiv > 1e-6)
                                {
                                    achievedShare = Math.Min(remainingShare, availPrefEquiv / fullPrefHeads);
                                    double needPrefEquiv = achievedShare * fullPrefHeads;
                                    var takeRec = new PreReservedTake();
                                    foreach (var candId in orderedIds)
                                    {
                                        if (needPrefEquiv <= 1e-6) break;
                                        if (!supplyBuckets.TryGetValue(candId, out var bucket) || bucket.RemainingHeads <= 1e-6) continue;
                                        double candKcal = GetCritterEffectivePreyKcal(catalog, lp, candId);
                                        double ratio = lp.ConsumptionUnit == "kcal" && prefKcal > 0
                                            ? candKcal / prefKcal
                                            : 1.0;
                                        if (ratio <= 1e-6) continue;
                                        double takeHeads = Math.Min(bucket.RemainingHeads, needPrefEquiv / ratio);
                                        double takePrefEquiv = takeHeads * ratio;
                                        bucket.RemainingHeads = Math.Max(0, bucket.RemainingHeads - takeHeads);
                                        needPrefEquiv -= takePrefEquiv;
                                        takeRec.SuppliedPrefEquiv += takePrefEquiv;
                                        if (takeHeads > 1e-6)
                                        {
                                            takeRec.DonorSpeciesNames.Add(bucket.CritterName);
                                            double shareOfBucket = bucket.TotalHeads > 1e-6 ? takeHeads / bucket.TotalHeads : 0;
                                            takeRec.MatchedEggBuffer += bucket.TotalEggBuffer * shareOfBucket;
                                            var ov = GetOverkillMetrics(catalog, lp, candId);
                                            takeRec.WeightedOutMultSum += takePrefEquiv * ov.OutputMultiplier;
                                        }
                                    }
                                    preReservedBySlotKey[$"{uid}#{idx + 1}"] = takeRec;
                                    internalConsAmt = takeRec.SuppliedPrefEquiv;
                                    internalConsPreyId = resolvedPreyId;
                                }
                            }
                        }
                    }

                    remainingShare = Math.Max(0, remainingShare - achievedShare);
                    extraResolved.Add(new ResolvedDietSlotShare
                    {
                        SlotIndex = idx + 1,
                        DietId = exDiet.Id,
                        Diet = exDiet,
                        IsPrimary = false,
                        Share = achievedShare,
                        EffectiveScale = totalScale * achievedShare,
                        PreferredPreyCritterId = resolvedPreyId,
                        InternalConsumedAmount = internalConsAmt,
                        InternalConsumedMaterialId = internalConsMatId,
                        InternalConsumedPreyId = internalConsPreyId
                    });
                }

                var slots = new List<ResolvedDietSlotShare>
                {
                    new ResolvedDietSlotShare
                    {
                        SlotIndex = 0,
                        DietId = primaryDiet.Id,
                        Diet = primaryDiet,
                        IsPrimary = true,
                        Share = remainingShare,
                        EffectiveScale = totalScale * remainingShare,
                        PreferredPreyCritterId = primaryDiet.LivePrey != null
                            ? ResolvePreferredPreyCritterId(catalog, primaryDiet.LivePrey, c.PreferredPreyCritterId)
                            : null
                    }
                };
                slots.AddRange(extraResolved);

                result.DietBreakdowns[uid] = new ResolvedCritterDietBreakdown
                {
                    Uid = uid,
                    CritterId = spec.Id,
                    TotalScale = totalScale,
                    HasExtraDiets = true,
                    PrimaryShare = remainingShare,
                    Slots = slots
                };
            }

            // Step 2: Collect all active live-prey demands
            var demands = new List<PendingPreyDemand>();

            for (int i = 0; i < safeCritters.Count; i++)
            {
                var c = safeCritters[i];
                if (c == null || c.Count <= 0 || !catalog.Critters.TryGetValue(c.CritterId ?? "", out var spec))
                    continue;
                string uid = string.IsNullOrEmpty(c.Uid) ? $"c-{i}" : c.Uid;
                if (!result.DietBreakdowns.TryGetValue(uid, out var bd)) continue;
                string shortName = spec.Name.Split('(')[0].Trim();

                foreach (var slot in bd.Slots)
                {
                    if (slot.Diet.LivePrey == null || slot.EffectiveScale <= 1e-6) continue;
                    var lp = slot.Diet.LivePrey;
                    string prefId = ResolvePreferredPreyCritterId(catalog, lp, slot.PreferredPreyCritterId);
                    double headsPerUnit = GetRequiredHeadsPerPredatorUnit(catalog, lp, prefId);
                    double reqHeads = headsPerUnit * slot.EffectiveScale;
                    if (reqHeads <= 1e-6) continue;
                    double prefKcal = GetCritterEffectivePreyKcal(catalog, lp, prefId);
                    preReservedBySlotKey.TryGetValue($"{uid}#{slot.SlotIndex}", out var preRes);

                    demands.Add(new PendingPreyDemand
                    {
                        PredatorUid = uid,
                        SlotRef = slot,
                        PredatorKind = "critter",
                        PredatorId = spec.Id,
                        PredatorName = shortName,
                        PredatorCount = c.Count,
                        PredatorDietShare = slot.Share,
                        LivePrey = lp,
                        PreferredPreyCritterId = prefId,
                        RequiredHeadsPerCycle = reqHeads,
                        RequiredKcalPerCycle = lp.ConsumptionUnit == "kcal" ? lp.AmountPerCycle * slot.EffectiveScale : 0,
                        PrefKcalPerHead = prefKcal,
                        SuppliedHeadsPerCycle = preRes != null ? preRes.SuppliedPrefEquiv : 0,
                        DonorSpeciesNames = preRes != null ? new HashSet<string>(preRes.DonorSpeciesNames) : new HashSet<string>(),
                        MatchedEggBuffer = preRes != null ? preRes.MatchedEggBuffer : 0,
                        WeightedOutMultSum = preRes != null ? preRes.WeightedOutMultSum : 0,
                        IsPreReserved = preRes != null
                    });
                }
            }

            for (int i = 0; i < safePlants.Count; i++)
            {
                var p = safePlants[i];
                if (p == null || p.Count <= 0 || !catalog.Plants.TryGetValue(p.PlantId ?? "", out var spec))
                    continue;
                if (spec.LivePrey == null) continue;
                var rates = WorkbenchCalculator.ComputePlantEffectiveRates(
                    catalog,
                    spec,
                    p.Count,
                    p.Wild,
                    p.FlowerPot,
                    p.CritterBoost,
                    p.FarmerTouch,
                    p.Mutation,
                    spacedOutEnabled);
                var lp = spec.LivePrey;
                string prefId = ResolvePreferredPreyCritterId(catalog, lp, p.PreferredPreyCritterId);
                double scale = p.Count * rates.HarvestFrequencyMultiplier;
                double headsPerUnit = GetRequiredHeadsPerPredatorUnit(catalog, lp, prefId);
                double reqHeads = headsPerUnit * scale;
                if (reqHeads <= 1e-6) continue;
                double prefKcal = GetCritterEffectivePreyKcal(catalog, lp, prefId);
                string uid = string.IsNullOrEmpty(p.Uid) ? $"p-{i}" : p.Uid;

                demands.Add(new PendingPreyDemand
                {
                    PredatorUid = uid,
                    PredatorKind = "plant",
                    PredatorId = spec.Id,
                    PredatorName = spec.Name.Split('(')[0].Trim(),
                    PredatorCount = p.Count,
                    PredatorDietShare = 1.0,
                    LivePrey = lp,
                    PreferredPreyCritterId = prefId,
                    RequiredHeadsPerCycle = reqHeads,
                    RequiredKcalPerCycle = lp.ConsumptionUnit == "kcal" ? lp.AmountPerCycle * scale : 0,
                    PrefKcalPerHead = prefKcal
                });
            }

            // Step 3A: Targeted match on non-pre-reserved demands
            var demandsByPreferred = new Dictionary<string, List<PendingPreyDemand>>(StringComparer.Ordinal);
            foreach (var d in demands)
            {
                if (d.IsPreReserved || string.IsNullOrEmpty(d.PreferredPreyCritterId)) continue;
                if (!demandsByPreferred.TryGetValue(d.PreferredPreyCritterId, out var lst))
                {
                    lst = new List<PendingPreyDemand>();
                    demandsByPreferred[d.PreferredPreyCritterId] = lst;
                }
                lst.Add(d);
            }

            foreach (var kv in demandsByPreferred)
            {
                if (!supplyBuckets.TryGetValue(kv.Key, out var bucket) || bucket.RemainingHeads <= 1e-6) continue;
                double totalReq = kv.Value.Sum(d => d.RequiredHeadsPerCycle);
                if (totalReq <= 1e-6) continue;
                double grantRatio = Math.Min(1.0, bucket.RemainingHeads / totalReq);
                foreach (var d in kv.Value)
                {
                    double taken = d.RequiredHeadsPerCycle * grantRatio;
                    d.SuppliedHeadsPerCycle += taken;
                    bucket.RemainingHeads = Math.Max(0, bucket.RemainingHeads - taken);
                    if (taken > 1e-6)
                    {
                        d.DonorSpeciesNames.Add(bucket.CritterName);
                        double shareOfBucket = bucket.TotalHeads > 1e-6 ? taken / bucket.TotalHeads : 0;
                        d.MatchedEggBuffer += bucket.TotalEggBuffer * shareOfBucket;
                        var ov = GetOverkillMetrics(catalog, d.LivePrey, kv.Key);
                        d.WeightedOutMultSum += taken * ov.OutputMultiplier;
                    }
                }
            }

            // Step 3B: Compatible preyGroup fallback for non-pre-reserved demands
            foreach (var d in demands)
            {
                if (d.IsPreReserved) continue;
                double remainingPrefNeed = Math.Max(0, d.RequiredHeadsPerCycle - d.SuppliedHeadsPerCycle);
                if (remainingPrefNeed <= 1e-6 || d.LivePrey.CompatiblePreyIds == null) continue;
                foreach (var compatId in d.LivePrey.CompatiblePreyIds)
                {
                    if (remainingPrefNeed <= 1e-6) break;
                    if (compatId == d.PreferredPreyCritterId) continue;
                    if (!supplyBuckets.TryGetValue(compatId, out var bucket) || bucket.RemainingHeads <= 1e-6) continue;
                    double candKcal = GetCritterEffectivePreyKcal(catalog, d.LivePrey, compatId);
                    double convRatio = d.LivePrey.ConsumptionUnit == "kcal" && d.PrefKcalPerHead > 0
                        ? candKcal / d.PrefKcalPerHead
                        : 1.0;
                    if (convRatio <= 1e-6) continue;
                    double availInPrefEquiv = bucket.RemainingHeads * convRatio;
                    double takePrefEquiv = Math.Min(remainingPrefNeed, availInPrefEquiv);
                    double takeActualHeads = takePrefEquiv / convRatio;
                    bucket.RemainingHeads = Math.Max(0, bucket.RemainingHeads - takeActualHeads);
                    d.SuppliedHeadsPerCycle += takePrefEquiv;
                    remainingPrefNeed = Math.Max(0, remainingPrefNeed - takePrefEquiv);
                    if (takeActualHeads > 1e-6)
                    {
                        d.DonorSpeciesNames.Add(bucket.CritterName);
                        double shareOfBucket = bucket.TotalHeads > 1e-6 ? takeActualHeads / bucket.TotalHeads : 0;
                        d.MatchedEggBuffer += bucket.TotalEggBuffer * shareOfBucket;
                        var ov = GetOverkillMetrics(catalog, d.LivePrey, compatId);
                        d.WeightedOutMultSum += takePrefEquiv * ov.OutputMultiplier;
                    }
                }
            }

            // Step 4: Build LivePredationLoops and apply overkill outputMultiplier to slots
            foreach (var d in demands)
            {
                double deficit = Math.Max(0, d.RequiredHeadsPerCycle - d.SuppliedHeadsPerCycle);
                double ratePerBreeder = BreederRateForPrey(d.PreferredPreyCritterId);
                int extraBreeders = deficit > 1e-4 && ratePerBreeder > 1e-6
                    ? (int)Math.Ceiling(deficit / ratePerBreeder - 1e-6)
                    : 0;
                int totalBreeders = ratePerBreeder > 1e-6
                    ? (int)Math.Ceiling(d.RequiredHeadsPerCycle / ratePerBreeder - 1e-6)
                    : 0;
                string prefName = !string.IsNullOrEmpty(d.PreferredPreyCritterId) && catalog.Critters.TryGetValue(d.PreferredPreyCritterId, out var psp)
                    ? psp.Name.Split('(')[0].Trim()
                    : d.PreferredPreyCritterId;
                var prefOv = GetOverkillMetrics(catalog, d.LivePrey, d.PreferredPreyCritterId);
                double totalForWeight = d.SuppliedHeadsPerCycle + deficit;
                double effectiveOutMult = totalForWeight > 1e-6
                    ? (d.WeightedOutMultSum + deficit * prefOv.OutputMultiplier) / totalForWeight
                    : prefOv.OutputMultiplier;
                if (d.SlotRef != null)
                {
                    d.SlotRef.OutputMultiplier = effectiveOutMult;
                }
                bool isBabyOnly = d.LivePrey.BabyOnlyPreyIds != null &&
                    d.LivePrey.BabyOnlyPreyIds.Contains(d.PreferredPreyCritterId);

                result.LivePredationLoops.Add(new LivePredationLoopRow
                {
                    PredatorUid = d.PredatorUid,
                    PredatorKind = d.PredatorKind,
                    PredatorId = d.PredatorId,
                    PredatorName = d.PredatorName,
                    PredatorCount = d.PredatorCount,
                    PredatorDietShare = d.PredatorDietShare,
                    PreyGroup = d.LivePrey.PreyGroup,
                    ConsumptionUnit = d.LivePrey.ConsumptionUnit,
                    PreferredPreyCritterId = d.PreferredPreyCritterId,
                    PreferredPreyName = prefName,
                    RequiredHeadsPerCycle = d.RequiredHeadsPerCycle,
                    RequiredKcalPerCycle = d.RequiredKcalPerCycle,
                    SuppliedHeadsPerCycle = d.SuppliedHeadsPerCycle,
                    DeficitHeadsPerCycle = deficit,
                    SuggestedExtraBreeders = extraBreeders,
                    TotalRecommendedBreeders = totalBreeders,
                    DonorSpeciesNames = d.DonorSpeciesNames.ToList(),
                    EggBufferCount = d.MatchedEggBuffer,
                    OverkillDeadMeatKgPerKill = prefOv.DeadMeatKgPerKill,
                    EffectiveOutputMultiplier = effectiveOutMult,
                    IsBabyOnlyPreferredPrey = isBabyOnly,
                    Satisfied = deficit <= 1e-4
                });
            }

            // Step 5: Compute per-breeder LivePreySupplyStatus and overflow starvation meat
            foreach (var bucket in supplyBuckets.Values)
            {
                double totalConsumed = Math.Max(0, bucket.TotalHeads - bucket.RemainingHeads);
                double totalOverflow = Math.Max(0, bucket.RemainingHeads);
                foreach (var contrib in bucket.Contributors)
                {
                    double share = bucket.TotalHeads > 1e-6 ? contrib.Heads / bucket.TotalHeads : 0;
                    double consumed = totalConsumed * share;
                    double overflow = totalOverflow * share;
                    double overflowMeatKg = !contrib.IsPlant && overflow > 1e-6 && bucket.MeatKgPerDeath > 0
                        ? overflow * bucket.MeatKgPerDeath
                        : 0;

                    result.PreySupplyStatuses[contrib.Uid] = new LivePreySupplyStatus
                    {
                        Uid = contrib.Uid,
                        CritterId = bucket.CritterId,
                        CritterName = bucket.CritterName,
                        SuppliedHeadsPerCycle = contrib.Heads,
                        ConsumedHeadsPerCycle = consumed,
                        OverflowHeadsPerCycle = overflow,
                        OverflowMeatMaterialId = bucket.MeatMaterialId,
                        OverflowMeatKgPerCycle = overflowMeatKg,
                        EggBufferCount = contrib.EggBuffer
                    };

                    if (overflowMeatKg > 1e-6)
                    {
                        result.OverflowMeatFlows.Add(new OverflowMeatFlow
                        {
                            CritterUid = contrib.Uid,
                            CritterId = bucket.CritterId,
                            CritterName = bucket.CritterName,
                            MaterialId = bucket.MeatMaterialId,
                            AmountPerCycle = overflowMeatKg,
                            OverflowHeads = overflow
                        });
                    }
                }
            }

            return result;
        }
    }
}
