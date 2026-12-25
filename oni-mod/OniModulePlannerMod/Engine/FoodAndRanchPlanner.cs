using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Models;
using OniModulePlannerMod.Services;

namespace OniModulePlannerMod.Engine
{
    public class FoodIngredientRequirement
    {
        public FoodRecipeIngredient Ingredient { get; set; }
        public double RequiredPerCycle { get; set; }
        public double AvailablePerCycle { get; set; }
        public double DeficitPerCycle { get; set; }
        public double CoverageRatio { get; set; }
        public string SuggestedPlantId { get; set; }
        public string SuggestedPlantName { get; set; }
        public int? SuggestedPlantDomesticCount { get; set; }
        public int? SuggestedPlantWildCount { get; set; }
        public string SuggestedCritterId { get; set; }
        public string SuggestedCritterName { get; set; }
    }

    public class FoodProcessingChainResult
    {
        public FoodRecipe Recipe { get; set; }
        public double PrimaryAvailable { get; set; }
        public double PotentialPortionsPerCycle { get; set; }
        public double PotentialKcalPerCycle { get; set; }
        public double PotentialDupesFed { get; set; }
        public List<FoodIngredientRequirement> OtherRequirements { get; set; } = new List<FoodIngredientRequirement>();
        public double ConstrainedPortionsPerCycle { get; set; }
        public double ConstrainedKcalPerCycle { get; set; }
        public double ConstrainedDupesFed { get; set; }
        public string LimitingMaterialId { get; set; }
        public bool AllSupplied { get; set; }
    }

    public class ReversePlanCritterNeed
    {
        public string CritterId { get; set; }
        public string CritterName { get; set; }
        public string DietId { get; set; }
        public int Count { get; set; }
        public int StablesCount96Tile { get; set; }
        public int MaxPerStable { get; set; }
        public double TilesPerCritter { get; set; }
        public double TotalTilesNeeded { get; set; }
        public string EggMode { get; set; }
        public string MaterialId { get; set; }
        public double RequiredPerCycle { get; set; }
        public string Source { get; set; } // primary | secondary
    }

    public class ReversePlanPlantNeed
    {
        public string PlantId { get; set; }
        public string PlantName { get; set; }
        public string MaterialId { get; set; }
        public double RequiredPerCycle { get; set; }
        public string UnitLabel { get; set; }
        public int DomesticCount { get; set; }
        public int WildCount { get; set; }
        public bool IsWildOnly { get; set; }
        public string Source { get; set; } // primary | secondary
    }

    public class ReverseRanchPlan
    {
        public string RecipeId { get; set; }
        public string RecipeName { get; set; }
        public string CookedIn { get; set; }
        public int TargetDupes { get; set; }
        public double TotalKcalPerCycle { get; set; }
        public double RawMeatKgPerCycle { get; set; }
        public string PrimaryMaterialId { get; set; }
        public string PrimaryUnitLabel { get; set; }
        public bool IsPlantPrimary { get; set; }
        public string EggMode { get; set; }
        public double PortionsPerCycle { get; set; }
        public string CritterId { get; set; }
        public string CritterName { get; set; }
        public string DietId { get; set; }
        public int CritterCount { get; set; }
        public double TilesPerCritter { get; set; }
        public double TotalTilesNeeded { get; set; }
        public int StablesCount96Tile { get; set; }
        public int MaxPerStable { get; set; }
        public double? EggIntervalCycles { get; set; }
        public double TotalEggsPerCycle { get; set; }
        public string DietLabel { get; set; }
        public string FeedSummary { get; set; }
        public int? LivePlantDomestic { get; set; }
        public int? LivePlantWild { get; set; }
        public string LivePlantName { get; set; }
        public List<ReversePlanCritterNeed> RequiredCritters { get; set; } = new List<ReversePlanCritterNeed>();
        public List<ReversePlanPlantNeed> RequiredPlants { get; set; } = new List<ReversePlanPlantNeed>();
        public List<(FoodRecipeIngredient Ingredient, double RequiredPerCycle)> OtherRecipeIngredients { get; set; } = new List<(FoodRecipeIngredient, double)>();
        public List<ResourceFlow> Byproducts { get; set; } = new List<ResourceFlow>();
        public string Note { get; set; }
    }

    public class CritterStartupStage
    {
        public string Label { get; set; }
        public double StartCycle { get; set; }
        public double EndCycle { get; set; }
        public string Note { get; set; }
    }

    public class CritterStartupSimulationResult
    {
        public bool CanSimulate { get; set; }
        public string ReasonIfBlocked { get; set; }
        public int TargetCount { get; set; }
        public double EffectiveIncubationCycles { get; set; }
        public double BabyCycles { get; set; }
        public double AdultLifespanCycles { get; set; }
        public double DisposalLagCycles { get; set; }
        public double? FirstAdultCycle { get; set; }
        public double? FirstOffspringEggCycle { get; set; }
        public double? TargetAdultsReachedCycle { get; set; }
        public double? FirstExcessOutputCycle { get; set; }
        public double? SteadyStateCycle { get; set; }
        public int OldAgeDeathsDuringRamp { get; set; }
        public double StarvingBufferCritters { get; set; }
        public double BinBufferEggs { get; set; }
        public bool BlockedBySeaquineFullMilk { get; set; }
        public List<CritterStartupStage> Stages { get; set; } = new List<CritterStartupStage>();
    }

    public class MixQuickPreset
    {
        public string Id { get; set; }
        public string Label { get; set; }
        public string[] DlcRequired { get; set; }
        public List<RanchEntry> Ranches { get; set; } = new List<RanchEntry>();
        public List<PlantEntry> Plants { get; set; } = new List<PlantEntry>();
    }

    public static class FoodAndRanchPlanner
    {
        public const double StorageBinInactivateCycles = 10.0;

        public static List<MixQuickPreset> GetMixQuickPresets(IEnumerable<string> enabledDlcs)
        {
            var dlcSet = new HashSet<string>(enabledDlcs ?? new[] { "base" });
            dlcSet.Add("base");

            var all = new List<MixQuickPreset>
            {
                new MixQuickPreset
                {
                    Id = "mix_seaquine_clampum",
                    Label = "海马 ×2 + 巨钳蚌 ×1 (珍珠 1:2 闭环)",
                    DlcRequired = new[] { "base", "aquatic" },
                    Ranches = new List<RanchEntry>
                    {
                        new RanchEntry { CritterId = "seaquine", DietId = "pearl_seaquine", Count = 2, TameHappy = true, AquaticGroomed = true, PlantMode = "domestic", SeaquineMilkMode = "sustain_milk" }
                    },
                    Plants = new List<PlantEntry>
                    {
                        new PlantEntry { PlantId = "plant_clampum", Count = 1, Wild = false }
                    }
                },
                new MixQuickPreset
                {
                    Id = "mix_beakon_starnacle_coral",
                    Label = "灯喙鱼 ×2 + 藤壶星 ×1 + 烟囱珊瑚 ×2 (1:2:2 珊瑚礁制氧)",
                    DlcRequired = new[] { "base", "aquatic" },
                    Ranches = new List<RanchEntry>
                    {
                        new RanchEntry { CritterId = "beakon", DietId = "phosphorite_beakon", Count = 2, TameHappy = true, AquaticGroomed = true, PlantMode = "domestic" }
                    },
                    Plants = new List<PlantEntry>
                    {
                        new PlantEntry { PlantId = "plant_starnacle", Count = 1, Wild = false },
                        new PlantEntry { PlantId = "plant_flue_coral", Count = 2, Wild = false }
                    }
                },
                new MixQuickPreset
                {
                    Id = "mix_orehull_kelp",
                    Label = "矿甲龟 ×4 + 塔藻 ×4 (海苔产铁矿 + 污染泥)",
                    DlcRequired = new[] { "base", "aquatic" },
                    Ranches = new List<RanchEntry>
                    {
                        new RanchEntry { CritterId = "orehull", DietId = "nori_orehull", Count = 4, TameHappy = true, AquaticGroomed = true, PlantMode = "domestic" }
                    },
                    Plants = new List<PlantEntry>
                    {
                        new PlantEntry { PlantId = "plant_aquatic_kelp", Count = 4, Wild = false }
                    }
                },
                new MixQuickPreset
                {
                    Id = "mix_glosquid_tublia",
                    Label = "彩斑鱿 ×2 + 管虫 ×4 (2株养1只 · 深渊晶石)",
                    DlcRequired = new[] { "base", "aquatic" },
                    Ranches = new List<RanchEntry>
                    {
                        new RanchEntry { CritterId = "glo_squid", DietId = "tublia_glo_squid", Count = 2, TameHappy = true, AquaticGroomed = true, PlantMode = "domestic" }
                    },
                    Plants = new List<PlantEntry>
                    {
                        new PlantEntry { PlantId = "plant_tublia", Count = 4, Wild = false }
                    }
                },
                new MixQuickPreset
                {
                    Id = "mix_seal_bonbon",
                    Label = "栓角海豹 ×2 + 糖心树 ×1 (花蜜 1:2 闭环)",
                    DlcRequired = new[] { "base", "frosty" },
                    Ranches = new List<RanchEntry>
                    {
                        new RanchEntry { CritterId = "spigot_seal", DietId = "nectar_seal", Count = 2, TameHappy = true, AquaticGroomed = false, PlantMode = "domestic" }
                    },
                    Plants = new List<PlantEntry>
                    {
                        new PlantEntry { PlantId = "plant_bonbon_tree", Count = 1, Wild = false }
                    }
                },
                new MixQuickPreset
                {
                    Id = "mix_rhex_dartle_dew",
                    Label = "霸王鹦 ×4 + 逸蜥 ×15 + 露珠藤 ×30 (活体捕食浓盐冰闭环)",
                    DlcRequired = new[] { "base", "prehistoric" },
                    Ranches = new List<RanchEntry>
                    {
                        new RanchEntry { CritterId = "rhex", DietId = "live_dartle_rhex", Count = 4, TameHappy = true, AquaticGroomed = false, PlantMode = "domestic", EggMode = "hatch_drown", PreferredPreyCritterId = "dartle" },
                        new RanchEntry { CritterId = "dartle", DietId = "dew_drip_dartle", Count = 15, TameHappy = true, AquaticGroomed = false, PlantMode = "domestic", EggMode = "hatch_live_prey" }
                    },
                    Plants = new List<PlantEntry>
                    {
                        new PlantEntry { PlantId = "plant_dewdripper", Count = 30, Wild = false }
                    }
                },
                new MixQuickPreset
                {
                    Id = "mix_jawbo_pacu",
                    Label = "颚鱼 ×2 + 帕库鱼 ×5 (活体捕食铁锈闭环)",
                    DlcRequired = new[] { "base", "prehistoric" },
                    Ranches = new List<RanchEntry>
                    {
                        new RanchEntry { CritterId = "jawbo", DietId = "live_pacu_jawbo", Count = 2, TameHappy = true, AquaticGroomed = true, PlantMode = "domestic", EggMode = "hatch_starve", PreferredPreyCritterId = "pacu" },
                        new RanchEntry { CritterId = "pacu", DietId = "algae_pacu", Count = 5, TameHappy = true, AquaticGroomed = true, PlantMode = "domestic", EggMode = "hatch_live_prey" }
                    },
                    Plants = new List<PlantEntry>()
                }
            };

            return all.Where(p => p.DlcRequired.All(d => dlcSet.Contains(d))).ToList();
        }

        public static string SelectDefaultFoodRecipeId(
            CatalogRepository catalog,
            Dictionary<string, double> availableMaterials,
            IEnumerable<string> enabledDlcs)
        {
            var recipes = catalog.GetActiveFoodRecipes(enabledDlcs);
            if (recipes.Count == 0) return null;

            double GetAmt(string id) => availableMaterials != null && availableMaterials.TryGetValue(id, out var v) ? v : 0;
            string FindIf(string id) => recipes.Any(r => r.Id == id) ? id : null;

            // 1. Prefer recipes whose primary + non-fuel secondary ingredients are all available
            var fullMatch = recipes
                .Where(r => GetAmt(r.PrimaryMaterialId) > 0.0001 &&
                            (r.OtherIngredients ?? new List<FoodRecipeIngredient>())
                                .Where(i => i.Role != "fuel")
                                .All(i => GetAmt(i.MaterialId) > 0.0001) &&
                            (r.OtherIngredients ?? new List<FoodRecipeIngredient>()).Any(i => i.Role != "fuel"))
                .OrderByDescending(r => r.Quality)
                .ThenByDescending(r => r.KcalPerUnit)
                .FirstOrDefault();
            if (fullMatch != null) return fullMatch.Id;

            double meat = GetAmt("meat");
            double rawEgg = GetAmt("raw_egg") + GetAmt("omelette");
            double fillet = GetAmt("pacu_fillet");
            double tough = GetAmt("tough_meat");

            if (rawEgg > 0.001 && rawEgg >= meat && rawEgg >= fillet && rawEgg >= tough)
                return FindIf("mushroom_quiche") ?? FindIf("omelette") ?? recipes[0].Id;
            if (tough > 0.001 && tough >= meat && tough >= fillet)
                return FindIf("smoked_dino_meat") ?? recipes[0].Id;
            if (fillet > 0.001 && fillet > meat)
                return FindIf("aquatic_sushi_roll") ?? FindIf("cooked_fish") ?? recipes[0].Id;
            if (meat > 0.001 && fillet > 0.001)
                return FindIf("surf_and_turf") ?? FindIf("barbeque") ?? recipes[0].Id;
            if (meat > 0.001)
                return FindIf("barbeque") ?? recipes[0].Id;

            // 2. Plant-primary recipes (Berry Sludge, Pepper Bread, Mushroom Wrap, etc.)
            if (GetAmt("bristle_berry") > 0.001)
                return FindIf("berry_sludge") ?? FindIf("gristle_berry") ?? recipes[0].Id;
            if (GetAmt("sleet_wheat_grain") > 0.001)
                return FindIf("pepper_bread") ?? FindIf("berry_sludge") ?? FindIf("frost_bun") ?? recipes[0].Id;
            if (GetAmt("mushroom") > 0.001)
                return FindIf("mushroom_wrap") ?? FindIf("fried_mushroom") ?? recipes[0].Id;
            if (GetAmt("nosh_bean") > 0.001)
                return FindIf("curried_beans") ?? FindIf("tofu") ?? recipes[0].Id;

            var anyMatch = recipes
                .Where(r => GetAmt(r.PrimaryMaterialId) > 0.0001)
                .OrderByDescending(r => r.KcalPerUnit)
                .FirstOrDefault();
            if (anyMatch != null) return anyMatch.Id;

            return FindIf("berry_sludge") ?? FindIf("barbeque") ?? recipes[0].Id;
        }

        public static FoodProcessingChainResult ComputeFoodProcessingChain(
            CatalogRepository catalog,
            FoodRecipe recipe,
            Dictionary<string, double> availableMaterials)
        {
            if (recipe == null) return null;
            double GetAvail(string id) => availableMaterials != null && !string.IsNullOrEmpty(id) && availableMaterials.TryGetValue(id, out var v) ? Math.Max(0, v) : 0;

            double primaryAvailable = GetAvail(recipe.PrimaryMaterialId);
            double potentialPortions = recipe.PrimaryAmountPerUnit > 0 ? primaryAvailable / recipe.PrimaryAmountPerUnit : 0;
            double potentialKcal = potentialPortions * recipe.KcalPerUnit;
            double potentialDupes = potentialKcal / 1000.0;

            double constrainedPortions = potentialPortions;
            string limitingMatId = null;
            var otherReqs = new List<FoodIngredientRequirement>();

            foreach (var ing in recipe.OtherIngredients ?? new List<FoodRecipeIngredient>())
            {
                double reqPerCycle = potentialPortions * ing.AmountPerUnit;
                double availPerCycle = GetAvail(ing.MaterialId);
                double deficit = Math.Max(0, reqPerCycle - availPerCycle);
                double coverage = reqPerCycle > 0.0001 ? Math.Min(1.0, availPerCycle / reqPerCycle) : 1.0;

                if (ing.AmountPerUnit > 0)
                {
                    double capPortions = availPerCycle / ing.AmountPerUnit;
                    if (capPortions < constrainedPortions - 0.0001)
                    {
                        constrainedPortions = capPortions;
                        limitingMatId = ing.MaterialId;
                    }
                }

                string suggestedPlantName = null;
                int? domCount = null;
                int? wildCount = null;
                if (!string.IsNullOrEmpty(ing.SuggestedPlantId) && catalog.Plants.TryGetValue(ing.SuggestedPlantId, out var pSpec))
                {
                    suggestedPlantName = pSpec.Name;
                    var outFlow = pSpec.Outputs?.FirstOrDefault(o => o.MaterialId == ing.MaterialId);
                    if (outFlow != null && outFlow.AmountPerCycle > 0 && deficit > 0.0001)
                    {
                        domCount = (int)Math.Ceiling(deficit / outFlow.AmountPerCycle);
                        wildCount = (int)Math.Ceiling(deficit / (outFlow.AmountPerCycle * 0.25));
                    }
                }

                string suggestedCritterName = null;
                if (!string.IsNullOrEmpty(ing.SuggestedCritterId) && catalog.Critters.TryGetValue(ing.SuggestedCritterId, out var cSpec))
                {
                    suggestedCritterName = cSpec.Name;
                }

                otherReqs.Add(new FoodIngredientRequirement
                {
                    Ingredient = ing,
                    RequiredPerCycle = reqPerCycle,
                    AvailablePerCycle = availPerCycle,
                    DeficitPerCycle = deficit,
                    CoverageRatio = coverage,
                    SuggestedPlantId = ing.SuggestedPlantId,
                    SuggestedPlantName = suggestedPlantName,
                    SuggestedPlantDomesticCount = domCount,
                    SuggestedPlantWildCount = wildCount,
                    SuggestedCritterId = ing.SuggestedCritterId,
                    SuggestedCritterName = suggestedCritterName
                });
            }

            double constrainedKcal = constrainedPortions * recipe.KcalPerUnit;
            return new FoodProcessingChainResult
            {
                Recipe = recipe,
                PrimaryAvailable = primaryAvailable,
                PotentialPortionsPerCycle = potentialPortions,
                PotentialKcalPerCycle = potentialKcal,
                PotentialDupesFed = potentialDupes,
                OtherRequirements = otherReqs,
                ConstrainedPortionsPerCycle = constrainedPortions,
                ConstrainedKcalPerCycle = constrainedKcal,
                ConstrainedDupesFed = constrainedKcal / 1000.0,
                LimitingMaterialId = limitingMatId,
                AllSupplied = otherReqs.All(r => r.DeficitPerCycle <= 0.0001)
            };
        }

        public static ReverseRanchPlan ComputeReverseRanchPlan(
            CatalogRepository catalog,
            int targetDupes,
            string recipeId,
            bool aquaticGroomed)
        {
            if (string.IsNullOrEmpty(recipeId) || !catalog.FoodRecipeMap.TryGetValue(recipeId, out var recipe))
                return null;

            int safeDupes = Math.Max(1, targetDupes);
            double totalKcal = safeDupes * 1000.0;
            double portions = totalKcal / Math.Max(1, recipe.KcalPerUnit);
            double rawPrimaryAmt = portions * recipe.PrimaryAmountPerUnit;
            string primaryUnit = string.IsNullOrEmpty(recipe.PrimaryUnitLabel) ? "kg" : recipe.PrimaryUnitLabel;

            var requiredCritters = new List<ReversePlanCritterNeed>();
            var requiredPlants = new List<ReversePlanPlantNeed>();
            var byproducts = new List<ResourceFlow>();

            void AddPlantNeed(string plantId, string matId, double reqPerCycle, string unitLbl, string source)
            {
                if (string.IsNullOrEmpty(plantId) || !catalog.Plants.TryGetValue(plantId, out var pSpec)) return;
                var outFlow = pSpec.Outputs?.FirstOrDefault(o => o.MaterialId == matId);
                double rate = outFlow != null ? outFlow.AmountPerCycle : 0;
                int domCount = rate > 0 ? Math.Max(1, (int)Math.Ceiling(reqPerCycle / rate)) : 1;
                int wildCount = rate > 0 ? Math.Max(1, (int)Math.Ceiling(reqPerCycle / (rate * 0.25))) : domCount * 4;
                var existing = requiredPlants.FirstOrDefault(p => p.PlantId == plantId && p.MaterialId == matId);
                if (existing != null)
                {
                    existing.RequiredPerCycle += reqPerCycle;
                    existing.DomesticCount += domCount;
                    existing.WildCount += wildCount;
                }
                else
                {
                    requiredPlants.Add(new ReversePlanPlantNeed
                    {
                        PlantId = plantId,
                        PlantName = pSpec.Name.Split('(')[0].Trim(),
                        MaterialId = matId,
                        RequiredPerCycle = reqPerCycle,
                        UnitLabel = string.IsNullOrEmpty(unitLbl) ? "份" : unitLbl,
                        DomesticCount = domCount,
                        WildCount = wildCount,
                        IsWildOnly = pSpec.WildOnly,
                        Source = source
                    });
                }
            }

            (CritterSpec Critter, CritterDietOption Diet, int Count, WorkbenchAnalysis GroupAnalysis, double MetMult, string EggMode)? AddCritterNeed(
                string critterId, string matId, double reqPerCycle, string source)
            {
                if (string.IsNullOrEmpty(critterId) || !catalog.Critters.TryGetValue(critterId, out var critter)) return null;
                var diet = critter.Diets?.FirstOrDefault();
                if (diet == null) return null;

                bool isEgg = matId == "raw_egg";
                string eggMode = isEgg ? "bin_heat_omelette" : "hatch_drown";

                var oneMod = new UserCustomModule
                {
                    Critters = new List<ModuleCritterItem>
                    {
                        new ModuleCritterItem
                        {
                            Uid = "rev-1",
                            CritterId = critter.Id,
                            DietId = diet.Id,
                            Count = 1,
                            TameHappy = true,
                            AquaticGroomed = aquaticGroomed,
                            EggMode = eggMode,
                            IncubationBoost = "natural",
                            SeaquineMilkMode = "none"
                        }
                    }
                };
                var oneAnalysis = WorkbenchCalculator.Analyze(catalog, oneMod, new[] { "base", critter.Dlc });
                double metMult = critter.IsAquatic ? (aquaticGroomed ? 1.0 : 0.2) : 1.0;

                double perOneRate;
                if (isEgg)
                    perOneRate = oneAnalysis.CritterSummary.RawEggKgPerCycle;
                else if (matId == "pacu_fillet" && critter.MeatType == "pacu_fillet")
                    perOneRate = oneAnalysis.CritterSummary.PacuFilletKgPerCycle;
                else if (matId == "shellfish_meat" && critter.MeatType == "shellfish_meat")
                    perOneRate = oneAnalysis.AllRows.FirstOrDefault(r => r.MaterialId == "shellfish_meat")?.Produced ?? 0;
                else if (matId == "prehistoric_pacu_fillet" && critter.MeatType == "prehistoric_pacu_fillet")
                    perOneRate = oneAnalysis.AllRows.FirstOrDefault(r => r.MaterialId == "prehistoric_pacu_fillet")?.Produced ?? 0;
                else if (matId == "tough_meat" && critter.MeatType == "tough_meat")
                    perOneRate = oneAnalysis.CritterSummary.ToughMeatKgPerCycle;
                else if (matId == "squid_meat" && critter.MeatType == "squid_meat")
                    perOneRate = oneAnalysis.CritterSummary.SquidMeatKgPerCycle;
                else if (matId == "meat" && (string.IsNullOrEmpty(critter.MeatType) || critter.MeatType == "meat"))
                    perOneRate = oneAnalysis.CritterSummary.MeatKgPerCycle;
                else
                {
                    double dietOut = diet.Outputs?.Where(o => o.MaterialId == matId).Sum(o => o.AmountPerCycle) ?? 0;
                    double shearOut = critter.ShearingOutputs?.Where(s => s.MaterialId == matId).Sum(s => s.AmountPerCycle) ?? 0;
                    perOneRate = (dietOut + shearOut) * metMult;
                }

                double safePerOne = Math.Max(0.05, perOneRate);
                int count = Math.Max(1, (int)Math.Ceiling(reqPerCycle / safePerOne));
                oneMod.Critters[0].Count = count;
                var groupAnalysis = WorkbenchCalculator.Analyze(catalog, oneMod, new[] { "base", critter.Dlc });

                int maxPerStable = critter.TilesPerCritter > 0 ? Math.Max(1, (int)Math.Floor(96.0 / critter.TilesPerCritter)) : 99;
                int stablesCount = critter.TilesPerCritter > 0 ? (int)Math.Ceiling(count / (double)maxPerStable) : 0;

                var existing = requiredCritters.FirstOrDefault(c => c.CritterId == critter.Id && c.DietId == diet.Id);
                if (existing != null)
                {
                    existing.Count += count;
                    existing.RequiredPerCycle += reqPerCycle;
                    existing.TotalTilesNeeded = existing.Count * existing.TilesPerCritter;
                    existing.StablesCount96Tile = existing.MaxPerStable > 0 ? (int)Math.Ceiling(existing.Count / (double)existing.MaxPerStable) : 0;
                }
                else
                {
                    requiredCritters.Add(new ReversePlanCritterNeed
                    {
                        CritterId = critter.Id,
                        CritterName = critter.Name,
                        DietId = diet.Id,
                        Count = count,
                        StablesCount96Tile = stablesCount,
                        MaxPerStable = maxPerStable,
                        TilesPerCritter = critter.TilesPerCritter,
                        TotalTilesNeeded = count * critter.TilesPerCritter,
                        EggMode = eggMode,
                        MaterialId = matId,
                        RequiredPerCycle = reqPerCycle,
                        Source = source
                    });
                }

                if (diet.Outputs != null)
                {
                    foreach (var o in diet.Outputs)
                        if (o.MaterialId != matId)
                            byproducts.Add(new ResourceFlow { MaterialId = o.MaterialId, AmountPerCycle = o.AmountPerCycle * count * metMult });
                }
                if (groupAnalysis.CritterSummary.EggShellKgPerCycle > 0)
                    byproducts.Add(new ResourceFlow { MaterialId = "egg_shell", AmountPerCycle = groupAnalysis.CritterSummary.EggShellKgPerCycle });
                if (critter.ShearingOutputs != null)
                {
                    foreach (var s in critter.ShearingOutputs)
                        if (s.MaterialId != matId)
                            byproducts.Add(new ResourceFlow { MaterialId = s.MaterialId, AmountPerCycle = s.AmountPerCycle * count * metMult });
                }

                return (critter, diet, count, groupAnalysis, metMult, eggMode);
            }

            (CritterSpec Critter, CritterDietOption Diet, int Count, WorkbenchAnalysis GroupAnalysis, double MetMult, string EggMode)? primaryCritterRes = null;
            bool isPlantPrimary = false;

            if (!string.IsNullOrEmpty(recipe.RecommendedCritterId) && catalog.Critters.ContainsKey(recipe.RecommendedCritterId))
            {
                primaryCritterRes = AddCritterNeed(recipe.RecommendedCritterId, recipe.PrimaryMaterialId, rawPrimaryAmt, "primary");
            }
            else if (!string.IsNullOrEmpty(recipe.RecommendedPlantId) && catalog.Plants.ContainsKey(recipe.RecommendedPlantId))
            {
                isPlantPrimary = true;
                AddPlantNeed(recipe.RecommendedPlantId, recipe.PrimaryMaterialId, rawPrimaryAmt, primaryUnit, "primary");
            }
            else if (string.IsNullOrEmpty(recipe.BuildingId))
            {
                return null;
            }

            var otherIngs = new List<(FoodRecipeIngredient Ingredient, double RequiredPerCycle)>();
            foreach (var ing in recipe.OtherIngredients ?? new List<FoodRecipeIngredient>())
            {
                double req = portions * ing.AmountPerUnit;
                otherIngs.Add((ing, req));
                if (!string.IsNullOrEmpty(ing.SuggestedPlantId))
                    AddPlantNeed(ing.SuggestedPlantId, ing.MaterialId, req, ing.UnitLabel, "secondary");
                else if (!string.IsNullOrEmpty(ing.SuggestedCritterId))
                    AddCritterNeed(ing.SuggestedCritterId, ing.MaterialId, req, "secondary");
            }

            var mergedByproducts = byproducts
                .GroupBy(b => b.MaterialId)
                .Select(g => new ResourceFlow { MaterialId = g.Key, AmountPerCycle = g.Sum(x => x.AmountPerCycle) })
                .ToList();

            if (primaryCritterRes.HasValue)
            {
                var p = primaryCritterRes.Value;
                int maxPerStable = p.Critter.TilesPerCritter > 0 ? Math.Max(1, (int)Math.Floor(96.0 / p.Critter.TilesPerCritter)) : 99;
                int stablesCount = p.Critter.TilesPerCritter > 0 ? (int)Math.Ceiling(p.Count / (double)maxPerStable) : 0;
                string feedSummary = p.Diet.Label;
                if (p.Diet.Input != null)
                {
                    double totalFeed = p.Diet.Input.AmountPerCycle * p.Count * p.MetMult;
                    feedSummary = $"{catalog.GetMaterialName(p.Diet.Input.MaterialId)} {totalFeed:0.#} kg/周期";
                }
                double eggsPerCritter = p.Count > 0 ? p.GroupAnalysis.CritterSummary.TotalEggsPerCycle / p.Count : 0;

                return new ReverseRanchPlan
                {
                    RecipeId = recipe.Id,
                    RecipeName = recipe.Name,
                    CookedIn = recipe.CookedIn,
                    TargetDupes = safeDupes,
                    TotalKcalPerCycle = totalKcal,
                    RawMeatKgPerCycle = rawPrimaryAmt,
                    PrimaryMaterialId = recipe.PrimaryMaterialId,
                    PrimaryUnitLabel = primaryUnit,
                    IsPlantPrimary = false,
                    EggMode = p.EggMode,
                    PortionsPerCycle = portions,
                    CritterId = p.Critter.Id,
                    CritterName = p.Critter.Name,
                    DietId = p.Diet.Id,
                    CritterCount = p.Count,
                    TilesPerCritter = p.Critter.TilesPerCritter,
                    TotalTilesNeeded = p.Count * p.Critter.TilesPerCritter,
                    StablesCount96Tile = stablesCount,
                    MaxPerStable = maxPerStable,
                    EggIntervalCycles = eggsPerCritter > 0.0001 ? 1.0 / eggsPerCritter : (double?)null,
                    TotalEggsPerCycle = p.GroupAnalysis.CritterSummary.TotalEggsPerCycle,
                    DietLabel = p.Diet.Label,
                    FeedSummary = feedSummary,
                    LivePlantDomestic = p.Diet.LivePlant != null ? (int)Math.Ceiling(p.Diet.LivePlant.DomesticPerCritter * p.Count * p.MetMult) : (int?)null,
                    LivePlantWild = p.Diet.LivePlant != null ? (int)Math.Ceiling(p.Diet.LivePlant.WildPerCritter * p.Count * p.MetMult) : (int?)null,
                    LivePlantName = p.Diet.LivePlant?.PlantName,
                    RequiredCritters = requiredCritters,
                    RequiredPlants = requiredPlants,
                    OtherRecipeIngredients = otherIngs,
                    Byproducts = mergedByproducts,
                    Note = !string.IsNullOrEmpty(recipe.PlantSupplementNote) ? recipe.PlantSupplementNote : p.Critter.U60Note
                };
            }

            var mainPlant = requiredPlants.FirstOrDefault();
            catalog.Plants.TryGetValue(recipe.RecommendedPlantId ?? "", out var mainPlantSpec);
            string plantFert = mainPlantSpec?.Inputs != null && mainPlantSpec.Inputs.Count > 0
                ? string.Join(" · ", mainPlantSpec.Inputs.Select(i => $"{catalog.GetMaterialName(i.MaterialId)} {i.AmountPerCycle * (mainPlant?.DomesticCount ?? 1):0.#} kg/周期"))
                : "零施肥 / 野生即可";

            return new ReverseRanchPlan
            {
                RecipeId = recipe.Id,
                RecipeName = recipe.Name,
                CookedIn = recipe.CookedIn,
                TargetDupes = safeDupes,
                TotalKcalPerCycle = totalKcal,
                RawMeatKgPerCycle = rawPrimaryAmt,
                PrimaryMaterialId = recipe.PrimaryMaterialId,
                PrimaryUnitLabel = primaryUnit,
                IsPlantPrimary = isPlantPrimary,
                EggMode = "hatch_drown",
                PortionsPerCycle = portions,
                CritterId = null,
                CritterName = mainPlant?.PlantName ?? recipe.CookedIn ?? "",
                DietId = null,
                CritterCount = mainPlant?.DomesticCount ?? 0,
                DietLabel = isPlantPrimary ? "农作物种植" : "建筑加工 / 矿物原料",
                FeedSummary = isPlantPrimary
                    ? plantFert
                    : $"{catalog.GetMaterialName(recipe.PrimaryMaterialId)} {rawPrimaryAmt:0.#} {primaryUnit}/周期",
                RequiredCritters = requiredCritters,
                RequiredPlants = requiredPlants,
                OtherRecipeIngredients = otherIngs,
                Byproducts = mergedByproducts,
                Note = !string.IsNullOrEmpty(recipe.PlantSupplementNote) ? recipe.PlantSupplementNote : mainPlantSpec?.Note
            };
        }

        public static double GetIncubationMultiplier(string boost)
        {
            if (boost == "incubator_lullaby") return 5.0;
            if (boost == "cuddle_pip") return 2.0;
            return 1.0;
        }

        public static CritterStartupSimulationResult SimulateCritterStartupToSteadyState(
            CatalogRepository catalog,
            CritterSpec critter,
            double targetCount,
            bool tameHappy,
            bool aquaticGroomed,
            string rawEggMode,
            string incubationBoost = "natural",
            string seaquineMilkMode = "sustain_milk",
            double happinessBonus = 0)
        {
            var lifecycle = WorkbenchCalculator.GetCritterLifecycle(catalog, critter.Id);
            int safeTarget = Math.Max(1, (int)Math.Ceiling(targetCount));
            bool canLayEggs = critter.EggsPerCycleHappy > 0;
            double mult = GetIncubationMultiplier(incubationBoost);
            double effIncub = lifecycle.IncubationCycles > 0 ? lifecycle.IncubationCycles / mult : 0;
            double adultLifespan = Math.Max(1, lifecycle.LifespanCycles - lifecycle.BabyCycles);

            string resolvedEggMode;
            if (!canLayEggs) resolvedEggMode = lifecycle.CanDrown ? "hatch_drown" : "hatch_starve";
            else if (rawEggMode == "bin_heat_omelette") resolvedEggMode = "bin_heat_omelette";
            else if (rawEggMode == "crack_grill_omelette" || rawEggMode == "crack_egg") resolvedEggMode = "crack_grill_omelette";
            else if (rawEggMode == "hatch_starve") resolvedEggMode = "hatch_starve";
            else if (rawEggMode == "hatch_drown") resolvedEggMode = lifecycle.CanDrown ? "hatch_drown" : "hatch_starve";
            else resolvedEggMode = lifecycle.CanDrown ? "hatch_drown" : "hatch_starve";

            if (!canLayEggs || lifecycle.IncubationCycles <= 0)
            {
                return new CritterStartupSimulationResult
                {
                    CanSimulate = false,
                    ReasonIfBlocked = "该物种不通过产蛋扩繁（如海牛需空投 / 辐射蜂由蜂巢产出 / 拟蛾由花蕾孵化）",
                    TargetCount = safeTarget,
                    EffectiveIncubationCycles = 0,
                    BabyCycles = lifecycle.BabyCycles,
                    AdultLifespanCycles = adultLifespan
                };
            }

            // Compute adult base laying rate
            double effBonus = tameHappy && (!critter.IsAquatic || aquaticGroomed) ? Math.Max(0, Math.Min(WorkbenchCalculator.GetMaxHappinessBonus(critter.Id), happinessBonus)) : 0;
            double totalHappy = 4 + effBonus;
            double scaledHappy;
            if (effBonus == 0) scaledHappy = critter.EggsPerCycleHappy;
            else if (critter.EggsPerCycleWild > 0 && Math.Abs(critter.EggsPerCycleHappy / critter.EggsPerCycleWild - 10) < 0.05)
                scaledHappy = critter.EggsPerCycleWild * (1 + 2.25 * totalHappy);
            else
                scaledHappy = critter.EggsPerCycleHappy * ((1 + 2.25 * totalHappy) / 10.0);

            double eggsBase = critter.IsAquatic
                ? (tameHappy && aquaticGroomed ? scaledHappy : critter.EggsPerCycleWild)
                : (tameHappy ? scaledHappy : critter.EggsPerCycleWild);

            double disposalLag = resolvedEggMode == "hatch_drown" || resolvedEggMode == "hatch_live_prey"
                ? lifecycle.IncubationCycles
                : resolvedEggMode == "hatch_starve"
                    ? lifecycle.IncubationCycles + lifecycle.StarveCycles
                    : resolvedEggMode == "bin_heat_omelette"
                        ? StorageBinInactivateCycles
                        : 0.0;

            bool isSeaquine = critter.Id == "seaquine";
            string milkMode = string.IsNullOrEmpty(seaquineMilkMode) ? "sustain_milk" : seaquineMilkMode;
            double repRate = lifecycle.LifespanCycles > 0 ? safeTarget / lifecycle.LifespanCycles : 0;
            double excessRate = isSeaquine && milkMode != "none"
                ? 0
                : Math.Max(0, safeTarget * eggsBase - repRate);
            double starvingBuffer = resolvedEggMode == "hatch_starve" ? excessRate * lifecycle.StarveCycles : 0;
            double binBuffer = resolvedEggMode == "bin_heat_omelette" ? excessRate * StorageBinInactivateCycles : 0;

            if (isSeaquine && milkMode == "full_milk")
            {
                double firstAdult = effIncub + lifecycle.BabyCycles;
                double firstMilk = eggsBase > 0 ? firstAdult + 0.75 / eggsBase : firstAdult;
                return new CritterStartupSimulationResult
                {
                    CanSimulate = true,
                    ReasonIfBlocked = "已选「满负荷抽卵浆」模式（0产蛋）：无法从 1 枚蛋自我扩繁至目标数量，需外部种池补蛋。",
                    TargetCount = safeTarget,
                    EffectiveIncubationCycles = Math.Round(effIncub, 2),
                    BabyCycles = lifecycle.BabyCycles,
                    AdultLifespanCycles = adultLifespan,
                    DisposalLagCycles = 0,
                    FirstAdultCycle = Math.Round(firstAdult, 1),
                    FirstExcessOutputCycle = Math.Round(firstMilk, 1),
                    BlockedBySeaquineFullMilk = true,
                    Stages = new List<CritterStartupStage>
                    {
                        new CritterStartupStage { Label = "首蛋孵化", StartCycle = 0, EndCycle = Math.Round(effIncub, 1), Note = $"{effIncub:0.#} 周期" },
                        new CritterStartupStage { Label = "幼年成长", StartCycle = Math.Round(effIncub, 1), EndCycle = Math.Round(firstAdult, 1), Note = $"{lifecycle.BabyCycles} 周期" },
                        new CritterStartupStage { Label = "首次抽卵浆 (75%→25%)", StartCycle = Math.Round(firstAdult, 1), EndCycle = Math.Round(firstMilk, 1), Note = "满抽不产蛋，需种池补种" }
                    }
                };
            }

            double eggsPerAdultLife = eggsBase * adultLifespan;
            if (eggsBase <= 0 || eggsPerAdultLife <= 1.0001)
            {
                double firstAdult = effIncub + lifecycle.BabyCycles;
                double? firstEgg = eggsBase > 0 ? Math.Round(firstAdult + 1.0 / eggsBase, 1) : (double?)null;
                return new CritterStartupSimulationResult
                {
                    CanSimulate = true,
                    ReasonIfBlocked = "当前野生/未驯化产蛋率仅约每代 1 枚（仅能 1:1 维持原有数量，无法从 1 枚蛋扩张至目标数量）",
                    TargetCount = safeTarget,
                    EffectiveIncubationCycles = Math.Round(effIncub, 2),
                    BabyCycles = lifecycle.BabyCycles,
                    AdultLifespanCycles = adultLifespan,
                    DisposalLagCycles = Math.Round(disposalLag, 2),
                    FirstAdultCycle = Math.Round(firstAdult, 1),
                    FirstOffspringEggCycle = firstEgg,
                    TargetAdultsReachedCycle = safeTarget == 1 ? Math.Round(firstAdult, 1) : (double?)null,
                    Stages = new List<CritterStartupStage>
                    {
                        new CritterStartupStage { Label = "首蛋孵化", StartCycle = 0, EndCycle = Math.Round(effIncub, 1), Note = $"{effIncub:0.#} 周期" },
                        new CritterStartupStage { Label = "幼年成长", StartCycle = Math.Round(effIncub, 1), EndCycle = Math.Round(firstAdult, 1), Note = $"{lifecycle.BabyCycles} 周期" }
                    }
                };
            }

            // Discrete simulation with dt = 0.25 cycle (exact parity with critterLifecycle.ts)
            const double dt = 0.25;
            const int maxSteps = 3600; // 900 cycles
            double incubStep = effIncub > 0 ? dt / effIncub : 1.0;
            double fertStep = eggsBase * dt;

            var repEggs = new List<double> { 0.0 };
            var babies = new List<double>();
            var adults = new List<(double Age, double Fertility)>();

            double? firstAdultCycle = null;
            double? firstOffspringEggCycle = null;
            double? targetAdultsReachedCycle = null;
            double? firstExcessOutputCycle = null;
            int oldAgeDeathsDuringRamp = 0;
            double replaceLeadCycles = effIncub + lifecycle.BabyCycles;

            for (int step = 1; step <= maxSteps; step++)
            {
                double t = step * dt;

                for (int i = repEggs.Count - 1; i >= 0; i--)
                {
                    repEggs[i] += incubStep;
                    if (repEggs[i] >= 1.0 - 1e-9)
                    {
                        repEggs.RemoveAt(i);
                        babies.Add(0.0);
                    }
                }

                for (int i = babies.Count - 1; i >= 0; i--)
                {
                    babies[i] += dt;
                    if (babies[i] >= lifecycle.BabyCycles - 1e-9)
                    {
                        babies.RemoveAt(i);
                        adults.Add((lifecycle.BabyCycles, 0.0));
                        if (!firstAdultCycle.HasValue) firstAdultCycle = t;
                    }
                }

                for (int i = adults.Count - 1; i >= 0; i--)
                {
                    var a = adults[i];
                    a.Age += dt;
                    if (a.Age >= lifecycle.LifespanCycles - 1e-9)
                    {
                        adults.RemoveAt(i);
                        if (!targetAdultsReachedCycle.HasValue) oldAgeDeathsDuringRamp++;
                        continue;
                    }

                    a.Fertility += fertStep;

                    int dyingSoon = 0;
                    for (int k = 0; k < adults.Count; k++)
                        if (lifecycle.LifespanCycles - adults[k].Age <= replaceLeadCycles) dyingSoon++;

                    int desiredPipeline = safeTarget + dyingSoon;
                    int currentPipeline = adults.Count + babies.Count + repEggs.Count;
                    bool needRepEgg = currentPipeline < desiredPipeline;

                    if (isSeaquine && milkMode == "sustain_milk" && !needRepEgg)
                    {
                        if (a.Fertility >= 0.75 - 1e-9)
                        {
                            a.Fertility -= 0.5;
                            if (!firstExcessOutputCycle.HasValue) firstExcessOutputCycle = t;
                        }
                        adults[i] = a;
                        continue;
                    }

                    if (a.Fertility >= 1.0 - 1e-9)
                    {
                        a.Fertility -= 1.0;
                        if (!firstOffspringEggCycle.HasValue) firstOffspringEggCycle = t;
                        if (needRepEgg)
                        {
                            repEggs.Add(0.0);
                        }
                        else
                        {
                            double finishT = t + disposalLag;
                            if (!firstExcessOutputCycle.HasValue || finishT < firstExcessOutputCycle.Value)
                                firstExcessOutputCycle = finishT;
                        }
                    }

                    adults[i] = a;
                }

                if (!targetAdultsReachedCycle.HasValue && adults.Count >= safeTarget)
                    targetAdultsReachedCycle = t;

                if (targetAdultsReachedCycle.HasValue &&
                    firstExcessOutputCycle.HasValue &&
                    t >= targetAdultsReachedCycle.Value + disposalLag + 1.0 / Math.Max(0.05, eggsBase))
                {
                    break;
                }
            }

            double? steadyStateCycle = null;
            if (targetAdultsReachedCycle.HasValue)
            {
                if (isSeaquine && milkMode == "sustain_milk")
                    steadyStateCycle = targetAdultsReachedCycle.Value + 0.5 / Math.Max(0.01, eggsBase);
                else
                {
                    double postFull = targetAdultsReachedCycle.Value + disposalLag;
                    steadyStateCycle = firstExcessOutputCycle.HasValue ? Math.Max(postFull, firstExcessOutputCycle.Value) : postFull;
                }
            }

            var stages = new List<CritterStartupStage>();
            if (firstAdultCycle.HasValue)
            {
                stages.Add(new CritterStartupStage { Label = "首蛋孵化", StartCycle = 0, EndCycle = Math.Round(effIncub, 1), Note = $"{effIncub:0.#} 周期" });
                stages.Add(new CritterStartupStage { Label = "幼年成长", StartCycle = Math.Round(effIncub, 1), EndCycle = Math.Round(firstAdultCycle.Value, 1), Note = $"{lifecycle.BabyCycles} 周期" });
            }
            if (firstAdultCycle.HasValue && targetAdultsReachedCycle.HasValue && targetAdultsReachedCycle.Value > firstAdultCycle.Value + 0.1)
            {
                stages.Add(new CritterStartupStage
                {
                    Label = $"扩繁至目标 {safeTarget} 只",
                    StartCycle = Math.Round(firstAdultCycle.Value, 1),
                    EndCycle = Math.Round(targetAdultsReachedCycle.Value, 1),
                    Note = oldAgeDeathsDuringRamp > 0 ? $"含 {oldAgeDeathsDuringRamp} 次老死补种" : "无中途老死损耗"
                });
            }
            if (targetAdultsReachedCycle.HasValue && steadyStateCycle.HasValue)
            {
                string tailLabel = isSeaquine && milkMode == "sustain_milk"
                    ? "满编抽卵浆稳态"
                    : resolvedEggMode == "hatch_drown" ? "多余蛋孵化淹死延迟"
                    : resolvedEggMode == "hatch_live_prey" ? "多余蛋自然孵化供活体捕食"
                    : resolvedEggMode == "hatch_starve" ? "多余蛋孵化+饿死延迟"
                    : resolvedEggMode == "bin_heat_omelette" ? "箱子10周期失活+加热煎蛋"
                    : "敲蛋桌即时出粮";
                stages.Add(new CritterStartupStage
                {
                    Label = tailLabel,
                    StartCycle = Math.Round(targetAdultsReachedCycle.Value, 1),
                    EndCycle = Math.Round(steadyStateCycle.Value, 1),
                    Note = $"+{Math.Max(0, steadyStateCycle.Value - targetAdultsReachedCycle.Value):0.#} 周期"
                });
            }

            return new CritterStartupSimulationResult
            {
                CanSimulate = true,
                TargetCount = safeTarget,
                EffectiveIncubationCycles = Math.Round(effIncub, 2),
                BabyCycles = lifecycle.BabyCycles,
                AdultLifespanCycles = adultLifespan,
                DisposalLagCycles = Math.Round(disposalLag, 2),
                FirstAdultCycle = firstAdultCycle.HasValue ? Math.Round(firstAdultCycle.Value, 1) : (double?)null,
                FirstOffspringEggCycle = firstOffspringEggCycle.HasValue ? Math.Round(firstOffspringEggCycle.Value, 1) : (double?)null,
                TargetAdultsReachedCycle = targetAdultsReachedCycle.HasValue ? Math.Round(targetAdultsReachedCycle.Value, 1) : (double?)null,
                FirstExcessOutputCycle = firstExcessOutputCycle.HasValue ? Math.Round(firstExcessOutputCycle.Value, 1) : (double?)null,
                SteadyStateCycle = steadyStateCycle.HasValue ? Math.Round(steadyStateCycle.Value, 1) : (double?)null,
                OldAgeDeathsDuringRamp = oldAgeDeathsDuringRamp,
                StarvingBufferCritters = Math.Round(starvingBuffer, 1),
                BinBufferEggs = Math.Round(binBuffer, 1),
                BlockedBySeaquineFullMilk = false,
                Stages = stages
            };
        }
    }
}
