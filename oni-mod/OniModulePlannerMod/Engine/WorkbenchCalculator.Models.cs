using System;
using System.Collections.Generic;
using System.Linq;
using OniModulePlannerMod.Models;
using OniModulePlannerMod.Services;

namespace OniModulePlannerMod.Engine
{
    public class WorkbenchFlowRow
    {
        public string MaterialId { get; set; }
        public double Produced { get; set; }
        public double Consumed { get; set; }
        public double Net { get; set; }
        public double InternalUsed { get; set; }
        public string LoopKind { get; set; } // "eat_harvest" | "fertilize_plant" | "industrial"
        public string LoopNote { get; set; }
        public bool HasStochasticSource { get; set; }
        public double? MinProduced { get; set; }
        public double? ExpectedProduced { get; set; }
        public double? MaxProduced { get; set; }
        public double? OutputTempC { get; set; }
        public double? OutputTempMinC { get; set; }
        public double? OutputTempMaxC { get; set; }
    }

    public class LiveGrazingLoopRow
    {
        public string CritterId { get; set; }
        public string CritterName { get; set; }
        public double CritterCount { get; set; }
        public string PlantId { get; set; }
        public string PlantName { get; set; }
        public int RequiredPlants { get; set; }
        public double InstalledPlants { get; set; }
        public bool WildMode { get; set; }
        public bool Satisfied { get; set; }
    }

    public class WireTierRecommendation
    {
        public string Label { get; set; }
        public double MaxW { get; set; }
        public bool NeedTransformerHint { get; set; }
    }

    public class LogisticsChannelEstimate
    {
        public string Id { get; set; }
        public string Label { get; set; }
        public double FlowKgPerCycle { get; set; }
        public string RecommendedBuildingId { get; set; }
        public int RecommendedCount { get; set; }
        public double InstalledCount { get; set; }
        public double EstimatedDutyPct { get; set; }
        public double AvgPowerW { get; set; }
        public double PeakPowerW { get; set; }
        public int MissingCount { get; set; }
        public double MissingAvgPowerW { get; set; }
        public double MissingPeakPowerW { get; set; }
        public string Status { get; set; } // not_needed | ok | missing | underpowered
    }

    public class ModuleCritterSummary
    {
        public double TotalCritters { get; set; }
        public double TotalTilesNeeded { get; set; }
        public int TotalStables96 { get; set; }
        public double TotalEggsPerCycle { get; set; }
        public double MeatKgPerCycle { get; set; }
        public double PacuFilletKgPerCycle { get; set; }
        public double ShellfishMeatKgPerCycle { get; set; }
        public double PrehistoricPacuFilletKgPerCycle { get; set; }
        public double ToughMeatKgPerCycle { get; set; }
        public double SquidMeatKgPerCycle { get; set; }
        public double RawEggKgPerCycle { get; set; }
        public double EggShellKgPerCycle { get; set; }
    }

    public class BomRow
    {
        public string MaterialId { get; set; }
        public double AmountKg { get; set; }
    }

    public class BuildingSlotRuntimeDetail
    {
        public int SlotIndex { get; set; }
        public string BuildingId { get; set; }
        public string StageId { get; set; }
        public bool IsParallelStage { get; set; }
        public double RawDemandPct { get; set; }
        public double EffectiveDutyPct { get; set; }
        public bool AutoDutyActive { get; set; }
        public string AutoDutyMode { get; set; } // "supply" | "demand" | null
        public string AutoDutyBasis { get; set; }
        public string AutoDutyTargetMaterialId { get; set; }
        public double? FlowSuggestedDutyPct { get; set; }
        public string LimitingMaterialId { get; set; }
        public double AvgPowerW { get; set; }
        public double EffectiveHeatKdtu { get; set; }
    }

    public class BuildingRuntimeDetail
    {
        public double EffectiveDutyPct { get; set; }
        public double RawTotalDemandPct { get; set; }
        public double OverloadScale { get; set; } = 1.0;
        public bool AutoDutyActive { get; set; }
        public string AutoDutyMode { get; set; } // "supply" | "demand" | "logistics" | null
        public string AutoDutyBasis { get; set; } // "supply" | "demand" | null
        public string AutoDutyTargetMaterialId { get; set; }
        public bool IsUnlimitedPhaseChange { get; set; }
        public bool IsParallelMultiStage { get; set; }
        public double? FlowSuggestedDutyPct { get; set; }
        public double? DemandSuggestedDutyPct { get; set; }
        public string DemandLimitingMaterialId { get; set; }
        public string LimitingMaterialId { get; set; }
        public string ByproductConflictHint { get; set; }
        public bool Overloaded { get; set; }
        public int RecommendedCount { get; set; }
        public string OverloadReason { get; set; }
        public double AvgPowerW { get; set; }
        public double PeakPowerW { get; set; }
        public double EffectiveHeatKdtu { get; set; }
        public bool IsGenerator { get; set; }
        public bool IsStochastic { get; set; }
        public List<BuildingSlotRuntimeDetail> SlotDetails { get; set; }
    }

    public class PresetFlowStatus
    {
        public string Id { get; set; }
        public string Direction { get; set; } // "input" | "output"
        public string MaterialId { get; set; }
        public double TargetPerCycle { get; set; }
        public double ActualPerCycle { get; set; }
        public double RemainingPerCycle { get; set; }
        public string Status { get; set; } // "met" | "under" | "over"
    }

    public class PresetUnitCandidate
    {
        public string Key { get; set; }
        public string Kind { get; set; } // "building" | "critter" | "plant"
        public string Id { get; set; }
        public string Name { get; set; }
        public string Subtitle { get; set; }
        public string Dlc { get; set; }
        public double RatePerUnitPerCycle { get; set; }
        public int SuggestedCount { get; set; }
        public double PowerW { get; set; }
        public bool IsMultiIoForDirection { get; set; }
        public string DietId { get; set; }
        public string DietLabel { get; set; }
        public bool WildOnly { get; set; }
    }

    public class SolverDiagnostics
    {
        public int Iterations { get; set; }
        public int MaxIterations { get; set; } = 30;
        public bool Converged { get; set; } = true;
        public bool Damped { get; set; }
        public List<string> OscillatingSlotKeys { get; set; } = new List<string>();
        public double MaxResidualPct { get; set; }
    }

    public class SapTreeFoodConsumptionRow
    {
        public string BuildingId { get; set; }
        public string FoodName { get; set; }
        public string MaterialId { get; set; }
        public string IconKey { get; set; }
        public double KcalPerKg { get; set; }
        public double MassKgPerCycle { get; set; }
        public double KcalPerCycle { get; set; }
        public double SapKgPerCycle { get; set; }
        public bool IsRawMaterial { get; set; }
    }

    public class WorkbenchAnalysis
    {
        public List<WorkbenchFlowRow> NetInputs { get; set; } = new List<WorkbenchFlowRow>();
        public List<WorkbenchFlowRow> NetOutputs { get; set; } = new List<WorkbenchFlowRow>();
        public List<WorkbenchFlowRow> InternalFlows { get; set; } = new List<WorkbenchFlowRow>();
        public List<LiveGrazingLoopRow> LiveGrazingLoops { get; set; } = new List<LiveGrazingLoopRow>();
        public List<LivePredationLoopRow> LivePredationLoops { get; set; } = new List<LivePredationLoopRow>();
        public List<WorkbenchFlowRow> AllRows { get; set; } = new List<WorkbenchFlowRow>();
        public List<PresetFlowStatus> PresetFlowStatuses { get; set; } = new List<PresetFlowStatus>();
        public Dictionary<string, BuildingRuntimeDetail> BuildingDetails { get; set; } = new Dictionary<string, BuildingRuntimeDetail>();
        public double PowerProducedW { get; set; }
        public double PowerProducedPeakW { get; set; }
        public double PowerConsumedW { get; set; }
        public double PowerConsumedMinW { get; set; }
        public double PowerConsumedPeakW { get; set; }
        public double NetPowerW { get; set; }
        public double NetHeatKdtu { get; set; }
        public double PotentialTurbineW { get; set; }
        public WireTierRecommendation WireTier { get; set; }
        public List<LogisticsChannelEstimate> LogisticsChannels { get; set; } = new List<LogisticsChannelEstimate>();
        public double MissingExtraAvgW { get; set; }
        public double MissingExtraPeakW { get; set; }
        public ModuleCritterSummary CritterSummary { get; set; } = new ModuleCritterSummary();
        public List<BomRow> Bom { get; set; } = new List<BomRow>();
        public bool HasStochasticBuildings { get; set; }
        public ModuleCoolingAnalysis CoolingAnalysis { get; set; } = new ModuleCoolingAnalysis();
        public SolverDiagnostics SolverDiagnostics { get; set; } = new SolverDiagnostics();
        public List<SapTreeFoodConsumptionRow> SapTreeFoodConsumptions { get; set; } = new List<SapTreeFoodConsumptionRow>();
    }

    public class CoolingHeatItem
    {
        public string SourceKind { get; set; } // "building" | "geyser"
        public string SourceId { get; set; }
        public string SourceName { get; set; }
        public string MaterialId { get; set; }
        public double AmountPerCycle { get; set; }
        public double MassGs { get; set; }
        public double Shc { get; set; }
        public double OutputTempC { get; set; }
        public double TargetTempC { get; set; }
        public double HeatKdtu { get; set; }
        public double HighTempHeatKdtu { get; set; }
        public double LowTempHeatKdtu { get; set; }
    }

    public class ModuleCoolingAnalysis
    {
        public double TargetTempC { get; set; } = 35.0;
        public bool HasHotSources { get; set; }
        public double TotalHeatKdtu { get; set; }
        public double HighTempHeatKdtu { get; set; }
        public double LowTempHeatKdtu { get; set; }
        public double CoolantHeatKdtu { get; set; }
        public double TurbineSelfHeatKdtu { get; set; }
        public double AquatunerLoadKdtu { get; set; }
        public double ExactTurbines { get; set; }
        public int RecommendedTurbines { get; set; }
        public double EstimatedTurbinePowerW { get; set; }
        public double ExactAquatuners { get; set; }
        public int RecommendedAquatuners { get; set; }
        public double ExistingTurbines { get; set; }
        public double ExistingAquatuners { get; set; }
        public bool HasOpenSteamSource { get; set; }
        public List<CoolingHeatItem> Items { get; set; } = new List<CoolingHeatItem>();
    }
}
