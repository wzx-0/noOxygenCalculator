using System.Collections.Generic;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace OniModulePlannerMod.Models
{
    public class SharedCatalog
    {
        [JsonProperty("schemaVersion")]
        public string SchemaVersion { get; set; }

        [JsonProperty("plannerVersion")]
        public string PlannerVersion { get; set; }

        [JsonProperty("exportedAt")]
        public string ExportedAt { get; set; }

        [JsonProperty("dlcs")]
        public List<DlcInfo> Dlcs { get; set; } = new List<DlcInfo>();

        [JsonProperty("supportTools")]
        public Dictionary<string, SupportToolInfo> SupportTools { get; set; } = new Dictionary<string, SupportToolInfo>();

        [JsonProperty("materials")]
        public List<MaterialItem> Materials { get; set; } = new List<MaterialItem>();

        [JsonProperty("buildings")]
        public List<BuildingRecipe> Buildings { get; set; } = new List<BuildingRecipe>();

        [JsonProperty("critters")]
        public List<CritterSpec> Critters { get; set; } = new List<CritterSpec>();

        [JsonProperty("critterLifecycles")]
        public Dictionary<string, CritterLifecycleSpec> CritterLifecycles { get; set; } = new Dictionary<string, CritterLifecycleSpec>();

        [JsonProperty("byproductProcessors")]
        public List<CritterByproductProcessor> ByproductProcessors { get; set; } = new List<CritterByproductProcessor>();

        [JsonProperty("foodRecipes")]
        public List<FoodRecipe> FoodRecipes { get; set; } = new List<FoodRecipe>();

        [JsonProperty("colonyPresets")]
        public List<ColonyPreset> ColonyPresets { get; set; } = new List<ColonyPreset>();

        [JsonProperty("plants")]
        public List<PlantSpec> Plants { get; set; } = new List<PlantSpec>();

        [JsonProperty("plantMutations")]
        public List<PlantMutationSpec> PlantMutations { get; set; } = new List<PlantMutationSpec>();

        [JsonProperty("plantEnvSpecs")]
        public Dictionary<string, EntityEnvSpec> PlantEnvSpecs { get; set; } = new Dictionary<string, EntityEnvSpec>();

        [JsonProperty("critterEnvSpecs")]
        public Dictionary<string, EntityEnvSpec> CritterEnvSpecs { get; set; } = new Dictionary<string, EntityEnvSpec>();

        [JsonProperty("geysers")]
        public List<GeyserSpec> Geysers { get; set; } = new List<GeyserSpec>();

        [JsonProperty("productionModules")]
        public List<ProductionModuleTemplate> ProductionModules { get; set; } = new List<ProductionModuleTemplate>();

        [JsonProperty("wikiSubgraphPresets")]
        public List<WikiSubgraphPreset> WikiSubgraphPresets { get; set; } = new List<WikiSubgraphPreset>();

        [JsonProperty("dlcRouteShortcuts")]
        public List<DlcRouteShortcut> DlcRouteShortcuts { get; set; } = new List<DlcRouteShortcut>();

        [JsonProperty("graphExtraLinks")]
        public List<GraphExtraLink> GraphExtraLinks { get; set; } = new List<GraphExtraLink>();

        [JsonProperty("machineGroups")]
        public List<MachineGroupSpec> MachineGroups { get; set; } = new List<MachineGroupSpec>();

        [JsonProperty("foodEnergyByMaterial")]
        public Dictionary<string, CatalogFoodEnergySpec> FoodEnergyByMaterial { get; set; } = new Dictionary<string, CatalogFoodEnergySpec>();

        [JsonProperty("preferredProducers")]
        public Dictionary<string, string> PreferredProducers { get; set; } = new Dictionary<string, string>();

        [JsonProperty("naturalLeafMaterials")]
        public List<string> NaturalLeafMaterials { get; set; } = new List<string>();

        [JsonProperty("industrialRev")]
        public IndustrialRevCatalog IndustrialRev { get; set; } = new IndustrialRevCatalog();
    }

    public class MachineGroupSpec
    {
        [JsonProperty("groupId")]
        public string GroupId { get; set; }

        [JsonProperty("machineName")]
        public string MachineName { get; set; }

        [JsonProperty("buildingIds")]
        public List<string> BuildingIds { get; set; } = new List<string>();
    }

    public class CatalogFoodEnergySpec
    {
        [JsonProperty("kcalPerUnit")]
        public double KcalPerUnit { get; set; }

        [JsonProperty("unitLabel")]
        public string UnitLabel { get; set; }

        [JsonProperty("isCookedEnergy")]
        public bool IsCookedEnergy { get; set; }

        [JsonProperty("basisLabel")]
        public string BasisLabel { get; set; }
    }

    public class IndustrialRevCatalog
    {
        [JsonProperty("submodules")]
        public List<string> Submodules { get; set; } = new List<string>();

        [JsonProperty("intentionalNonMassBuildings")]
        public List<string> IntentionalNonMassBuildings { get; set; } = new List<string>();

        [JsonProperty("materials")]
        public List<MaterialItem> Materials { get; set; } = new List<MaterialItem>();

        [JsonProperty("buildings")]
        public List<BuildingRecipe> Buildings { get; set; } = new List<BuildingRecipe>();

        [JsonProperty("geysers")]
        public List<GeyserSpec> Geysers { get; set; } = new List<GeyserSpec>();

        [JsonProperty("productionModules")]
        public List<ProductionModuleTemplate> ProductionModules { get; set; } = new List<ProductionModuleTemplate>();

        [JsonProperty("vanillaBuildingOverrides")]
        public Dictionary<string, JObject> VanillaBuildingOverrides { get; set; } = new Dictionary<string, JObject>();

        [JsonProperty("preferredProducerOverrides")]
        public Dictionary<string, string> PreferredProducerOverrides { get; set; } = new Dictionary<string, string>();
    }

    public class DlcInfo
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("name")]
        public string Name { get; set; }

        [JsonProperty("shortName")]
        public string ShortName { get; set; }

        [JsonProperty("enName")]
        public string EnName { get; set; }

        [JsonProperty("accentColor")]
        public string AccentColor { get; set; }

        [JsonProperty("locked")]
        public bool Locked { get; set; }

        [JsonProperty("isMod")]
        public bool IsMod { get; set; }

        [JsonProperty("description")]
        public string Description { get; set; }
    }

    public class SupportToolInfo
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("name")]
        public string Name { get; set; }

        [JsonProperty("enName")]
        public string EnName { get; set; }

        [JsonProperty("speedBonusPerUnit")]
        public double SpeedBonusPerUnit { get; set; }

        [JsonProperty("stackable")]
        public bool Stackable { get; set; }

        [JsonProperty("maxStacks")]
        public int MaxStacks { get; set; }
    }

    public class MaterialItem
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("name")]
        public string Name { get; set; }

        [JsonProperty("enName")]
        public string EnName { get; set; }

        [JsonProperty("state")]
        public string State { get; set; } // gas | liquid | solid | special

        [JsonProperty("dlc")]
        public string Dlc { get; set; }

        [JsonProperty("unitType")]
        public string UnitType { get; set; } // mass | power_bank | radbolt | kcal | unit

        [JsonProperty("shc")]
        public double Shc { get; set; }

        [JsonProperty("tc")]
        public double Tc { get; set; }

        [JsonProperty("freezeTemp")]
        public double? FreezeTemp { get; set; }

        [JsonProperty("freezeProduct")]
        public string FreezeProduct { get; set; }

        [JsonProperty("boilTemp")]
        public double? BoilTemp { get; set; }

        [JsonProperty("boilProduct")]
        public string BoilProduct { get; set; }

        [JsonProperty("category")]
        public string Category { get; set; }

        [JsonProperty("note")]
        public string Note { get; set; }

        [JsonProperty("modSubmodule")]
        public string ModSubmodule { get; set; }

        [JsonProperty("hazardNote")]
        public string HazardNote { get; set; }

        [JsonProperty("iconKey")]
        public string IconKey { get; set; }

        [JsonProperty("gamePrefabId")]
        public string GamePrefabId { get; set; }
    }

    public class EntityEnvSpec
    {
        [JsonProperty("minTempC")]
        public double MinTempC { get; set; }

        [JsonProperty("maxTempC")]
        public double MaxTempC { get; set; }

        [JsonProperty("medium")]
        public string Medium { get; set; }

        [JsonProperty("pressureNote")]
        public string PressureNote { get; set; }

        [JsonProperty("lightLux")]
        public string LightLux { get; set; }

        [JsonProperty("tileOrSpace")]
        public string TileOrSpace { get; set; }

        [JsonProperty("cultivationType")]
        public string CultivationType { get; set; }

        [JsonProperty("specialNote")]
        public string SpecialNote { get; set; }
    }

    public class ResourceFlow
    {
        [JsonProperty("materialId")]
        public string MaterialId { get; set; }

        [JsonProperty("amountPerCycle")]
        public double AmountPerCycle { get; set; }

        [JsonProperty("stochasticKind")]
        public string StochasticKind { get; set; } // guaranteed_range | prob_drop | weighted_pool

        [JsonProperty("chance")]
        public double? Chance { get; set; }

        [JsonProperty("batchMinKg")]
        public double? BatchMinKg { get; set; }

        [JsonProperty("batchMaxKg")]
        public double? BatchMaxKg { get; set; }

        [JsonProperty("minPerCycle")]
        public double? MinPerCycle { get; set; }

        [JsonProperty("maxPerCycle")]
        public double? MaxPerCycle { get; set; }

        [JsonProperty("poolNote")]
        public string PoolNote { get; set; }

        [JsonProperty("outputTempC")]
        public double? OutputTempC { get; set; }
    }

    public class BuildingStochasticMeta
    {
        [JsonProperty("modelLabel")]
        public string ModelLabel { get; set; }

        [JsonProperty("batchSeconds")]
        public double BatchSeconds { get; set; }

        [JsonProperty("note")]
        public string Note { get; set; }

        [JsonProperty("hazardNote")]
        public string HazardNote { get; set; }
    }

    public class ConstructionMaterial
    {
        [JsonProperty("materialId")]
        public string MaterialId { get; set; }

        [JsonProperty("amountKg")]
        public double AmountKg { get; set; }
    }

    public class BuildingLogisticsSpec
    {
        [JsonProperty("medium")]
        public string Medium { get; set; } // gas | liquid | solid | thermal | control

        [JsonProperty("role")]
        public string Role { get; set; } // pump | loader | sweeper | filter | shutoff | ...

        [JsonProperty("maxThroughputKgPerCycle")]
        public double? MaxThroughputKgPerCycle { get; set; }

        [JsonProperty("typicalDutyRange")]
        public double[] TypicalDutyRange { get; set; }

        [JsonProperty("capacityLabel")]
        public string CapacityLabel { get; set; }
    }

    public class BuildingStageSpec
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("name")]
        public string Name { get; set; }

        [JsonProperty("shortLabel")]
        public string ShortLabel { get; set; }

        [JsonProperty("defaultEnabled")]
        public bool DefaultEnabled { get; set; } = true;

        [JsonProperty("powerW")]
        public double PowerW { get; set; }

        [JsonProperty("heatKdtu")]
        public double HeatKdtu { get; set; }

        [JsonProperty("coolantHeatKdtu")]
        public double? CoolantHeatKdtu { get; set; }

        [JsonProperty("inputs")]
        public List<ResourceFlow> Inputs { get; set; } = new List<ResourceFlow>();

        [JsonProperty("outputs")]
        public List<ResourceFlow> Outputs { get; set; } = new List<ResourceFlow>();

        [JsonProperty("note")]
        public string Note { get; set; }
    }

    public class BuildingRecipe
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("name")]
        public string Name { get; set; }

        [JsonProperty("enName")]
        public string EnName { get; set; }

        [JsonProperty("category")]
        public string Category { get; set; }

        [JsonProperty("dlc")]
        public string Dlc { get; set; }

        [JsonProperty("powerW")]
        public double PowerW { get; set; }

        [JsonProperty("heatKdtu")]
        public double HeatKdtu { get; set; }

        [JsonProperty("coolantHeatKdtu")]
        public double? CoolantHeatKdtu { get; set; }

        [JsonProperty("outputTempC")]
        public double? OutputTempC { get; set; }

        [JsonProperty("defaultUptime")]
        public double DefaultUptime { get; set; }

        [JsonProperty("supportCategory")]
        public string SupportCategory { get; set; }

        [JsonProperty("logisticsSpec")]
        public BuildingLogisticsSpec LogisticsSpec { get; set; }

        [JsonProperty("inputs")]
        public List<ResourceFlow> Inputs { get; set; } = new List<ResourceFlow>();

        [JsonProperty("outputs")]
        public List<ResourceFlow> Outputs { get; set; } = new List<ResourceFlow>();

        [JsonProperty("stages")]
        public List<BuildingStageSpec> Stages { get; set; }

        [JsonProperty("fuelOptions")]
        public List<BuildingFuelOption> FuelOptions { get; set; }

        [JsonProperty("stochasticMeta")]
        public BuildingStochasticMeta StochasticMeta { get; set; }

        [JsonProperty("foodSpec")]
        public BuildingFoodSpec FoodSpec { get; set; }

        [JsonProperty("construction")]
        public List<ConstructionMaterial> Construction { get; set; } = new List<ConstructionMaterial>();

        [JsonProperty("note")]
        public string Note { get; set; }

        [JsonProperty("u60Highlight")]
        public string U60Highlight { get; set; }

        [JsonProperty("modSubmodule")]
        public string ModSubmodule { get; set; }

        [JsonProperty("vanillaOverrideSummary")]
        public string VanillaOverrideSummary { get; set; }

        [JsonProperty("requiresAllPipes")]
        public bool RequiresAllPipes { get; set; }

        [JsonProperty("machineGroup")]
        public string MachineGroup { get; set; }

        [JsonProperty("machineName")]
        public string MachineName { get; set; }

        [JsonProperty("recipeLabel")]
        public string RecipeLabel { get; set; }

        [JsonProperty("iconKey")]
        public string IconKey { get; set; }

        [JsonProperty("gamePrefabId")]
        public string GamePrefabId { get; set; }
    }

    public class BuildingFuelOption
    {
        [JsonProperty("materialId")]
        public string MaterialId { get; set; }

        [JsonProperty("label")]
        public string Label { get; set; }

        [JsonProperty("amountPerCycle")]
        public double AmountPerCycle { get; set; }
    }

    public class BuildingFoodSpec
    {
        [JsonProperty("foodName")]
        public string FoodName { get; set; }

        [JsonProperty("enFoodName")]
        public string EnFoodName { get; set; }

        [JsonProperty("kcalPerKg")]
        public double KcalPerKg { get; set; }

        [JsonProperty("massKgPerCycle")]
        public double MassKgPerCycle { get; set; }

        [JsonProperty("kcalPerCycle")]
        public double KcalPerCycle { get; set; }

        [JsonProperty("iconKey")]
        public string IconKey { get; set; }

        [JsonProperty("isRawMaterial")]
        public bool IsRawMaterial { get; set; }
    }

    public class LivePlantGrazing
    {
        [JsonProperty("plantId")]
        public string PlantId { get; set; }

        [JsonProperty("plantName")]
        public string PlantName { get; set; }

        [JsonProperty("enPlantName")]
        public string EnPlantName { get; set; }

        [JsonProperty("domesticPerCritter")]
        public double DomesticPerCritter { get; set; }

        [JsonProperty("wildPerCritter")]
        public double WildPerCritter { get; set; }

        [JsonProperty("plantFertilizer")]
        public ResourceFlow PlantFertilizer { get; set; }

        [JsonProperty("note")]
        public string Note { get; set; }

        [JsonProperty("modSubmodule")]
        public string ModSubmodule { get; set; }

        [JsonProperty("hazardNote")]
        public string HazardNote { get; set; }
    }

    public class LivePreySpec
    {
        [JsonProperty("preyGroup")]
        public string PreyGroup { get; set; } // "rhex_land_prey" | "aquatic_pacu" | "flying_critter"

        [JsonProperty("consumptionUnit")]
        public string ConsumptionUnit { get; set; } // "kcal" | "count"

        [JsonProperty("amountPerCycle")]
        public double AmountPerCycle { get; set; }

        [JsonProperty("defaultPreyCritterId")]
        public string DefaultPreyCritterId { get; set; }

        [JsonProperty("compatiblePreyIds")]
        public List<string> CompatiblePreyIds { get; set; } = new List<string>();

        [JsonProperty("babyOnlyPreyIds")]
        public List<string> BabyOnlyPreyIds { get; set; } = new List<string>();

        [JsonProperty("maxMealKcal")]
        public double? MaxMealKcal { get; set; }

        [JsonProperty("overkillDeadRateRatio")]
        public double? OverkillDeadRateRatio { get; set; }

        [JsonProperty("preyKcalOverrides")]
        public Dictionary<string, double> PreyKcalOverrides { get; set; } = new Dictionary<string, double>();

        [JsonProperty("note")]
        public string Note { get; set; }
    }

    public class ExtraCritterDietSlot
    {
        [JsonProperty("dietId")]
        public string DietId { get; set; }

        [JsonProperty("preferredPreyCritterId", NullValueHandling = NullValueHandling.Ignore)]
        public string PreferredPreyCritterId { get; set; }
    }

    public class CritterDietOption
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("label")]
        public string Label { get; set; }

        [JsonProperty("input")]
        public ResourceFlow Input { get; set; }

        [JsonProperty("livePlant")]
        public LivePlantGrazing LivePlant { get; set; }

        [JsonProperty("livePrey")]
        public LivePreySpec LivePrey { get; set; }

        [JsonProperty("outputs")]
        public List<ResourceFlow> Outputs { get; set; } = new List<ResourceFlow>();

        [JsonProperty("dlc")]
        public string Dlc { get; set; }

        [JsonProperty("environmentNote")]
        public string EnvironmentNote { get; set; }
    }

    public class CrackBonusOutput
    {
        [JsonProperty("materialId")]
        public string MaterialId { get; set; }

        [JsonProperty("amountPerEgg")]
        public double AmountPerEgg { get; set; }
    }

    public class CritterSpec
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("name")]
        public string Name { get; set; }

        [JsonProperty("enName")]
        public string EnName { get; set; }

        [JsonProperty("dlc")]
        public string Dlc { get; set; }

        [JsonProperty("isAquatic")]
        public bool IsAquatic { get; set; }

        [JsonProperty("tilesPerCritter")]
        public double TilesPerCritter { get; set; }

        [JsonProperty("eggsPerCycleHappy")]
        public double EggsPerCycleHappy { get; set; }

        [JsonProperty("eggsPerCycleWild")]
        public double EggsPerCycleWild { get; set; }

        [JsonProperty("meatKgPerDeath")]
        public double MeatKgPerDeath { get; set; }

        [JsonProperty("meatType")]
        public string MeatType { get; set; } // meat | pacu_fillet | tough_meat | squid_meat | shellfish_meat | prehistoric_pacu_fillet

        [JsonProperty("eggShellKgPerEgg")]
        public double EggShellKgPerEgg { get; set; }

        [JsonProperty("rawEggKgPerEgg")]
        public double? RawEggKgPerEgg { get; set; }

        [JsonProperty("crackEggShellKgPerEgg")]
        public double? CrackEggShellKgPerEgg { get; set; }

        [JsonProperty("crackRawEggKgPerEgg")]
        public double? CrackRawEggKgPerEgg { get; set; }

        [JsonProperty("crackBonusOutputsPerEgg")]
        public List<CrackBonusOutput> CrackBonusOutputsPerEgg { get; set; }

        [JsonProperty("deathDropOutputs")]
        public List<DeathDropOutput> DeathDropOutputs { get; set; }

        public double GetRawEggKgPerEgg()
        {
            if (EggsPerCycleHappy <= 0) return 0;
            return RawEggKgPerEgg.HasValue ? System.Math.Max(0, RawEggKgPerEgg.Value) : System.Math.Max(0, EggShellKgPerEgg);
        }

        public double GetCrackRawEggKgPerEgg()
        {
            if (EggsPerCycleHappy <= 0) return 0;
            return CrackRawEggKgPerEgg.HasValue ? System.Math.Max(0, CrackRawEggKgPerEgg.Value) : GetRawEggKgPerEgg();
        }

        public double GetCrackEggShellKgPerEgg()
        {
            if (EggsPerCycleHappy <= 0) return 0;
            return CrackEggShellKgPerEgg.HasValue ? System.Math.Max(0, CrackEggShellKgPerEgg.Value) : System.Math.Max(0, EggShellKgPerEgg);
        }

        public double GetEggMassKg()
        {
            if (EggsPerCycleHappy <= 0) return 0;
            return System.Math.Max(0, EggShellKgPerEgg) + GetRawEggKgPerEgg();
        }

        public class DeathDropOutput
        {
            [JsonProperty("materialId")]
            public string MaterialId { get; set; }

            [JsonProperty("amountPerDeath")]
            public double AmountPerDeath { get; set; }
        }

        [JsonProperty("shearingOutputs")]
        public List<ResourceFlow> ShearingOutputs { get; set; }

        [JsonProperty("diets")]
        public List<CritterDietOption> Diets { get; set; } = new List<CritterDietOption>();

        [JsonProperty("u60Note")]
        public string U60Note { get; set; }

        [JsonProperty("iconKey")]
        public string IconKey { get; set; }

        [JsonProperty("gamePrefabId")]
        public string GamePrefabId { get; set; }
    }

    public class StarvationPassiveOutputSpec
    {
        [JsonProperty("materialId")]
        public string MaterialId { get; set; }

        [JsonProperty("amountPerCycle")]
        public double AmountPerCycle { get; set; }

        [JsonProperty("note")]
        public string Note { get; set; }

        [JsonProperty("modSubmodule")]
        public string ModSubmodule { get; set; }

        [JsonProperty("hazardNote")]
        public string HazardNote { get; set; }
    }

    public class CritterLifecycleSpec
    {
        [JsonProperty("lifespanCycles")]
        public double LifespanCycles { get; set; }

        [JsonProperty("incubationCycles")]
        public double IncubationCycles { get; set; }

        [JsonProperty("babyCycles")]
        public double BabyCycles { get; set; }

        [JsonProperty("starveCycles")]
        public double StarveCycles { get; set; }

        [JsonProperty("canDrown")]
        public bool CanDrown { get; set; }

        [JsonProperty("nonDrownReason")]
        public string NonDrownReason { get; set; }

        [JsonProperty("starvationPassiveOutput")]
        public StarvationPassiveOutputSpec StarvationPassiveOutput { get; set; }
    }

    public class ByproductRatioItem
    {
        [JsonProperty("materialId")]
        public string MaterialId { get; set; }

        [JsonProperty("ratio")]
        public double Ratio { get; set; }
    }

    public class CritterByproductProcessor
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("inputMaterialId")]
        public string InputMaterialId { get; set; }

        [JsonProperty("label")]
        public string Label { get; set; }

        [JsonProperty("station")]
        public string Station { get; set; }

        [JsonProperty("outputsPerKg")]
        public List<ByproductRatioItem> OutputsPerKg { get; set; } = new List<ByproductRatioItem>();

        [JsonProperty("extraInputsPerKg")]
        public List<ByproductRatioItem> ExtraInputsPerKg { get; set; }
    }

    public class PlantSpec
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("name")]
        public string Name { get; set; }

        [JsonProperty("enName")]
        public string EnName { get; set; }

        [JsonProperty("dlc")]
        public string Dlc { get; set; }

        [JsonProperty("category")]
        public string Category { get; set; }

        [JsonProperty("wildOnly")]
        public bool WildOnly { get; set; }

        [JsonProperty("growthCycles")]
        public double? GrowthCycles { get; set; }

        [JsonProperty("mutatable")]
        public bool? Mutatable { get; set; }

        [JsonProperty("inputs")]
        public List<ResourceFlow> Inputs { get; set; } = new List<ResourceFlow>();

        [JsonProperty("outputs")]
        public List<ResourceFlow> Outputs { get; set; } = new List<ResourceFlow>();

        [JsonProperty("livePrey")]
        public LivePreySpec LivePrey { get; set; }

        [JsonProperty("note")]
        public string Note { get; set; }

        [JsonProperty("modSubmodule")]
        public string ModSubmodule { get; set; }

        [JsonProperty("hazardNote")]
        public string HazardNote { get; set; }

        [JsonProperty("iconKey")]
        public string IconKey { get; set; }

        [JsonProperty("gamePrefabId")]
        public string GamePrefabId { get; set; }
    }

    public class PlantMutationLightOverride
    {
        [JsonProperty("mode")]
        public string Mode { get; set; } // "darkness" | "min_lux"

        [JsonProperty("minLux")]
        public double? MinLux { get; set; }

        [JsonProperty("label")]
        public string Label { get; set; }
    }

    public class PlantMutationBonusCrop
    {
        [JsonProperty("materialId")]
        public string MaterialId { get; set; }

        [JsonProperty("amountPerHarvest")]
        public double AmountPerHarvest { get; set; }
    }

    public class PlantMutationSpec
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("name")]
        public string Name { get; set; }

        [JsonProperty("englishName")]
        public string EnglishName { get; set; }

        [JsonProperty("dlc")]
        public string Dlc { get; set; }

        [JsonProperty("maturityMaxMod")]
        public double MaturityMaxMod { get; set; }

        [JsonProperty("yieldAmountMod")]
        public double YieldAmountMod { get; set; }

        [JsonProperty("fertilizerUsageMod")]
        public double FertilizerUsageMod { get; set; }

        [JsonProperty("tempRangeMod")]
        public double TempRangeMod { get; set; }

        [JsonProperty("minRadiationRads")]
        public double MinRadiationRads { get; set; }

        [JsonProperty("decorBonus")]
        public double DecorBonus { get; set; }

        [JsonProperty("harvestTimeMod")]
        public double HarvestTimeMod { get; set; }

        [JsonProperty("selfHarvestOnGrown")]
        public bool SelfHarvestOnGrown { get; set; }

        [JsonProperty("lightOverride")]
        public PlantMutationLightOverride LightOverride { get; set; }

        [JsonProperty("bonusCrop")]
        public PlantMutationBonusCrop BonusCrop { get; set; }

        [JsonProperty("germsNote")]
        public string GermsNote { get; set; }

        [JsonProperty("shortSummary")]
        public string ShortSummary { get; set; }
    }

    public class GeyserTwoStageDrillSpec
    {
        [JsonProperty("drillOutputMaterialId")]
        public string DrillOutputMaterialId { get; set; }

        [JsonProperty("defaultDrillOutputKgPerCycle")]
        public double DefaultDrillOutputKgPerCycle { get; set; }

        [JsonProperty("drillInputMaterialId")]
        public string DrillInputMaterialId { get; set; }

        [JsonProperty("defaultDrillInputKgPerCycle")]
        public double DefaultDrillInputKgPerCycle { get; set; }

        [JsonProperty("drillPeakPowerW")]
        public double DrillPeakPowerW { get; set; }

        [JsonProperty("defaultDrillDutyFraction")]
        public double DefaultDrillDutyFraction { get; set; }

        [JsonProperty("stage1Label")]
        public string Stage1Label { get; set; }

        [JsonProperty("stage2Label")]
        public string Stage2Label { get; set; }

        [JsonProperty("drillBuildingName")]
        public string DrillBuildingName { get; set; }
    }

    public class GeyserSpec
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("name")]
        public string Name { get; set; }

        [JsonProperty("enName")]
        public string EnName { get; set; }

        [JsonProperty("dlc")]
        public string Dlc { get; set; }

        [JsonProperty("category")]
        public string Category { get; set; }

        [JsonProperty("outputMaterialId")]
        public string OutputMaterialId { get; set; }

        [JsonProperty("outputTempC")]
        public double OutputTempC { get; set; }

        [JsonProperty("defaultEruptionRateGs")]
        public double DefaultEruptionRateGs { get; set; }

        [JsonProperty("defaultEruptionDurationSec")]
        public double DefaultEruptionDurationSec { get; set; }

        [JsonProperty("defaultEruptionPeriodSec")]
        public double DefaultEruptionPeriodSec { get; set; }

        [JsonProperty("defaultActiveCycles")]
        public double DefaultActiveCycles { get; set; }

        [JsonProperty("defaultTotalPeriodCycles")]
        public double DefaultTotalPeriodCycles { get; set; }

        [JsonProperty("twoStageDrill")]
        public GeyserTwoStageDrillSpec TwoStageDrill { get; set; }

        [JsonProperty("note")]
        public string Note { get; set; }

        [JsonProperty("modSubmodule")]
        public string ModSubmodule { get; set; }

        [JsonProperty("hazardNote")]
        public string HazardNote { get; set; }

        [JsonProperty("iconKey")]
        public string IconKey { get; set; }

        [JsonProperty("gamePrefabId")]
        public string GamePrefabId { get; set; }
    }

    public class TemplateBuildingItem
    {
        [JsonProperty("buildingId")]
        public string BuildingId { get; set; }

        [JsonProperty("count")]
        public double Count { get; set; }

        [JsonProperty("uptimePercent")]
        public double UptimePercent { get; set; }

        [JsonProperty("supportEnabled")]
        public bool? SupportEnabled { get; set; }

        [JsonProperty("supportStacks")]
        public int? SupportStacks { get; set; }
    }

    public class TemplateCritterItem
    {
        [JsonProperty("critterId")]
        public string CritterId { get; set; }

        [JsonProperty("dietId")]
        public string DietId { get; set; }

        [JsonProperty("count")]
        public double Count { get; set; }

        [JsonProperty("tameHappy")]
        public bool? TameHappy { get; set; }

        [JsonProperty("aquaticGroomed")]
        public bool? AquaticGroomed { get; set; }

        [JsonProperty("eggMode")]
        public string EggMode { get; set; }

        [JsonProperty("incubationBoost")]
        public string IncubationBoost { get; set; }

        [JsonProperty("seaquineMilkMode")]
        public string SeaquineMilkMode { get; set; }

        [JsonProperty("happinessBonus")]
        public double? HappinessBonus { get; set; }

        [JsonProperty("processingOptions")]
        public Dictionary<string, string> ProcessingOptions { get; set; }

        [JsonProperty("preferredPreyCritterId", NullValueHandling = NullValueHandling.Ignore)]
        public string PreferredPreyCritterId { get; set; }

        [JsonProperty("extraDiets", NullValueHandling = NullValueHandling.Ignore)]
        public List<ExtraCritterDietSlot> ExtraDiets { get; set; }
    }

    public class TemplatePlantItem
    {
        [JsonProperty("plantId")]
        public string PlantId { get; set; }

        [JsonProperty("count")]
        public double Count { get; set; }

        [JsonProperty("wild")]
        public bool? Wild { get; set; }

        [JsonProperty("flowerPot")]
        public bool? FlowerPot { get; set; }

        [JsonProperty("critterBoost")]
        public string CritterBoost { get; set; }

        [JsonProperty("farmerTouch")]
        public bool? FarmerTouch { get; set; }

        [JsonProperty("mutation")]
        public string Mutation { get; set; }

        [JsonProperty("preferredPreyCritterId", NullValueHandling = NullValueHandling.Ignore)]
        public string PreferredPreyCritterId { get; set; }
    }

    public class TemplateGeyserItem
    {
        [JsonProperty("geyserId")]
        public string GeyserId { get; set; }

        [JsonProperty("count")]
        public double Count { get; set; }

        [JsonProperty("geotunerCount")]
        public int? GeotunerCount { get; set; }

        [JsonProperty("label")]
        public string Label { get; set; }
    }

    public class ProductionModuleTemplate
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("name")]
        public string Name { get; set; }

        [JsonProperty("subtitle")]
        public string Subtitle { get; set; }

        [JsonProperty("domain")]
        public string Domain { get; set; }

        [JsonProperty("dlcRequired")]
        public List<string> DlcRequired { get; set; } = new List<string>();

        [JsonProperty("category")]
        public string Category { get; set; }

        [JsonProperty("description")]
        public string Description { get; set; }

        [JsonProperty("buildings")]
        public List<TemplateBuildingItem> Buildings { get; set; } = new List<TemplateBuildingItem>();

        [JsonProperty("critters")]
        public List<TemplateCritterItem> Critters { get; set; } = new List<TemplateCritterItem>();

        [JsonProperty("plants")]
        public List<TemplatePlantItem> Plants { get; set; } = new List<TemplatePlantItem>();

        [JsonProperty("defaultGeysers")]
        public List<TemplateGeyserItem> DefaultGeysers { get; set; } = new List<TemplateGeyserItem>();

        [JsonProperty("extraBom")]
        public List<ConstructionMaterial> ExtraBom { get; set; } = new List<ConstructionMaterial>();

        [JsonProperty("ratioAdvice")]
        public List<string> RatioAdvice { get; set; } = new List<string>();
    }

    public class FoodRecipeIngredient
    {
        [JsonProperty("materialId")]
        public string MaterialId { get; set; }

        [JsonProperty("amountPerUnit")]
        public double AmountPerUnit { get; set; }

        [JsonProperty("unitLabel")]
        public string UnitLabel { get; set; }

        [JsonProperty("role")]
        public string Role { get; set; } // secondary | fuel

        [JsonProperty("intermediateLabel")]
        public string IntermediateLabel { get; set; }

        [JsonProperty("suggestedPlantId")]
        public string SuggestedPlantId { get; set; }

        [JsonProperty("suggestedCritterId")]
        public string SuggestedCritterId { get; set; }

        [JsonProperty("note")]
        public string Note { get; set; }
    }

    public class FoodRecipe
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("name")]
        public string Name { get; set; }

        [JsonProperty("enName")]
        public string EnName { get; set; }

        [JsonProperty("dlc")]
        public string Dlc { get; set; }

        [JsonProperty("kcalPerUnit")]
        public double KcalPerUnit { get; set; }

        [JsonProperty("quality")]
        public int Quality { get; set; }

        [JsonProperty("recommendedCritterId")]
        public string RecommendedCritterId { get; set; }

        [JsonProperty("recommendedPlantId")]
        public string RecommendedPlantId { get; set; }

        [JsonProperty("primaryMaterialId")]
        public string PrimaryMaterialId { get; set; }

        [JsonProperty("primaryAmountPerUnit")]
        public double PrimaryAmountPerUnit { get; set; }

        [JsonProperty("primaryUnitLabel")]
        public string PrimaryUnitLabel { get; set; }

        [JsonProperty("otherIngredients")]
        public List<FoodRecipeIngredient> OtherIngredients { get; set; } = new List<FoodRecipeIngredient>();

        [JsonProperty("ingredientsSummary")]
        public string IngredientsSummary { get; set; }

        [JsonProperty("rawMeatKgPer1000Kcal")]
        public double RawMeatKgPer1000Kcal { get; set; }

        [JsonProperty("plantSupplementNote")]
        public string PlantSupplementNote { get; set; }

        [JsonProperty("cookedIn")]
        public string CookedIn { get; set; }

        [JsonProperty("buildingId")]
        public string BuildingId { get; set; }

        [JsonProperty("altBuildingIds")]
        public List<string> AltBuildingIds { get; set; } = new List<string>();
    }

    public class ColonyPreset
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("name")]
        public string Name { get; set; }

        [JsonProperty("subtitle")]
        public string Subtitle { get; set; }

        [JsonProperty("dlcs")]
        public List<string> Dlcs { get; set; } = new List<string>();

        [JsonProperty("duplicants")]
        public DuplicantConfig Duplicants { get; set; } = new DuplicantConfig();

        [JsonProperty("buildings")]
        public List<BuildingEntry> Buildings { get; set; } = new List<BuildingEntry>();

        [JsonProperty("stockpiles")]
        public Dictionary<string, double> Stockpiles { get; set; } = new Dictionary<string, double>();

        [JsonProperty("ranches")]
        public List<RanchEntry> Ranches { get; set; } = new List<RanchEntry>();
    }

    public class WikiSubgraphPreset
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("name")]
        public string Name { get; set; }

        [JsonProperty("subtitle")]
        public string Subtitle { get; set; }

        [JsonProperty("domain")]
        public string Domain { get; set; }

        [JsonProperty("dlcRequired")]
        public List<string> DlcRequired { get; set; } = new List<string>();

        [JsonProperty("focusNodeId")]
        public string FocusNodeId { get; set; }

        [JsonProperty("mindMapRoots")]
        public List<string> MindMapRoots { get; set; } = new List<string>();

        [JsonProperty("defaultTargetNodeId")]
        public string DefaultTargetNodeId { get; set; }

        [JsonProperty("defaultTargetRate")]
        public double DefaultTargetRate { get; set; }

        [JsonProperty("description")]
        public string Description { get; set; }

        [JsonProperty("nodeIds")]
        public List<string> NodeIds { get; set; } = new List<string>();
    }

    public class DlcRouteShortcut
    {
        [JsonProperty("dlcId")]
        public string DlcId { get; set; }

        [JsonProperty("presetId")]
        public string PresetId { get; set; }

        [JsonProperty("label")]
        public string Label { get; set; }

        [JsonProperty("badge")]
        public string Badge { get; set; }
    }

    public class GraphExtraLink
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("source")]
        public string Source { get; set; }

        [JsonProperty("target")]
        public string Target { get; set; }

        [JsonProperty("ratePerCycle")]
        public double RatePerCycle { get; set; }

        [JsonProperty("materialId")]
        public string MaterialId { get; set; }

        [JsonProperty("relation")]
        public string Relation { get; set; } // phase_change | grazes | mutates

        [JsonProperty("note")]
        public string Note { get; set; }
    }
}
