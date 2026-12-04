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

        [JsonProperty("plants")]
        public List<PlantSpec> Plants { get; set; } = new List<PlantSpec>();

        [JsonProperty("geysers")]
        public List<GeyserSpec> Geysers { get; set; } = new List<GeyserSpec>();

        [JsonProperty("productionModules")]
        public List<ProductionModuleTemplate> ProductionModules { get; set; } = new List<ProductionModuleTemplate>();

        [JsonProperty("industrialRev")]
        public IndustrialRevCatalog IndustrialRev { get; set; } = new IndustrialRevCatalog();
    }

    public class IndustrialRevCatalog
    {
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

        [JsonProperty("isMod")]
        public bool IsMod { get; set; }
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

        [JsonProperty("category")]
        public string Category { get; set; }
    }

    public class ResourceFlow
    {
        [JsonProperty("materialId")]
        public string MaterialId { get; set; }

        [JsonProperty("amountPerCycle")]
        public double AmountPerCycle { get; set; }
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

        [JsonProperty("construction")]
        public List<ConstructionMaterial> Construction { get; set; } = new List<ConstructionMaterial>();

        [JsonProperty("note")]
        public string Note { get; set; }

        [JsonProperty("machineGroup")]
        public string MachineGroup { get; set; }

        [JsonProperty("machineName")]
        public string MachineName { get; set; }

        [JsonProperty("recipeLabel")]
        public string RecipeLabel { get; set; }
    }

    public class CritterDietOption
    {
        [JsonProperty("id")]
        public string Id { get; set; }

        [JsonProperty("label")]
        public string Label { get; set; }

        [JsonProperty("input")]
        public ResourceFlow Input { get; set; }

        [JsonProperty("outputs")]
        public List<ResourceFlow> Outputs { get; set; } = new List<ResourceFlow>();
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
        public string MeatType { get; set; } // meat | pacu_fillet | tough_meat

        [JsonProperty("eggShellKgPerEgg")]
        public double EggShellKgPerEgg { get; set; }

        [JsonProperty("shearingOutputs")]
        public List<ResourceFlow> ShearingOutputs { get; set; }

        [JsonProperty("diets")]
        public List<CritterDietOption> Diets { get; set; } = new List<CritterDietOption>();
    }

    public class StarvationPassiveOutputSpec
    {
        [JsonProperty("materialId")]
        public string MaterialId { get; set; }

        [JsonProperty("amountPerCycle")]
        public double AmountPerCycle { get; set; }

        [JsonProperty("note")]
        public string Note { get; set; }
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

        [JsonProperty("inputs")]
        public List<ResourceFlow> Inputs { get; set; } = new List<ResourceFlow>();

        [JsonProperty("outputs")]
        public List<ResourceFlow> Outputs { get; set; } = new List<ResourceFlow>();

        [JsonProperty("note")]
        public string Note { get; set; }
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
}
