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
        public List<string> EnabledDlcs { get; set; } = new List<string>
        {
            "base", "spaced_out", "frosty", "bionic", "prehistoric", "aquatic"
        };

        [JsonProperty("timeUnit")]
        public string TimeUnit { get; set; } = "kg_per_cycle";

        [JsonProperty("duplicants")]
        public DuplicantConfig Duplicants { get; set; } = new DuplicantConfig();

        [JsonProperty("buildings")]
        public List<BuildingEntry> Buildings { get; set; } = new List<BuildingEntry>();

        [JsonProperty("stockpiles")]
        public Dictionary<string, double> Stockpiles { get; set; } = new Dictionary<string, double>();

        [JsonProperty("ranches")]
        public JArray Ranches { get; set; } = new JArray();

        [JsonProperty("plants")]
        public JArray Plants { get; set; } = new JArray();

        [JsonProperty("geysers")]
        public List<GeyserInstance> Geysers { get; set; } = new List<GeyserInstance>();

        [JsonProperty("customModules")]
        public List<UserCustomModule> CustomModules { get; set; } = new List<UserCustomModule>();

        [JsonProperty("activeCustomModuleId")]
        public string ActiveCustomModuleId { get; set; }

        [JsonProperty("includeRanchesInLoop")]
        public bool IncludeRanchesInLoop { get; set; } = false;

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

        [JsonProperty("supportEnabled")]
        public bool SupportEnabled { get; set; }

        [JsonProperty("supportStacks")]
        public int SupportStacks { get; set; } = 1;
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
    }
}
