using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using OniModulePlannerMod.Models;
using PeterHan.PLib.Core;

namespace OniModulePlannerMod.Services
{
    public static class SaveGameBridge
    {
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
                {
                    return $"colony:{SaveGame.Instance.BaseName.Trim()}";
                }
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

        public static List<GeyserInstance> ScanAnalyzedGeysers(CatalogRepository catalog, int? filterWorldId = null)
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

                    var studyable = geyser.GetComponent<Studyable>();
                    if (studyable != null && !studyable.Studied)
                        continue;

                    string rawTypeId = geyser.configuration.geyserType?.id;
                    if (string.IsNullOrEmpty(rawTypeId) || !OnGameGeyserIdMap.TryGetValue(rawTypeId, out var mappedId))
                        continue;
                    if (!catalog.AllGeysers.TryGetValue(mappedId, out var spec))
                        continue;

                    double emitRateGs = geyser.configuration.GetEmitRate() * 1000.0; // kg/s -> g/s
                    double erDuration = geyser.configuration.GetOnDuration();
                    double erPeriod = geyser.configuration.GetIterationLength();
                    double activeCycles = geyser.configuration.GetYearOnDuration() / 600.0;
                    double totalCycles = geyser.configuration.GetYearLength() / 600.0;
                    int cell = Grid.PosToCell(geyser);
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
            { "Slogo", "slogo" },
            { "Gildgo", "glidgo" },
            { "Blowter", "blowter" },
            { "Beakon", "beakon" },
            { "Seaquine", "seaquine" },
            { "Kelpole", "kelpole" },
            { "Orehull", "orehull" },
            { "GloSquid", "glo_squid" }
        };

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
            { "TowerKelp", "plant_aquatic_kelp" },
            { "AquaticKelp", "plant_aquatic_kelp" },
            { "GumPalm", "plant_gum_palm" },
            { "GumTree", "plant_gum_palm" },
            { "Sodicane", "plant_sodicane" },
            { "SaltCane", "plant_sodicane" },
            { "MusselSprout", "plant_mussel_sprout" },
            { "FlueCoral", "plant_flue_coral" },
            { "Starnacle", "plant_starnacle" },
            { "Clampum", "plant_clampum" },
            { "Tublia", "plant_tublia" },
            { "Pinpoket", "plant_pinpoket" }
        };

        private static readonly HashSet<string> IgnoredPlantBranchPrefabs = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "ForestTreeBranch",
            "SpaceTreeBranch",
            "VineBranch",
            "BuriedItem"
        };

        public sealed class SaveScanSnapshot
        {
            public int NormalDupes { get; set; }
            public int BionicDupes { get; set; }
            public int Flydos { get; set; }
            public List<BuildingEntry> Buildings { get; set; } = new List<BuildingEntry>();
            public List<RanchEntry> Ranches { get; set; } = new List<RanchEntry>();
            public List<PlantEntry> Plants { get; set; } = new List<PlantEntry>();
            public List<GeyserInstance> Geysers { get; set; } = new List<GeyserInstance>();
            public List<string> UnknownPlantPrefabs { get; set; } = new List<string>();
        }

        public static SaveScanSnapshot ScanSaveSnapshot(CatalogRepository catalog, IEnumerable<string> enabledDlcs, int? worldId = null)
        {
            var (norm, bio, fly) = ScanColonyDuplicants(worldId);
            var unknownPlants = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            return new SaveScanSnapshot
            {
                NormalDupes = norm,
                BionicDupes = bio,
                Flydos = fly,
                Buildings = ScanColonyBuildings(catalog, enabledDlcs, worldId),
                Ranches = ScanColonyCritters(catalog, worldId),
                Plants = ScanColonyPlants(catalog, worldId, unknownPlants),
                Geysers = ScanAnalyzedGeysers(catalog, worldId),
                UnknownPlantPrefabs = unknownPlants.OrderBy(x => x).ToList()
            };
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

        public static List<BuildingEntry> ScanColonyBuildings(CatalogRepository catalog, IEnumerable<string> enabledDlcs, int? worldId = null)
        {
            var counts = new Dictionary<string, int>();
            var bldMap = catalog.GetActiveBuildingMap(enabledDlcs);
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
                            string prefab = TryGetPrefabName(bc);
                            if (string.IsNullOrEmpty(prefab)) continue;

                            string mappedId = null;
                            if (OnGameBuildingIdMap.TryGetValue(prefab, out var known) && bldMap.ContainsKey(known))
                                mappedId = known;
                            else
                            {
                                string snake = ToSnakeCase(prefab);
                                if (bldMap.ContainsKey(snake))
                                    mappedId = snake;
                            }

                            if (!string.IsNullOrEmpty(mappedId))
                                counts[mappedId] = counts.TryGetValue(mappedId, out var c) ? c + 1 : 1;
                        }
                        catch { }
                    }
                }
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] ScanColonyBuildings error: {ex.Message}");
            }

            long ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            var list = new List<BuildingEntry>();
            int idx = 0;
            foreach (var kv in counts.OrderByDescending(k => k.Value))
            {
                var spec = bldMap[kv.Key];
                list.Add(new BuildingEntry
                {
                    InstanceId = $"save-bld-{ts}-{idx++}-{kv.Key}",
                    BuildingId = kv.Key,
                    Count = kv.Value,
                    UptimePercent = Math.Round(spec.DefaultUptime * 100),
                    SupportEnabled = false,
                    SupportStacks = 1
                });
            }
            return list;
        }

        public static List<RanchEntry> ScanColonyCritters(CatalogRepository catalog, int? worldId = null)
        {
            var counts = new Dictionary<(string CritterId, bool Tame), int>();
            try
            {
                if (Components.Brains != null)
                {
                    foreach (var b in Components.Brains.Items)
                    {
                        try
                        {
                            if (b == null || !b.HasTag(GameTags.Creature)) continue;
                            if (worldId.HasValue && b.GetMyWorldId() != worldId.Value) continue;
                            string prefab = TryGetPrefabName(b);
                            if (string.IsNullOrEmpty(prefab)) continue;
                            // Skip babies
                            if (prefab.EndsWith("Baby", StringComparison.OrdinalIgnoreCase)) continue;

                            string mappedId = null;
                            if (OnGameCritterIdMap.TryGetValue(prefab, out var known) && catalog.Critters.ContainsKey(known))
                                mappedId = known;
                            else
                            {
                                string snake = ToSnakeCase(prefab);
                                if (catalog.Critters.ContainsKey(snake))
                                    mappedId = snake;
                            }
                            if (string.IsNullOrEmpty(mappedId)) continue;

                            bool isWild = b.HasTag(GameTags.Creatures.Wild) || b.GetSMI<WildnessMonitor.Instance>() == null;
                            var key = (mappedId, !isWild);
                            counts[key] = counts.TryGetValue(key, out var c) ? c + 1 : 1;
                        }
                        catch { }
                    }
                }
            }
            catch (Exception ex)
            {
                PUtil.LogWarning($"[OniModulePlanner] ScanColonyCritters error: {ex.Message}");
            }

            long ts = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            var list = new List<RanchEntry>();
            int idx = 0;
            foreach (var kv in counts.OrderByDescending(k => k.Value))
            {
                var spec = catalog.Critters[kv.Key.CritterId];
                list.Add(new RanchEntry
                {
                    InstanceId = $"save-crt-{ts}-{idx++}-{kv.Key.CritterId}",
                    CritterId = kv.Key.CritterId,
                    DietId = spec.Diets.FirstOrDefault()?.Id ?? "",
                    Count = kv.Value,
                    TameHappy = kv.Key.Tame,
                    AquaticGroomed = kv.Key.Tame,
                    PlantMode = "domestic",
                    EggMode = "hatch_meat",
                    SeaquineMilkMode = spec.Id == "seaquine" ? "sustain_milk" : null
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

            string snake = "plant_" + ToSnakeCase(prefab);
            if (catalog.Plants.ContainsKey(snake))
                return snake;

            if (prefab.EndsWith("Plant", StringComparison.OrdinalIgnoreCase) && prefab.Length > 5)
            {
                string trimmedSnake = "plant_" + ToSnakeCase(prefab.Substring(0, prefab.Length - 5));
                if (catalog.Plants.ContainsKey(trimmedSnake))
                    return trimmedSnake;
            }

            // Fallback: match against catalog plant EnName without spaces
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

        public static List<PlantEntry> ScanColonyPlants(CatalogRepository catalog, int? worldId = null, HashSet<string> unknownPrefabs = null)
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
                // 1. Standard harvestable crops
                if (Components.Crops != null)
                {
                    foreach (var crop in Components.Crops.Items)
                        InspectPlantBehaviour(crop);
                }

                // 2. Non-crop / special plants (Wheezewort, Oxyfern, Arbor/Bonbon Tree trunks, Ovagro Vine Mother, Mimika Bud, Critter Trap, Flower-pot plants)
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
