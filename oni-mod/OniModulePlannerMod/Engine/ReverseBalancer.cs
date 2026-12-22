using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Models;
using OniModulePlannerMod.Services;

namespace OniModulePlannerMod.Engine
{
    public class ProducerCandidate
    {
        public string Key { get; set; }
        public string Kind { get; set; } // building | critter | plant
        public string EntityId { get; set; }
        public string DietId { get; set; }
        public string EggMode { get; set; } = "hatch_meat";
        public string Dlc { get; set; }
        public string Label { get; set; }
        public string UnitLabel { get; set; } // 台 | 只 | 株
        public double OutputPerUnitPerCycle { get; set; }
        public List<ResourceFlow> InputsPerUnit { get; set; } = new List<ResourceFlow>();
        public List<ResourceFlow> OutputsPerUnit { get; set; } = new List<ResourceFlow>();
        public double PowerW { get; set; }
        public double HeatKdtu { get; set; }
        public double TilesPerCritter { get; set; }
        public bool IsWildOnly { get; set; }
        public bool IsStochastic { get; set; }
        public int Priority { get; set; }
    }

    public class ReverseChainStep
    {
        public int Depth { get; set; }
        public string MaterialId { get; set; }
        public double RequiredPerCycle { get; set; }
        public string SelectedKey { get; set; }
        public List<ProducerCandidate> Candidates { get; set; } = new List<ProducerCandidate>();
        public ProducerCandidate SelectedProducer { get; set; }
        public double ExactUnits { get; set; }
        public double AppliedUnits { get; set; }
        public double? SuggestedUptimePercent { get; set; }
        public double ActualOutputPerCycle { get; set; }
        public string StoppedReason { get; set; } // external | max_depth | cycle_guard | no_producer
    }

    public class ReverseQuickTarget
    {
        public string Label { get; set; }
        public string MaterialId { get; set; }
        public string DishId { get; set; }
        public double AmountPerCycle { get; set; }
        public string DlcRequired { get; set; }
    }

    public class AggregatedProducerUnit
    {
        public ProducerCandidate Candidate { get; set; }
        public double ExactUnits { get; set; }
        public double AppliedUnits { get; set; }
        public double? SuggestedUptimePercent { get; set; }
    }

    public class ReverseBalanceResult
    {
        public string TargetMaterialId { get; set; }
        public double TargetAmountPerCycle { get; set; }
        public int MaxDepth { get; set; }
        public bool RoundUp { get; set; }
        public bool AmplifyClosedLoop { get; set; }
        public double ClosedLoopMultiplier { get; set; } = 1.0;
        public List<ReverseChainStep> Steps { get; set; } = new List<ReverseChainStep>();
        public List<AggregatedProducerUnit> AggregatedUnits { get; set; } = new List<AggregatedProducerUnit>();
        public List<ResourceFlow> ExternalInputs { get; set; } = new List<ResourceFlow>();
        public List<ResourceFlow> NetOutputs { get; set; } = new List<ResourceFlow>();
        public double NetPowerW { get; set; }
        public double NetHeatKdtu { get; set; }
        public double TotalCritterTiles { get; set; }
    }

    public class FoodEnergySpec
    {
        public double KcalPerUnit { get; set; }
        public string UnitLabel { get; set; }
        public bool IsCookedEnergy { get; set; }
        public string BasisLabel { get; set; }
    }

    public static class ReverseBalancer
    {
        private static readonly Dictionary<string, FoodEnergySpec> FoodEnergyByMaterial = new Dictionary<string, FoodEnergySpec>
        {
            { "food_kcal", new FoodEnergySpec { KcalPerUnit = 1, UnitLabel = "kcal", IsCookedEnergy = true, BasisLabel = "成品料理热量" } },
            { "meat", new FoodEnergySpec { KcalPerUnit = 1600, UnitLabel = "kg", BasisLabel = "生肉 1,600 kcal/kg" } },
            { "pacu_fillet", new FoodEnergySpec { KcalPerUnit = 1000, UnitLabel = "kg", BasisLabel = "生鱼片 1,000 kcal/kg" } },
            { "squid_meat", new FoodEnergySpec { KcalPerUnit = 800, UnitLabel = "kg", BasisLabel = "生鱿鱼肉 800 kcal/kg" } },
            { "tough_meat", new FoodEnergySpec { KcalPerUnit = 0, UnitLabel = "kg", BasisLabel = "生硬肉不可直食（熏炉嫩肋排折合 2,667 kcal/kg）" } },
            { "raw_egg", new FoodEnergySpec { KcalPerUnit = 1600, UnitLabel = "kg", BasisLabel = "生蛋 1,600 kcal/kg（烤熟/热熟为煎蛋卷 2,800）" } },
            { "omelette", new FoodEnergySpec { KcalPerUnit = 2800, UnitLabel = "份", BasisLabel = "煎蛋卷(产蛋失活加热) 2,800 kcal/份" } },
            { "shellfish_meat", new FoodEnergySpec { KcalPerUnit = 1000, UnitLabel = "kg", BasisLabel = "生壳肉 1,000 kcal/kg（烤海鲜 1,600）" } },
            { "prehistoric_pacu_fillet", new FoodEnergySpec { KcalPerUnit = 1000, UnitLabel = "kg", BasisLabel = "生颚鱼片 1,000 kcal/kg（熏鱼折合 1,867）" } },
            { "meal_lice", new FoodEnergySpec { KcalPerUnit = 600, UnitLabel = "份", BasisLabel = "米虱 600 kcal/份" } },
            { "bristle_berry", new FoodEnergySpec { KcalPerUnit = 1600, UnitLabel = "份", BasisLabel = "毛刺浆果 1,600 kcal/份" } },
            { "mushroom", new FoodEnergySpec { KcalPerUnit = 2400, UnitLabel = "份", BasisLabel = "蘑菇 2,400 kcal/份" } },
            { "lettuce", new FoodEnergySpec { KcalPerUnit = 400, UnitLabel = "份", BasisLabel = "海生菜 400 kcal/份" } },
            { "bog_jelly", new FoodEnergySpec { KcalPerUnit = 1840, UnitLabel = "份", BasisLabel = "沼浆果冻 1,840 kcal/份" } },
            { "grubfruit", new FoodEnergySpec { KcalPerUnit = 250, UnitLabel = "份", BasisLabel = "虫果 250 kcal/份" } },
            { "spindly_grubfruit", new FoodEnergySpec { KcalPerUnit = 800, UnitLabel = "份", BasisLabel = "贫瘠虫果 800 kcal/份" } },
            { "pikeapple", new FoodEnergySpec { KcalPerUnit = 800, UnitLabel = "个", BasisLabel = "刺壳果 800 kcal/个" } },
            { "plume_squash_fruit", new FoodEnergySpec { KcalPerUnit = 4000, UnitLabel = "个", BasisLabel = "羽叶果薯 4,000 kcal/个" } },
            { "sherberry", new FoodEnergySpec { KcalPerUnit = 800, UnitLabel = "份", BasisLabel = "雪莓 800 kcal/份" } },
            { "ovagro_fig", new FoodEnergySpec { KcalPerUnit = 325, UnitLabel = "颗", BasisLabel = "漫花果 325 kcal/颗" } },
            { "sweatcorn", new FoodEnergySpec { KcalPerUnit = 800, UnitLabel = "份", BasisLabel = "汗甜玉米 800 kcal/份" } },
            { "snac_fruit", new FoodEnergySpec { KcalPerUnit = 800, UnitLabel = "份", BasisLabel = "菌斑果 800 kcal/份" } },
            { "pretzel_root", new FoodEnergySpec { KcalPerUnit = 600, UnitLabel = "个", BasisLabel = "盐棒 600 kcal/个" } },
            { "mush_bar", new FoodEnergySpec { KcalPerUnit = 800, UnitLabel = "份", BasisLabel = "软泥棒 800 kcal/份" } },
            { "tonic_root", new FoodEnergySpec { KcalPerUnit = 0, UnitLabel = "份", BasisLabel = "美味根果（烹饪/医药原料，不可直食）" } }
        };

        public static FoodEnergySpec GetFoodEnergySpec(string materialId, CatalogRepository catalog = null)
        {
            if (string.IsNullOrEmpty(materialId)) return null;
            var ssot = catalog?.Raw?.FoodEnergyByMaterial;
            if (ssot != null && ssot.TryGetValue(materialId, out var catSpec) && catSpec != null)
            {
                return new FoodEnergySpec
                {
                    KcalPerUnit = catSpec.KcalPerUnit,
                    UnitLabel = catSpec.UnitLabel,
                    IsCookedEnergy = catSpec.IsCookedEnergy,
                    BasisLabel = catSpec.BasisLabel
                };
            }
            return FoodEnergyByMaterial.TryGetValue(materialId, out var spec) ? spec : null;
        }

        private static bool IsNaturalLeafMaterial(CatalogRepository catalog, string materialId)
        {
            var ssotLeaves = catalog?.Raw?.NaturalLeafMaterials;
            if (ssotLeaves != null && ssotLeaves.Count > 0)
                return ssotLeaves.Contains(materialId);
            return NaturalLeafMaterials.Contains(materialId);
        }

        private static readonly Dictionary<string, string> PreferredProducerByMaterial = new Dictionary<string, string>
        {
            { "oxygen", "bld:electrolyzer" },
            { "hydrogen", "bld:electrolyzer" },
            { "steel", "bld:metal_refinery_steel" },
            { "iron", "bld:metal_refinery_iron" },
            { "copper", "bld:metal_refinery_copper" },
            { "gold", "bld:metal_refinery_gold" },
            { "aluminum", "bld:metal_refinery_aluminum" },
            { "cobalt", "bld:metal_refinery_cobalt" },
            { "tungsten", "bld:metal_refinery_tungsten" },
            { "nickel", "bld:metal_refinery_nickel" },
            { "refined_carbon", "bld:kiln_carbon" },
            { "ceramic", "bld:kiln_ceramic" },
            { "glass", "bld:glass_forge" },
            { "plastic", "bld:polymer_press" },
            { "petroleum", "bld:thermal_oil_boiler" },
            { "crude_oil", "bld:oil_well" },
            { "ethanol", "bld:ethanol_distiller" },
            { "bleach_stone", "bld:bleach_stone_hopper" },
            { "oxylite", "bld:oxylite_refinery" },
            { "lime", "bld:rock_crusher_lime" },
            { "sand", "bld:rock_crusher_sand" },
            { "water", "bld:water_sieve" },
            { "caviar", "bld:ovolene_processor" },
            { "ovolene", "crt:seaquine:pearl_seaquine" },
            { "pearl", "plt:plant_clampum" },
            { "rubber", "bld:vulcanizer_rubber" },
            { "latex", "bld:plant_pulverizer_latex" },
            { "gum_wood", "plt:plant_gum_palm" },
            { "phyto_oil", "bld:plant_pulverizer_phyto" },
            { "seakomb_leaf", "plt:plant_seakomb" },
            { "plywood", "bld:plywood_press" },
            { "biodiesel", "bld:emulsifier_biodiesel" },
            { "enriched_uranium", "bld:uranium_centrifuge" },
            { "diamond", "bld:diamond_press" },
            { "thermium", "bld:molecular_forge_thermium" },
            { "insulation", "bld:molecular_forge_insulation" },
            { "super_coolant", "bld:molecular_forge_super_coolant" },
            { "visco_gel", "bld:molecular_forge_visco_gel" },
            { "fullerene", "bld:molecular_forge_fullerene" },
            { "plastium", "bld:molecular_forge_plastium" },
            { "coal", "crt:stone_hatch:igneous" },
            { "wood", "plt:plant_arbor_tree" },
            { "reed_fiber", "plt:plant_thimble_reed" },
            { "feather_fiber", "crt:rhex:dartle_meat_rhex" },
            { "brine_ice", "crt:rhex:dartle_meat_rhex" },
            { "dewdrip", "plt:plant_dewdripper" },
            { "algae", "crt:leafy_lumb:ovagro_leafy" },
            { "meat", "crt:stone_hatch:igneous" },
            { "tough_meat", "crt:lumb:ovagro_lumb_base" },
            { "pacu_fillet", "crt:pacu:algae_pacu" },
            { "raw_egg", "crt:pacu:algae_pacu:egg" },
            { "omelette", "crt:pacu:algae_pacu:omelette" },
            { "live_prey:rhex_land_prey", "crt:dartle:dew_drip_dartle:live_prey" },
            { "live_prey:aquatic_pacu", "crt:pacu:algae_pacu:live_prey" },
            { "live_prey:flying_critter", "crt:gnit:wild_gnit:live_prey" },
            { "food_kcal", "bld:microbe_musher_berry_sludge" },
            { "bristle_berry", "plt:plant_bristle_blossom" },
            { "sleet_wheat_grain", "plt:plant_sleet_wheat" },
            { "mushroom", "plt:plant_dusk_cap" },
            { "meal_lice", "plt:plant_mealwood" },
            { "pincha_peppernut", "plt:plant_pincha_pepper" },
            { "nosh_bean", "plt:plant_nosh_sprout" },
            { "lettuce", "plt:plant_waterweed" },
            { "bog_jelly", "plt:plant_bog_bucket" },
            { "grubfruit", "plt:plant_grubfruit" },
            { "spindly_grubfruit", "plt:plant_spindly_grubfruit" },
            { "plume_squash_fruit", "plt:plant_plume_squash" },
            { "pikeapple", "plt:plant_pikeapple_bush" },
            { "sweatcorn", "plt:plant_sweatcorn" },
            { "sherberry", "plt:plant_sherberry" },
            { "snac_fruit", "plt:plant_snactus" },
            { "mush_bar", "bld:microbe_musher_mush_bar" },
            { "tonic_root", "crt:delecta_vole:regolith_delecta" },
            { "gear_balm", "bld:crafting_table_gear_balm" },
            { "nori", "plt:plant_aquatic_kelp" },
            { "amber", "plt:plant_lura" },
            { "resin", "bld:experiment_52b" },
            { "natural_resin", "bld:emulsifier_amber_resin" },
            { "isoresin", "bld:resin_isoresin_boiler" },
            { "peat", "crt:lumb:ovagro_lumb_base" },
            { "ovagro_fig", "plt:plant_ovagro_vine" },
            { "brackene", "bld:plant_pulverizer_brackene" },
            { "brackwax", "bld:brackwax_boiler" },
            { "tallow", "crt:spigot_seal:nectar_seal" },
            { "nectar", "plt:plant_bonbon_tree" },
            { "lubricant", "bld:emulsifier_lubricant" },
            { "liquid_chlorine", "bld:chlorine_condenser" },
            { "liquid_oxygen", "bld:liquid_oxygen_condenser" },
            { "liquid_hydrogen", "bld:liquid_hydrogen_condenser" },
            { "liquid_methane", "bld:methane_condenser" },
            // Ronivan's Legacy - Industrial Revolution preferred producers
            { "rayon_fiber", "bld:ir_rayon_loom" },
            { "sulfuric_acid", "bld:ir_sulfuric_acid_synth" },
            { "sulfur_dioxide", "bld:ir_sulfuric_acid_boiler" },
            { "nitric_acid", "bld:ir_nitric_acid_synth" },
            { "ammonia_gas", "bld:ir_chemical_desalinator_brine" },
            { "ammonia_water", "bld:ir_endothermic_unit" },
            { "nitrate_crystal", "bld:ir_chemical_mixer_nitrate" },
            { "refined_phosphorus", "bld:ir_jaw_crusher_phosphorus" },
            { "sour_water", "bld:ir_oil_cracker" },
            { "raw_natural_gas", "bld:oil_well" },
            { "propane", "bld:ir_raw_gas_refinery_raw" },
            { "nitrogen_gas", "bld:ir_air_separator_o2" },
            { "syngas", "bld:ir_syngas_reformer" },
            { "wood_gas", "bld:ir_charcoal_kiln_wood_gas" },
            { "borax", "bld:ir_jaw_crusher_salt" },
            { "crushed_rock", "bld:ir_jaw_crusher" },
            { "slag_cement", "bld:ir_advanced_kiln_cement" },
            { "metallurgical_coke", "bld:ir_advanced_kiln_coke" },
            { "vulcanized_rubber", "bld:ir_drillbit_forge_diamond" },
            { "vegetable_oil", "bld:ir_expeller_press" },
            { "biomass", "bld:ir_expeller_press" },
            { "bioplastic", "bld:ir_bioplastic_extruder" },
            { "low_grade_metallic_sand", "bld:ir_ball_crusher_mill_low" },
            { "high_grade_metallic_sand", "bld:ir_ball_crusher_mill_high" },
            { "brass", "bld:ir_arc_furnace_brass" },
            { "electrum", "bld:ir_arc_furnace_electrum" },
            { "silver", "bld:ir_metal_refinery_silver" },
            { "zinc", "bld:ir_metal_refinery_zinc" },
            { "drillbit_copper", "bld:ir_drillbit_forge_copper" },
            { "drillbit_steel", "bld:ir_drillbit_forge_steel" },
            { "drillbit_tungsten", "bld:ir_drillbit_forge_tungsten" },
            { "drillbit_diamond", "bld:ir_drillbit_forge_diamond_bit" },
            { "yellowcake", "bld:ir_voloxidation_calcinator" },
            { "plutonium", "bld:ir_zippe_centrifuge_reprocess" },
            { "radium", "bld:ir_zippe_centrifuge_reprocess" },
            { "radfuel_pellet", "bld:ir_radfuel_press" },
            { "asphalt", "bld:ir_oil_cracker" },
            { "carbon_fiber", "bld:ir_carbon_fiber_loom" }
        };

        private static readonly Dictionary<string, string> IrPreferredOverrides = new Dictionary<string, string>
        {
            { "steel", "bld:ir_arc_furnace_steel" },
            { "biodiesel", "bld:ir_biodiesel_refinery" },
            { "enriched_uranium", "bld:ir_zippe_centrifuge" },
            { "algae", "bld:ir_algae_growing_basin" },
            { "steam", "bld:ir_electric_boiler" },
            { "fertilizer", "bld:ir_soil_mixer_fertilizer" },
            { "phyto_oil", "bld:ir_bio_lubricant_mixer" },
            { "natural_resin", "bld:ir_expeller_press_amber" }
        };

        private static readonly HashSet<string> NaturalLeafMaterials = new HashSet<string>
        {
            "water", "polluted_water", "salt_water", "brine", "polluted_brine",
            "sandstone", "igneous_rock", "granite", "sedimentary_rock", "abyssalite",
            "iron_ore", "copper_ore", "gold_amalgam", "aluminum_ore", "cobalt_ore",
            "wolframite", "uranium_ore", "cinnabar_ore", "nickel_ore", "graphite",
            "niobium", "regolith", "snow", "ice", "dirt", "carbon_dioxide", "chlorine",
            "natural_gas", "sulfur"
        };

        public static List<ProducerCandidate> FindProducersForMaterial(
            CatalogRepository catalog,
            string materialId,
            IEnumerable<string> enabledDlcs,
            bool autoHeatOmelette = false)
        {
            var dlcSet = new HashSet<string>(enabledDlcs ?? new[] { "base" });
            dlcSet.Add("base");
            bool hasIr = catalog.IsIndustrialRevEnabled(dlcSet);

            var ssotIrOverrides = catalog?.Raw?.IndustrialRev?.PreferredProducerOverrides;
            var ssotPreferred = catalog?.Raw?.PreferredProducers;

            string preferredKey = null;
            if (hasIr && ssotIrOverrides != null && ssotIrOverrides.TryGetValue(materialId, out var ssotIrPref))
                preferredKey = ssotIrPref;
            else if (hasIr && IrPreferredOverrides.TryGetValue(materialId, out var irPref))
                preferredKey = irPref;
            else if (ssotPreferred != null && ssotPreferred.TryGetValue(materialId, out var ssotBasePref))
                preferredKey = ssotBasePref;
            else if (PreferredProducerByMaterial.TryGetValue(materialId, out var basePref))
                preferredKey = basePref;

            string preferredRawEggKey = (ssotPreferred != null && ssotPreferred.TryGetValue("raw_egg", out var ssotRawEggPref))
                ? ssotRawEggPref
                : (PreferredProducerByMaterial.TryGetValue("raw_egg", out var rawEggPref)
                    ? rawEggPref
                    : "crt:pacu:algae_pacu:egg");

            var list = new List<ProducerCandidate>();

            // 1. Buildings
            foreach (var b in catalog.GetActiveBuildings(dlcSet))
            {
                if (b.Outputs == null) continue;
                // Egg Cracker has zero modeled inputs in catalog; raw_egg must come from egg-laying critters
                if (b.Id == "egg_cracker") continue;
                var match = b.Outputs.FirstOrDefault(o => o.MaterialId == materialId && o.AmountPerCycle > 0);
                if (match == null) continue;
                string key = $"bld:{b.Id}";
                bool isStochastic = WorkbenchCalculator.IsStochasticBuilding(b) || WorkbenchCalculator.IsStochasticFlow(match);
                list.Add(new ProducerCandidate
                {
                    Key = key,
                    Kind = "building",
                    EntityId = b.Id,
                    Dlc = b.Dlc,
                    Label = isStochastic ? $"{b.Name} [随机期望]" : b.Name,
                    UnitLabel = "台",
                    OutputPerUnitPerCycle = match.AmountPerCycle,
                    InputsPerUnit = b.Inputs != null ? b.Inputs.ToList() : new List<ResourceFlow>(),
                    OutputsPerUnit = b.Outputs.ToList(),
                    PowerW = b.PowerW,
                    HeatKdtu = b.HeatKdtu,
                    IsStochastic = isStochastic,
                    Priority = key == preferredKey ? 0 : (b.Category == "thermal_phase" ? 25 : 10)
                });
            }

            // 2. Plants
            var activePlants = catalog.GetActivePlants(dlcSet);
            var activeCritters = catalog.GetActiveCritters(dlcSet);
            var preyCompatibleGroups = new Dictionary<string, HashSet<string>>(StringComparer.Ordinal);
            void RegisterLivePreySpec(LivePreySpec lp)
            {
                if (lp == null || string.IsNullOrEmpty(lp.PreyGroup) || lp.CompatiblePreyIds == null) return;
                foreach (var cid in lp.CompatiblePreyIds)
                {
                    if (!preyCompatibleGroups.TryGetValue(cid, out var set))
                    {
                        set = new HashSet<string>(StringComparer.Ordinal);
                        preyCompatibleGroups[cid] = set;
                    }
                    set.Add(lp.PreyGroup);
                }
            }
            foreach (var p in activePlants) RegisterLivePreySpec(p.LivePrey);
            foreach (var c in activeCritters)
                if (c.Diets != null)
                    foreach (var d in c.Diets) RegisterLivePreySpec(d.LivePrey);

            foreach (var p in activePlants)
            {
                if (p.Outputs == null) continue;
                var match = p.Outputs.FirstOrDefault(o => o.MaterialId == materialId && o.AmountPerCycle > 0);
                if (match == null) continue;
                string key = $"plt:{p.Id}";
                var inputs = p.WildOnly ? new List<ResourceFlow>() : (p.Inputs != null ? p.Inputs.ToList() : new List<ResourceFlow>());
                if (p.LivePrey != null && p.LivePrey.AmountPerCycle > 0 && !string.IsNullOrEmpty(p.LivePrey.PreyGroup))
                {
                    inputs.Add(new ResourceFlow
                    {
                        MaterialId = LivePredationResolver.GetVirtualMaterialId(p.LivePrey.PreyGroup),
                        AmountPerCycle = p.LivePrey.AmountPerCycle
                    });
                }
                list.Add(new ProducerCandidate
                {
                    Key = key,
                    Kind = "plant",
                    EntityId = p.Id,
                    Dlc = p.Dlc,
                    Label = p.WildOnly ? $"{p.Name} (野生)" : p.Name,
                    UnitLabel = "株",
                    OutputPerUnitPerCycle = match.AmountPerCycle,
                    InputsPerUnit = inputs,
                    OutputsPerUnit = p.Outputs.ToList(),
                    IsWildOnly = p.WildOnly,
                    Priority = key == preferredKey ? 0 : (p.WildOnly ? 45 : 15)
                });
            }

            // 3. Critters
            string requestedLivePreyGroup = LivePredationResolver.ParseGroupFromMaterialId(materialId);
            foreach (var c in activeCritters)
            {
                var lifecycle = WorkbenchCalculator.GetCritterLifecycle(catalog, c.Id);
                double adultLifespan = Math.Max(1, lifecycle.LifespanCycles - lifecycle.BabyCycles);
                double adultFrac = lifecycle.LifespanCycles > 0 && lifecycle.LifespanCycles < 999
                    ? adultLifespan / lifecycle.LifespanCycles
                    : 1.0;
                double slotEggs = c.EggsPerCycleHappy * adultFrac;
                double reqRep = c.EggsPerCycleHappy > 0 && lifecycle.LifespanCycles > 0 && lifecycle.LifespanCycles < 999
                    ? 1.0 / lifecycle.LifespanCycles
                    : 0;

                foreach (var diet in c.Diets)
                {
                    var outputs = new List<ResourceFlow>();
                    if (diet.Outputs != null) outputs.AddRange(diet.Outputs);
                    if (c.ShearingOutputs != null)
                    {
                        foreach (var sh in c.ShearingOutputs)
                        {
                            if (c.Id == "seaquine" && sh.MaterialId == "ovolene")
                            {
                                double milkable = Math.Max(0, slotEggs - Math.Min(slotEggs, reqRep));
                                if (milkable > 0)
                                    outputs.Add(new ResourceFlow { MaterialId = "ovolene", AmountPerCycle = milkable * 200.0 });
                            }
                            else
                            {
                                outputs.Add(sh);
                            }
                        }
                    }

                    double effEggs = c.Id == "seaquine" ? Math.Min(slotEggs, reqRep) : slotEggs;
                    string meatId = c.MeatType == "pacu_fillet" ? "pacu_fillet"
                        : c.MeatType == "shellfish_meat" ? "shellfish_meat"
                        : c.MeatType == "prehistoric_pacu_fillet" ? "prehistoric_pacu_fillet"
                        : c.MeatType == "tough_meat" ? "tough_meat"
                        : c.MeatType == "squid_meat" ? "squid_meat" : "meat";

                    var inputs = new List<ResourceFlow>();
                    if (diet.Input != null && diet.Input.AmountPerCycle > 0)
                        inputs.Add(diet.Input);
                    if (diet.LivePlant?.PlantFertilizer != null && diet.LivePlant.DomesticPerCritter > 0)
                    {
                        double amt = diet.LivePlant.PlantFertilizer.AmountPerCycle * diet.LivePlant.DomesticPerCritter;
                        if (amt > 0)
                            inputs.Add(new ResourceFlow { MaterialId = diet.LivePlant.PlantFertilizer.MaterialId, AmountPerCycle = amt });
                    }
                    if (diet.LivePrey != null && diet.LivePrey.AmountPerCycle > 0 && !string.IsNullOrEmpty(diet.LivePrey.PreyGroup))
                    {
                        inputs.Add(new ResourceFlow
                        {
                            MaterialId = LivePredationResolver.GetVirtualMaterialId(diet.LivePrey.PreyGroup),
                            AmountPerCycle = diet.LivePrey.AmountPerCycle
                        });
                    }

                    // 3a. Standard hatch-for-meat ranching candidate
                    var meatOutputs = new List<ResourceFlow>(outputs);
                    if (effEggs > 0 && c.MeatKgPerDeath > 0)
                        meatOutputs.Add(new ResourceFlow { MaterialId = meatId, AmountPerCycle = effEggs * c.MeatKgPerDeath });
                    if (effEggs > 0 && c.EggShellKgPerEgg > 0)
                        meatOutputs.Add(new ResourceFlow { MaterialId = "egg_shell", AmountPerCycle = effEggs * c.EggShellKgPerEgg });
                    if (effEggs > 0 && c.DeathDropOutputs != null)
                    {
                        foreach (var d in c.DeathDropOutputs)
                        {
                            if (d.AmountPerDeath > 0)
                                meatOutputs.Add(new ResourceFlow { MaterialId = d.MaterialId, AmountPerCycle = effEggs * d.AmountPerDeath });
                        }
                    }

                    var matchedOut = meatOutputs.Where(o => o.MaterialId == materialId && o.AmountPerCycle > 0).ToList();
                    if (matchedOut.Count > 0)
                    {
                        double totalOut = matchedOut.Sum(o => o.AmountPerCycle);
                        string key = $"crt:{c.Id}:{diet.Id}";
                        list.Add(new ProducerCandidate
                        {
                            Key = key,
                            Kind = "critter",
                            EntityId = c.Id,
                            DietId = diet.Id,
                            EggMode = "hatch_meat",
                            Dlc = c.Dlc,
                            Label = $"{c.Name} [{diet.Label}]",
                            UnitLabel = "只",
                            OutputPerUnitPerCycle = totalOut,
                            InputsPerUnit = inputs,
                            OutputsPerUnit = meatOutputs,
                            TilesPerCritter = c.TilesPerCritter,
                            Priority = key == preferredKey ? 0 : 20
                        });
                    }

                    // 3b & 3c. Egg-laying candidates for raw_egg & auto-heated omelette (>71.1°C, 0W)
                    if (c.EggsPerCycleHappy > 0)
                    {
                        double repEggs = Math.Min(effEggs, reqRep);
                        double excessEggs = Math.Max(0, effEggs - repEggs);
                        double rawEggPerEggKg = c.GetRawEggKgPerEgg();
                        double crackRawEggPerEggKg = c.GetCrackRawEggKgPerEgg();
                        double rawEggPerUnit = excessEggs * rawEggPerEggKg;
                        double crackRawEggPerUnit = excessEggs * crackRawEggPerEggKg;
                        double repMeatPerUnit = repEggs * c.MeatKgPerDeath;
                        double eggShellPerUnit = effEggs > 0 && c.EggShellKgPerEgg > 0 ? effEggs * c.EggShellKgPerEgg : 0;
                        double crackEggShellPerUnit =
                            repEggs * Math.Max(0, c.EggShellKgPerEgg) +
                            excessEggs * Math.Max(0, c.GetCrackEggShellKgPerEgg());

                        if (crackRawEggPerUnit > 1e-4 && materialId == "raw_egg")
                        {
                            var eggOutputs = new List<ResourceFlow>(outputs)
                            {
                                new ResourceFlow { MaterialId = "raw_egg", AmountPerCycle = crackRawEggPerUnit }
                            };
                            if (crackEggShellPerUnit > 0)
                                eggOutputs.Add(new ResourceFlow { MaterialId = "egg_shell", AmountPerCycle = crackEggShellPerUnit });
                            if (c.CrackBonusOutputsPerEgg != null)
                            {
                                foreach (var bonus in c.CrackBonusOutputsPerEgg)
                                {
                                    if (bonus.AmountPerEgg > 0)
                                        eggOutputs.Add(new ResourceFlow { MaterialId = bonus.MaterialId, AmountPerCycle = excessEggs * bonus.AmountPerEgg });
                                }
                            }
                            if (repMeatPerUnit > 0)
                                eggOutputs.Add(new ResourceFlow { MaterialId = meatId, AmountPerCycle = repMeatPerUnit });
                            if (repEggs > 0 && c.DeathDropOutputs != null)
                            {
                                foreach (var d in c.DeathDropOutputs)
                                {
                                    if (d.AmountPerDeath > 0)
                                        eggOutputs.Add(new ResourceFlow { MaterialId = d.MaterialId, AmountPerCycle = repEggs * d.AmountPerDeath });
                                }
                            }

                            string eggKey = $"crt:{c.Id}:{diet.Id}:egg";
                            list.Add(new ProducerCandidate
                            {
                                Key = eggKey,
                                Kind = "critter",
                                EntityId = c.Id,
                                DietId = diet.Id,
                                EggMode = "crack_grill_omelette",
                                Dlc = c.Dlc,
                                Label = $"[产蛋] {c.Name} [{diet.Label}]",
                                UnitLabel = "只",
                                OutputPerUnitPerCycle = crackRawEggPerUnit,
                                InputsPerUnit = inputs,
                                OutputsPerUnit = eggOutputs,
                                TilesPerCritter = c.TilesPerCritter,
                                Priority = eggKey == preferredKey ? 0 : 14
                            });
                        }

                        if (rawEggPerUnit > 1e-4 && materialId == "omelette")
                        {
                            var omOutputs = new List<ResourceFlow>(outputs)
                            {
                                new ResourceFlow { MaterialId = "omelette", AmountPerCycle = rawEggPerUnit }
                            };
                            if (eggShellPerUnit > 0)
                                omOutputs.Add(new ResourceFlow { MaterialId = "egg_shell", AmountPerCycle = eggShellPerUnit });
                            if (repMeatPerUnit > 0)
                                omOutputs.Add(new ResourceFlow { MaterialId = meatId, AmountPerCycle = repMeatPerUnit });
                            if (repEggs > 0 && c.DeathDropOutputs != null)
                            {
                                foreach (var d in c.DeathDropOutputs)
                                {
                                    if (d.AmountPerDeath > 0)
                                        omOutputs.Add(new ResourceFlow { MaterialId = d.MaterialId, AmountPerCycle = repEggs * d.AmountPerDeath });
                                }
                            }

                            string omKey = $"crt:{c.Id}:{diet.Id}:omelette";
                            list.Add(new ProducerCandidate
                            {
                                Key = omKey,
                                Kind = "critter",
                                EntityId = c.Id,
                                DietId = diet.Id,
                                EggMode = "bin_heat_omelette",
                                Dlc = c.Dlc,
                                Label = $"[热室煎蛋] {c.Name} [{diet.Label}] (>70.85°C 免烤炉)",
                                UnitLabel = "只",
                                OutputPerUnitPerCycle = rawEggPerUnit,
                                InputsPerUnit = inputs,
                                OutputsPerUnit = omOutputs,
                                TilesPerCritter = c.TilesPerCritter,
                                Priority = omKey == preferredKey ? 0 : 12
                            });
                        }

                        if (autoHeatOmelette && rawEggPerUnit > 1e-4 && materialId == "food_kcal")
                        {
                            double autoKcal = rawEggPerUnit * 2800.0;
                            var heatOutputs = new List<ResourceFlow>(outputs)
                            {
                                new ResourceFlow { MaterialId = "food_kcal", AmountPerCycle = autoKcal }
                            };
                            if (eggShellPerUnit > 0)
                                heatOutputs.Add(new ResourceFlow { MaterialId = "egg_shell", AmountPerCycle = eggShellPerUnit });
                            if (repMeatPerUnit > 0)
                                heatOutputs.Add(new ResourceFlow { MaterialId = meatId, AmountPerCycle = repMeatPerUnit });

                            string autoKey = $"crt:{c.Id}:{diet.Id}:auto_omelette";
                            bool isPreferredAuto = $"crt:{c.Id}:{diet.Id}:egg" == preferredRawEggKey;
                            list.Add(new ProducerCandidate
                            {
                                Key = autoKey,
                                Kind = "critter",
                                EntityId = c.Id,
                                DietId = diet.Id,
                                EggMode = "bin_heat_omelette",
                                Dlc = c.Dlc,
                                Label = $"[热室煎蛋] {c.Name} [{diet.Label}]",
                                UnitLabel = "只",
                                OutputPerUnitPerCycle = autoKcal,
                                InputsPerUnit = inputs,
                                OutputsPerUnit = heatOutputs,
                                TilesPerCritter = c.TilesPerCritter,
                                Priority = isPreferredAuto ? 0 : 12
                            });
                        }

                        // 3d. Live-prey feeder candidates (hatch_live_prey)
                        if (!string.IsNullOrEmpty(requestedLivePreyGroup) &&
                            excessEggs > 1e-4 &&
                            preyCompatibleGroups.TryGetValue(c.Id, out var cGroups) &&
                            cGroups.Contains(requestedLivePreyGroup) &&
                            LivePredationResolver.GroupMeta.TryGetValue(requestedLivePreyGroup, out var gMeta))
                        {
                            double kcalPerHead = LivePredationResolver.GetCritterLivePreyKcalPerHead(c);
                            double outputUnits = gMeta.ConsumptionUnit == "kcal"
                                ? excessEggs * kcalPerHead
                                : excessEggs;
                            if (outputUnits > 1e-4)
                            {
                                var lpOutputs = new List<ResourceFlow>(outputs)
                                {
                                    new ResourceFlow { MaterialId = materialId, AmountPerCycle = outputUnits }
                                };
                                if (eggShellPerUnit > 0)
                                    lpOutputs.Add(new ResourceFlow { MaterialId = "egg_shell", AmountPerCycle = eggShellPerUnit });
                                if (repMeatPerUnit > 0)
                                    lpOutputs.Add(new ResourceFlow { MaterialId = meatId, AmountPerCycle = repMeatPerUnit });
                                if (repEggs > 0 && c.DeathDropOutputs != null)
                                {
                                    foreach (var d in c.DeathDropOutputs)
                                    {
                                        if (d.AmountPerDeath > 0)
                                            lpOutputs.Add(new ResourceFlow { MaterialId = d.MaterialId, AmountPerCycle = repEggs * d.AmountPerDeath });
                                    }
                                }

                                string lpKey = $"crt:{c.Id}:{diet.Id}:live_prey";
                                list.Add(new ProducerCandidate
                                {
                                    Key = lpKey,
                                    Kind = "critter",
                                    EntityId = c.Id,
                                    DietId = diet.Id,
                                    EggMode = "hatch_live_prey",
                                    Dlc = c.Dlc,
                                    Label = $"[活体饲料] {c.Name} [{diet.Label}]",
                                    UnitLabel = "只",
                                    OutputPerUnitPerCycle = outputUnits,
                                    InputsPerUnit = inputs,
                                    OutputsPerUnit = lpOutputs,
                                    TilesPerCritter = c.TilesPerCritter,
                                    Priority = lpKey == preferredKey ? 0 : 16
                                });
                            }
                        }
                    }
                }
            }

            return list
                .OrderBy(p => p.Priority)
                .ThenByDescending(p => p.OutputPerUnitPerCycle)
                .ToList();
        }

        public static readonly List<ReverseQuickTarget> QuickTargets = new List<ReverseQuickTarget>
        {
            new ReverseQuickTarget { Label = "氧气 600kg", MaterialId = "oxygen", AmountPerCycle = 600 },
            new ReverseQuickTarget { Label = "浆果糕 8000kcal", MaterialId = "food_kcal", DishId = "berry_sludge", AmountPerCycle = 8000 },
            new ReverseQuickTarget { Label = "钢 1200kg", MaterialId = "steel", AmountPerCycle = 1200 },
            new ReverseQuickTarget { Label = "塑料 300kg", MaterialId = "plastic", AmountPerCycle = 300 },
            new ReverseQuickTarget { Label = "石油 3000kg", MaterialId = "petroleum", AmountPerCycle = 3000 },
            new ReverseQuickTarget { Label = "硫酸 1200kg", MaterialId = "sulfuric_acid", AmountPerCycle = 1200, DlcRequired = "industrial_rev" }
        };

        public static ReverseBalanceResult Solve(
            CatalogRepository catalog,
            string targetMaterialId,
            double targetAmountPerCycle,
            IEnumerable<string> enabledDlcs,
            int maxDepth = 3,
            bool roundUp = true,
            Dictionary<string, string> producerOverrides = null,
            string expandMode = "all",
            bool autoHeatOmelette = false,
            bool amplifyClosedLoop = false)
        {
            var result = new ReverseBalanceResult
            {
                TargetMaterialId = targetMaterialId,
                TargetAmountPerCycle = targetAmountPerCycle,
                MaxDepth = Math.Max(1, Math.Min(5, maxDepth)),
                RoundUp = roundUp,
                AmplifyClosedLoop = amplifyClosedLoop,
                ClosedLoopMultiplier = 1.0
            };

            if (string.IsNullOrEmpty(targetMaterialId) || targetAmountPerCycle <= 0)
                return result;

            var aggregated = new Dictionary<string, AggregatedProducerUnit>();
            var extInputs = new Dictionary<string, double>();
            var totalProduced = new Dictionary<string, double>();
            var totalConsumed = new Dictionary<string, double>();
            var loopFeedbackRatioByMat = new Dictionary<string, double>(StringComparer.Ordinal);
            bool activeRoundUp = roundUp;

            void AddMap(Dictionary<string, double> map, string matId, double amt)
            {
                if (amt <= 0 || string.IsNullOrEmpty(matId)) return;
                map[matId] = map.TryGetValue(matId, out var cur) ? cur + amt : amt;
            }

            bool isPrimaryOnly = string.Equals(expandMode, "primary_only", StringComparison.OrdinalIgnoreCase);

            void Expand(string matId, double needed, int depth, Dictionary<string, double> ancestors, bool defaultExternal)
            {
                if (needed <= 1e-6) return;

                string overrideKey = null;
                if (producerOverrides != null)
                    producerOverrides.TryGetValue(matId, out overrideKey);

                var candidates = FindProducersForMaterial(catalog, matId, enabledDlcs, autoHeatOmelette);

                // When targeting Omelette with auto-heat enabled, redirect bld:electric_grill_omelette to preferred :auto_omelette critter
                if (autoHeatOmelette && depth == 0 && matId == "food_kcal" &&
                    (string.IsNullOrEmpty(overrideKey) || overrideKey == "bld:electric_grill_omelette"))
                {
                    var autoCand = candidates.FirstOrDefault(c => c.Key.EndsWith(":auto_omelette"));
                    if (autoCand != null)
                        overrideKey = autoCand.Key;
                }

                bool hasExplicitProducer = !string.IsNullOrEmpty(overrideKey)
                    && overrideKey != "__external__"
                    && candidates.Any(c => c.Key == overrideKey);

                if (ancestors.TryGetValue(matId, out var ancestorReq))
                {
                    double ratio = ancestorReq > 1e-6 ? needed / ancestorReq : 0;
                    if (!loopFeedbackRatioByMat.TryGetValue(matId, out var prevR) || ratio > prevR)
                        loopFeedbackRatioByMat[matId] = ratio;

                    result.Steps.Add(new ReverseChainStep
                    {
                        Depth = depth,
                        MaterialId = matId,
                        RequiredPerCycle = needed,
                        SelectedKey = "__external__",
                        Candidates = candidates,
                        StoppedReason = "cycle_guard"
                    });
                    AddMap(extInputs, matId, needed);
                    return;
                }

                if (candidates.Count == 0)
                {
                    result.Steps.Add(new ReverseChainStep
                    {
                        Depth = depth,
                        MaterialId = matId,
                        RequiredPerCycle = needed,
                        SelectedKey = "__external__",
                        Candidates = candidates,
                        StoppedReason = "no_producer"
                    });
                    AddMap(extInputs, matId, needed);
                    return;
                }

                if (depth > 0 && overrideKey == "__external__")
                {
                    result.Steps.Add(new ReverseChainStep
                    {
                        Depth = depth,
                        MaterialId = matId,
                        RequiredPerCycle = needed,
                        SelectedKey = "__external__",
                        Candidates = candidates,
                        StoppedReason = "external"
                    });
                    AddMap(extInputs, matId, needed);
                    return;
                }

                if (depth > 0 && defaultExternal && !hasExplicitProducer)
                {
                    result.Steps.Add(new ReverseChainStep
                    {
                        Depth = depth,
                        MaterialId = matId,
                        RequiredPerCycle = needed,
                        SelectedKey = "__external__",
                        Candidates = candidates,
                        StoppedReason = "external"
                    });
                    AddMap(extInputs, matId, needed);
                    return;
                }

                if (depth > 0 && !hasExplicitProducer && IsNaturalLeafMaterial(catalog, matId))
                {
                    result.Steps.Add(new ReverseChainStep
                    {
                        Depth = depth,
                        MaterialId = matId,
                        RequiredPerCycle = needed,
                        SelectedKey = "__external__",
                        Candidates = candidates,
                        StoppedReason = "external"
                    });
                    AddMap(extInputs, matId, needed);
                    return;
                }

                if (depth >= result.MaxDepth && !hasExplicitProducer)
                {
                    result.Steps.Add(new ReverseChainStep
                    {
                        Depth = depth,
                        MaterialId = matId,
                        RequiredPerCycle = needed,
                        SelectedKey = "__external__",
                        Candidates = candidates,
                        StoppedReason = "max_depth"
                    });
                    AddMap(extInputs, matId, needed);
                    return;
                }

                var chosen = hasExplicitProducer
                    ? (candidates.FirstOrDefault(c => c.Key == overrideKey) ?? candidates[0])
                    : candidates[0];
                double exact = needed / chosen.OutputPerUnitPerCycle;
                double applied = activeRoundUp ? Math.Ceiling(exact - 1e-6) : Math.Round(exact, 2);
                if (applied < 1 && activeRoundUp) applied = 1;
                // Buildings can run at partial uptime (e.g. 1 Microbe Musher at 20% uptime for 8 dupes Berry Sludge);
                // propagate exactUnits downstream so rounding up a machine never inflates upstream crops/inputs!
                double downstreamScale = chosen.Kind == "building" ? exact : (activeRoundUp ? applied : exact);
                double actualOut = downstreamScale * chosen.OutputPerUnitPerCycle;
                double? suggestedUptime = chosen.Kind == "building" && applied > 0
                    ? (double?)Math.Min(100.0, Math.Max(1.0, Math.Round((exact / applied) * 100.0, 1)))
                    : null;

                result.Steps.Add(new ReverseChainStep
                {
                    Depth = depth,
                    MaterialId = matId,
                    RequiredPerCycle = needed,
                    SelectedKey = chosen.Key,
                    Candidates = candidates,
                    SelectedProducer = chosen,
                    ExactUnits = exact,
                    AppliedUnits = applied,
                    SuggestedUptimePercent = suggestedUptime,
                    ActualOutputPerCycle = actualOut
                });

                if (!aggregated.TryGetValue(chosen.Key, out var agg))
                {
                    agg = new AggregatedProducerUnit { Candidate = chosen };
                    aggregated[chosen.Key] = agg;
                }
                agg.ExactUnits += exact;
                agg.AppliedUnits += applied;

                var nextAncestors = new Dictionary<string, double>(ancestors, StringComparer.Ordinal)
                {
                    [matId] = needed
                };
                int internalPicked = 0;
                bool isDishRootStep = depth == 0 && matId == "food_kcal" && chosen.Kind == "building";
                foreach (var inp in chosen.InputsPerUnit)
                {
                    double childNeed = inp.AmountPerCycle * downstreamScale;
                    bool forceExt = false;
                    if (isPrimaryOnly)
                    {
                        string childOv = null;
                        if (producerOverrides != null) producerOverrides.TryGetValue(inp.MaterialId, out childOv);
                        var childCands = FindProducersForMaterial(catalog, inp.MaterialId, enabledDlcs, autoHeatOmelette);
                        bool hasChildInternal = !string.IsNullOrEmpty(childOv)
                            && childOv != "__external__"
                            && childCands.Any(c => c.Key == childOv);
                        bool canAutoExpand = !IsNaturalLeafMaterial(catalog, inp.MaterialId)
                            && !nextAncestors.ContainsKey(inp.MaterialId)
                            && childCands.Count > 0;
                        if (hasChildInternal)
                        {
                            forceExt = false;
                        }
                        else if (isDishRootStep && canAutoExpand)
                        {
                            internalPicked++;
                            forceExt = false;
                        }
                        else if (internalPicked == 0 && canAutoExpand)
                        {
                            internalPicked++;
                            forceExt = false;
                        }
                        else
                        {
                            forceExt = true;
                        }
                    }
                    Expand(inp.MaterialId, childNeed, depth + 1, nextAncestors, forceExt);
                }
            }

            if (amplifyClosedLoop)
            {
                activeRoundUp = false;
                Expand(targetMaterialId, targetAmountPerCycle, 0, new Dictionary<string, double>(StringComparer.Ordinal), false);
                if (loopFeedbackRatioByMat.TryGetValue(targetMaterialId, out var rootR) && rootR > 1e-4 && rootR < 0.98)
                {
                    result.ClosedLoopMultiplier = 1.0 / Math.Max(0.02, 1.0 - rootR);
                }
                result.Steps.Clear();
                aggregated.Clear();
                extInputs.Clear();
                loopFeedbackRatioByMat.Clear();
                activeRoundUp = roundUp;
                Expand(targetMaterialId, targetAmountPerCycle * result.ClosedLoopMultiplier, 0, new Dictionary<string, double>(StringComparer.Ordinal), false);
            }
            else
            {
                activeRoundUp = roundUp;
                Expand(targetMaterialId, targetAmountPerCycle, 0, new Dictionary<string, double>(StringComparer.Ordinal), false);
            }

            result.AggregatedUnits = aggregated.Values.ToList();
            foreach (var u in result.AggregatedUnits)
            {
                if (roundUp)
                    u.AppliedUnits = Math.Max(1, Math.Ceiling(u.ExactUnits - 1e-6));
                double effectiveScale = u.Candidate.Kind == "building" ? u.ExactUnits : u.AppliedUnits;
                if (u.Candidate.Kind == "building" && u.AppliedUnits > 0)
                    u.SuggestedUptimePercent = Math.Min(100.0, Math.Max(1.0, Math.Round((u.ExactUnits / u.AppliedUnits) * 100.0, 1)));
                result.NetPowerW -= u.Candidate.PowerW * effectiveScale; // PowerW > 0 is consumption, < 0 is generation
                result.NetHeatKdtu += u.Candidate.HeatKdtu * effectiveScale;
                if (u.Candidate.Kind == "critter")
                    result.TotalCritterTiles += u.Candidate.TilesPerCritter * Math.Ceiling(u.AppliedUnits);
                foreach (var o in u.Candidate.OutputsPerUnit)
                    AddMap(totalProduced, o.MaterialId, o.AmountPerCycle * effectiveScale);
                foreach (var inp in u.Candidate.InputsPerUnit)
                    AddMap(totalConsumed, inp.MaterialId, inp.AmountPerCycle * effectiveScale);
            }

            var allMats = new HashSet<string>(totalProduced.Keys);
            allMats.UnionWith(totalConsumed.Keys);
            var postExtInputs = new List<ResourceFlow>();
            foreach (var matId in allMats)
            {
                double p = totalProduced.TryGetValue(matId, out var pv) ? pv : 0;
                double c = totalConsumed.TryGetValue(matId, out var cv) ? cv : 0;
                if (p - c > 0.001)
                    result.NetOutputs.Add(new ResourceFlow { MaterialId = matId, AmountPerCycle = p - c });
                else if (c - p > 0.001)
                    postExtInputs.Add(new ResourceFlow { MaterialId = matId, AmountPerCycle = c - p });
            }
            result.ExternalInputs = postExtInputs.OrderByDescending(f => f.AmountPerCycle).ToList();
            result.NetOutputs = result.NetOutputs.OrderByDescending(f => f.AmountPerCycle).ToList();

            return result;
        }

        public static int ApplyToModule(
            CatalogRepository catalog,
            UserCustomModule mod,
            ReverseBalanceResult result,
            IEnumerable<string> enabledDlcs,
            bool replaceExisting = false)
        {
            if (mod == null || result == null || result.AggregatedUnits.Count == 0)
                return 0;

            if (replaceExisting)
            {
                mod.Buildings.Clear();
                mod.Critters.Clear();
                mod.Plants.Clear();
            }

            var bldMap = catalog.GetActiveBuildingMap(enabledDlcs);
            int addedCount = 0;
            long ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

            var chosenPreyByGroup = new Dictionary<string, string>(StringComparer.Ordinal);
            if (result.Steps != null)
            {
                foreach (var st in result.Steps)
                {
                    string grp = LivePredationResolver.ParseGroupFromMaterialId(st.MaterialId);
                    if (!string.IsNullOrEmpty(grp) && st.SelectedProducer?.Kind == "critter")
                        chosenPreyByGroup[grp] = st.SelectedProducer.EntityId;
                }
            }

            foreach (var unit in result.AggregatedUnits)
            {
                var c = unit.Candidate;
                double cnt = Math.Max(1, Math.Ceiling(unit.AppliedUnits - 1e-6));

                if (c.Kind == "building")
                {
                    bldMap.TryGetValue(c.EntityId, out var spec);
                    double uptimePct = unit.SuggestedUptimePercent.HasValue
                        ? Math.Min(100.0, Math.Max(1.0, Math.Round(unit.SuggestedUptimePercent.Value, 1)))
                        : (spec != null ? Math.Round(spec.DefaultUptime * 100) : 100);
                    var existing = mod.Buildings.FirstOrDefault(b => b.BuildingId == c.EntityId);
                    if (existing != null)
                    {
                        existing.Count += cnt;
                    }
                    else
                    {
                        var drivingStep = result.Steps?.FirstOrDefault(st => st.SelectedKey == c.Key);
                        bool bindStochasticDemand = c.IsStochastic && drivingStep != null && !string.IsNullOrEmpty(drivingStep.MaterialId);
                        mod.Buildings.Add(new BuildingEntry
                        {
                            InstanceId = $"ub-{ts}-{addedCount}-{c.EntityId}",
                            BuildingId = c.EntityId,
                            Count = cnt,
                            UptimePercent = uptimePct,
                            AutoDutyBasis = bindStochasticDemand ? "demand" : null,
                            AutoDutyMaterialId = bindStochasticDemand ? drivingStep.MaterialId : null,
                            SupportEnabled = false,
                            SupportStacks = 1
                        });
                    }
                    addedCount++;
                }
                else if (c.Kind == "critter")
                {
                    string eggMode = string.IsNullOrEmpty(c.EggMode) ? "hatch_meat" : c.EggMode;
                    string chosenPrey = null;
                    if (catalog.Critters.TryGetValue(c.EntityId ?? "", out var crtSpec))
                    {
                        var dietObj = crtSpec.Diets?.FirstOrDefault(d => d.Id == c.DietId);
                        if (dietObj?.LivePrey != null && !string.IsNullOrEmpty(dietObj.LivePrey.PreyGroup))
                            chosenPreyByGroup.TryGetValue(dietObj.LivePrey.PreyGroup, out chosenPrey);
                    }
                    var existing = mod.Critters.FirstOrDefault(x => x.CritterId == c.EntityId && x.DietId == c.DietId && (x.EggMode ?? "hatch_meat") == eggMode);
                    if (existing != null)
                    {
                        existing.Count += cnt;
                        if (!string.IsNullOrEmpty(chosenPrey)) existing.PreferredPreyCritterId = chosenPrey;
                    }
                    else
                    {
                        mod.Critters.Add(new ModuleCritterItem
                        {
                            Uid = $"uc-{ts}-{addedCount}-{c.EntityId}",
                            CritterId = c.EntityId,
                            DietId = c.DietId,
                            Count = cnt,
                            TameHappy = true,
                            AquaticGroomed = true,
                            EggMode = eggMode,
                            SeaquineMilkMode = c.EntityId == "seaquine" ? "sustain_milk" : null,
                            PreferredPreyCritterId = chosenPrey
                        });
                    }
                    addedCount++;
                }
                else if (c.Kind == "plant")
                {
                    string chosenPrey = null;
                    if (catalog.Plants.TryGetValue(c.EntityId ?? "", out var pltSpec) &&
                        pltSpec.LivePrey != null && !string.IsNullOrEmpty(pltSpec.LivePrey.PreyGroup))
                    {
                        chosenPreyByGroup.TryGetValue(pltSpec.LivePrey.PreyGroup, out chosenPrey);
                    }
                    var existing = mod.Plants.FirstOrDefault(x => x.PlantId == c.EntityId && x.Wild == c.IsWildOnly);
                    if (existing != null)
                    {
                        existing.Count += cnt;
                        if (!string.IsNullOrEmpty(chosenPrey)) existing.PreferredPreyCritterId = chosenPrey;
                    }
                    else
                    {
                        mod.Plants.Add(new ModulePlantItem
                        {
                            Uid = $"up-{ts}-{addedCount}-{c.EntityId}",
                            PlantId = c.EntityId,
                            Count = cnt,
                            Wild = c.IsWildOnly,
                            FlowerPot = false,
                            FarmerTouch = false,
                            PreferredPreyCritterId = chosenPrey
                        });
                    }
                    addedCount++;
                }
            }

            return addedCount;
        }
    }
}
