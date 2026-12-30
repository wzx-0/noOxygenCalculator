import type { GeyserCalcMetrics, CoolingHeatItem } from '../../../data/geysers';
import type {
  AutoDutyBasis,
  BuildingEntry,
  BuildingRecipe,
  DlcId,
  StochasticYieldMode,
  UserCustomModule,
} from '../../../types/oni';
import type {
  BuildingPowerDutyDetail,
  LivePredationLoopRow,
  ModuleContribution,
  ModuleContributor,
  ModuleCritterSummary,
  ResolvedCritterDietBreakdown,
  SolverDiagnostics,
} from '../types';

export interface FlowAccumulator {
  prod: number;
  cons: number;
  tempWeightedSum: number;
  tempMassSum: number;
  minTempC?: number;
  maxTempC?: number;
}

export interface StochasticRangeAccumulator {
  hasStochastic: boolean;
  min: number;
  expected: number;
  max: number;
}

export interface ExpandedSlot {
  key: string;
  entry: BuildingEntry;
  slotId: string;
  slotIndex: number;
  buildingId: string;
  /** Present when expanded from a parallel multi-stage building's stages[] */
  stageId?: string;
  /** True when this slot runs in parallel with sibling stages (capped individually <= 100%, not summed) */
  isParallelStage?: boolean;
  uptimePercent: number;
  autoDutyFromFlow: boolean;
  autoDutyBasis?: AutoDutyBasis;
  autoDutyMaterialId?: string | null;
  enabledStages?: string[];
  selectedFuelId?: string;
  effRecipe: BuildingRecipe;
  expRecipe: BuildingRecipe;
}

export interface SolverSlotItem {
  slot: ExpandedSlot;
  isAuto: boolean;
  basis: AutoDutyBasis | null;
  targetMaterialId: string | null;
}

export interface PipelineInput {
  mod: UserCustomModule;
  pipeWireFactor: number;
  enabledDlcs?: DlcId[];
  stochasticYieldMode: StochasticYieldMode;
  bldMap: Record<string, BuildingRecipe>;
}

export interface Stage1StaticResult {
  flows: Map<string, FlowAccumulator>;
  stochasticRanges: Map<string, StochasticRangeAccumulator>;
  staticProd: Map<string, number>;
  staticCons: Map<string, number>;
  presetInputByMat: Map<string, number>;
  presetOutputByMat: Map<string, number>;
  bomMap: Map<string, number>;
  dlcs: Set<DlcId>;
  bldMap: Record<string, BuildingRecipe>;
  entryByInstanceId: Map<string, BuildingEntry>;
  entryExpandedSlotsMap: Map<string, ExpandedSlot[]>;
  solverSlots: SolverSlotItem[];
  manualMachineSlotEffPct: Map<string, number>;
  manualMachineSlotRawPct: Map<string, number>;
  critterSummary: ModuleCritterSummary;
  livePredationLoops: LivePredationLoopRow[];
  dietBreakdowns: Record<string, ResolvedCritterDietBreakdown>;
  geyserMetricsByInstanceId: Map<string, GeyserCalcMetrics>;
  extraCoolingItems: CoolingHeatItem[];
  baseHeatKdtu: number;
  potentialTurbineW: number;
  smartStorageCount: number;
  hasSteamTurbine: boolean;
  hasStochasticBuildings: boolean;
  solidHandlingBuildings: number;
  totalCritters: number;
  totalPlants: number;
  geotunerPowerW: number;
  geyserDrillAvgPowerW: number;
  geyserDrillPeakPowerW: number;
  contributorPowerProducedW: number;
  contributorPowerProducedPeakW: number;
  contributorPowerConsumedW: number;
  contributorPowerConsumedMinW: number;
  contributorPowerConsumedPeakW: number;
}

export interface Stage2FlowResult {
  flowAutoDutyPct: Map<string, number>;
  flowAutoSuggestedPct: Map<string, number>;
  flowAutoLimitingMat: Map<string, string | null>;
  flowAutoResolvedBasis: Map<string, AutoDutyBasis | null>;
  flowAutoResolvedTargetMat: Map<string, string | null>;
  baseHeatKdtu: number;
  solidHandlingBuildings: number;
  solverDiagnostics: SolverDiagnostics;
}

export interface MediumWorkloads {
  gasFlowKgPerCycle: number;
  liquidFlowKgPerCycle: number;
  solidInputKgPerCycle: number;
  solidOutputKgPerCycle: number;
  solidTotalKgPerCycle: number;
  gasItems: Array<{ materialId: string; amountPerCycle: number }>;
  liquidItems: Array<{ materialId: string; amountPerCycle: number }>;
  solidItems: Array<{ materialId: string; amountPerCycle: number }>;
  installedGasPumpCap: number;
  installedGasPumpCount: number;
  installedGasPumpPeakW: number;
  installedLiquidPumpCap: number;
  installedLiquidPumpCount: number;
  installedLiquidPumpPeakW: number;
  installedLoaderCap: number;
  installedLoaderCount: number;
  installedLoaderPeakW: number;
  installedSweeperCount: number;
  installedSweeperPeakW: number;
  estimatedSweeperTrips: number;
  totalSweeperActiveSeconds: number;
}

export interface Stage3PowerResult {
  buildingDetails: Record<string, BuildingPowerDutyDetail>;
  powerProducedW: number;
  powerProducedPeakW: number;
  powerConsumedW: number;
  powerConsumedMinW: number;
  powerConsumedPeakW: number;
  netHeatKdtu: number;
}

// Pluggable ModuleContributor registry (e.g., future interplanetary logistics, battery banks, custom recipes).
// Nuclear Power remains a dedicated standalone calculator module by user requirement.
const registeredContributors = new Map<string, ModuleContributor>();
let contributorRegistryVersion = 0;

export function getModuleContributorVersion(): number {
  return contributorRegistryVersion;
}

export function registerModuleContributor(id: string, contributor: ModuleContributor): void {
  registeredContributors.set(id, contributor);
  contributorRegistryVersion += 1;
}

export function unregisterModuleContributor(id: string): boolean {
  const removed = registeredContributors.delete(id);
  if (removed) contributorRegistryVersion += 1;
  return removed;
}

export function runModuleContributors(
  mod: UserCustomModule,
  enabledDlcs?: DlcId[],
): ModuleContribution[] {
  if (registeredContributors.size === 0) return [];
  const results: ModuleContribution[] = [];
  for (const fn of registeredContributors.values()) {
    const out = fn(mod, enabledDlcs);
    if (out) results.push(out);
  }
  return results;
}

export function addFlowCons(flows: Map<string, FlowAccumulator>, matId: string, amt: number): void {
  if (amt <= 0) return;
  const cur = flows.get(matId) || { prod: 0, cons: 0, tempWeightedSum: 0, tempMassSum: 0 };
  cur.cons += amt;
  flows.set(matId, cur);
}

export function addFlowProd(
  flows: Map<string, FlowAccumulator>,
  stochasticRanges: Map<string, StochasticRangeAccumulator>,
  matId: string,
  amt: number,
  stochBounds?: { min: number; expected: number; max: number },
  outputTempC?: number,
): void {
  if (amt <= 0 && !stochBounds) return;
  const cur = flows.get(matId) || { prod: 0, cons: 0, tempWeightedSum: 0, tempMassSum: 0 };
  const prevProd = cur.prod;
  if (amt > 0) {
    cur.prod += amt;
    if (outputTempC !== undefined && Number.isFinite(outputTempC)) {
      cur.tempWeightedSum += amt * outputTempC;
      cur.tempMassSum += amt;
      cur.minTempC = cur.minTempC === undefined ? outputTempC : Math.min(cur.minTempC, outputTempC);
      cur.maxTempC = cur.maxTempC === undefined ? outputTempC : Math.max(cur.maxTempC, outputTempC);
    }
    flows.set(matId, cur);
  } else if (!flows.has(matId)) {
    flows.set(matId, cur);
  }
  if (stochBounds) {
    const existing = stochasticRanges.get(matId);
    if (!existing) {
      stochasticRanges.set(matId, {
        hasStochastic: true,
        min: prevProd + stochBounds.min,
        expected: prevProd + stochBounds.expected,
        max: prevProd + stochBounds.max,
      });
    } else {
      existing.hasStochastic = true;
      existing.min += stochBounds.min;
      existing.expected += stochBounds.expected;
      existing.max += stochBounds.max;
    }
  } else if (amt > 0) {
    const existing = stochasticRanges.get(matId);
    if (existing) {
      existing.min += amt;
      existing.expected += amt;
      existing.max += amt;
    }
  }
}
