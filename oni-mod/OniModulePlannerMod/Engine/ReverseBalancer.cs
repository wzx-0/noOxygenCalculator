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
        public double ActualOutputPerCycle { get; set; }
        public string StoppedReason { get; set; } // external | max_depth | cycle_guard | no_producer
    }

    public class ReverseQuickTarget
    {
        public string Label { get; set; }
        public string MaterialId { get; set; }
        public double AmountPerCycle { get; set; }
        public string DlcRequired { get; set; }
    }

    public class AggregatedProducerUnit
    {
        public ProducerCandidate Candidate { get; set; }
        public double ExactUnits { get; set; }
        public double AppliedUnits { get; set; }
    }

    public class ReverseBalanceResult
    {
        public string TargetMaterialId { get; set; }
        public double TargetAmountPerCycle { get; set; }
        public int MaxDepth { get; set; }
        public bool RoundUp { get; set; }
        public List<ReverseChainStep> Steps { get; set; } = new List<ReverseChainStep>();
        public List<AggregatedProducerUnit> AggregatedUnits { get; set; } = new List<AggregatedProducerUnit>();
        public List<ResourceFlow> ExternalInputs { get; set; } = new List<ResourceFlow>();
        public List<ResourceFlow> NetOutputs { get; set; } = new List<ResourceFlow>();
        public double NetPowerW { get; set; }
        public double NetHeatKdtu { get; set; }
        public double TotalCritterTiles { get; set; }
    }

    public static class ReverseBalancer
    {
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
            { "nori", "plt:plant_aquatic_kelp" },
            { "amber", "plt:plant_lura" },
            { "resin", "bld:emulsifier_amber_resin" },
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
            { "resin", "bld:ir_expeller_press_amber" }
        };

        private static readonly HashSet<string> NaturalLeafMaterials = new HashSet<string>
        {
            "water", "polluted_water", "salt_water", "brine", "polluted_brine",
            "sandstone", "igneous_rock", "granite", "sedimentary_rock", "abyssalite",
            "iron_ore", "copper_ore", "gold_amalgam", "aluminum_ore", "cobalt_ore",
            "wolframite", "uranium_ore", "cinnabar_ore", "nickel_ore", "graphite",
            "niobium", "regolith", "snow", "ice", "carbon_dioxide", "chlorine",
            "natural_gas", "sulfur"
        };

        public static List<ProducerCandidate> FindProducersForMaterial(
            CatalogRepository catalog,
            string materialId,
            IEnumerable<string> enabledDlcs)
        {
            var dlcSet = new HashSet<string>(enabledDlcs ?? new[] { "base" });
            dlcSet.Add("base");
            bool hasIr = catalog.IsIndustrialRevEnabled(dlcSet);

            string preferredKey = null;
            if (hasIr && IrPreferredOverrides.TryGetValue(materialId, out var irPref))
                preferredKey = irPref;
            else if (PreferredProducerByMaterial.TryGetValue(materialId, out var basePref))
                preferredKey = basePref;

            var list = new List<ProducerCandidate>();

            // 1. Buildings
            foreach (var b in catalog.GetActiveBuildings(dlcSet))
            {
                if (b.Outputs == null) continue;
                var match = b.Outputs.FirstOrDefault(o => o.MaterialId == materialId && o.AmountPerCycle > 0);
                if (match == null) continue;
                string key = $"bld:{b.Id}";
                list.Add(new ProducerCandidate
                {
                    Key = key,
                    Kind = "building",
                    EntityId = b.Id,
                    Dlc = b.Dlc,
                    Label = b.Name,
                    UnitLabel = "台",
                    OutputPerUnitPerCycle = match.AmountPerCycle,
                    InputsPerUnit = b.Inputs != null ? b.Inputs.ToList() : new List<ResourceFlow>(),
                    OutputsPerUnit = b.Outputs.ToList(),
                    PowerW = b.PowerW,
                    HeatKdtu = b.HeatKdtu,
                    Priority = key == preferredKey ? 0 : (b.Category == "thermal_phase" ? 25 : 10)
                });
            }

            // 2. Plants
            foreach (var p in catalog.GetActivePlants(dlcSet))
            {
                if (p.Outputs == null) continue;
                var match = p.Outputs.FirstOrDefault(o => o.MaterialId == materialId && o.AmountPerCycle > 0);
                if (match == null) continue;
                string key = $"plt:{p.Id}";
                var inputs = p.WildOnly ? new List<ResourceFlow>() : (p.Inputs != null ? p.Inputs.ToList() : new List<ResourceFlow>());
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
            foreach (var c in catalog.GetActiveCritters(dlcSet))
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
                    if (effEggs > 0 && c.MeatKgPerDeath > 0)
                    {
                        string meatId = c.MeatType == "pacu_fillet" ? "pacu_fillet"
                            : c.MeatType == "tough_meat" ? "tough_meat" : "meat";
                        outputs.Add(new ResourceFlow { MaterialId = meatId, AmountPerCycle = effEggs * c.MeatKgPerDeath });
                    }
                    if (effEggs > 0 && c.EggShellKgPerEgg > 0)
                    {
                        outputs.Add(new ResourceFlow { MaterialId = "egg_shell", AmountPerCycle = effEggs * c.EggShellKgPerEgg });
                    }

                    var matchedOut = outputs.Where(o => o.MaterialId == materialId && o.AmountPerCycle > 0).ToList();
                    if (matchedOut.Count == 0) continue;

                    double totalOut = matchedOut.Sum(o => o.AmountPerCycle);
                    string key = $"crt:{c.Id}:{diet.Id}";
                    var inputs = new List<ResourceFlow>();
                    if (diet.Input != null && diet.Input.AmountPerCycle > 0)
                        inputs.Add(diet.Input);
                    if (diet.LivePlant?.PlantFertilizer != null && diet.LivePlant.DomesticPerCritter > 0)
                    {
                        double amt = diet.LivePlant.PlantFertilizer.AmountPerCycle * diet.LivePlant.DomesticPerCritter;
                        if (amt > 0)
                            inputs.Add(new ResourceFlow { MaterialId = diet.LivePlant.PlantFertilizer.MaterialId, AmountPerCycle = amt });
                    }

                    list.Add(new ProducerCandidate
                    {
                        Key = key,
                        Kind = "critter",
                        EntityId = c.Id,
                        DietId = diet.Id,
                        Dlc = c.Dlc,
                        Label = $"{c.Name} [{diet.Label}]",
                        UnitLabel = "只",
                        OutputPerUnitPerCycle = totalOut,
                        InputsPerUnit = inputs,
                        OutputsPerUnit = outputs,
                        TilesPerCritter = c.TilesPerCritter,
                        Priority = key == preferredKey ? 0 : 20
                    });
                }
            }

            return list
                .OrderBy(p => p.Priority)
                .ThenByDescending(p => p.OutputPerUnitPerCycle)
                .ToList();
        }

        public static readonly List<ReverseQuickTarget> QuickTargets = new List<ReverseQuickTarget>
        {
            new ReverseQuickTarget { Label = "氧气 1200kg", MaterialId = "oxygen", AmountPerCycle = 1200 },
            new ReverseQuickTarget { Label = "精钢 1500kg", MaterialId = "steel", AmountPerCycle = 1500 },
            new ReverseQuickTarget { Label = "塑料 300kg", MaterialId = "plastic", AmountPerCycle = 300 },
            new ReverseQuickTarget { Label = "胶合板 400kg", MaterialId = "plywood", AmountPerCycle = 400 },
            new ReverseQuickTarget { Label = "陶瓷 1500kg", MaterialId = "ceramic", AmountPerCycle = 1500 },
            new ReverseQuickTarget { Label = "导热质 1500kg", MaterialId = "thermium", AmountPerCycle = 1500 },
            new ReverseQuickTarget { Label = "液氧 600kg", MaterialId = "liquid_oxygen", AmountPerCycle = 600 },
            new ReverseQuickTarget { Label = "鱼子酱 60kg", MaterialId = "caviar", AmountPerCycle = 60, DlcRequired = "aquatic" },
            new ReverseQuickTarget { Label = "橡胶 300kg", MaterialId = "rubber", AmountPerCycle = 300, DlcRequired = "aquatic" },
            new ReverseQuickTarget { Label = "人造纤维 12份", MaterialId = "rayon_fiber", AmountPerCycle = 12, DlcRequired = "industrial_rev" },
            new ReverseQuickTarget { Label = "碳纤维 3000kg", MaterialId = "carbon_fiber", AmountPerCycle = 3000, DlcRequired = "industrial_rev" },
            new ReverseQuickTarget { Label = "硝酸 720kg", MaterialId = "nitric_acid", AmountPerCycle = 720, DlcRequired = "industrial_rev" },
            new ReverseQuickTarget { Label = "生物柴油 1020kg", MaterialId = "biodiesel", AmountPerCycle = 1020, DlcRequired = "industrial_rev" }
        };

        public static ReverseBalanceResult Solve(
            CatalogRepository catalog,
            string targetMaterialId,
            double targetAmountPerCycle,
            IEnumerable<string> enabledDlcs,
            int maxDepth = 3,
            bool roundUp = true,
            Dictionary<string, string> producerOverrides = null,
            string expandMode = "all")
        {
            var result = new ReverseBalanceResult
            {
                TargetMaterialId = targetMaterialId,
                TargetAmountPerCycle = targetAmountPerCycle,
                MaxDepth = Math.Max(1, Math.Min(5, maxDepth)),
                RoundUp = roundUp
            };

            if (string.IsNullOrEmpty(targetMaterialId) || targetAmountPerCycle <= 0)
                return result;

            var aggregated = new Dictionary<string, AggregatedProducerUnit>();
            var extInputs = new Dictionary<string, double>();
            var totalProduced = new Dictionary<string, double>();
            var totalConsumed = new Dictionary<string, double>();

            void AddMap(Dictionary<string, double> map, string matId, double amt)
            {
                if (amt <= 0 || string.IsNullOrEmpty(matId)) return;
                map[matId] = map.TryGetValue(matId, out var cur) ? cur + amt : amt;
            }

            bool isPrimaryOnly = string.Equals(expandMode, "primary_only", StringComparison.OrdinalIgnoreCase);

            void Expand(string matId, double needed, int depth, HashSet<string> ancestors, bool defaultExternal)
            {
                if (needed <= 1e-6) return;

                string overrideKey = null;
                if (producerOverrides != null)
                    producerOverrides.TryGetValue(matId, out overrideKey);

                var candidates = FindProducersForMaterial(catalog, matId, enabledDlcs);
                bool hasExplicitProducer = !string.IsNullOrEmpty(overrideKey)
                    && overrideKey != "__external__"
                    && candidates.Any(c => c.Key == overrideKey);

                if (ancestors.Contains(matId))
                {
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

                if (depth > 0 && !hasExplicitProducer && NaturalLeafMaterials.Contains(matId))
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
                double applied = roundUp ? Math.Ceiling(exact - 1e-6) : Math.Round(exact, 2);
                if (applied < 1 && roundUp) applied = 1;
                double actualOut = applied * chosen.OutputPerUnitPerCycle;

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
                    ActualOutputPerCycle = actualOut
                });

                if (!aggregated.TryGetValue(chosen.Key, out var agg))
                {
                    agg = new AggregatedProducerUnit { Candidate = chosen };
                    aggregated[chosen.Key] = agg;
                }
                agg.ExactUnits += exact;
                agg.AppliedUnits += applied;

                var nextAncestors = new HashSet<string>(ancestors) { matId };
                int internalPicked = 0;
                foreach (var inp in chosen.InputsPerUnit)
                {
                    double childNeed = inp.AmountPerCycle * applied;
                    bool forceExt = false;
                    if (isPrimaryOnly)
                    {
                        string childOv = null;
                        if (producerOverrides != null) producerOverrides.TryGetValue(inp.MaterialId, out childOv);
                        var childCands = FindProducersForMaterial(catalog, inp.MaterialId, enabledDlcs);
                        bool hasChildInternal = !string.IsNullOrEmpty(childOv)
                            && childOv != "__external__"
                            && childCands.Any(c => c.Key == childOv);
                        bool canAutoExpand = !NaturalLeafMaterials.Contains(inp.MaterialId)
                            && !nextAncestors.Contains(inp.MaterialId)
                            && childCands.Count > 0;
                        if (hasChildInternal)
                        {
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

            Expand(targetMaterialId, targetAmountPerCycle, 0, new HashSet<string>(), false);

            result.AggregatedUnits = aggregated.Values.ToList();
            foreach (var u in result.AggregatedUnits)
            {
                if (roundUp)
                    u.AppliedUnits = Math.Max(1, Math.Ceiling(u.ExactUnits - 1e-6));
                result.NetPowerW -= u.Candidate.PowerW * u.AppliedUnits; // PowerW > 0 is consumption, < 0 is generation
                result.NetHeatKdtu += u.Candidate.HeatKdtu * u.AppliedUnits;
                if (u.Candidate.Kind == "critter")
                    result.TotalCritterTiles += u.Candidate.TilesPerCritter * Math.Ceiling(u.AppliedUnits);
                foreach (var o in u.Candidate.OutputsPerUnit)
                    AddMap(totalProduced, o.MaterialId, o.AmountPerCycle * u.AppliedUnits);
                foreach (var inp in u.Candidate.InputsPerUnit)
                    AddMap(totalConsumed, inp.MaterialId, inp.AmountPerCycle * u.AppliedUnits);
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

            foreach (var unit in result.AggregatedUnits)
            {
                var c = unit.Candidate;
                double cnt = Math.Max(1, Math.Ceiling(unit.AppliedUnits - 1e-6));

                if (c.Kind == "building")
                {
                    var existing = mod.Buildings.FirstOrDefault(b => b.BuildingId == c.EntityId);
                    if (existing != null)
                    {
                        existing.Count += cnt;
                    }
                    else
                    {
                        bldMap.TryGetValue(c.EntityId, out var spec);
                        mod.Buildings.Add(new BuildingEntry
                        {
                            InstanceId = $"ub-{ts}-{addedCount}-{c.EntityId}",
                            BuildingId = c.EntityId,
                            Count = cnt,
                            UptimePercent = spec != null ? Math.Round(spec.DefaultUptime * 100) : 100,
                            SupportEnabled = false,
                            SupportStacks = 1
                        });
                    }
                    addedCount++;
                }
                else if (c.Kind == "critter")
                {
                    var existing = mod.Critters.FirstOrDefault(x => x.CritterId == c.EntityId && x.DietId == c.DietId);
                    if (existing != null)
                    {
                        existing.Count += cnt;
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
                            EggMode = "hatch_meat",
                            SeaquineMilkMode = c.EntityId == "seaquine" ? "sustain_milk" : null
                        });
                    }
                    addedCount++;
                }
                else if (c.Kind == "plant")
                {
                    var existing = mod.Plants.FirstOrDefault(x => x.PlantId == c.EntityId && x.Wild == c.IsWildOnly);
                    if (existing != null)
                    {
                        existing.Count += cnt;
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
                            FarmerTouch = false
                        });
                    }
                    addedCount++;
                }
            }

            return addedCount;
        }
    }
}
