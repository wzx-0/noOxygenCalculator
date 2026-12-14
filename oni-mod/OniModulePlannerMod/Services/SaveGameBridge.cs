using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using HarmonyLib;
using OniModulePlannerMod.Engine;
using OniModulePlannerMod.Models;
using PeterHan.PLib.Core;
using UnityEngine;

namespace OniModulePlannerMod.Services
{
    public static class SaveGameBridge
    {
        public enum CritterScanClass
        {
            RealRanch = 0,
            FreeRangeOverflow = 1,
            Wild = 2
        }

        public sealed class ScannedBuildingItem
        {
            public BuildingEntry Entry { get; set; }
            public int LiveActiveCount { get; set; }
            public int LiveDisabledCount { get; set; }
            public double EstimatedUptimePct { get; set; } = 100;
            public string UptimeSource { get; set; } = "Default"; // LiveDisabled | FlowEstimate | LiveActive | Default
            public string UptimeHint { get; set; } = "";
            public bool UseAutoDuty { get; set; }
        }

        public sealed class ScannedCritterItem
        {
            public RanchEntry Entry { get; set; }
            public CritterScanClass Classification { get; set; } = CritterScanClass.RealRanch;
            public string EvidenceLabel { get; set; } = "";
            public int RoomCount { get; set; }
            public int? SensorOrDropOffLimit { get; set; }
            public bool DefaultSelected => Classification == CritterScanClass.RealRanch;
        }

        public sealed class SaveScanSnapshot
        {
            public bool IsRegionScan { get; set; }
            public int RegionMinX { get; set; }
            public int RegionMaxX { get; set; }
            public int RegionMinY { get; set; }
            public int RegionMaxY { get; set; }
            public int RegionWidth => IsRegionScan ? Math.Max(1, RegionMaxX - RegionMinX + 1) : 0;
            public int RegionHeight => IsRegionScan ? Math.Max(1, RegionMaxY - RegionMinY + 1) : 0;
            public string SuggestedModuleName { get; set; }
            public string SuggestedDomain { get; set; } = "industrial";

            public int NormalDupes { get; set; }
            public int BionicDupes { get; set; }
            public int Flydos { get; set; }

            public List<BuildingEntry> Buildings { get; set; } = new List<BuildingEntry>();
            public List<ScannedBuildingItem> ScannedBuildings { get; set; } = new List<ScannedBuildingItem>();
            public List<RanchEntry> Ranches { get; set; } = new List<RanchEntry>();
            public List<ScannedCritterItem> ScannedCritters { get; set; } = new List<ScannedCritterItem>();
            public List<PlantEntry> Plants { get; set; } = new List<PlantEntry>();
            public List<GeyserInstance> Geysers { get; set; } = new List<GeyserInstance>();
            public List<string> UnknownPlantPrefabs { get; set; } = new List<string>();
            public List<string> UnknownBuildingPrefabs { get; set; } = new List<string>();
            public List<string> UnknownCritterPrefabs { get; set; } = new List<string>();
        }

        private static readonly Dictionary<string, string> OnGameGeyserIdMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            { "steam", "cool_steam_vent" },
            { "hot_steam", "steam_vent" },
            { "hot_water", "water_geyser" },
            { "slush_water", "cool_slush_geyser" },
            { "slush_salt_water", "cool_salt_slush_geyser" },
            { "filthy_water", "polluted_water_vent" },
            { "salt_water", "salt_water_geyser" },
            { "methane", "natural_gas_geyser" },
            { "hot_hydrogen", "hydrogen_vent" },
            { "chlorine_gas", "chlorine_gas_vent" },
            { "hot_po2", "hot_po2_vent" },
            { "slimy_po2", "infectious_po2_vent" },
            { "hot_co2", "co2_vent" },
            { "liquid_co2", "co2_geyser" },
            { "small_volcano", "minor_volcano" },
            { "big_volcano", "major_volcano" },
            { "molten_copper", "copper_volcano" },
            { "molten_gold", "gold_volcano" },
            { "molten_iron", "iron_volcano" },
            { "molten_cobalt", "cobalt_volcano" },
            { "molten_aluminum", "aluminum_volcano" },
            { "molten_tungsten", "tungsten_volcano" },
            { "molten_niobium", "niobium_volcano" },
            { "molten_nickel", "nickel_volcano" },
            { "chlorine_gas_cool", "cool_chlorine_gas_vent" },
            { "oil_drip", "leaky_oil_fissure" },
            { "liquid_sulfur", "sulfur_geyser" }
        };

        private static readonly Dictionary<string, string> OnGameBuildingIdMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            { "Electrolyzer", "electrolyzer" },
            { "RustDeoxidizer", "rust_deoxidizer" },
            { "MineralDeoxidizer", "oxygen_diffuser" },
            { "AlgaeHabitat", "algae_terrarium" },
            { "AirFilter", "deodorizer" },
            { "SublimationStation", "sublimation_station" },
            { "CO2Scrubber", "carbon_skimmer" },
            { "WaterPurifier", "water_sieve" },
            { "Desalinator", "desalinator" },
            { "HydrogenGenerator", "hydrogen_generator" },
            { "Generator", "coal_generator" },
            { "MethaneGenerator", "natural_gas_generator" },
            { "PetroleumGenerator", "petroleum_generator" },
            { "WoodGasGenerator", "wood_burner" },
            { "PeatGenerator", "peat_burner" },
            { "BiodieselGenerator", "biodiesel_generator" },
            { "SteamTurbine2", "steam_turbine" },
            { "TidalTurbine", "tidal_turbine" },
            { "SolarPanel", "solar_panel" },
            { "ManualGenerator", "manual_generator" },
            { "OilWellCap", "oil_well" },
            { "OilRefinery", "oil_refinery" },
            { "Polymerizer", "polymer_press" },
            { "EthanolDistillery", "ethanol_distiller" },
            { "MilkPress", "plant_pulverizer_phyto" },
            { "PlantPulverizer", "plant_pulverizer_phyto" },
            { "MilkFatSeparator", "ovolene_processor" },
            { "MilkSeparator", "ovolene_processor" },
            { "OvoleneProcessor", "ovolene_processor" },
            { "Emulsifier", "emulsifier_biodiesel" },
            { "PlywoodPress", "plywood_press" },
            { "Vulcanizer", "vulcanizer_rubber" },
            { "LiquidConditioner", "thermo_aquatuner" },
            { "AirConditioner", "thermo_regulator" },
            { "LiquidHeater", "liquid_tepidizer" },
            { "SpaceHeater", "space_heater" },
            { "Campfire", "wood_heater" },
            { "IceMachine", "ice_maker" },
            { "IceKettle", "ice_kettle" },
            { "MassiveHeatSink", "aetn" },
            { "GasPump", "gas_pump" },
            { "GasMiniPump", "mini_gas_pump" },
            { "LiquidPump", "liquid_pump" },
            { "LiquidMiniPump", "mini_liquid_pump" },
            { "SolidTransferArm", "auto_sweeper" },
            { "SolidConduitInbox", "conveyor_loader" },
            { "SolidConduitOutbox", "conveyor_receptacle" },
            { "AutoMiner", "robo_miner" },
            { "GasFilter", "gas_filter" },
            { "LiquidFilter", "liquid_filter" },
            { "SolidFilter", "solid_filter" },
            { "GasLogicValve", "gas_shutoff" },
            { "LiquidLogicValve", "liquid_shutoff" },
            { "Kiln", "kiln_ceramic" },
            { "GlassForge", "glass_forge" },
            { "MetalRefinery", "metal_refinery_iron" },
            { "RockCrusher", "rock_crusher_sand" },
            { "OxyliteRefinery", "oxylite_refinery" },
            { "Chlorinator", "bleach_stone_hopper" },
            { "UraniumCentrifuge", "uranium_centrifuge" },
            { "NuclearReactor", "research_reactor" },
            { "HighEnergyParticleSpawner", "radbolt_generator" },
            { "SupermaterialRefinery", "molecular_forge_super_coolant" },
            { "DiamondPress", "diamond_press" },
            { "SludgePress", "sludge_press" },
            { "FertilizerMaker", "fertilizer_synthesizer" },
            { "AlgaeDistillery", "algae_distiller" },
            { "Compost", "compost" },
            { "GeoTuner", "geotuner" },
            { "CookingStation", "electric_grill" },
            { "GourmetCookingStation", "gas_range" },
            { "MicrobeMusher", "microbe_musher_berry_sludge" },
            { "Smoker", "prehistoric_smoker" },
            { "SushiBar", "sushi_bar" },
            { "EggCracker", "egg_cracker" },
            { "EggIncubator", "incubator" },
            { "SpiceGrinder", "spice_grinder_freshener" },
            { "FoodDehydrator", "dehydrator" },
            { "FoodRehydrator", "rehydrator" },
            { "Refrigerator", "refrigerator" },
            { "Apothecary", "apothecary_curative" },
            { "ClothingFabricator", "textile_loom" },
            { "SuitFabricator", "exosuit_forge_atmo" },
            { "ResearchCenter", "research_station" },
            { "AdvancedResearchCenter", "super_computer" },
            { "CosmicResearchCenter", "virtual_planetarium" },
            { "NuclearResearchCenter", "materials_study_terminal" },
            { "DataMiner", "data_miner" },
            { "MercuryCeilingLight", "mercury_ceiling_light" },
            { "RadiationLight", "radiation_lamp" },
            { "CraftingTable", "crafting_table_metal_power_bank" },
            { "PowerBankCharger", "power_bank_charger" },
            { "LubricationStation", "lubrication_station" },
            { "GunkEmptier", "gunk_extractor" },
            { "FlushToilet", "lavatory" },
            { "WashSink", "sink" },
            { "Shower", "shower" },
            { "Outhouse", "outhouse" },
            { "HandSanitizer", "hand_sanitizer" },
            { "OreScrubber", "ore_scrubber" },
            { "AquaticGroomingStation", "aquatic_grooming_station" },
            { "AquaticShearingStation", "aquatic_shearing_station" },
            { "AquaticMilkingStation", "aquatic_milking_station" },
            { "MarineDrill", "marine_drill" }
        };

        // Verified against wiki/data/critters.json + base/DLC game Prefab IDs
        private static readonly Dictionary<string, string> OnGameCritterIdMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            { "Hatch", "hatch" },
            { "HatchHard", "stone_hatch" },
            { "HatchVeggie", "sage_hatch" },
            { "HatchMetal", "smooth_hatch" },
            { "Drecko", "drecko" },
            { "DreckoPlastic", "glossy_drecko" },
            { "Pacu", "pacu" },
            { "PacuTropical", "tropical_pacu" },
            { "PacuCleaner", "gulp_fish" },
            { "Puft", "puft" },
            { "PuftAlpha", "puft_prince" },
            { "PuftOxylite", "dense_puft" },
            { "PuftBleachstone", "squeaky_puft" },
            { "OilFloater", "slickster" },
            { "Oilfloater", "slickster" },
            { "OilFloaterHighTemp", "molten_slickster" },
            { "OilfloaterHighTemp", "molten_slickster" },
            { "OilFloaterDecor", "longhair_slickster" },
            { "OilfloaterDecor", "longhair_slickster" },
            { "Squirrel", "pip" },
            { "SquirrelHug", "cuddle_pip" },
            { "SquirrelAquatic", "merpip" },
            { "Merpip", "merpip" },
            { "Mole", "shove_vole" },
            { "MoleDelicacy", "delecta_vole" },
            { "Crab", "pokeshell" },
            { "CrabWood", "oakshell" },
            { "CrabFreshWater", "sanishell" },
            { "DivergentBeetle", "sweetle" },
            { "DivergentWorm", "grubgrub" },
            { "Staterpillar", "plug_slug" },
            { "StaterpillarGas", "smog_slug" },
            { "StaterpillarLiquid", "sponge_slug" },
            { "LightBug", "shine_bug" },
            { "LightBugOrange", "sun_bug" },
            { "LightBugPurple", "royal_bug" },
            { "LightBugPink", "coral_bug" },
            { "LightBugBlue", "azure_bug" },
            { "LightBugBlack", "abyss_bug" },
            { "LightBugCrystal", "radiant_bug" },
            { "Moo", "gassy_moo" },
            { "DieselMoo", "husky_moo" },
            { "Bee", "beeta" },
            { "BeeHive", "beeta" },
            { "Glom", "morb" },
            { "WoodDeer", "flox" },
            { "GlassDeer", "shatter_flox" },
            { "IceBelly", "bammoth" },
            { "GoldBelly", "regal_bammoth" },
            { "Seal", "spigot_seal" },
            { "Stego", "lumb" },
            { "SpinyStego", "lumb" },
            { "AlgaeStego", "leafy_lumb" },
            { "PrehistoricPacu", "jawbo" },
            { "Raptor", "rhex" },
            { "Chameleon", "dartle" },
            { "Butterfly", "mimika" },
            { "Mosquito", "gnit" },
            // Aquatic DLC (DLC5) exact ONI Prefab IDs
            { "Snail", "slogo" },
            { "Slogo", "slogo" },
            { "SnailIron", "glidgo" },
            { "Gildgo", "glidgo" },
            { "Glidgo", "glidgo" },
            { "PufferFish", "blowter" },
            { "Blowter", "blowter" },
            { "ParrotFish", "beakon" },
            { "Beakon", "beakon" },
            { "SeaHorse", "seaquine" },
            { "Seaquine", "seaquine" },
            { "Kelpole", "kelpole" },
            { "SeaTurtle", "orehull" },
            { "Orehull", "orehull" },
            { "Squid", "glo_squid" },
            { "GloSquid", "glo_squid" }
        };

        // Verified against wiki/data/plants.json + base/DLC game Prefab IDs
        private static readonly Dictionary<string, string> OnGamePlantIdMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            { "BasicSingleHarvestPlant", "plant_mealwood" },
            { "PrickleFlower", "plant_bristle_blossom" },
            { "MushroomPlant", "plant_dusk_cap" },
            { "ColdWheat", "plant_sleet_wheat" },
            { "SpiceVine", "plant_pincha_pepper" },
            { "BeanPlant", "plant_nosh_sprout" },
            { "SeaLettuce", "plant_waterweed" },
            { "SwampLily", "plant_balm_lily" },
            { "BasicFabricPlant", "plant_thimble_reed" },
            { "ForestTree", "plant_arbor_tree" },
            { "Oxyfern", "plant_oxyfern" },
            { "SaltPlant", "plant_dasha_saltvine" },
            { "GasGrass", "plant_gas_grass" },
            { "ColdBreather", "plant_wheezewort" },
            { "SwampHarvestPlant", "plant_bog_bucket" },
            { "WormPlant", "plant_grubfruit" },
            { "SuperWormPlant", "plant_grubfruit" },
            { "CritterTrapPlant", "plant_saturn_critter_trap" },
            { "BlueGrass", "plant_alveo_vera" },
            { "SpaceTree", "plant_bonbon_tree" },
            { "CarrotPlant", "plant_plume_squash" },
            { "HardSkinBerryPlant", "plant_pikeapple_bush" },
            { "IceFlower", "plant_sherberry" },
            { "SherberryPlant", "plant_sherberry" },
            { "VineMother", "plant_ovagro_vine" },
            { "KelpPlant", "plant_seakomb" },
            { "FlyTrapPlant", "plant_lura" },
            { "DewDripperPlant", "plant_dewdripper" },
            { "Dinofern", "plant_megafrond" },
            { "GardenFoodPlant", "plant_sweatcorn" },
            { "CactusPlant", "plant_snactus" },
            { "SnactusPlant", "plant_snactus" },
            { "ButterflyPlant", "plant_mimika_bud" },
            // Aquatic DLC (DLC5) exact ONI Prefab IDs
            { "SeaTree", "plant_aquatic_kelp" },
            { "TowerKelp", "plant_aquatic_kelp" },
            { "AquaticKelp", "plant_aquatic_kelp" },
            { "DewPalm", "plant_gum_palm" },
            { "GumPalm", "plant_gum_palm" },
            { "GumTree", "plant_gum_palm" },
            { "SaltySticksPlant", "plant_sodicane" },
            { "Sodicane", "plant_sodicane" },
            { "SaltCane", "plant_sodicane" },
            { "MusselSprout", "plant_mussel_sprout" },
            { "OxyCoral", "plant_flue_coral" },
            { "FlueCoral", "plant_flue_coral" },
            { "PlanktonCoral", "plant_starnacle" },
            { "Starnacle", "plant_starnacle" },
            { "Clam", "plant_clampum" },
            { "Clampum", "plant_clampum" },
            { "TubeWorm", "plant_tublia" },
            { "Tublia", "plant_tublia" },
            { "UrchinPlant", "plant_pinpoket" },
            { "Pinpoket", "plant_pinpoket" }
        };

        private static readonly HashSet<string> IgnoredPlantBranchPrefabs = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "ForestTreeBranch",
            "SpaceTreeBranch",
            "VineBranch",
            "SeaTreeBranch",
            "BuriedItem"
        };

        private static readonly HashSet<string> RanchGroomingPrefabs = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "RanchStation",
            "ShearingStation",
            "MilkingStation",
            "AquaticGroomingStation",
            "AquaticShearingStation",
            "AquaticMilkingStation"
        };

        private static readonly HashSet<string> RanchFeederPrefabs = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "CreatureFeeder",
            "FishFeeder",
            "MilkFeeder"
        };

        private static readonly HashSet<string> RanchDropOffPrefabs = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "CreatureDeliveryPoint",
            "CritterDropOff",
            "FishDeliveryPoint"
        };

        private static readonly HashSet<string> RanchPickUpPrefabs = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "CritterPickUp"
        };

        private static readonly HashSet<string> RanchSensorPrefabs = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "LogicCritterCountSensor"
        };

        private static readonly HashSet<string> RanchCondoPrefabs = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "CritterCondo",
            "UnderwaterCritterCondo",
            "AirborneCritterCondo"
        };

        private sealed class CavityRanchProfile
        {
            public bool IsCreaturePen { get; set; }
            public int GroomingCount { get; set; }
            public int FeederCount { get; set; }
            public int SensorCount { get; set; }
            public int DropOffCount { get; set; }
            public int PickUpCount { get; set; }
            public int CondoCount { get; set; }
            public int? MinSensorLimit { get; set; }
            public int? DropOffLimit { get; set; }
            public HashSet<string> FeederTags { get; } = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            public HashSet<string> DropOffSpeciesTags { get; } = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            public bool HasAnyFacility =>
                GroomingCount > 0 || FeederCount > 0 || SensorCount > 0 ||
                DropOffCount > 0 || PickUpCount > 0 || CondoCount > 0;

            public string BuildEvidenceSummary()
            {
                var parts = new List<string>();
                if (IsCreaturePen) parts.Add("畜舍");
                if (GroomingCount > 0) parts.Add("照料/修剪台");
                if (FeederCount > 0) parts.Add("喂食器");
                if (SensorCount > 0) parts.Add(MinSensorLimit.HasValue ? $"动物传感器(限{MinSensorLimit.Value})" : "动物传感器");
                if (DropOffCount > 0) parts.Add(DropOffLimit.HasValue ? $"放生点(限{DropOffLimit.Value})" : "放生点");
                if (PickUpCount > 0) parts.Add("移除器");
                if (CondoCount > 0) parts.Add("小动物公寓");
                return parts.Count > 0 ? string.Join("+", parts) : "无畜舍设施";
            }
        }

        public static List<string> DetectActiveDlcs()
        {
            var result = new List<string> { "base" };
            try
            {
                if (IsDlcActiveSafe("EXPANSION1_ID")) result.Add("spaced_out");
                if (IsDlcActiveSafe("DLC2_ID")) result.Add("frosty");
                if (IsDlcActiveSafe("DLC3_ID")) result.Add("bionic");
                if (IsDlcActiveSafe("DLC4_ID")) result.Add("prehistoric");
                if (IsDlcActiveSafe("DLC5_ID")) result.Add("aquatic");

                var mods = Global.Instance?.modManager?.mods;
                if (mods != null)
                {
                    bool hasIr = mods.Any(m =>
                        m != null &&
                        m.IsActive() &&
                        ((m.staticID != null && m.staticID.IndexOf("Ronivan", StringComparison.OrdinalIgnoreCase) >= 0) ||
                         (m.title != null && (m.title.IndexOf("Industrial Revolution", StringComparison.OrdinalIgnoreCase) >= 0 ||
                                              m.title.IndexOf("Ronivan", StringComparison.OrdinalIgnoreCase) >= 0))));
                    if (hasIr) result.Add("industrial_rev");
                }
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] DetectActiveDlcs fallback: {ex.Message}");
            }
            return result;
        }

        private static bool IsDlcActiveSafe(string dlcId)
        {
            try
            {
                if (SaveLoader.Instance != null)
                    return Game.IsDlcActiveForCurrentSave(dlcId);
                return DlcManager.IsContentSubscribed(dlcId);
            }
            catch
            {
                return false;
            }
        }

        public static string GetCurrentSaveKey()
        {
            try
            {
                if (SaveLoader.Instance != null)
                {
                    string activePath = SaveLoader.GetActiveSaveFilePath();
                    if (!string.IsNullOrEmpty(activePath))
                    {
                        string dir = Path.GetDirectoryName(activePath);
                        if (!string.IsNullOrEmpty(dir))
                        {
                            string folder = Path.GetFileName(dir);
                            if (string.Equals(folder, "auto_save", StringComparison.OrdinalIgnoreCase))
                            {
                                string parentDir = Path.GetDirectoryName(dir);
                                if (!string.IsNullOrEmpty(parentDir))
                                    folder = Path.GetFileName(parentDir);
                            }
                            if (!string.IsNullOrWhiteSpace(folder))
                                return $"colony:{folder.Trim()}";
                        }
                    }
                }

                if (SaveGame.Instance != null && !string.IsNullOrWhiteSpace(SaveGame.Instance.BaseName))
                    return $"colony:{SaveGame.Instance.BaseName.Trim()}";
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] GetCurrentSaveKey fallback: {ex.Message}");
            }
            return null;
        }

        public sealed class DiscoveredWorldInfo
        {
            public int WorldId { get; set; }
            public string Name { get; set; }
            public bool IsStartWorld { get; set; }
        }

        public static List<DiscoveredWorldInfo> GetDiscoveredWorlds()
        {
            var list = new List<DiscoveredWorldInfo>();
            try
            {
                if (ClusterManager.Instance == null || ClusterManager.Instance.WorldContainers == null)
                    return list;

                foreach (var w in ClusterManager.Instance.WorldContainers)
                {
                    if (w == null || w.IsModuleInterior) continue;
                    if (!w.IsDiscovered && !w.IsStartWorld) continue;
                    string rawName = w.GetProperName();
                    string name = !string.IsNullOrWhiteSpace(rawName) ? rawName : $"星球 #{w.id}";
                    list.Add(new DiscoveredWorldInfo
                    {
                        WorldId = w.id,
                        Name = w.IsStartWorld ? $"{name} (主星)" : name,
                        IsStartWorld = w.IsStartWorld
                    });
                }
                list = list.OrderByDescending(x => x.IsStartWorld).ThenBy(x => x.WorldId).ToList();
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] GetDiscoveredWorlds error: {ex.Message}");
            }
            return list;
        }

        private static bool IsCellInRect(int cell, int? minX, int? maxX, int? minY, int? maxY)
        {
            if (!minX.HasValue) return true;
            if (!Grid.IsValidCell(cell)) return false;
            Grid.CellToXY(cell, out int x, out int y);
            return x >= minX.Value && x <= maxX.Value && y >= minY.Value && y <= maxY.Value;
        }

        private static bool IsBuildingInRect(KMonoBehaviour bc, int? minX, int? maxX, int? minY, int? maxY)
        {
            if (!minX.HasValue) return true;
            if (bc == null) return false;
            try
            {
                int origin = Grid.PosToCell(bc);
                if (IsCellInRect(origin, minX, maxX, minY, maxY))
                    return true;
                var cells = Traverse.Create(bc).Property("PlacementCells").GetValue<int[]>()
                    ?? Traverse.Create(bc).Field("placementCells").GetValue<int[]>();
                if (cells != null)
                {
                    for (int i = 0; i < cells.Length; i++)
                    {
                        if (IsCellInRect(cells[i], minX, maxX, minY, maxY))
                            return true;
                    }
                }
            }
            catch { }
            return false;
        }

        public static List<GeyserInstance> ScanAnalyzedGeysers(
            CatalogRepository catalog,
            int? filterWorldId = null,
            int? minX = null,
            int? maxX = null,
            int? minY = null,
            int? maxY = null)
        {
            var list = new List<GeyserInstance>();
            try
            {
                if (Components.Geysers == null || ClusterManager.Instance == null)
                    return list;

                var allGeysers = new List<Geyser>();
                foreach (var world in ClusterManager.Instance.WorldContainers)
                {
                    if (world == null) continue;
                    if (filterWorldId.HasValue && world.id != filterWorldId.Value) continue;
                    var worldGeysers = Components.Geysers.GetItems(world.id);
                    if (worldGeysers != null)
                        allGeysers.AddRange(worldGeysers);
                }

                string saveKey = GetCurrentSaveKey();
                int idx = 1;
                foreach (var geyser in allGeysers)
                {
                    if (geyser == null || geyser.configuration == null)
                        continue;

                    int cell = Grid.PosToCell(geyser);
                    if (!IsCellInRect(cell, minX, maxX, minY, maxY))
                        continue;

                    var studyable = geyser.GetComponent<Studyable>();
                    if (studyable != null && !studyable.Studied)
                        continue;

                    string rawTypeId = geyser.configuration.geyserType?.id;
                    if (string.IsNullOrEmpty(rawTypeId) || !OnGameGeyserIdMap.TryGetValue(rawTypeId, out var mappedId))
                        continue;
                    if (!catalog.AllGeysers.TryGetValue(mappedId, out var spec))
                        continue;

                    double emitRateGs = geyser.configuration.GetEmitRate() * 1000.0;
                    double erDuration = geyser.configuration.GetOnDuration();
                    double erPeriod = geyser.configuration.GetIterationLength();
                    double activeCycles = geyser.configuration.GetYearOnDuration() / 600.0;
                    double totalCycles = geyser.configuration.GetYearLength() / 600.0;
                    int worldId = geyser.GetMyWorldId();

                    list.Add(new GeyserInstance
                    {
                        InstanceId = $"save-gey-{(saveKey ?? "unknown")}-w{worldId}-c{cell}",
                        GeyserId = spec.Id,
                        CustomLabel = $"{spec.Name} (存档#{idx})",
                        Count = 1,
                        EruptionRateGs = Math.Round(emitRateGs, 1),
                        EruptionDurationSec = Math.Round(erDuration, 1),
                        EruptionPeriodSec = Math.Round(erPeriod, 1),
                        ActiveCycles = Math.Round(activeCycles, 1),
                        TotalPeriodCycles = Math.Round(totalCycles, 1),
                        GeotunerCount = 0,
                        SourceSaveId = saveKey
                    });
                    idx++;
                }
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] ScanAnalyzedGeysers error: {ex.Message}");
            }
            return list;
        }

        public static SaveScanSnapshot ScanSaveSnapshot(CatalogRepository catalog, IEnumerable<string> enabledDlcs, int? worldId = null)
        {
            return ScanAreaInternal(catalog, enabledDlcs, worldId, null, null, null, null, isRegionScan: false);
        }

        public static SaveScanSnapshot ScanRegionSnapshot(
            CatalogRepository catalog,
            IEnumerable<string> enabledDlcs,
            int? worldId,
            int minX,
            int maxX,
            int minY,
            int maxY)
        {
            int x0 = Math.Min(minX, maxX);
            int x1 = Math.Max(minX, maxX);
            int y0 = Math.Min(minY, maxY);
            int y1 = Math.Max(minY, maxY);
            return ScanAreaInternal(catalog, enabledDlcs, worldId, x0, x1, y0, y1, isRegionScan: true);
        }

        private static SaveScanSnapshot ScanAreaInternal(
            CatalogRepository catalog,
            IEnumerable<string> enabledDlcs,
            int? worldId,
            int? minX,
            int? maxX,
            int? minY,
            int? maxY,
            bool isRegionScan)
        {
            var dlcList = enabledDlcs != null ? enabledDlcs.ToList() : new List<string> { "base" };
            var (norm, bio, fly) = isRegionScan ? (0, 0, 0) : ScanColonyDuplicants(worldId);
            var unknownPlants = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var unknownBuildings = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var unknownCritters = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            var scannedBuildings = ScanBuildingsDetailed(catalog, dlcList, worldId, minX, maxX, minY, maxY, unknownBuildings);
            var scannedCritters = ScanCrittersDetailed(catalog, worldId, minX, maxX, minY, maxY, unknownCritters);
            var plants = ScanColonyPlants(catalog, worldId, unknownPlants, minX, maxX, minY, maxY);
            var geysers = ScanAnalyzedGeysers(catalog, worldId, minX, maxX, minY, maxY);

            var snap = new SaveScanSnapshot
            {
                IsRegionScan = isRegionScan,
                RegionMinX = minX ?? 0,
                RegionMaxX = maxX ?? 0,
                RegionMinY = minY ?? 0,
                RegionMaxY = maxY ?? 0,
                NormalDupes = norm,
                BionicDupes = bio,
                Flydos = fly,
                ScannedBuildings = scannedBuildings,
                Buildings = scannedBuildings.Select(x => x.Entry).ToList(),
                ScannedCritters = scannedCritters,
                Ranches = scannedCritters.Select(x => x.Entry).ToList(),
                Plants = plants,
                Geysers = geysers,
                UnknownPlantPrefabs = unknownPlants.OrderBy(x => x).ToList(),
                UnknownBuildingPrefabs = unknownBuildings.OrderBy(x => x).ToList(),
                UnknownCritterPrefabs = unknownCritters.OrderBy(x => x).ToList()
            };

            if (isRegionScan)
            {
                EstimateRegionUptimes(catalog, dlcList, snap);
                PopulateRegionMetadata(catalog, dlcList, snap);
            }

            return snap;
        }

        private static void EstimateRegionUptimes(CatalogRepository catalog, List<string> dlcs, SaveScanSnapshot snap)
        {
            if (snap == null || snap.ScannedBuildings.Count == 0) return;
            var bldMap = catalog.GetActiveBuildingMap(dlcs);

            // Build a temporary module with RealRanch critters, plants, geysers, and non-disabled buildings set to auto-duty
            var probeMod = new UserCustomModule
            {
                Id = "region-probe",
                Name = "RegionProbe",
                Buildings = new List<BuildingEntry>(),
                Critters = snap.ScannedCritters
                    .Where(c => c.Classification == CritterScanClass.RealRanch)
                    .Select(c => new ModuleCritterItem
                    {
                        Uid = c.Entry.InstanceId,
                        CritterId = c.Entry.CritterId,
                        DietId = c.Entry.DietId,
                        Count = c.Entry.Count,
                        TameHappy = c.Entry.TameHappy,
                        AquaticGroomed = c.Entry.AquaticGroomed,
                        EggMode = c.Entry.EggMode,
                        SeaquineMilkMode = c.Entry.SeaquineMilkMode
                    }).ToList(),
                Plants = snap.Plants.Select(p => new ModulePlantItem
                {
                    Uid = p.InstanceId,
                    PlantId = p.PlantId,
                    Count = p.Count,
                    Wild = p.Wild,
                    FlowerPot = p.FlowerPot,
                    FarmerTouch = p.FarmerTouch
                }).ToList(),
                Geysers = snap.Geysers.ToList()
            };

            // Determine which materials are produced inside the selected region (by geysers, critters, plants, or buildings)
            var internalProducedMats = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var g in probeMod.Geysers)
            {
                if (catalog.AllGeysers.TryGetValue(g.GeyserId ?? "", out var gs) && !string.IsNullOrEmpty(gs.OutputMaterialId))
                    internalProducedMats.Add(gs.OutputMaterialId);
            }
            foreach (var c in probeMod.Critters)
            {
                if (catalog.Critters.TryGetValue(c.CritterId ?? "", out var cs))
                {
                    var diet = cs.Diets?.FirstOrDefault(d => d.Id == c.DietId) ?? cs.Diets?.FirstOrDefault();
                    if (diet?.Outputs != null)
                        foreach (var o in diet.Outputs) internalProducedMats.Add(o.MaterialId);
                    if (cs.ShearingOutputs != null)
                        foreach (var o in cs.ShearingOutputs) internalProducedMats.Add(o.MaterialId);
                }
            }
            foreach (var p in probeMod.Plants)
            {
                if (catalog.Plants.TryGetValue(p.PlantId ?? "", out var ps) && ps.Outputs != null)
                    foreach (var o in ps.Outputs) internalProducedMats.Add(o.MaterialId);
            }
            foreach (var sb in snap.ScannedBuildings)
            {
                if (sb.LiveDisabledCount >= (int)Math.Round(sb.Entry.Count)) continue;
                if (bldMap.TryGetValue(sb.Entry.BuildingId ?? "", out var r) && r.Outputs != null)
                    foreach (var o in r.Outputs) internalProducedMats.Add(o.MaterialId);
            }

            foreach (var sb in snap.ScannedBuildings)
            {
                var entry = sb.Entry;
                bldMap.TryGetValue(entry.BuildingId ?? "", out var spec);
                bool allDisabled = sb.LiveDisabledCount > 0 && sb.LiveDisabledCount >= (int)Math.Round(entry.Count);
                bool hasInternalSupply = spec != null && spec.LogisticsSpec == null && spec.Inputs != null &&
                    spec.Inputs.Any(inp => internalProducedMats.Contains(inp.MaterialId));
                bool isLogistics = spec != null && spec.LogisticsSpec != null;

                probeMod.Buildings.Add(new BuildingEntry
                {
                    InstanceId = entry.InstanceId,
                    BuildingId = entry.BuildingId,
                    Count = entry.Count,
                    UptimePercent = allDisabled ? 0 : Math.Round((spec?.DefaultUptime ?? 1.0) * 100),
                    AutoDutyFromFlow = !allDisabled && (isLogistics || hasInternalSupply),
                    AutoDutyBasis = hasInternalSupply ? "supply" : null,
                    SupportEnabled = entry.SupportEnabled,
                    SupportStacks = entry.SupportStacks,
                    EnabledStages = entry.EnabledStages,
                    SelectedFuelId = entry.SelectedFuelId
                });
            }

            WorkbenchAnalysis analysis = null;
            try
            {
                analysis = WorkbenchCalculator.Analyze(catalog, probeMod, dlcs, 1.0, GetCurrentSaveKey());
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] EstimateRegionUptimes fallback: {ex.Message}");
            }

            foreach (var sb in snap.ScannedBuildings)
            {
                var entry = sb.Entry;
                bldMap.TryGetValue(entry.BuildingId ?? "", out var spec);
                int totalCnt = Math.Max(1, (int)Math.Round(entry.Count));

                if (sb.LiveDisabledCount >= totalCnt)
                {
                    sb.EstimatedUptimePct = 0;
                    sb.UptimeSource = "LiveDisabled";
                    sb.UptimeHint = "游戏中已禁用";
                    sb.UseAutoDuty = false;
                    entry.UptimePercent = 0;
                    entry.AutoDutyFromFlow = false;
                    continue;
                }

                BuildingRuntimeDetail detail = null;
                if (analysis != null && !string.IsNullOrEmpty(entry.InstanceId))
                    analysis.BuildingDetails.TryGetValue(entry.InstanceId, out detail);

                double liveActiveRatio = (double)sb.LiveActiveCount / totalCnt;

                if (detail != null && detail.AutoDutyActive && detail.FlowSuggestedDutyPct.HasValue && detail.FlowSuggestedDutyPct.Value > 0.5)
                {
                    double est = Math.Round(Math.Min(100, Math.Max(1, detail.EffectiveDutyPct)), 1);
                    sb.EstimatedUptimePct = est;
                    sb.UptimeSource = "FlowEstimate";
                    sb.UptimeHint = sb.LiveActiveCount > 0
                        ? $"供需估算(运行中{sb.LiveActiveCount}/{totalCnt})"
                        : "模块内供需估算";
                    sb.UseAutoDuty = true;
                    entry.UptimePercent = est;
                    entry.AutoDutyFromFlow = true;
                    entry.AutoDutyBasis = detail.AutoDutyBasis;
                }
                else if (sb.LiveActiveCount > 0)
                {
                    double est = Math.Round(Math.Min(100, Math.Max(10, liveActiveRatio * 100.0)), 0);
                    if (sb.LiveActiveCount == totalCnt) est = 100;
                    sb.EstimatedUptimePct = est;
                    sb.UptimeSource = "LiveActive";
                    sb.UptimeHint = $"实时运行 {sb.LiveActiveCount}/{totalCnt}";
                    sb.UseAutoDuty = false;
                    entry.UptimePercent = est;
                    entry.AutoDutyFromFlow = false;
                }
                else
                {
                    double defPct = Math.Round((spec?.DefaultUptime ?? 1.0) * 100);
                    if (sb.LiveDisabledCount > 0)
                    {
                        double enabledRatio = Math.Max(0, (double)(totalCnt - sb.LiveDisabledCount) / totalCnt);
                        defPct = Math.Round(defPct * enabledRatio);
                    }
                    sb.EstimatedUptimePct = defPct;
                    sb.UptimeSource = "Default";
                    sb.UptimeHint = sb.LiveDisabledCount > 0 ? $"部分禁用({sb.LiveDisabledCount}/{totalCnt})" : "默认基准";
                    sb.UseAutoDuty = false;
                    entry.UptimePercent = defPct;
                    entry.AutoDutyFromFlow = false;
                }
            }
        }

        private static void PopulateRegionMetadata(CatalogRepository catalog, List<string> dlcs, SaveScanSnapshot snap)
        {
            var bldMap = catalog.GetActiveBuildingMap(dlcs);
            int realRanchCount = snap.ScannedCritters.Count(c => c.Classification == CritterScanClass.RealRanch);
            int prodBldCount = snap.ScannedBuildings.Count(b => !bldMap.TryGetValue(b.Entry.BuildingId ?? "", out var s) || s.LogisticsSpec == null);
            int plantCount = snap.Plants.Count;

            if (realRanchCount > 0 && prodBldCount <= 1 && plantCount <= 1)
            {
                snap.SuggestedDomain = "ranching";
                var topC = snap.ScannedCritters.Where(c => c.Classification == CritterScanClass.RealRanch)
                    .OrderByDescending(c => c.Entry.Count).FirstOrDefault();
                string cName = topC != null && catalog.Critters.TryGetValue(topC.Entry.CritterId, out var cs)
                    ? cs.Name.Split('(')[0].Trim()
                    : "小动物";
                snap.SuggestedModuleName = $"框选·{cName}牧场";
            }
            else if (plantCount > 0 && prodBldCount <= 1 && realRanchCount == 0)
            {
                snap.SuggestedDomain = "farming";
                var topP = snap.Plants.OrderByDescending(p => p.Count).FirstOrDefault();
                string pName = topP != null && catalog.Plants.TryGetValue(topP.PlantId, out var ps)
                    ? ps.Name.Split('(')[0].Trim()
                    : "农田";
                snap.SuggestedModuleName = $"框选·{pName}种植区";
            }
            else if (prodBldCount > 0)
            {
                snap.SuggestedDomain = (realRanchCount > 0 || plantCount > 0) ? "hybrid" : "industrial";
                var topB = snap.ScannedBuildings
                    .Where(b => bldMap.TryGetValue(b.Entry.BuildingId ?? "", out var s) && s.LogisticsSpec == null)
                    .OrderByDescending(b => b.Entry.Count)
                    .FirstOrDefault() ?? snap.ScannedBuildings.FirstOrDefault();
                string bName = topB != null && bldMap.TryGetValue(topB.Entry.BuildingId ?? "", out var bs)
                    ? bs.Name.Split('(')[0].Trim()
                    : "工业区";
                snap.SuggestedModuleName = $"框选·{bName}模块";
            }
            else
            {
                snap.SuggestedDomain = "hybrid";
                snap.SuggestedModuleName = $"框选区域 ({snap.RegionWidth}×{snap.RegionHeight})";
            }
        }

        private static string TryGetPrefabName(KMonoBehaviour comp)
        {
            if (comp == null) return null;
            return comp.TryGetComponent<KPrefabID>(out var kpid) ? kpid.PrefabTag.Name : null;
        }

        public static (int NormalDupes, int BionicDupes, int Flydos) ScanColonyDuplicants(int? worldId = null)
        {
            int normal = 0, bionic = 0, flydo = 0;
            try
            {
                if (Components.LiveMinionIdentities != null)
                {
                    foreach (var m in Components.LiveMinionIdentities.Items)
                    {
                        try
                        {
                            if (m == null) continue;
                            if (worldId.HasValue && m.GetMyWorldId() != worldId.Value) continue;
                            string modelName = m.model.IsValid ? m.model.Name : "";
                            if (!string.IsNullOrEmpty(modelName) && modelName.IndexOf("Bionic", StringComparison.OrdinalIgnoreCase) >= 0)
                                bionic++;
                            else
                                normal++;
                        }
                        catch { }
                    }
                }
                if (Components.Brains != null)
                {
                    foreach (var b in Components.Brains.Items)
                    {
                        try
                        {
                            if (b == null) continue;
                            if (worldId.HasValue && b.GetMyWorldId() != worldId.Value) continue;
                            string pid = TryGetPrefabName(b);
                            if (string.Equals(pid, "FetchDrone", StringComparison.OrdinalIgnoreCase))
                                flydo++;
                        }
                        catch { }
                    }
                }
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] ScanColonyDuplicants error: {ex.Message}");
            }
            return (normal, bionic, flydo);
        }

        private static Dictionary<string, List<BuildingRecipe>> BuildPrefabToRecipesIndex(Dictionary<string, BuildingRecipe> bldMap)
        {
            var idx = new Dictionary<string, List<BuildingRecipe>>(StringComparer.OrdinalIgnoreCase);
            foreach (var r in bldMap.Values)
            {
                if (r == null || string.IsNullOrEmpty(r.GamePrefabId)) continue;
                if (!idx.TryGetValue(r.GamePrefabId, out var list))
                {
                    list = new List<BuildingRecipe>();
                    idx[r.GamePrefabId] = list;
                }
                list.Add(r);
            }
            return idx;
        }

        private static string DisambiguateBuildingRecipe(KMonoBehaviour bc, string prefab, List<BuildingRecipe> candidates, Dictionary<string, BuildingRecipe> bldMap)
        {
            if (candidates == null || candidates.Count == 0) return null;
            if (candidates.Count == 1) return candidates[0].Id;

            // Try inspecting stored/configured fuel/element tags on the live building instance
            try
            {
                var foundTags = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                var storage = bc.GetComponent<Storage>();
                if (storage != null && storage.items != null)
                {
                    foreach (var item in storage.items)
                    {
                        if (item == null) continue;
                        var kpid = item.GetComponent<KPrefabID>();
                        if (kpid != null) foundTags.Add(kpid.PrefabTag.Name);
                    }
                }
                var tf = bc.GetComponent<TreeFilterable>();
                if (tf != null)
                {
                    var tags = Traverse.Create(tf).Method("GetTags").GetValue<HashSet<Tag>>();
                    if (tags != null)
                        foreach (var t in tags) foundTags.Add(t.Name);
                }

                if (foundTags.Count > 0)
                {
                    foreach (var cand in candidates)
                    {
                        if (cand.Inputs == null) continue;
                        foreach (var inp in cand.Inputs)
                        {
                            string matKey = inp.MaterialId.Replace("_", "");
                            if (foundTags.Any(t => string.Equals(t.Replace("_", ""), matKey, StringComparison.OrdinalIgnoreCase)))
                                return cand.Id;
                        }
                    }
                }
            }
            catch { }

            // Fallback: prefer explicit OnGameBuildingIdMap primary entry, else first candidate
            if (OnGameBuildingIdMap.TryGetValue(prefab, out var preferred) && candidates.Any(c => c.Id == preferred))
                return preferred;
            return candidates.OrderBy(c => c.Id.Length).First().Id;
        }

        private static (bool IsActive, bool IsDisabled) InspectBuildingLiveStatus(KMonoBehaviour bc)
        {
            bool isActive = false;
            bool isDisabled = false;
            if (bc == null) return (false, false);
            try
            {
                var eb = bc.GetComponent<BuildingEnabledButton>();
                if (eb != null && !eb.IsEnabled)
                    isDisabled = true;

                var op = bc.GetComponent<Operational>();
                if (op != null)
                {
                    if (op.IsActive) isActive = true;
                    else if (!op.IsOperational && isDisabled) isDisabled = true;
                }
            }
            catch { }
            return (isActive, isDisabled);
        }

        public static List<BuildingEntry> ScanColonyBuildings(CatalogRepository catalog, IEnumerable<string> enabledDlcs, int? worldId = null)
        {
            return ScanBuildingsDetailed(catalog, enabledDlcs, worldId, null, null, null, null, null)
                .Select(x => x.Entry)
                .ToList();
        }

        private static List<ScannedBuildingItem> ScanBuildingsDetailed(
            CatalogRepository catalog,
            IEnumerable<string> enabledDlcs,
            int? worldId,
            int? minX,
            int? maxX,
            int? minY,
            int? maxY,
            HashSet<string> unknownPrefabs)
        {
            var counts = new Dictionary<string, (int Total, int Active, int Disabled)>();
            var bldMap = catalog.GetActiveBuildingMap(enabledDlcs);
            var prefabIndex = BuildPrefabToRecipesIndex(bldMap);

            try
            {
                if (Components.BuildingCompletes != null)
                {
                    foreach (var bc in Components.BuildingCompletes.Items)
                    {
                        try
                        {
                            if (bc == null) continue;
                            if (worldId.HasValue && bc.GetMyWorldId() != worldId.Value) continue;
                            if (!IsBuildingInRect(bc, minX, maxX, minY, maxY)) continue;

                            string prefab = TryGetPrefabName(bc);
                            if (string.IsNullOrEmpty(prefab)) continue;

                            string mappedId = null;
                            if (prefabIndex.TryGetValue(prefab, out var candidates) && candidates.Count > 0)
                                mappedId = DisambiguateBuildingRecipe(bc, prefab, candidates, bldMap);
                            else if (OnGameBuildingIdMap.TryGetValue(prefab, out var known) && bldMap.ContainsKey(known))
                                mappedId = known;
                            else
                            {
                                string snake = ToSnakeCase(prefab);
                                if (bldMap.ContainsKey(snake))
                                    mappedId = snake;
                                else if (bldMap.ContainsKey("ir_" + snake))
                                    mappedId = "ir_" + snake;
                            }

                            if (string.IsNullOrEmpty(mappedId))
                            {
                                unknownPrefabs?.Add(prefab);
                                continue;
                            }

                            var (isActive, isDisabled) = InspectBuildingLiveStatus(bc);
                            if (counts.TryGetValue(mappedId, out var cur))
                                counts[mappedId] = (cur.Total + 1, cur.Active + (isActive ? 1 : 0), cur.Disabled + (isDisabled ? 1 : 0));
                            else
                                counts[mappedId] = (1, isActive ? 1 : 0, isDisabled ? 1 : 0);
                        }
                        catch { }
                    }
                }
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] ScanBuildingsDetailed error: {ex.Message}");
            }

            long ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            var list = new List<ScannedBuildingItem>();
            int idx = 0;
            foreach (var kv in counts.OrderByDescending(k => k.Value.Total))
            {
                var spec = bldMap[kv.Key];
                double defUptime = kv.Value.Disabled >= kv.Value.Total ? 0 : Math.Round(spec.DefaultUptime * 100);
                var entry = new BuildingEntry
                {
                    InstanceId = $"save-bld-{ts}-{idx++}-{kv.Key}",
                    BuildingId = kv.Key,
                    Count = kv.Value.Total,
                    UptimePercent = defUptime,
                    SupportEnabled = false,
                    SupportStacks = 1
                };
                list.Add(new ScannedBuildingItem
                {
                    Entry = entry,
                    LiveActiveCount = kv.Value.Active,
                    LiveDisabledCount = kv.Value.Disabled,
                    EstimatedUptimePct = defUptime,
                    UptimeSource = kv.Value.Disabled >= kv.Value.Total ? "LiveDisabled" : (kv.Value.Active > 0 ? "LiveActive" : "Default"),
                    UptimeHint = kv.Value.Disabled >= kv.Value.Total
                        ? "已禁用"
                        : (kv.Value.Active > 0 ? $"运行中 {kv.Value.Active}/{kv.Value.Total}" : "默认基准")
                });
            }
            return list;
        }

        private static CavityRanchProfile AnalyzeCavityRanchProfile(CavityInfo cavity)
        {
            var profile = new CavityRanchProfile();
            if (cavity == null) return profile;
            try
            {
                string roomTypeId = cavity.room?.roomType?.Id ?? "";
                profile.IsCreaturePen =
                    string.Equals(roomTypeId, "CreaturePen", StringComparison.OrdinalIgnoreCase) ||
                    roomTypeId.IndexOf("Ranch", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    roomTypeId.IndexOf("Stable", StringComparison.OrdinalIgnoreCase) >= 0;

                if (cavity.buildings != null)
                {
                    foreach (var bKpid in cavity.buildings)
                    {
                        if (bKpid == null) continue;
                        string bPrefab = bKpid.PrefabTag.Name ?? "";
                        if (string.IsNullOrEmpty(bPrefab)) continue;

                        if (RanchGroomingPrefabs.Contains(bPrefab) || bPrefab.IndexOf("GroomingStation", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            bPrefab.IndexOf("ShearingStation", StringComparison.OrdinalIgnoreCase) >= 0 ||
                            bPrefab.IndexOf("MilkingStation", StringComparison.OrdinalIgnoreCase) >= 0)
                        {
                            profile.GroomingCount++;
                        }
                        else if (RanchFeederPrefabs.Contains(bPrefab) || bPrefab.IndexOf("Feeder", StringComparison.OrdinalIgnoreCase) >= 0)
                        {
                            profile.FeederCount++;
                            var tf = bKpid.GetComponent<TreeFilterable>();
                            if (tf != null)
                            {
                                var tags = Traverse.Create(tf).Method("GetTags").GetValue<HashSet<Tag>>();
                                if (tags != null)
                                    foreach (var t in tags) profile.FeederTags.Add(t.Name);
                            }
                        }
                        else if (RanchSensorPrefabs.Contains(bPrefab) || bPrefab.IndexOf("CritterCountSensor", StringComparison.OrdinalIgnoreCase) >= 0)
                        {
                            profile.SensorCount++;
                            var comp = bKpid.GetComponent("LogicCritterCountSensor");
                            if (comp != null)
                            {
                                int thresh = Traverse.Create(comp).Field("countThreshold").GetValue<int>();
                                if (thresh > 0)
                                    profile.MinSensorLimit = profile.MinSensorLimit.HasValue ? Math.Min(profile.MinSensorLimit.Value, thresh) : thresh;
                            }
                        }
                        else if (RanchDropOffPrefabs.Contains(bPrefab) || bPrefab.IndexOf("CritterDropOff", StringComparison.OrdinalIgnoreCase) >= 0 ||
                                 bPrefab.IndexOf("DeliveryPoint", StringComparison.OrdinalIgnoreCase) >= 0)
                        {
                            profile.DropOffCount++;
                            var dp = bKpid.GetComponent("CreatureDeliveryPoint") ?? bKpid.GetComponent("CritterDropOff");
                            if (dp != null)
                            {
                                int lim = Traverse.Create(dp).Field("creatureLimit").GetValue<int>();
                                if (lim > 0)
                                    profile.DropOffLimit = profile.DropOffLimit.HasValue ? Math.Max(profile.DropOffLimit.Value, lim) : lim;
                            }
                            var tf = bKpid.GetComponent<TreeFilterable>();
                            if (tf != null)
                            {
                                var tags = Traverse.Create(tf).Method("GetTags").GetValue<HashSet<Tag>>();
                                if (tags != null)
                                    foreach (var t in tags) profile.DropOffSpeciesTags.Add(t.Name);
                            }
                        }
                        else if (RanchPickUpPrefabs.Contains(bPrefab) || bPrefab.IndexOf("CritterPickUp", StringComparison.OrdinalIgnoreCase) >= 0)
                        {
                            profile.PickUpCount++;
                        }
                        else if (RanchCondoPrefabs.Contains(bPrefab) || bPrefab.IndexOf("CritterCondo", StringComparison.OrdinalIgnoreCase) >= 0)
                        {
                            profile.CondoCount++;
                        }
                    }
                }
            }
            catch { }
            return profile;
        }

        private static string InferDietIdFromFeederTags(CritterSpec spec, HashSet<string> feederTags)
        {
            if (spec == null || spec.Diets == null || spec.Diets.Count == 0) return "";
            if (feederTags == null || feederTags.Count == 0) return spec.Diets[0].Id;

            foreach (var diet in spec.Diets)
            {
                if (diet.Input == null || string.IsNullOrEmpty(diet.Input.MaterialId)) continue;
                string compactMat = diet.Input.MaterialId.Replace("_", "");
                if (feederTags.Any(t => string.Equals(t.Replace("_", ""), compactMat, StringComparison.OrdinalIgnoreCase)))
                    return diet.Id;
            }
            return spec.Diets[0].Id;
        }

        private static string TryMapCritterPrefab(CatalogRepository catalog, string prefab, Dictionary<string, string> catalogPrefabLookup)
        {
            if (string.IsNullOrEmpty(prefab)) return null;
            if (prefab.EndsWith("Baby", StringComparison.OrdinalIgnoreCase)) return null;
            if (prefab.EndsWith("Egg", StringComparison.OrdinalIgnoreCase)) return null;

            if (catalogPrefabLookup.TryGetValue(prefab, out var fromCat))
                return fromCat;
            if (OnGameCritterIdMap.TryGetValue(prefab, out var known) && catalog.Critters.ContainsKey(known))
                return known;

            string snake = ToSnakeCase(prefab);
            if (catalog.Critters.ContainsKey(snake))
                return snake;
            return null;
        }

        public static List<RanchEntry> ScanColonyCritters(CatalogRepository catalog, int? worldId = null)
        {
            return ScanCrittersDetailed(catalog, worldId, null, null, null, null, null)
                .Select(x => x.Entry)
                .ToList();
        }

        private static List<ScannedCritterItem> ScanCrittersDetailed(
            CatalogRepository catalog,
            int? worldId,
            int? minX,
            int? maxX,
            int? minY,
            int? maxY,
            HashSet<string> unknownPrefabs)
        {
            var catalogPrefabLookup = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (var c in catalog.Critters.Values)
            {
                if (!string.IsNullOrEmpty(c.GamePrefabId) && !catalogPrefabLookup.ContainsKey(c.GamePrefabId))
                    catalogPrefabLookup[c.GamePrefabId] = c.Id;
            }

            var cavityCache = new Dictionary<CavityInfo, CavityRanchProfile>();
            CavityRanchProfile GetCavityProfile(CavityInfo cav)
            {
                if (cav == null) return null;
                if (!cavityCache.TryGetValue(cav, out var prof))
                {
                    prof = AnalyzeCavityRanchProfile(cav);
                    cavityCache[cav] = prof;
                }
                return prof;
            }

            var seenGoIds = new HashSet<int>();
            var grouped = new Dictionary<(string CritterId, CritterScanClass Class, string DietId), (int Count, HashSet<CavityInfo> Rooms, string Evidence, int? Limit)>();

            var tagOvercrowded = new Tag("Overcrowded");
            var tagCramped = new Tag("Cramped");
            var tagConfined = new Tag("Confined");

            void InspectCritterObj(KPrefabID kpid, CavityInfo knownCavity)
            {
                try
                {
                    if (kpid == null || kpid.gameObject == null) return;
                    if (!kpid.HasTag(GameTags.Creature)) return;
                    int goId = kpid.gameObject.GetInstanceID();
                    if (!seenGoIds.Add(goId)) return;

                    if (worldId.HasValue && kpid.GetMyWorldId() != worldId.Value) return;
                    int cell = Grid.PosToCell(kpid);
                    if (!IsCellInRect(cell, minX, maxX, minY, maxY)) return;

                    string prefab = kpid.PrefabTag.Name;
                    if (string.IsNullOrEmpty(prefab)) return;
                    if (prefab.EndsWith("Baby", StringComparison.OrdinalIgnoreCase) ||
                        prefab.EndsWith("Egg", StringComparison.OrdinalIgnoreCase))
                        return;

                    string mappedId = TryMapCritterPrefab(catalog, prefab, catalogPrefabLookup);
                    if (string.IsNullOrEmpty(mappedId))
                    {
                        unknownPrefabs?.Add(prefab);
                        return;
                    }

                    bool isWild = kpid.HasTag(GameTags.Creatures.Wild) || kpid.GetSMI<WildnessMonitor.Instance>() == null;
                    bool isOverflowTagged = kpid.HasTag(tagOvercrowded) || kpid.HasTag(tagCramped) || kpid.HasTag(tagConfined);

                    var cavity = knownCavity;
                    if (cavity == null && Game.Instance?.roomProber != null && Grid.IsValidCell(cell))
                        cavity = Game.Instance.roomProber.GetCavityForCell(cell);
                    var profile = GetCavityProfile(cavity);

                    CritterScanClass cls;
                    string evidence;
                    int? limitHint = null;
                    string dietId = catalog.Critters[mappedId].Diets.FirstOrDefault()?.Id ?? "";

                    if (isWild)
                    {
                        cls = CritterScanClass.Wild;
                        evidence = "野生";
                    }
                    else
                    {
                        bool hasRanchEvidence = profile != null && (profile.IsCreaturePen || profile.HasAnyFacility);
                        if (hasRanchEvidence && !isOverflowTagged)
                        {
                            cls = CritterScanClass.RealRanch;
                            evidence = profile.BuildEvidenceSummary();
                            limitHint = profile.MinSensorLimit ?? profile.DropOffLimit;
                            dietId = InferDietIdFromFeederTags(catalog.Critters[mappedId], profile.FeederTags);
                        }
                        else
                        {
                            cls = CritterScanClass.FreeRangeOverflow;
                            if (isOverflowTagged)
                                evidence = profile != null && profile.HasAnyFacility ? "拥挤/狭窄(溢流演化区)" : "拥挤/溢流区";
                            else
                                evidence = "散养(无畜舍/照料设施)";
                        }
                    }

                    var key = (mappedId, cls, dietId);
                    if (grouped.TryGetValue(key, out var cur))
                    {
                        if (cavity != null) cur.Rooms.Add(cavity);
                        int? nextLim = cur.Limit ?? limitHint;
                        string nextEv = cur.Evidence.Length >= evidence.Length ? cur.Evidence : evidence;
                        grouped[key] = (cur.Count + 1, cur.Rooms, nextEv, nextLim);
                    }
                    else
                    {
                        var rooms = new HashSet<CavityInfo>();
                        if (cavity != null) rooms.Add(cavity);
                        grouped[key] = (1, rooms, evidence, limitHint);
                    }
                }
                catch { }
            }

            try
            {
                // Source 1: RoomProber cavities (guarantees exact CavityInfo & Room association, captures all critters including bees/aquatic/DLC)
                var roomProber = Game.Instance?.roomProber;
                var cavities = roomProber != null
                    ? HarmonyLib.Traverse.Create(roomProber).Field("cavityInfos").GetValue<IEnumerable<CavityInfo>>()
                    : null;
                if (cavities != null)
                {
                    foreach (var cav in cavities)
                    {
                        if (cav == null || cav.creatures == null) continue;
                        foreach (var crKpid in cav.creatures)
                            InspectCritterObj(crKpid, cav);
                    }
                }

                // Source 2: Components.Brains fallback (catches any critter not currently registered in a cavity)
                if (Components.Brains != null)
                {
                    foreach (var brain in Components.Brains.Items)
                    {
                        if (brain == null) continue;
                        if (brain.TryGetComponent<KPrefabID>(out var kpid))
                            InspectCritterObj(kpid, null);
                    }
                }
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] ScanCrittersDetailed error: {ex.Message}");
            }

            long ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            var list = new List<ScannedCritterItem>();
            int idx = 0;
            foreach (var kv in grouped
                .OrderBy(k => (int)k.Key.Class)
                .ThenByDescending(k => k.Value.Count))
            {
                var spec = catalog.Critters[kv.Key.CritterId];
                bool isTame = kv.Key.Class != CritterScanClass.Wild;
                bool isRealRanch = kv.Key.Class == CritterScanClass.RealRanch;
                var entry = new RanchEntry
                {
                    InstanceId = $"save-crt-{ts}-{idx++}-{kv.Key.CritterId}",
                    CritterId = kv.Key.CritterId,
                    DietId = string.IsNullOrEmpty(kv.Key.DietId) ? (spec.Diets.FirstOrDefault()?.Id ?? "") : kv.Key.DietId,
                    Count = kv.Value.Count,
                    TameHappy = isTame,
                    AquaticGroomed = isRealRanch && spec.IsAquatic,
                    PlantMode = "domestic",
                    EggMode = "hatch_meat",
                    SeaquineMilkMode = spec.Id == "seaquine" ? "sustain_milk" : null
                };
                list.Add(new ScannedCritterItem
                {
                    Entry = entry,
                    Classification = kv.Key.Class,
                    EvidenceLabel = kv.Value.Evidence,
                    RoomCount = kv.Value.Rooms.Count,
                    SensorOrDropOffLimit = kv.Value.Limit
                });
            }
            return list;
        }

        private static string TryMapPlantPrefab(CatalogRepository catalog, string prefab)
        {
            if (string.IsNullOrEmpty(prefab) || IgnoredPlantBranchPrefabs.Contains(prefab))
                return null;
            if (OnGamePlantIdMap.TryGetValue(prefab, out var known) && catalog.Plants.ContainsKey(known))
                return known;

            foreach (var p in catalog.Plants.Values)
            {
                if (!string.IsNullOrEmpty(p.GamePrefabId) &&
                    string.Equals(p.GamePrefabId, prefab, StringComparison.OrdinalIgnoreCase))
                    return p.Id;
            }

            string snake = "plant_" + ToSnakeCase(prefab);
            if (catalog.Plants.ContainsKey(snake))
                return snake;

            if (prefab.EndsWith("Plant", StringComparison.OrdinalIgnoreCase) && prefab.Length > 5)
            {
                string trimmedSnake = "plant_" + ToSnakeCase(prefab.Substring(0, prefab.Length - 5));
                if (catalog.Plants.ContainsKey(trimmedSnake))
                    return trimmedSnake;
            }

            string compactPrefab = prefab.Replace("_", "").Replace("Plant", "");
            foreach (var p in catalog.Plants.Values)
            {
                if (string.IsNullOrEmpty(p.EnName)) continue;
                string compactEn = p.EnName.Replace(" ", "").Replace("-", "").Replace("Plant", "");
                if (!string.IsNullOrEmpty(compactEn) &&
                    string.Equals(compactEn, compactPrefab, StringComparison.OrdinalIgnoreCase))
                {
                    return p.Id;
                }
            }
            return null;
        }

        private static bool IsFlowerPotReceptacle(ReceptacleMonitor rm)
        {
            if (rm == null) return false;
            try
            {
                var rec = rm.GetReceptacle();
                if (rec == null) return false;
                string recPrefab = rec.PrefabID().Name;
                if (string.IsNullOrEmpty(recPrefab)) return false;
                return recPrefab.IndexOf("FlowerVase", StringComparison.OrdinalIgnoreCase) >= 0 ||
                       recPrefab.IndexOf("HangingPot", StringComparison.OrdinalIgnoreCase) >= 0;
            }
            catch
            {
                return false;
            }
        }

        public static List<PlantEntry> ScanColonyPlants(
            CatalogRepository catalog,
            int? worldId = null,
            HashSet<string> unknownPrefabs = null,
            int? minX = null,
            int? maxX = null,
            int? minY = null,
            int? maxY = null)
        {
            var counts = new Dictionary<(string PlantId, bool Wild, bool FlowerPot), int>();
            var seenInstanceIds = new HashSet<int>();

            void InspectPlantBehaviour(KMonoBehaviour comp)
            {
                try
                {
                    if (comp == null || comp.gameObject == null) return;
                    int goId = comp.gameObject.GetInstanceID();
                    if (!seenInstanceIds.Add(goId)) return;
                    if (worldId.HasValue && comp.GetMyWorldId() != worldId.Value) return;
                    int cell = Grid.PosToCell(comp);
                    if (!IsCellInRect(cell, minX, maxX, minY, maxY)) return;

                    string prefab = TryGetPrefabName(comp);
                    if (string.IsNullOrEmpty(prefab) || IgnoredPlantBranchPrefabs.Contains(prefab)) return;

                    string mappedId = TryMapPlantPrefab(catalog, prefab);
                    if (string.IsNullOrEmpty(mappedId))
                    {
                        if (unknownPrefabs != null && comp.GetComponent<Crop>() != null)
                            unknownPrefabs.Add(prefab);
                        return;
                    }

                    catalog.Plants.TryGetValue(mappedId, out var spec);
                    var rm = comp.GetComponent<ReceptacleMonitor>();
                    bool inFlowerPot = IsFlowerPotReceptacle(rm);
                    bool isReplanted = (rm != null && rm.Replanted) || inFlowerPot;
                    bool isWild = (spec != null && spec.WildOnly) || !isReplanted;
                    bool isFlowerPot = !isWild && inFlowerPot;

                    var key = (mappedId, isWild, isFlowerPot);
                    counts[key] = counts.TryGetValue(key, out var c) ? c + 1 : 1;
                }
                catch { }
            }

            try
            {
                if (Components.Crops != null)
                {
                    foreach (var crop in Components.Crops.Items)
                        InspectPlantBehaviour(crop);
                }
                if (Components.Uprootables != null)
                {
                    foreach (var up in Components.Uprootables.Items)
                        InspectPlantBehaviour(up);
                }
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] ScanColonyPlants error: {ex.Message}");
            }

            long ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            var list = new List<PlantEntry>();
            int idx = 0;
            foreach (var kv in counts.OrderByDescending(k => k.Value))
            {
                list.Add(new PlantEntry
                {
                    InstanceId = $"save-plt-{ts}-{idx++}-{kv.Key.PlantId}",
                    PlantId = kv.Key.PlantId,
                    Count = kv.Value,
                    Wild = kv.Key.Wild,
                    FlowerPot = kv.Key.FlowerPot,
                    FarmerTouch = false
                });
            }
            return list;
        }

        private static string ToSnakeCase(string pascal)
        {
            if (string.IsNullOrEmpty(pascal)) return "";
            var sb = new System.Text.StringBuilder(pascal.Length + 8);
            for (int i = 0; i < pascal.Length; i++)
            {
                char ch = pascal[i];
                if (char.IsUpper(ch) && i > 0 && !char.IsUpper(pascal[i - 1]))
                    sb.Append('_');
                sb.Append(char.ToLowerInvariant(ch));
            }
            return sb.ToString();
        }
    }
}
