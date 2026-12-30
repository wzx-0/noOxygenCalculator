using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using HarmonyLib;
using Klei.AI;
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
            public string UptimeSource { get; set; } = "Default"; // FiveCycleAvg | CurrentCycle | LiveDisabled | FlowEstimate | LiveActive | Default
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
            { "molten_aluminium", "aluminum_volcano" },
            { "molten_tungsten", "tungsten_volcano" },
            { "molten_niobium", "niobium_volcano" },
            { "molten_nickel", "nickel_volcano" },
            { "chlorine_gas_cool", "cool_chlorine_gas_vent" },
            { "oil_drip", "leaky_oil_fissure" },
            { "liquid_sulfur", "sulfur_geyser" },
            { "polluted_brine", "polluted_brine_vent" },
            { "polluted_brine_vent", "polluted_brine_vent" },
            { "murky_brine", "polluted_brine_vent" },
            { "thermal_gas", "thermal_gas_fissure" },
            { "thermal_gas_fissure", "thermal_gas_fissure" },
            { "tidal_spring", "tidal_spring" },
            { "MoltenSaltGeyser", "ir_molten_salt_geyser" },
            { "AmmoniaGeyser", "ir_liquid_ammonia_geyser" },
            { "NitrogenVent", "ir_nitrogen_vent" },
            { "SourWaterGeyser", "ir_sulfuric_acid_geyser" },
            { "AmmoniumWaterGeyser", "ir_toxic_slurry_geyser" },
            { "PhosphorusGeyser", "ir_phosphorus_geyser" },
            { "HotMercuryGasVent", "ir_hot_mercury_gas_vent" },
            { "RawGasVent", "ir_raw_gas_vent" }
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
            { "SteamTurbine", "steam_turbine" },
            { "TidalTurbine", "tidal_turbine" },
            { "ReefGenerator", "tidal_turbine" },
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
            { "ChemicalRefinery", "emulsifier_biodiesel" },
            { "PlywoodPress", "plywood_press" },
            { "FabricatedWoodMaker", "plywood_press" },
            { "Vulcanizer", "vulcanizer_rubber" },
            { "RubberMaker", "vulcanizer_rubber" },
            { "LiquidConditioner", "thermo_aquatuner" },
            { "AirConditioner", "thermo_regulator" },
            { "LiquidHeater", "liquid_tepidizer" },
            { "SpaceHeater", "space_heater" },
            { "Campfire", "wood_heater" },
            { "IceMachine", "ice_maker" },
            { "IceKettle", "ice_kettle" },
            { "MassiveHeatSink", "aetn" },
            { "SapTree", "experiment_52b" },
            { "GasPump", "gas_pump" },
            { "GasMiniPump", "mini_gas_pump" },
            { "LiquidPump", "liquid_pump" },
            { "LiquidMiniPump", "mini_liquid_pump" },
            { "SolidTransferArm", "auto_sweeper" },
            { "SolidConduitInbox", "conveyor_loader" },
            { "SolidConduitOutbox", "conveyor_receptacle" },
            { "SolidLogicValve", "conveyor_shutoff" },
            { "SolidVent", "conveyor_chute" },
            { "AutoMiner", "robo_miner" },
            { "SweepBotStation", "sweepy_dock" },
            { "GasFilter", "gas_filter" },
            { "LiquidFilter", "liquid_filter" },
            { "SolidFilter", "solid_filter" },
            { "GasLogicValve", "gas_shutoff" },
            { "LiquidLogicValve", "liquid_shutoff" },
            { "GasBottler", "canister_filler" },
            { "BottleEmptierGas", "canister_emptier" },
            { "StorageLockerSmart", "smart_storage_bin" },
            { "PressureDoor", "mechanized_airlock" },
            { "PowerTransformer", "power_transformer" },
            { "PowerTransformerSmall", "power_transformer" },
            { "HighEnergyParticleRedirector", "radbolt_reflector" },
            { "Kiln", "kiln_ceramic" },
            { "GlassForge", "glass_forge" },
            { "MetalRefinery", "metal_refinery_iron" },
            { "RockCrusher", "rock_crusher_sand" },
            { "OxyliteRefinery", "oxylite_refinery" },
            { "Chlorinator", "bleach_stone_hopper" },
            { "UraniumCentrifuge", "uranium_centrifuge" },
            { "NuclearReactor", "research_reactor" },
            { "HighEnergyParticleSpawner", "radbolt_generator" },
            { "SupermaterialRefinery", "molecular_forge_insulation" },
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
            { "DLC1CosmicResearchCenter", "virtual_planetarium" },
            { "NuclearResearchCenter", "materials_study_terminal" },
            { "DataMiner", "data_miner" },
            { "MercuryCeilingLight", "mercury_ceiling_light" },
            { "RadiationLight", "radiation_lamp" },
            { "CraftingTable", "crafting_table_metal_power_bank" },
            { "PowerBankCharger", "power_bank_charger" },
            { "ElectrobankCharger", "power_bank_charger" },
            { "LubricationStation", "lubrication_station" },
            { "OilChanger", "lubrication_station" },
            { "GunkEmptier", "gunk_extractor" },
            { "FlushToilet", "lavatory" },
            { "WashSink", "sink" },
            { "Shower", "shower" },
            { "Outhouse", "outhouse" },
            { "HandSanitizer", "hand_sanitizer" },
            { "OreScrubber", "ore_scrubber" },
            { "AquaticGroomingStation", "aquatic_grooming_station" },
            { "UnderwaterRanchStation", "aquatic_grooming_station" },
            { "AquaticShearingStation", "aquatic_shearing_station" },
            { "UnderwaterShearingStation", "aquatic_shearing_station" },
            { "AquaticMilkingStation", "aquatic_milking_station" },
            { "UnderwaterMilkingStation", "aquatic_milking_station" },
            { "MarineDrill", "marine_drill" },
            { "UnderwaterVentDrill", "marine_drill" },
            // Industrial Revolution (Ronivan's Legacy) extra multi-prefab aliases
            { "DecompressionLiquidValve", "ir_hp_decompress_valve" },
            { "Chemical_AIO_ChlorinePump", "ir_filtered_gas_pump" },
            { "Chemical_CrudeOilRefineryStaged", "ir_oil_cracker" },
            { "AIO_FridgeLarge", "ir_cryo_freezer" },
            { "LightReactor", "ir_abwr_reactor" },
            { "HPA_TransferArm", "ir_industrial_sweeper" },
            { "WallGasTank", "ir_small_gas_reservoir" },
            { "WallLiquidTank", "ir_small_liquid_reservoir" }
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
            { "OilFloaterHighTemp", "molten_slickster" },
            { "OilFloaterDecor", "longhair_slickster" },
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
            "UnderwaterRanchStation",
            "UnderwaterShearingStation",
            "UnderwaterMilkingStation",
            "AquaticGroomingStation",
            "AquaticShearingStation",
            "AquaticMilkingStation"
        };

        private static readonly HashSet<string> RanchFeederPrefabs = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "CreatureFeeder",
            "FishFeeder",
            "MilkFeeder",
            "UnderwaterMilkFeeder"
        };

        private static readonly HashSet<string> RanchDropOffPrefabs = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "CreatureDeliveryPoint",
            "CritterDropOff",
            "FishDeliveryPoint"
        };

        private static readonly HashSet<string> RanchPickUpPrefabs = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "CritterPickUp",
            "FishPickUp"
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

        // Map ONI SimHash / Item Prefab Tag names that differ from catalog.json snake_case materialIds
        private static readonly Dictionary<string, string> OnGameMaterialTagMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            { "SlimeMold", "slime" },
            { "ToxicSand", "polluted_dirt" },
            { "DirtyWater", "polluted_water" },
            { "ContaminatedOxygen", "polluted_oxygen" },
            { "WoodLog", "lumber" },
            { "ColdWheatSeed", "sleet_wheat_grain" },
            { "Cuprite", "copper_ore" },
            { "Iron", "iron_ore" },
            { "Cobaltite", "cobalt_ore" },
            { "FishMeat", "pacu_fillet" },
            { "PrickleFruit", "bristle_berry" },
            { "SpiceNut", "pincha_peppernut" },
            { "SwampFruit", "bog_jelly" },
            { "HardSkinBerry", "pikeapple" },
            { "Carrot", "plume_squash_fruit" },
            { "VineFruit", "ovagro_fig" },
            { "DewDrip", "dewdrip" },
            { "CrabShell", "pokeshell_molt" },
            { "CrabWoodShell", "oakshell_molt" },
            { "SnailShell", "slogo_shell" },
            { "Katairite", "abyssalite" },
            { "Polypropylene", "plastic" },
            { "Milk", "brackene" },
            { "SeaLettuce", "lettuce" },
            { "Kelp", "nori" },
            { "DinoMeat", "tough_meat" },
            { "Resin", "resin" },
            { "SolidResin", "solid_resin" },
            { "NaturalResin", "natural_resin" },
            { "NaturalSolidResin", "natural_solid_resin" },
            { "Methane", "natural_gas" },
            { "SugarWater", "nectar" },
            { "RefinedCarbon", "refined_carbon" },
            { "FabricatedWood", "plywood" },
            { "PlantFiber", "plant_husk" },
            { "BasicFabric", "reed_fiber" },
            { "FeatherFabric", "feather_fiber" },
            { "SuperCoolant", "super_coolant" },
            { "ViscoGel", "visco_gel" },
            { "SuperInsulator", "insulation" },
            { "HardPolypropylene", "plastium" }
        };

        private sealed class CavityRanchProfile
        {
            public bool IsCreaturePen { get; set; }
            public int GroomingCount { get; set; }
            public int AquaticGroomingCount { get; set; }
            public int FeederCount { get; set; }
            public int SensorCount { get; set; }
            public int DropOffCount { get; set; }
            public int PickUpCount { get; set; }
            public int CondoCount { get; set; }
            public int? MinSensorLimit { get; set; }
            public int? DropOffLimit { get; set; }
            public HashSet<string> StoredFeederTags { get; } = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            public HashSet<string> FeederTags { get; } = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            public HashSet<string> DropOffSpeciesTags { get; } = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            public HashSet<string> PlantedIds { get; } = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            public bool HasCoreRanchFacility =>
                IsCreaturePen || GroomingCount > 0 || FeederCount > 0 || CondoCount > 0;

            public bool HasAnyFacility =>
                HasCoreRanchFacility || SensorCount > 0 || DropOffCount > 0 || PickUpCount > 0;

            public void MergeFrom(CavityRanchProfile other)
            {
                if (other == null || ReferenceEquals(this, other)) return;
                if (other.IsCreaturePen) IsCreaturePen = true;
                GroomingCount += other.GroomingCount;
                AquaticGroomingCount += other.AquaticGroomingCount;
                FeederCount += other.FeederCount;
                SensorCount += other.SensorCount;
                DropOffCount += other.DropOffCount;
                PickUpCount += other.PickUpCount;
                CondoCount += other.CondoCount;
                if (other.MinSensorLimit.HasValue)
                    MinSensorLimit = MinSensorLimit.HasValue ? Math.Min(MinSensorLimit.Value, other.MinSensorLimit.Value) : other.MinSensorLimit;
                if (other.DropOffLimit.HasValue)
                    DropOffLimit = DropOffLimit.HasValue ? Math.Max(DropOffLimit.Value, other.DropOffLimit.Value) : other.DropOffLimit;
                foreach (var t in other.StoredFeederTags) StoredFeederTags.Add(t);
                foreach (var t in other.FeederTags) FeederTags.Add(t);
                foreach (var t in other.DropOffSpeciesTags) DropOffSpeciesTags.Add(t);
                foreach (var p in other.PlantedIds) PlantedIds.Add(p);
            }

            public string BuildEvidenceSummary()
            {
                var parts = new List<string>();
                if (IsCreaturePen) parts.Add("畜舍");
                if (AquaticGroomingCount > 0) parts.Add("水生照料台");
                else if (GroomingCount > 0) parts.Add("照料/修剪台");
                if (FeederCount > 0) parts.Add("喂食器");
                if (CondoCount > 0) parts.Add("小动物公寓");
                if (SensorCount > 0) parts.Add(MinSensorLimit.HasValue ? $"传感器(限{MinSensorLimit.Value})" : "动物传感器");
                if (DropOffCount > 0) parts.Add(DropOffLimit.HasValue ? $"放生点(限{DropOffLimit.Value})" : "放生点");
                if (PickUpCount > 0) parts.Add("移除器");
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

                bool hasIr = false;
                var mods = Global.Instance?.modManager?.mods;
                if (mods != null)
                {
                    hasIr = mods.Any(m =>
                        m != null &&
                        m.IsActive() &&
                        ((m.staticID != null && (m.staticID.IndexOf("Ronivan", StringComparison.OrdinalIgnoreCase) >= 0 ||
                                                 m.staticID.IndexOf("IndustrialRevolution", StringComparison.OrdinalIgnoreCase) >= 0)) ||
                         (m.title != null && (m.title.IndexOf("Industrial Revolution", StringComparison.OrdinalIgnoreCase) >= 0 ||
                                              m.title.IndexOf("Ronivan", StringComparison.OrdinalIgnoreCase) >= 0 ||
                                              m.title.IndexOf("工业革命", StringComparison.Ordinal) >= 0))));
                }
                if (!hasIr)
                {
                    try
                    {
                        hasIr = Assets.GetBuildingDef("Chemical_AdvancedKiln") != null
                             || Assets.GetBuildingDef("Biochemistry_ExpellerPress") != null
                             || Assets.GetBuildingDef("PressureGasPump") != null;
                    }
                    catch { }
                }
                if (hasIr) result.Add("industrial_rev");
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
                var bld = bc as Building ?? bc.GetComponent<Building>();
                int[] cells = bld != null ? bld.PlacementCells : null;
                if (cells == null)
                {
                    cells = Traverse.Create(bc).Property("PlacementCells").GetValue<int[]>()
                        ?? Traverse.Create(bc).Field("placementCells").GetValue<int[]>();
                }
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
                int allWorldsTotal = 0;
                foreach (var world in ClusterManager.Instance.WorldContainers)
                {
                    if (world == null) continue;
                    var worldGeysers = Components.Geysers.GetItems(world.id);
                    if (worldGeysers == null) continue;
                    allWorldsTotal += worldGeysers.Count;
                    if (filterWorldId.HasValue && world.id != filterWorldId.Value) continue;
                    allGeysers.AddRange(worldGeysers);
                }

                string saveKey = GetCurrentSaveKey();
                int idx = 1;
                int skippedUnstudied = 0;
                var unmappedIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                var cellStackCounts = new Dictionary<long, int>();
                foreach (var geyser in allGeysers)
                {
                    if (geyser == null || geyser.configuration == null)
                        continue;

                    int cell = Grid.PosToCell(geyser);
                    if (!IsCellInRect(cell, minX, maxX, minY, maxY))
                        continue;

                    var studyable = geyser.GetComponent<Studyable>();
                    if (studyable != null && !studyable.Studied)
                    {
                        skippedUnstudied++;
                        continue;
                    }

                    string rawTypeId = geyser.configuration.geyserType?.id;
                    if (string.IsNullOrEmpty(rawTypeId))
                        continue;

                    GeyserSpec spec = null;
                    if (OnGameGeyserIdMap.TryGetValue(rawTypeId, out var mappedId))
                        catalog.AllGeysers.TryGetValue(mappedId, out spec);
                    if (spec == null)
                        catalog.AllGeysers.TryGetValue(rawTypeId, out spec);
                    if (spec == null)
                        catalog.AllGeysers.TryGetValue(ToSnakeCase(rawTypeId), out spec);
                    if (spec == null)
                    {
                        unmappedIds.Add(rawTypeId);
                        continue;
                    }

                    double emitRateGs = geyser.configuration.GetEmitRate() * 1000.0;
                    double erDuration = geyser.configuration.GetOnDuration();
                    double erPeriod = geyser.configuration.GetIterationLength();
                    double activeCycles = geyser.configuration.GetYearOnDuration() / 600.0;
                    double totalCycles = geyser.configuration.GetYearLength() / 600.0;
                    int worldId = geyser.GetMyWorldId();

                    long cellKey = ((long)worldId << 32) | (uint)cell;
                    int stackIndex = cellStackCounts.TryGetValue(cellKey, out var prevCnt) ? prevCnt + 1 : 1;
                    cellStackCounts[cellKey] = stackIndex;
                    string instanceId = stackIndex == 1
                        ? $"save-gey-{(saveKey ?? "unknown")}-w{worldId}-c{cell}"
                        : $"save-gey-{(saveKey ?? "unknown")}-w{worldId}-c{cell}-n{stackIndex}";

                    list.Add(new GeyserInstance
                    {
                        InstanceId = instanceId,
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

                string unmappedNote = unmappedIds.Count > 0 ? $", unmapped=[{string.Join(", ", unmappedIds)}]" : "";
                Debug.Log($"[OniModulePlanner] ScanAnalyzedGeysers: filterWorldId={(filterWorldId.HasValue ? filterWorldId.Value.ToString() : "ALL")}, allWorldsTotal={allWorldsTotal}, inFilter={allGeysers.Count}, matched={list.Count}, skippedUnstudied={skippedUnstudied}{unmappedNote}");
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
            var dlcList = new List<string>();
            if (enabledDlcs != null)
            {
                foreach (var d in enabledDlcs)
                    if (!string.IsNullOrEmpty(d) && !dlcList.Contains(d)) dlcList.Add(d);
            }
            foreach (var detected in DetectActiveDlcs())
                if (!string.IsNullOrEmpty(detected) && !dlcList.Contains(detected)) dlcList.Add(detected);
            if (dlcList.Count == 0) dlcList.Add("base");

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
                    FarmerTouch = p.FarmerTouch,
                    Mutation = p.Mutation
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
                    if (cs.MeatKgPerDeath > 0)
                        internalProducedMats.Add(string.IsNullOrEmpty(cs.MeatType) ? "meat" : cs.MeatType);
                    if (cs.EggShellKgPerEgg > 0)
                        internalProducedMats.Add("egg_shell");
                    if (cs.EggsPerCycleHappy > 0 || cs.EggsPerCycleWild > 0)
                        internalProducedMats.Add("raw_egg");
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
                bool hasMeasuredUptime = sb.UptimeSource == "FiveCycleAvg" || sb.UptimeSource == "CurrentCycle";
                bool hasInternalSupply = spec != null && spec.LogisticsSpec == null && spec.Inputs != null &&
                    spec.Inputs.Any(inp => internalProducedMats.Contains(inp.MaterialId));
                bool isLogistics = spec != null && spec.LogisticsSpec != null;

                probeMod.Buildings.Add(new BuildingEntry
                {
                    InstanceId = entry.InstanceId,
                    BuildingId = entry.BuildingId,
                    Count = entry.Count,
                    UptimePercent = hasMeasuredUptime
                        ? entry.UptimePercent
                        : (allDisabled ? 0 : Math.Round((spec?.DefaultUptime ?? 1.0) * 100)),
                    AutoDutyFromFlow = !hasMeasuredUptime && !allDisabled && (isLogistics || hasInternalSupply),
                    AutoDutyBasis = (!hasMeasuredUptime && hasInternalSupply) ? "supply" : null,
                    SupportEnabled = entry.SupportEnabled,
                    SupportStacks = entry.SupportStacks,
                    EnabledStages = entry.EnabledStages,
                    StageConfigs = entry.StageConfigs,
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

                // Preserve genuine in-game 5-cycle / current-cycle Operational average uptime
                if (sb.UptimeSource == "FiveCycleAvg" || sb.UptimeSource == "CurrentCycle")
                    continue;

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

        private static bool _opReflectionInit;
        private static MethodInfo _opGetUptimeOverCycles;
        private static MethodInfo _opGetCurrentCycleUptime;
        private static MethodInfo _opGetLastCycleUptime;
        private static FieldInfo _opUptimeDataField;

        private static readonly string[] ModPrefabPrefixes =
        {
            "Chemical_",
            "Biochemistry_",
            "Metallurgy_",
            "Mining_",
            "HPA_",
            "AIO_",
            "Custom_",
            "DLC1"
        };

        private static void EnsureOperationalReflection()
        {
            if (_opReflectionInit) return;
            _opReflectionInit = true;
            try
            {
                const BindingFlags flags = BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic;
                var opType = typeof(Operational);
                _opGetUptimeOverCycles = opType.GetMethod("GetUptimeOverCycles", flags, null, new[] { typeof(int) }, null);
                _opGetCurrentCycleUptime = opType.GetMethod("GetCurrentCycleUptime", flags, null, Type.EmptyTypes, null);
                _opGetLastCycleUptime = opType.GetMethod("GetLastCycleUptime", flags, null, Type.EmptyTypes, null);
                _opUptimeDataField = opType.GetField("uptimeData", flags);
            }
            catch { }
        }

        private static bool TryReadBuilding5CycleUptime(KMonoBehaviour bc, out double uptimePct, out bool hasFiveCycleHistory)
        {
            uptimePct = 0;
            hasFiveCycleHistory = false;
            if (bc == null) return false;
            try
            {
                var op = bc.GetComponent<Operational>();
                if (op == null) return false;

                EnsureOperationalReflection();

                int histCount = 0;
                object rawHist = _opUptimeDataField != null ? _opUptimeDataField.GetValue(op) : null;
                if (rawHist is ICollection col) histCount = col.Count;

                // Prefer Operational.GetUptimeOverCycles(5) (built-in ONI 5-cycle moving average)
                if (_opGetUptimeOverCycles != null)
                {
                    object res = _opGetUptimeOverCycles.Invoke(op, new object[] { 5 });
                    if (res is float f5 && !float.IsNaN(f5) && !float.IsInfinity(f5))
                    {
                        if (histCount > 0)
                        {
                            uptimePct = Math.Max(0.0, Math.Min(100.0, f5 * 100.0));
                            hasFiveCycleHistory = true;
                            return true;
                        }
                        if (f5 > 0.0001f)
                        {
                            uptimePct = Math.Max(0.0, Math.Min(100.0, f5 * 100.0));
                            hasFiveCycleHistory = false;
                            return true;
                        }
                    }
                }

                // Fallback: average up to last 5 elements directly from uptimeData if present
                if (histCount > 0 && rawHist is IEnumerable enumerable)
                {
                    var vals = new List<double>();
                    foreach (var item in enumerable)
                    {
                        if (item is float fv && !float.IsNaN(fv) && !float.IsInfinity(fv))
                            vals.Add(fv);
                        else if (item is double dv && !double.IsNaN(dv) && !double.IsInfinity(dv))
                            vals.Add(dv);
                    }
                    if (vals.Count > 0)
                    {
                        int take = Math.Min(5, vals.Count);
                        double sum = 0;
                        for (int i = vals.Count - take; i < vals.Count; i++) sum += vals[i];
                        uptimePct = Math.Max(0.0, Math.Min(100.0, (sum / take) * 100.0));
                        hasFiveCycleHistory = true;
                        return true;
                    }
                }

                // Brand new building (< 1 completed cycle): read current cycle uptime
                if (_opGetCurrentCycleUptime != null)
                {
                    object cur = _opGetCurrentCycleUptime.Invoke(op, null);
                    if (cur is float fc && !float.IsNaN(fc) && !float.IsInfinity(fc))
                    {
                        uptimePct = Math.Max(0.0, Math.Min(100.0, fc * 100.0));
                        hasFiveCycleHistory = false;
                        return true;
                    }
                }

                if (_opGetLastCycleUptime != null)
                {
                    object last = _opGetLastCycleUptime.Invoke(op, null);
                    if (last is float fl && !float.IsNaN(fl) && !float.IsInfinity(fl))
                    {
                        uptimePct = Math.Max(0.0, Math.Min(100.0, fl * 100.0));
                        hasFiveCycleHistory = true;
                        return true;
                    }
                }
            }
            catch { }
            return false;
        }

        private static string StripBaseDisplayName(string raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return "";
            string s = System.Text.RegularExpressions.Regex.Replace(raw, "<[^>]+>", "").Trim();
            int p1 = s.IndexOf('(');
            int p2 = s.IndexOf('（');
            int cut = -1;
            if (p1 > 0 && p2 > 0) cut = Math.Min(p1, p2);
            else if (p1 > 0) cut = p1;
            else if (p2 > 0) cut = p2;
            if (cut > 0) s = s.Substring(0, cut).Trim();
            return s;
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

        private static Dictionary<string, List<BuildingRecipe>> BuildDisplayNameToRecipesIndex(Dictionary<string, BuildingRecipe> bldMap)
        {
            var idx = new Dictionary<string, List<BuildingRecipe>>(StringComparer.OrdinalIgnoreCase);
            void AddKey(string key, BuildingRecipe r)
            {
                if (string.IsNullOrWhiteSpace(key)) return;
                string k = key.Trim();
                if (!idx.TryGetValue(k, out var list))
                {
                    list = new List<BuildingRecipe>();
                    idx[k] = list;
                }
                if (!list.Contains(r)) list.Add(r);
            }

            foreach (var r in bldMap.Values)
            {
                if (r == null) continue;
                if (string.Equals(r.Category, "thermal_phase", StringComparison.OrdinalIgnoreCase) &&
                    r.Id != "ice_maker" && r.Id != "ice_kettle" && r.Id != "aetn")
                    continue;
                AddKey(r.MachineName, r);
                AddKey(StripBaseDisplayName(r.Name), r);
                AddKey(StripBaseDisplayName(r.EnName), r);
            }
            return idx;
        }

        private static bool MatchesMaterialTagSet(string materialId, HashSet<string> rawTags)
        {
            if (string.IsNullOrEmpty(materialId) || rawTags == null || rawTags.Count == 0) return false;
            string compact = materialId.Replace("_", "");
            foreach (var rawTag in rawTags)
            {
                if (string.IsNullOrEmpty(rawTag)) continue;
                string mapped = ResolveMaterialIdFromGameTag(rawTag);
                if (string.Equals(mapped, materialId, StringComparison.OrdinalIgnoreCase))
                    return true;
                if (string.Equals(rawTag.Replace("_", ""), compact, StringComparison.OrdinalIgnoreCase))
                    return true;
            }
            return false;
        }

        private static string DisambiguateBuildingRecipe(KMonoBehaviour bc, string prefab, List<BuildingRecipe> candidates, Dictionary<string, BuildingRecipe> bldMap)
        {
            if (candidates == null || candidates.Count == 0) return null;
            if (candidates.Count == 1) return candidates[0].Id;

            try
            {
                // 1. ComplexFabricator: inspect active working order or queued recipes first (most authoritative)
                var fab = bc.GetComponent<ComplexFabricator>();
                if (fab != null)
                {
                    var activeRecipes = new List<ComplexRecipe>();
                    if (fab.CurrentWorkingOrder != null)
                        activeRecipes.Add(fab.CurrentWorkingOrder);
                    var allRecipes = fab.GetRecipes();
                    if (allRecipes != null)
                    {
                        foreach (var r in allRecipes)
                        {
                            if (r == null || activeRecipes.Contains(r)) continue;
                            if (fab.GetRecipeQueueCount(r) != 0)
                                activeRecipes.Add(r);
                        }
                    }

                    if (activeRecipes.Count > 0)
                    {
                        var fabInTags = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                        var fabOutTags = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                        foreach (var r in activeRecipes)
                        {
                            if (r.ingredients != null)
                                foreach (var ing in r.ingredients)
                                    if (ing != null && ing.material.IsValid) fabInTags.Add(ing.material.Name);
                            if (r.results != null)
                                foreach (var res in r.results)
                                    if (res != null && res.material.IsValid) fabOutTags.Add(res.material.Name);
                        }

                        BuildingRecipe bestCand = null;
                        int bestScore = 0;
                        foreach (var cand in candidates)
                        {
                            int score = 0;
                            if (cand.Inputs != null)
                                foreach (var inp in cand.Inputs)
                                    if (MatchesMaterialTagSet(inp.MaterialId, fabInTags)) score += 2;
                            if (cand.Outputs != null)
                                foreach (var outp in cand.Outputs)
                                    if (MatchesMaterialTagSet(outp.MaterialId, fabOutTags)) score += 3;
                            if (score > bestScore)
                            {
                                bestScore = score;
                                bestCand = cand;
                            }
                        }
                        if (bestCand != null && bestScore > 0)
                            return bestCand.Id;
                    }
                }

                // 2. Inspect stored items across ALL Storage components, ConduitConsumer, ElementConverter & TreeFilterable
                var foundTags = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                var storages = bc.GetComponents<Storage>();
                if (storages != null)
                {
                    foreach (var st in storages)
                    {
                        if (st == null || st.items == null) continue;
                        foreach (var item in st.items)
                        {
                            if (item == null) continue;
                            var kpid = item.GetComponent<KPrefabID>();
                            if (kpid != null && kpid.PrefabTag.IsValid) foundTags.Add(kpid.PrefabTag.Name);
                            var pe = item.GetComponent<PrimaryElement>();
                            if (pe != null) foundTags.Add(pe.ElementID.ToString());
                        }
                    }
                }
                var consumers = bc.GetComponents<ConduitConsumer>();
                if (consumers != null)
                {
                    foreach (var cc in consumers)
                    {
                        if (cc == null) continue;
                        if (cc.capacityTag.IsValid && cc.capacityTag != GameTags.Any)
                            foundTags.Add(cc.capacityTag.Name);
                    }
                }
                var tf = bc.GetComponent<TreeFilterable>();
                if (tf != null)
                {
                    var tags = tf.GetTags();
                    if (tags != null)
                        foreach (var t in tags) foundTags.Add(t.Name);
                }

                if (foundTags.Count > 0)
                {
                    BuildingRecipe bestCand = null;
                    int bestScore = 0;
                    foreach (var cand in candidates)
                    {
                        if (cand.Inputs == null) continue;
                        int score = 0;
                        foreach (var inp in cand.Inputs)
                            if (MatchesMaterialTagSet(inp.MaterialId, foundTags)) score += 2;
                        if (score > bestScore)
                        {
                            bestScore = score;
                            bestCand = cand;
                        }
                    }
                    if (bestCand != null && bestScore > 0)
                        return bestCand.Id;
                }
            }
            catch { }

            // Fallback: prefer explicit OnGameBuildingIdMap primary entry, else shortest candidate ID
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

        private sealed class BuildingScanAccumulator
        {
            public int Total;
            public int Active;
            public int Disabled;
            public double UptimeSum;
            public int UptimeSampleCount;
            public int FiveCycleSampleCount;
            public int CurrentCycleSampleCount;
        }

        private static string ResolveBuildingCatalogId(
            KMonoBehaviour bc,
            string prefab,
            Dictionary<string, BuildingRecipe> bldMap,
            Dictionary<string, List<BuildingRecipe>> prefabIndex,
            Dictionary<string, List<BuildingRecipe>> nameIndex)
        {
            if (string.IsNullOrEmpty(prefab)) return null;

            // 1. Direct match against catalog gamePrefabId index
            if (prefabIndex.TryGetValue(prefab, out var candidates) && candidates.Count > 0)
                return DisambiguateBuildingRecipe(bc, prefab, candidates, bldMap);

            // 2. Explicit alias table (and expand to sibling recipes sharing the same GamePrefabId / MachineGroup)
            if (OnGameBuildingIdMap.TryGetValue(prefab, out var known) && bldMap.TryGetValue(known, out var knownSpec))
            {
                if (!string.IsNullOrEmpty(knownSpec.GamePrefabId) &&
                    prefabIndex.TryGetValue(knownSpec.GamePrefabId, out var aliasCands) &&
                    aliasCands.Count > 1)
                {
                    return DisambiguateBuildingRecipe(bc, prefab, aliasCands, bldMap);
                }
                return known;
            }

            // 3. Stripped mod/DLC prefix match (Chemical_, Biochemistry_, Metallurgy_, HPA_, AIO_, DLC1...)
            foreach (var pfx in ModPrefabPrefixes)
            {
                if (prefab.StartsWith(pfx, StringComparison.OrdinalIgnoreCase) && prefab.Length > pfx.Length)
                {
                    string stripped = prefab.Substring(pfx.Length);
                    if (prefabIndex.TryGetValue(stripped, out var strippedCands) && strippedCands.Count > 0)
                        return DisambiguateBuildingRecipe(bc, stripped, strippedCands, bldMap);
                    if (OnGameBuildingIdMap.TryGetValue(stripped, out var strippedKnown) && bldMap.ContainsKey(strippedKnown))
                        return strippedKnown;
                }
            }

            // 4. Snake-case exact or ir_ prefixed match
            string snake = ToSnakeCase(prefab);
            if (bldMap.ContainsKey(snake)) return snake;
            if (bldMap.ContainsKey("ir_" + snake)) return "ir_" + snake;

            // 5. Fallback: live localized display name (handles renamed/modded prefabs)
            try
            {
                string rawName = bc.GetProperName();
                if (!string.IsNullOrWhiteSpace(rawName))
                {
                    string cleanName = StripBaseDisplayName(rawName);
                    if (!string.IsNullOrEmpty(cleanName) && nameIndex.TryGetValue(cleanName, out var nameCands) && nameCands.Count > 0)
                        return DisambiguateBuildingRecipe(bc, prefab, nameCands, bldMap);
                }
            }
            catch { }

            return null;
        }

        private static List<KMonoBehaviour> CollectCandidateBuildingObjects(
            int? worldId,
            int? minX,
            int? maxX,
            int? minY,
            int? maxY)
        {
            var result = new List<KMonoBehaviour>();
            var visitedGoIds = new HashSet<int>();

            void TryAdd(GameObject go, KMonoBehaviour compHint = null)
            {
                if (go == null) return;
                int id = go.GetInstanceID();
                if (!visitedGoIds.Add(id)) return;
                // Skip unbuilt blueprints / construction errands
                if (go.GetComponent<Constructable>() != null || go.GetComponent<BuildingUnderConstruction>() != null)
                    return;
                var comp = compHint ?? (KMonoBehaviour)go.GetComponent<BuildingComplete>() ?? go.GetComponent<KPrefabID>();
                if (comp == null) return;
                if (worldId.HasValue && comp.GetMyWorldId() != worldId.Value) return;
                if (!IsBuildingInRect(comp, minX, maxX, minY, maxY)) return;
                result.Add(comp);
            }

            // 1. Primary source: Components.BuildingCompletes
            if (Components.BuildingCompletes != null)
            {
                foreach (var bc in Components.BuildingCompletes.Items)
                {
                    try
                    {
                        if (bc != null) TryAdd(bc.gameObject, bc);
                    }
                    catch { }
                }
            }

            // 2. Secondary sweep: Grid.Objects on Building / AttachableBuilding / Backwall layers
            //    Catches POI buildings (SapTree / Experiment 52B, MassiveHeatSink / AETN) and modded structures
            //    that do not register into Components.BuildingCompletes.
            int[] scanLayers = { (int)ObjectLayer.Building, (int)ObjectLayer.AttachableBuilding, (int)ObjectLayer.Backwall };
            if (minX.HasValue && maxX.HasValue && minY.HasValue && maxY.HasValue)
            {
                int x0 = Math.Max(0, minX.Value);
                int x1 = Math.Min(Grid.WidthInCells - 1, maxX.Value);
                int y0 = Math.Max(0, minY.Value);
                int y1 = Math.Min(Grid.HeightInCells - 1, maxY.Value);
                for (int y = y0; y <= y1; y++)
                {
                    for (int x = x0; x <= x1; x++)
                    {
                        int cell = Grid.XYToCell(x, y);
                        if (!Grid.IsValidCell(cell)) continue;
                        for (int li = 0; li < scanLayers.Length; li++)
                        {
                            var go = Grid.Objects[cell, scanLayers[li]];
                            if (go != null) TryAdd(go);
                        }
                    }
                }
            }
            else if (ClusterManager.Instance != null && ClusterManager.Instance.WorldContainers != null)
            {
                foreach (var w in ClusterManager.Instance.WorldContainers)
                {
                    if (w == null || w.IsModuleInterior) continue;
                    if (!w.IsDiscovered && !w.IsStartWorld) continue;
                    if (worldId.HasValue && w.id != worldId.Value) continue;
                    int x0 = Math.Max(0, w.WorldOffset.x);
                    int x1 = Math.Min(Grid.WidthInCells - 1, w.WorldOffset.x + w.WorldSize.x - 1);
                    int y0 = Math.Max(0, w.WorldOffset.y);
                    int y1 = Math.Min(Grid.HeightInCells - 1, w.WorldOffset.y + w.WorldSize.y - 1);
                    for (int y = y0; y <= y1; y++)
                    {
                        for (int x = x0; x <= x1; x++)
                        {
                            int cell = Grid.XYToCell(x, y);
                            if (!Grid.IsValidCell(cell)) continue;
                            for (int li = 0; li < scanLayers.Length; li++)
                            {
                                var go = Grid.Objects[cell, scanLayers[li]];
                                if (go != null) TryAdd(go);
                            }
                        }
                    }
                }
            }

            return result;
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
            var counts = new Dictionary<string, BuildingScanAccumulator>();
            var bldMap = catalog.GetActiveBuildingMap(enabledDlcs);
            var prefabIndex = BuildPrefabToRecipesIndex(bldMap);
            var nameIndex = BuildDisplayNameToRecipesIndex(bldMap);

            try
            {
                var candidates = CollectCandidateBuildingObjects(worldId, minX, maxX, minY, maxY);
                foreach (var bc in candidates)
                {
                    try
                    {
                        if (bc == null) continue;
                        string prefab = TryGetPrefabName(bc);
                        if (string.IsNullOrEmpty(prefab)) continue;

                        string mappedId = ResolveBuildingCatalogId(bc, prefab, bldMap, prefabIndex, nameIndex);
                        if (string.IsNullOrEmpty(mappedId))
                        {
                            unknownPrefabs?.Add(prefab);
                            continue;
                        }

                        var (isActive, isDisabled) = InspectBuildingLiveStatus(bc);
                        bool hasUptime = TryReadBuilding5CycleUptime(bc, out double uptimePct, out bool isFiveCycle);

                        if (!counts.TryGetValue(mappedId, out var acc))
                        {
                            acc = new BuildingScanAccumulator();
                            counts[mappedId] = acc;
                        }
                        acc.Total++;
                        if (isActive) acc.Active++;
                        if (isDisabled) acc.Disabled++;
                        if (hasUptime)
                        {
                            acc.UptimeSum += uptimePct;
                            acc.UptimeSampleCount++;
                            if (isFiveCycle) acc.FiveCycleSampleCount++;
                            else acc.CurrentCycleSampleCount++;
                        }
                        else if (isDisabled)
                        {
                            acc.UptimeSum += 0.0;
                            acc.UptimeSampleCount++;
                        }
                    }
                    catch { }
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
                var acc = kv.Value;

                double resolvedUptime;
                string uptimeSource;
                string uptimeHint;

                if (acc.UptimeSampleCount > 0)
                {
                    resolvedUptime = Math.Round(Math.Max(0.0, Math.Min(100.0, acc.UptimeSum / acc.UptimeSampleCount)), 1);
                    if (acc.FiveCycleSampleCount > 0)
                    {
                        uptimeSource = "FiveCycleAvg";
                        uptimeHint = acc.Disabled >= acc.Total && resolvedUptime < 0.1
                            ? "近5周期 0% (已禁用)"
                            : $"近5周期均值 {resolvedUptime:0.#}%";
                    }
                    else if (acc.CurrentCycleSampleCount > 0)
                    {
                        uptimeSource = "CurrentCycle";
                        uptimeHint = $"本周期均值 {resolvedUptime:0.#}%";
                    }
                    else
                    {
                        uptimeSource = "LiveDisabled";
                        uptimeHint = "已禁用";
                    }
                }
                else
                {
                    resolvedUptime = acc.Disabled >= acc.Total ? 0 : Math.Round(spec.DefaultUptime * 100);
                    uptimeSource = acc.Disabled >= acc.Total ? "LiveDisabled" : (acc.Active > 0 ? "LiveActive" : "Default");
                    uptimeHint = acc.Disabled >= acc.Total
                        ? "已禁用"
                        : (acc.Active > 0 ? $"运行中 {acc.Active}/{acc.Total}" : "默认基准");
                }

                var entry = new BuildingEntry
                {
                    InstanceId = $"save-bld-{ts}-{idx++}-{kv.Key}",
                    BuildingId = kv.Key,
                    Count = acc.Total,
                    UptimePercent = resolvedUptime,
                    AutoDutyFromFlow = false,
                    SupportEnabled = false,
                    SupportStacks = 1
                };
                list.Add(new ScannedBuildingItem
                {
                    Entry = entry,
                    LiveActiveCount = acc.Active,
                    LiveDisabledCount = acc.Disabled,
                    EstimatedUptimePct = resolvedUptime,
                    UptimeSource = uptimeSource,
                    UptimeHint = uptimeHint
                });
            }
            return list;
        }

        private static void RecordFacilityOnProfile(CavityRanchProfile profile, KPrefabID bKpid, string bPrefab)
        {
            if (profile == null || bKpid == null || string.IsNullOrEmpty(bPrefab)) return;

            if (RanchGroomingPrefabs.Contains(bPrefab) ||
                bPrefab.IndexOf("RanchStation", StringComparison.OrdinalIgnoreCase) >= 0 ||
                bPrefab.IndexOf("GroomingStation", StringComparison.OrdinalIgnoreCase) >= 0 ||
                bPrefab.IndexOf("ShearingStation", StringComparison.OrdinalIgnoreCase) >= 0 ||
                bPrefab.IndexOf("MilkingStation", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                profile.GroomingCount++;
                if (bPrefab.IndexOf("Underwater", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    bPrefab.IndexOf("Aquatic", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    profile.AquaticGroomingCount++;
                }
            }
            else if (RanchFeederPrefabs.Contains(bPrefab) || bPrefab.IndexOf("Feeder", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                profile.FeederCount++;
                // Prioritize actually stored food items in the feeder over broad TreeFilterable selections
                var storages = bKpid.GetComponents<Storage>();
                if (storages != null)
                {
                    foreach (var st in storages)
                    {
                        if (st == null || st.items == null) continue;
                        foreach (var item in st.items)
                        {
                            if (item == null) continue;
                            var itemKpid = item.GetComponent<KPrefabID>();
                            if (itemKpid != null && itemKpid.PrefabTag.IsValid)
                                profile.StoredFeederTags.Add(itemKpid.PrefabTag.Name);
                        }
                    }
                }
                var tf = bKpid.GetComponent<TreeFilterable>();
                if (tf != null)
                {
                    var tags = tf.GetTags();
                    if (tags != null)
                        foreach (var t in tags) profile.FeederTags.Add(t.Name);
                }
            }
            else if (RanchSensorPrefabs.Contains(bPrefab) || bPrefab.IndexOf("CritterCountSensor", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                profile.SensorCount++;
                var sensor = bKpid.GetComponent<LogicCritterCountSensor>();
                if (sensor != null && sensor.countThreshold > 0)
                {
                    int thresh = sensor.countThreshold;
                    profile.MinSensorLimit = profile.MinSensorLimit.HasValue ? Math.Min(profile.MinSensorLimit.Value, thresh) : thresh;
                }
            }
            else if (RanchDropOffPrefabs.Contains(bPrefab) ||
                     bPrefab.IndexOf("CritterDropOff", StringComparison.OrdinalIgnoreCase) >= 0 ||
                     bPrefab.IndexOf("DeliveryPoint", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                profile.DropOffCount++;
                var cap = bKpid.GetComponent<BaggableCritterCapacityTracker>();
                if (cap != null && cap.creatureLimit > 0)
                {
                    int lim = cap.creatureLimit;
                    profile.DropOffLimit = profile.DropOffLimit.HasValue ? Math.Max(profile.DropOffLimit.Value, lim) : lim;
                }
                var tf = bKpid.GetComponent<TreeFilterable>();
                if (tf != null)
                {
                    var tags = tf.GetTags();
                    if (tags != null)
                        foreach (var t in tags) profile.DropOffSpeciesTags.Add(t.Name);
                }
            }
            else if (RanchPickUpPrefabs.Contains(bPrefab) ||
                     bPrefab.IndexOf("CritterPickUp", StringComparison.OrdinalIgnoreCase) >= 0 ||
                     bPrefab.IndexOf("FishPickUp", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                profile.PickUpCount++;
                var cap = bKpid.GetComponent<BaggableCritterCapacityTracker>();
                if (cap != null && cap.creatureLimit > 0)
                {
                    int lim = cap.creatureLimit;
                    profile.DropOffLimit = profile.DropOffLimit.HasValue ? Math.Min(profile.DropOffLimit.Value, lim) : lim;
                }
            }
            else if (RanchCondoPrefabs.Contains(bPrefab) || bPrefab.IndexOf("CritterCondo", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                profile.CondoCount++;
            }
        }

        private static bool IsRanchFacilityPrefab(string bPrefab)
        {
            if (string.IsNullOrEmpty(bPrefab)) return false;
            return RanchGroomingPrefabs.Contains(bPrefab) ||
                   RanchFeederPrefabs.Contains(bPrefab) ||
                   RanchDropOffPrefabs.Contains(bPrefab) ||
                   RanchPickUpPrefabs.Contains(bPrefab) ||
                   RanchSensorPrefabs.Contains(bPrefab) ||
                   RanchCondoPrefabs.Contains(bPrefab) ||
                   bPrefab.IndexOf("RanchStation", StringComparison.OrdinalIgnoreCase) >= 0 ||
                   bPrefab.IndexOf("GroomingStation", StringComparison.OrdinalIgnoreCase) >= 0 ||
                   bPrefab.IndexOf("ShearingStation", StringComparison.OrdinalIgnoreCase) >= 0 ||
                   bPrefab.IndexOf("MilkingStation", StringComparison.OrdinalIgnoreCase) >= 0 ||
                   bPrefab.IndexOf("CritterCountSensor", StringComparison.OrdinalIgnoreCase) >= 0 ||
                   bPrefab.IndexOf("CritterCondo", StringComparison.OrdinalIgnoreCase) >= 0 ||
                   bPrefab.IndexOf("CritterDropOff", StringComparison.OrdinalIgnoreCase) >= 0 ||
                   bPrefab.IndexOf("CritterPickUp", StringComparison.OrdinalIgnoreCase) >= 0 ||
                   bPrefab.IndexOf("FishPickUp", StringComparison.OrdinalIgnoreCase) >= 0 ||
                   bPrefab.IndexOf("DeliveryPoint", StringComparison.OrdinalIgnoreCase) >= 0;
        }

        private static (Dictionary<CavityInfo, CavityRanchProfile> CavityProfiles, Dictionary<FishOvercrowingManager.Pond, CavityRanchProfile> PondProfiles) BuildRanchFacilityIndices(
            CatalogRepository catalog,
            int? worldId,
            List<CavityInfo> allCavities)
        {
            var cavityProfiles = new Dictionary<CavityInfo, CavityRanchProfile>();
            var pondProfiles = new Dictionary<FishOvercrowingManager.Pond, CavityRanchProfile>();
            var roomProber = Game.Instance?.roomProber;
            var fishMgr = FishOvercrowingManager.Instance;

            CavityRanchProfile GetOrCreateCavity(CavityInfo cav)
            {
                if (cav == null) return null;
                if (!cavityProfiles.TryGetValue(cav, out var prof))
                {
                    prof = new CavityRanchProfile();
                    string roomTypeId = cav.room?.roomType?.Id ?? "";
                    prof.IsCreaturePen =
                        string.Equals(roomTypeId, "CreaturePen", StringComparison.OrdinalIgnoreCase) ||
                        roomTypeId.IndexOf("Ranch", StringComparison.OrdinalIgnoreCase) >= 0 ||
                        roomTypeId.IndexOf("Stable", StringComparison.OrdinalIgnoreCase) >= 0;
                    if (cav.plants != null)
                    {
                        foreach (var pKpid in cav.plants)
                        {
                            if (pKpid == null) continue;
                            string pId = TryMapPlantPrefab(catalog, pKpid.PrefabTag.Name);
                            if (!string.IsNullOrEmpty(pId)) prof.PlantedIds.Add(pId);
                        }
                    }
                    cavityProfiles[cav] = prof;
                }
                return prof;
            }

            CavityRanchProfile GetOrCreatePond(FishOvercrowingManager.Pond pond)
            {
                if (pond == null) return null;
                if (!pondProfiles.TryGetValue(pond, out var prof))
                {
                    prof = new CavityRanchProfile();
                    pondProfiles[pond] = prof;
                }
                return prof;
            }

            try
            {
                if (allCavities != null)
                {
                    foreach (var cav in allCavities)
                    {
                        if (cav == null) continue;
                        if (cav.room != null || (cav.creatures != null && cav.creatures.Count > 0) || (cav.fishes != null && cav.fishes.Count > 0))
                            GetOrCreateCavity(cav);
                    }
                }

                // Index ALL completed ranch facilities directly from Components.BuildingCompletes
                // so large cavities (> maxRoomSize) and liquid ponds below FishFeeder/FishDeliveryPoint are never missed.
                if (Components.BuildingCompletes != null)
                {
                    foreach (var bc in Components.BuildingCompletes.Items)
                    {
                        try
                        {
                            if (bc == null) continue;
                            if (worldId.HasValue && bc.GetMyWorldId() != worldId.Value) continue;
                            if (!bc.TryGetComponent<KPrefabID>(out var bKpid)) continue;
                            string bPrefab = bKpid.PrefabTag.Name ?? "";
                            if (!IsRanchFacilityPrefab(bPrefab)) continue;

                            int originCell = Grid.PosToCell(bc);
                            var targetCells = new HashSet<int>();
                            if (Grid.IsValidCell(originCell)) targetCells.Add(originCell);

                            // FishFeeder's feeding cell is at feederOffset (0, -2) inside the liquid pond
                            var feeder = bc.GetComponent<CreatureFeeder>();
                            if (feeder != null && (feeder.feederOffset.x != 0 || feeder.feederOffset.y != 0))
                            {
                                int fc = Grid.OffsetCell(originCell, feeder.feederOffset);
                                if (Grid.IsValidCell(fc)) targetCells.Add(fc);
                            }
                            if (string.Equals(bPrefab, "FishFeeder", StringComparison.OrdinalIgnoreCase))
                            {
                                int c1 = Grid.OffsetCell(originCell, new CellOffset(0, -1));
                                int c2 = Grid.OffsetCell(originCell, new CellOffset(0, -2));
                                int c3 = Grid.OffsetCell(originCell, new CellOffset(0, -3));
                                if (Grid.IsValidCell(c1)) targetCells.Add(c1);
                                if (Grid.IsValidCell(c2)) targetCells.Add(c2);
                                if (Grid.IsValidCell(c3)) targetCells.Add(c3);
                            }

                            // FishDeliveryPoint / FishPickUp / CreatureDeliveryPoint use BaggableCritterCapacityTracker.cavityOffset
                            var capTracker = bc.GetComponent<BaggableCritterCapacityTracker>();
                            if (capTracker != null)
                            {
                                int cc = Grid.OffsetCell(originCell, capTracker.cavityOffset);
                                if (Grid.IsValidCell(cc)) targetCells.Add(cc);
                                if (capTracker.requireLiquidOffset)
                                {
                                    int below1 = Grid.OffsetCell(originCell, new CellOffset(0, -1));
                                    int below2 = Grid.OffsetCell(originCell, new CellOffset(0, -2));
                                    if (Grid.IsValidCell(below1)) targetCells.Add(below1);
                                    if (Grid.IsValidCell(below2)) targetCells.Add(below2);
                                }
                            }

                            var recordedCavities = new HashSet<CavityInfo>();
                            var recordedPonds = new HashSet<FishOvercrowingManager.Pond>();
                            foreach (int c in targetCells)
                            {
                                if (roomProber != null)
                                {
                                    var cav = roomProber.GetCavityForCell(c);
                                    if (cav != null && recordedCavities.Add(cav))
                                        RecordFacilityOnProfile(GetOrCreateCavity(cav), bKpid, bPrefab);
                                }
                                if (fishMgr != null)
                                {
                                    var pond = fishMgr.GetPond(c);
                                    if (pond != null && recordedPonds.Add(pond))
                                        RecordFacilityOnProfile(GetOrCreatePond(pond), bKpid, bPrefab);
                                }
                            }
                        }
                        catch { }
                    }
                }
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] BuildRanchFacilityIndices error: {ex.Message}");
            }

            return (cavityProfiles, pondProfiles);
        }

        private static string ResolveMaterialIdFromGameTag(string tag)
        {
            if (string.IsNullOrEmpty(tag)) return null;
            if (OnGameMaterialTagMap.TryGetValue(tag, out var mapped))
                return mapped;
            return ToSnakeCase(tag);
        }

        private static bool MatchDietInputAgainstTags(CritterDietOption diet, HashSet<string> tags)
        {
            if (diet?.Input == null || string.IsNullOrEmpty(diet.Input.MaterialId) || tags == null || tags.Count == 0)
                return false;
            string targetId = diet.Input.MaterialId;
            string compactTarget = targetId.Replace("_", "");
            foreach (var rawTag in tags)
            {
                if (string.IsNullOrEmpty(rawTag)) continue;
                string mapped = ResolveMaterialIdFromGameTag(rawTag);
                if (string.Equals(mapped, targetId, StringComparison.OrdinalIgnoreCase))
                    return true;
                if (string.Equals(rawTag.Replace("_", ""), compactTarget, StringComparison.OrdinalIgnoreCase))
                    return true;
            }
            return false;
        }

        private static string InferDietIdFromProfile(CritterSpec spec, CavityRanchProfile profile)
        {
            if (spec == null || spec.Diets == null || spec.Diets.Count == 0) return "";
            if (profile == null) return spec.Diets[0].Id;

            // 1. Prefer items actually stored inside a feeder in this room/pond
            if (profile.StoredFeederTags.Count > 0)
            {
                foreach (var diet in spec.Diets)
                {
                    if (MatchDietInputAgainstTags(diet, profile.StoredFeederTags))
                        return diet.Id;
                }
            }

            // 2. Next check configured feeder TreeFilterable tags
            if (profile.FeederTags.Count > 0)
            {
                foreach (var diet in spec.Diets)
                {
                    if (MatchDietInputAgainstTags(diet, profile.FeederTags))
                        return diet.Id;
                }
            }

            // 3. Next check live plants planted in the same cavity (for Drecko, Pip, Gassy Moo, Glo-Squid, etc.)
            if (profile.PlantedIds.Count > 0)
            {
                foreach (var diet in spec.Diets)
                {
                    string livePlantId = diet.LivePlant?.PlantId;
                    if (!string.IsNullOrEmpty(livePlantId) && profile.PlantedIds.Contains(livePlantId))
                        return diet.Id;
                }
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

        private static List<CavityInfo> GetAllRoomProberCavities()
        {
            var result = new List<CavityInfo>();
            try
            {
                var roomProber = Game.Instance?.roomProber;
                if (roomProber == null) return result;

                var cavityVec = Traverse.Create(roomProber).Field("cavityInfos").GetValue<KCompactedVector<CavityInfo>>();
                if (cavityVec != null)
                {
                    var dataList = cavityVec.GetDataList();
                    if (dataList != null)
                    {
                        foreach (var c in dataList)
                            if (c != null) result.Add(c);
                    }
                }
                else if (roomProber.rooms != null)
                {
                    foreach (var r in roomProber.rooms)
                        if (r?.cavity != null) result.Add(r.cavity);
                }
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] GetAllRoomProberCavities fallback: {ex.Message}");
            }
            return result;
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

            var allCavities = GetAllRoomProberCavities();
            var (cavityProfiles, pondProfiles) = BuildRanchFacilityIndices(catalog, worldId, allCavities);
            var fishMgr = FishOvercrowingManager.Instance;

            var seenGoIds = new HashSet<int>();
            var grouped = new Dictionary<(string CritterId, CritterScanClass Class, string DietId), (int Count, HashSet<CavityInfo> Rooms, string Evidence, int? Limit, bool AquaticGroomed)>();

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
                        prefab.EndsWith("Egg", StringComparison.OrdinalIgnoreCase) ||
                        kpid.gameObject.GetDef<BabyMonitor.Def>() != null)
                        return;

                    string mappedId = TryMapCritterPrefab(catalog, prefab, catalogPrefabLookup);
                    if (string.IsNullOrEmpty(mappedId))
                    {
                        unknownPrefabs?.Add(prefab);
                        return;
                    }

                    var wildSmi = kpid.GetSMI<WildnessMonitor.Instance>();
                    bool isWild = kpid.HasTag(GameTags.Creatures.Wild) || (wildSmi != null ? wildSmi.IsWild() : true);

                    var crowdSmi = kpid.GetSMI<OvercrowdingMonitor.Instance>();
                    var cavity = knownCavity ?? crowdSmi?.cavity;
                    if (cavity == null && Game.Instance?.roomProber != null && Grid.IsValidCell(cell))
                        cavity = Game.Instance.roomProber.GetCavityForCell(cell);
                    var pond = crowdSmi?.pond ?? (fishMgr != null && Grid.IsValidCell(cell) ? fishMgr.GetPond(cell) : null);

                    // Combine cavity and pond facility profiles (crucial for aquatic critters in large open cavities)
                    CavityRanchProfile combinedProfile = null;
                    if (cavity != null && cavityProfiles.TryGetValue(cavity, out var cp))
                    {
                        combinedProfile = new CavityRanchProfile();
                        combinedProfile.MergeFrom(cp);
                    }
                    if (pond != null && pondProfiles.TryGetValue(pond, out var pp))
                    {
                        if (combinedProfile == null) combinedProfile = new CavityRanchProfile();
                        combinedProfile.MergeFrom(pp);
                    }

                    var effects = kpid.GetComponent<Effects>();
                    bool hasRanchedEffect = effects != null && effects.HasEffect("Ranched");
                    bool hasAteFromFeeder = effects != null && effects.HasEffect("AteFromFeeder");
                    bool isCramped = effects != null && effects.HasEffect("FutureOvercrowded");
                    bool isOvercrowded = kpid.HasTag(GameTags.Creatures.Overcrowded);
                    bool isConfined = kpid.HasTag(GameTags.Creatures.Confined);

                    var spec = catalog.Critters[mappedId];
                    CritterScanClass cls;
                    string evidence;
                    int? limitHint = null;
                    string dietId = spec.Diets.FirstOrDefault()?.Id ?? "";
                    bool isAquaticGroomed = false;

                    if (isWild)
                    {
                        cls = CritterScanClass.Wild;
                        evidence = "野生";
                    }
                    else
                    {
                        bool hasStableOrGrooming = (combinedProfile != null && (combinedProfile.IsCreaturePen || combinedProfile.GroomingCount > 0)) || hasRanchedEffect;
                        bool hasFeederOrCondo = (combinedProfile != null && (combinedProfile.FeederCount > 0 || combinedProfile.CondoCount > 0)) || hasAteFromFeeder;

                        if (isConfined)
                        {
                            cls = CritterScanClass.FreeRangeOverflow;
                            evidence = "禁闭/溢流演化池";
                        }
                        else if (hasStableOrGrooming)
                        {
                            // Real ranch with CreaturePen / GroomingStation / active Ranched buff.
                            // Temporary Overcrowded or FutureOvercrowded (e.g. un-swept egg or newborn baby) still counts as RealRanch.
                            cls = CritterScanClass.RealRanch;
                            string baseEv = combinedProfile != null && combinedProfile.HasAnyFacility
                                ? combinedProfile.BuildEvidenceSummary()
                                : (hasRanchedEffect ? "已照料" : "畜舍");
                            if (isOvercrowded) baseEv += "·略拥挤";
                            else if (isCramped) baseEv += "·有蛋";
                            evidence = baseEv;
                            limitHint = combinedProfile?.MinSensorLimit ?? combinedProfile?.DropOffLimit;
                            dietId = InferDietIdFromProfile(spec, combinedProfile);
                            isAquaticGroomed = spec.IsAquatic && (hasRanchedEffect || (combinedProfile != null && (combinedProfile.AquaticGroomingCount > 0 || combinedProfile.GroomingCount > 0 || combinedProfile.IsCreaturePen)));
                        }
                        else if (hasFeederOrCondo && !isOvercrowded)
                        {
                            // E.g. Pacu / aquatic ranch with FishFeeder in an open pond, or fed condo ranch
                            cls = CritterScanClass.RealRanch;
                            string baseEv = combinedProfile != null && combinedProfile.HasAnyFacility
                                ? combinedProfile.BuildEvidenceSummary()
                                : "喂食器进食";
                            if (isCramped) baseEv += "·有蛋";
                            evidence = baseEv;
                            limitHint = combinedProfile?.MinSensorLimit ?? combinedProfile?.DropOffLimit;
                            dietId = InferDietIdFromProfile(spec, combinedProfile);
                            isAquaticGroomed = spec.IsAquatic && (hasRanchedEffect || (combinedProfile != null && combinedProfile.AquaticGroomingCount > 0));
                        }
                        else
                        {
                            cls = CritterScanClass.FreeRangeOverflow;
                            if (isOvercrowded)
                                evidence = hasFeederOrCondo ? "拥挤溢流池(无照料台)" : "拥挤/溢流演化区";
                            else if (combinedProfile != null && (combinedProfile.DropOffCount > 0 || combinedProfile.PickUpCount > 0))
                                evidence = "放生演化区(无照料/喂食)";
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
                        grouped[key] = (cur.Count + 1, cur.Rooms, nextEv, nextLim, cur.AquaticGroomed || isAquaticGroomed);
                    }
                    else
                    {
                        var rooms = new HashSet<CavityInfo>();
                        if (cavity != null) rooms.Add(cavity);
                        grouped[key] = (1, rooms, evidence, limitHint, isAquaticGroomed);
                    }
                }
                catch { }
            }

            try
            {
                // Source 1: RoomProber cavities (creatures + fishes)
                foreach (var cav in allCavities)
                {
                    if (cav == null) continue;
                    if (cav.creatures != null)
                    {
                        foreach (var crKpid in cav.creatures)
                            InspectCritterObj(crKpid, cav);
                    }
                    if (cav.fishes != null)
                    {
                        foreach (var fishKpid in cav.fishes)
                            InspectCritterObj(fishKpid, cav);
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
                bool isRealRanch = kv.Key.Class == CritterScanClass.RealRanch;
                var entry = new RanchEntry
                {
                    InstanceId = $"save-crt-{ts}-{idx++}-{kv.Key.CritterId}",
                    CritterId = kv.Key.CritterId,
                    DietId = string.IsNullOrEmpty(kv.Key.DietId) ? (spec.Diets.FirstOrDefault()?.Id ?? "") : kv.Key.DietId,
                    Count = kv.Value.Count,
                    TameHappy = isRealRanch,
                    AquaticGroomed = kv.Value.AquaticGroomed,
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

        private static string TryGetPlantMutationId(CatalogRepository catalog, KMonoBehaviour comp)
        {
            if (comp == null || comp.gameObject == null) return null;
            try
            {
                var mp = comp.gameObject.GetComponent("MutantPlant");
                if (mp == null) return null;
                var idsProp = mp.GetType().GetProperty("MutationIDs");
                var ids = idsProp?.GetValue(mp, null) as System.Collections.IEnumerable;
                if (ids != null)
                {
                    foreach (var item in ids)
                    {
                        var id = item?.ToString();
                        if (!string.IsNullOrEmpty(id) &&
                            !string.Equals(id, "original", StringComparison.OrdinalIgnoreCase) &&
                            catalog?.PlantMutations != null &&
                            catalog.PlantMutations.ContainsKey(id))
                        {
                            return id;
                        }
                    }
                }
            }
            catch { }
            return null;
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
            var counts = new Dictionary<(string PlantId, bool Wild, bool FlowerPot, string Mutation), int>();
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
                    string mutationId = TryGetPlantMutationId(catalog, comp) ?? "";

                    var key = (mappedId, isWild, isFlowerPot, mutationId);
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
                    FarmerTouch = false,
                    Mutation = string.IsNullOrEmpty(kv.Key.Mutation) ? null : kv.Key.Mutation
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
