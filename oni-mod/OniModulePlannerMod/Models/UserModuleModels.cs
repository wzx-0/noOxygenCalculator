using System.Collections.Generic;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace OniModulePlannerMod.Models
{
    /// <summary>
    /// Mirrors noOxygenCalculator/src/types/oni.ts and App.tsx SavedColonyState (version: "ONI-U60-Planner-1.1").
    /// </summary>
    public class PlannerExchangeDocument
    {
        [JsonProperty("version")]
        public string Version { get; set; } = "ONI-U60-Planner-1.1";

        [JsonProperty("enabledDlcs")]
        public List<string> EnabledDlcs { get; set; } = new List<string>();

        [JsonProperty("timeUnit")]
        public string TimeUnit { get; set; } = "kg_per_cycle";

        [JsonProperty("stochasticYieldMode")]
        public string StochasticYieldMode { get; set; } = "expected";

        [JsonProperty("duplicants")]
        public DuplicantConfig Duplicants { get; set; } = new DuplicantConfig();

        [JsonProperty("buildings")]
        public List<BuildingEntry> Buildings { get; set; } = new List<BuildingEntry>();

        [JsonProperty("stockpiles")]
        public Dictionary<string, double> Stockpiles { get; set; } = new Dictionary<string, double>();

        [JsonProperty("ranches")]
        public List<RanchEntry> Ranches { get; set; } = new List<RanchEntry>();

        [JsonProperty("plants")]
        public List<PlantEntry> Plants { get; set; } = new List<PlantEntry>();

        [JsonProperty("plannerRanches")]
        public List<RanchEntry> PlannerRanches { get; set; } = new List<RanchEntry>();

        [JsonProperty("plannerPlants")]
        public List<PlantEntry> PlannerPlants { get; set; } = new List<PlantEntry>();

        [JsonProperty("geysers")]
        public List<GeyserInstance> Geysers { get; set; } = new List<GeyserInstance>();

        [JsonProperty("customModules")]
        public List<UserCustomModule> CustomModules { get; set; } = new List<UserCustomModule>();

        [JsonProperty("activeCustomModuleId")]
        public string ActiveCustomModuleId { get; set; }

        [JsonProperty("includeBuildingsInLoop")]
        public bool IncludeBuildingsInLoop { get; set; } = true;

        [JsonProperty("includeRanchesInLoop")]
        public bool IncludeRanchesInLoop { get; set; } = false;

        [JsonProperty("includePlantsInLoop")]
        public bool IncludePlantsInLoop { get; set; } = false;

        [JsonProperty("includeGeysersInLoop")]
        public bool IncludeGeysersInLoop { get; set; } = true;

        [JsonProperty("activeMapId")]
        public string ActiveMapId { get; set; }

        [JsonProperty("includedModules")]
        public List<ColonyModuleLink> IncludedModules { get; set; } = new List<ColonyModuleLink>();

        [JsonProperty("maps")]
        public List<ColonyMapProfile> Maps { get; set; } = new List<ColonyMapProfile>();
    }

    public class ColonyModuleLink
    {
        [JsonProperty("moduleId")]
        public string ModuleId { get; set; }

        [JsonProperty("copies")]
        public double Copies { get; set; } = 1;

        [JsonProperty("enabled")]
        public bool Enabled { get; set; } = true;
    }

    public class ColonyMapProfile
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("name")]
        public string Name { get; set; }

        [JsonProperty("worldId")]
        public int? WorldId { get; set; }

        [JsonProperty("duplicants")]
        public DuplicantConfig Duplicants { get; set; } = new DuplicantConfig();

        [JsonProperty("buildings")]
        public List<BuildingEntry> Buildings { get; set; } = new List<BuildingEntry>();

        [JsonProperty("stockpiles")]
        public Dictionary<string, double> Stockpiles { get; set; } = new Dictionary<string, double>();

        [JsonProperty("ranches")]
        public List<RanchEntry> Ranches { get; set; } = new List<RanchEntry>();

        [JsonProperty("plants")]
        public List<PlantEntry> Plants { get; set; } = new List<PlantEntry>();

        [JsonProperty("geysers")]
        public List<GeyserInstance> Geysers { get; set; } = new List<GeyserInstance>();

        [JsonProperty("includedModules")]
        public List<ColonyModuleLink> IncludedModules { get; set; } = new List<ColonyModuleLink>();

        [JsonProperty("includeBuildingsInLoop")]
        public bool IncludeBuildingsInLoop { get; set; } = true;

        [JsonProperty("includeRanchesInLoop")]
        public bool IncludeRanchesInLoop { get; set; } = true;

        [JsonProperty("includePlantsInLoop")]
        public bool IncludePlantsInLoop { get; set; } = true;

        [JsonProperty("includeGeysersInLoop")]
        public bool IncludeGeysersInLoop { get; set; } = true;
    }

    public class DuplicantConfig
    {
        [JsonProperty("normalCount")]
        public int NormalCount { get; set; } = 8;

        [JsonProperty("bionicCount")]
        public int BionicCount { get; set; } = 0;

        [JsonProperty("flydoCount")]
        public int FlydoCount { get; set; } = 0;

        [JsonProperty("normalOxygenModifier")]
        public double NormalOxygenModifier { get; set; } = 1.0;

        [JsonProperty("bionicPowerBankType")]
        public string BionicPowerBankType { get; set; } = "eco";

        [JsonProperty("includeDupeFoodKcal")]
        public bool IncludeDupeFoodKcal { get; set; } = true;
    }

    public class BuildingStageRuntimeConfig
    {
        [JsonProperty("enabled")]
        public bool Enabled { get; set; } = true;

        [JsonProperty("uptimePercent")]
        public double UptimePercent { get; set; } = 100;

        [JsonProperty("autoDutyFromFlow", NullValueHandling = NullValueHandling.Ignore)]
        public bool? AutoDutyFromFlow { get; set; }

        [JsonProperty("autoDutyBasis", NullValueHandling = NullValueHandling.Ignore)]
        public string AutoDutyBasis { get; set; }

        [JsonProperty("autoDutyMaterialId", NullValueHandling = NullValueHandling.Ignore)]
        public string AutoDutyMaterialId { get; set; }
    }

    public class BuildingRecipeSlot
    {
        [JsonProperty("buildingId")]
        public string BuildingId { get; set; }

        [JsonProperty("uptimePercent")]
        public double UptimePercent { get; set; } = 100;

        [JsonProperty("autoDutyFromFlow", NullValueHandling = NullValueHandling.Ignore)]
        public bool? AutoDutyFromFlow { get; set; }

        [JsonProperty("autoDutyBasis", NullValueHandling = NullValueHandling.Ignore)]
        public string AutoDutyBasis { get; set; }

        [JsonProperty("autoDutyMaterialId", NullValueHandling = NullValueHandling.Ignore)]
        public string AutoDutyMaterialId { get; set; }

        [JsonProperty("enabledStages", NullValueHandling = NullValueHandling.Ignore)]
        public List<string> EnabledStages { get; set; }

        [JsonProperty("stageConfigs", NullValueHandling = NullValueHandling.Ignore)]
        public Dictionary<string, BuildingStageRuntimeConfig> StageConfigs { get; set; }

        [JsonProperty("selectedFuelId", NullValueHandling = NullValueHandling.Ignore)]
        public string SelectedFuelId { get; set; }
    }

    public class BuildingEntry
    {
        [JsonProperty("instanceId")]
        public string InstanceId { get; set; }

        [JsonProperty("buildingId")]
        public string BuildingId { get; set; }

        [JsonProperty("count")]
        public double Count { get; set; } = 1;

        [JsonProperty("uptimePercent")]
        public double UptimePercent { get; set; } = 100;

        [JsonProperty("autoDutyFromFlow")]
        public bool? AutoDutyFromFlow { get; set; }

        [JsonProperty("autoDutyBasis")]
        public string AutoDutyBasis { get; set; }

        [JsonProperty("autoDutyMaterialId")]
        public string AutoDutyMaterialId { get; set; }

        [JsonProperty("supportEnabled")]
        public bool SupportEnabled { get; set; }

        [JsonProperty("supportStacks")]
        public int SupportStacks { get; set; } = 1;

        [JsonProperty("enabledStages")]
        public List<string> EnabledStages { get; set; }

        [JsonProperty("stageConfigs", NullValueHandling = NullValueHandling.Ignore)]
        public Dictionary<string, BuildingStageRuntimeConfig> StageConfigs { get; set; }

        [JsonProperty("selectedFuelId")]
        public string SelectedFuelId { get; set; }

        [JsonProperty("extraRecipes", NullValueHandling = NullValueHandling.Ignore)]
        public List<BuildingRecipeSlot> ExtraRecipes { get; set; }
    }

    public class ModuleCritterItem
    {
        [JsonProperty("uid")]
        public string Uid { get; set; }

        [JsonProperty("critterId")]
        public string CritterId { get; set; }

        [JsonProperty("dietId")]
        public string DietId { get; set; }

        [JsonProperty("count")]
        public double Count { get; set; } = 1;

        [JsonProperty("tameHappy")]
        public bool TameHappy { get; set; } = true;

        [JsonProperty("aquaticGroomed")]
        public bool AquaticGroomed { get; set; } = true;

        [JsonProperty("eggMode")]
        public string EggMode { get; set; } = "hatch_meat";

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

        [JsonProperty("includeInLoop")]
        public bool? IncludeInLoop { get; set; }
    }

    public class ModulePlantItem
    {
        [JsonProperty("uid")]
        public string Uid { get; set; }

        [JsonProperty("plantId")]
        public string PlantId { get; set; }

        [JsonProperty("count")]
        public double Count { get; set; } = 1;

        [JsonProperty("wild")]
        public bool Wild { get; set; }

        [JsonProperty("flowerPot")]
        public bool? FlowerPot { get; set; }

        [JsonProperty("critterBoost")]
        public string CritterBoost { get; set; }

        [JsonProperty("farmerTouch")]
        public bool? FarmerTouch { get; set; }

        [JsonProperty("mutation", NullValueHandling = NullValueHandling.Ignore)]
        public string Mutation { get; set; }

        [JsonProperty("preferredPreyCritterId", NullValueHandling = NullValueHandling.Ignore)]
        public string PreferredPreyCritterId { get; set; }

        [JsonProperty("includeInLoop")]
        public bool? IncludeInLoop { get; set; }
    }

    public class GeyserInstance
    {
        [JsonProperty("instanceId")]
        public string InstanceId { get; set; }

        [JsonProperty("geyserId")]
        public string GeyserId { get; set; }

        [JsonProperty("customLabel")]
        public string CustomLabel { get; set; }

        [JsonProperty("count")]
        public double Count { get; set; } = 1;

        [JsonProperty("eruptionRateGs")]
        public double EruptionRateGs { get; set; }

        [JsonProperty("eruptionDurationSec")]
        public double EruptionDurationSec { get; set; }

        [JsonProperty("eruptionPeriodSec")]
        public double EruptionPeriodSec { get; set; }

        [JsonProperty("activeCycles")]
        public double ActiveCycles { get; set; }

        [JsonProperty("totalPeriodCycles")]
        public double TotalPeriodCycles { get; set; }

        [JsonProperty("geotunerCount")]
        public int? GeotunerCount { get; set; }

        [JsonProperty("fissureStageMode")]
        public string FissureStageMode { get; set; }

        [JsonProperty("drillOutputKgPerCycle")]
        public double? DrillOutputKgPerCycle { get; set; }

        [JsonProperty("drillInputKgPerCycle")]
        public double? DrillInputKgPerCycle { get; set; }

        [JsonProperty("sourceSaveId")]
        public string SourceSaveId { get; set; }

        [JsonProperty("includeInLoop")]
        public bool? IncludeInLoop { get; set; }
    }

    public class RanchEntry
    {
        [JsonProperty("instanceId")]
        public string InstanceId { get; set; }

        [JsonProperty("critterId")]
        public string CritterId { get; set; }

        [JsonProperty("dietId")]
        public string DietId { get; set; }

        [JsonProperty("count")]
        public double Count { get; set; } = 8;

        [JsonProperty("tameHappy")]
        public bool TameHappy { get; set; } = true;

        [JsonProperty("aquaticGroomed")]
        public bool AquaticGroomed { get; set; } = true;

        [JsonProperty("plantMode")]
        public string PlantMode { get; set; } = "domestic";

        [JsonProperty("eggMode")]
        public string EggMode { get; set; } = "hatch_meat";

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

        [JsonProperty("includeInLoop")]
        public bool? IncludeInLoop { get; set; }
    }

    public class PlantEntry
    {
        [JsonProperty("instanceId")]
        public string InstanceId { get; set; }

        [JsonProperty("plantId")]
        public string PlantId { get; set; }

        [JsonProperty("count")]
        public double Count { get; set; } = 10;

        [JsonProperty("wild")]
        public bool Wild { get; set; }

        [JsonProperty("flowerPot")]
        public bool? FlowerPot { get; set; }

        [JsonProperty("critterBoost")]
        public string CritterBoost { get; set; }

        [JsonProperty("farmerTouch")]
        public bool? FarmerTouch { get; set; }

        [JsonProperty("mutation", NullValueHandling = NullValueHandling.Ignore)]
        public string Mutation { get; set; }

        [JsonProperty("preferredPreyCritterId", NullValueHandling = NullValueHandling.Ignore)]
        public string PreferredPreyCritterId { get; set; }

        [JsonProperty("includeInLoop")]
        public bool? IncludeInLoop { get; set; }
    }

    public class ModulePresetFlow
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("direction")]
        public string Direction { get; set; } = "input"; // "input" | "output"

        [JsonProperty("materialId")]
        public string MaterialId { get; set; }

        [JsonProperty("amountPerCycle")]
        public double AmountPerCycle { get; set; }
    }

    public class UserCustomModule
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("name")]
        public string Name { get; set; }

        [JsonProperty("domain")]
        public string Domain { get; set; } = "industrial";

        [JsonProperty("notes")]
        public string Notes { get; set; } = "";

        [JsonProperty("updatedAt")]
        public string UpdatedAt { get; set; }

        [JsonProperty("buildings")]
        public List<BuildingEntry> Buildings { get; set; } = new List<BuildingEntry>();

        [JsonProperty("critters")]
        public List<ModuleCritterItem> Critters { get; set; } = new List<ModuleCritterItem>();

        [JsonProperty("plants")]
        public List<ModulePlantItem> Plants { get; set; } = new List<ModulePlantItem>();

        [JsonProperty("geysers")]
        public List<GeyserInstance> Geysers { get; set; } = new List<GeyserInstance>();

        [JsonProperty("extraBom")]
        public List<ConstructionMaterial> ExtraBom { get; set; } = new List<ConstructionMaterial>();

        [JsonProperty("presetFlows")]
        public List<ModulePresetFlow> PresetFlows { get; set; } = new List<ModulePresetFlow>();

        [JsonProperty("coolingTargetTempC")]
        public double? CoolingTargetTempC { get; set; }
    }
}
