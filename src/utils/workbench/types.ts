import { ALL_MATERIAL_MAP } from '../../data/activeCatalog';
import type {
  CoolingHeatItem,
  ModuleCoolingAnalysis,
} from '../../data/geysers';
import type {
  AutoDutyBasis,
  BuildingEntry,
  DlcId,
  PresetFlowDirection,
} from '../../types/oni';
import {
  type AppliedByproductProcessingResult,
  type CritterEggAndSpaceMetrics,
  getRanchFoodEquivKcalPerKg,
} from '../calc/critterMetrics';
import type {
  LivePredationLoopRow,
  LivePreySupplyStatus,
  ResolvedCritterDietBreakdown,
} from '../calc/livePredation';

export type {
  CoolingHeatItem,
  ModuleCoolingAnalysis,
  LivePredationLoopRow,
  LivePreySupplyStatus,
  ResolvedCritterDietBreakdown,
};

export interface WorkbenchFlowRow {
  materialId: string;
  produced: number;
  consumed: number;
  net: number;
  internalUsed: number;
  /** Bio-loop classification for animal/plant internal exchange */
  loopKind?: 'eat_harvest' | 'fertilize_plant' | 'industrial';
  loopNote?: string;
  /** True if at least one contributing building has probabilistic/range mining output */
  hasStochasticSource?: boolean;
  minProduced?: number;
  expectedProduced?: number;
  maxProduced?: number;
  /** Mass-weighted average output temperature (°C) across producing sources with known output temperature */
  outputTempC?: number;
  outputTempMinC?: number;
  outputTempMaxC?: number;
}

export interface LiveGrazingLoopRow {
  critterId: string;
  critterName: string;
  critterCount: number;
  plantId?: string;
  plantName: string;
  requiredPlants: number;
  installedPlants: number;
  wildMode: boolean;
  satisfied: boolean;
}

export interface BuildingSlotDutyDetail {
  slotId: string;
  slotIndex: number;
  buildingId: string;
  /** Present when this slot represents an independent parallel stage of a multi-stage building */
  stageId?: string;
  isParallelStage?: boolean;
  autoDutyActive: boolean;
  autoDutyMode: 'supply' | 'demand' | null;
  autoDutyBasis?: AutoDutyBasis | null;
  autoDutyTargetMaterialId?: string | null;
  limitingMaterialId: string | null;
  /** Uncapped requested duty % for this slot before joint machine overload scaling */
  rawDemandPct: number;
  /** Actual operating duty % after joint machine overload scaling (sum across slots <= 100%) */
  effectiveDutyPct: number;
  flowSuggestedDutyPct: number | null;
  demandSuggestedDutyPct?: number | null;
  demandLimitingMaterialId?: string | null;
  avgPowerW: number;
  effectiveHeatKdtu: number;
  isGenerator: boolean;
  isStochastic?: boolean;
}

export interface BuildingPowerDutyDetail {
  instanceId: string;
  buildingId: string;
  isLogistics: boolean;
  isUnlimitedPhaseChange: boolean;
  /** True when this building runs independent parallel stages (overall duty = max(stage duties)) */
  isParallelMultiStage?: boolean;
  autoDutyActive: boolean;
  autoDutyMode: 'logistics' | 'supply' | 'demand' | null;
  autoDutyBasis?: AutoDutyBasis | null;
  autoDutyTargetMaterialId?: string | null;
  limitingMaterialId: string | null;
  byproductConflictHint?: string;
  effectiveDutyPct: number;
  /** Sum of uncapped requested duty % across all slots on this physical machine */
  rawTotalDemandPct?: number;
  /** Overload scale factor applied to all slots on this machine (1.0 when <= 100%, else 100 / rawTotalDemandPct) */
  overloadScale?: number;
  /** Suggested physical machine count to clear overload */
  recommendedCount?: number;
  /** Per-slot resolved details when machine runs 1 or more recipe slots */
  slotDetails?: BuildingSlotDutyDetail[];
  flowSuggestedDutyPct: number | null;
  demandSuggestedDutyPct?: number | null;
  demandLimitingMaterialId?: string | null;
  dutyRangePct: [number, number];
  overloaded: boolean;
  minPowerW: number;
  avgPowerW: number;
  peakPowerW: number;
  effectiveHeatKdtu: number;
  isGenerator: boolean;
  isStochastic?: boolean;
}

export interface LogisticsChannelEstimate {
  id: 'gas_pump' | 'liquid_pump' | 'conveyor_loader' | 'auto_sweeper';
  label: string;
  medium: 'gas' | 'liquid' | 'solid';
  flowKgPerCycle: number;
  topMaterials: Array<{ materialId: string; amountPerCycle: number }>;
  recommendedBuildingId: string;
  recommendedCount: number;
  installedCount: number;
  installedCapacityKgPerCycle: number;
  /** Duty cycle % if running on installedCount (or recommendedCount if not yet installed) */
  estimatedDutyPct: number;
  dutyRangePct: [number, number];
  /** Average and peak wattage for this channel (installed if installed > 0, else recommended) */
  avgPowerW: number;
  peakPowerW: number;
  /** Extra wattage needed if missing or underpowered */
  missingCount: number;
  missingAvgPowerW: number;
  missingPeakPowerW: number;
  status: 'not_needed' | 'ok' | 'missing' | 'underpowered';
  tip: string;
}

export interface WireTierRecommendation {
  label: string;
  maxW: number;
  color: string;
  needTransformerHint: boolean;
}

export interface LogisticsSummary {
  gasFlowKgPerCycle: number;
  liquidFlowKgPerCycle: number;
  solidInputKgPerCycle: number;
  solidOutputKgPerCycle: number;
  solidTotalKgPerCycle: number;
  channels: LogisticsChannelEstimate[];
  missingExtraAvgW: number;
  missingExtraPeakW: number;
  totalWithRecAvgConsumedW: number;
  totalWithRecPeakConsumedW: number;
  hasMissingOrUnderpowered: boolean;
}

export const DEFAULT_PIPE_WIRE_FACTOR = 1.0;

export interface ModuleCritterSummary {
  totalCritters: number;
  totalTilesNeeded: number;
  totalStables96: number;
  totalEggsPerCycle: number;
  meatKgPerCycle: number;
  pacuFilletKgPerCycle: number;
  shellfishMeatKgPerCycle: number;
  prehistoricPacuFilletKgPerCycle: number;
  toughMeatKgPerCycle: number;
  squidMeatKgPerCycle: number;
  rawEggKgPerCycle: number;
  eggShellKgPerCycle: number;
  perCritter: Record<string, CritterEggAndSpaceMetrics>;
  perCritterProcessing: Record<string, AppliedByproductProcessingResult>;
  perCritterDietBreakdown?: Record<string, ResolvedCritterDietBreakdown>;
  perCritterLivePrey?: Record<string, LivePreySupplyStatus>;
}

/**
 * Canonical module critter food-kcal estimation aligned 1:1 with C# ColonyBalanceCalculator.
 */
export function computeModuleCritterFoodKcal(wb: {
  critterSummary: Pick<
    ModuleCritterSummary,
    | 'meatKgPerCycle'
    | 'pacuFilletKgPerCycle'
    | 'shellfishMeatKgPerCycle'
    | 'prehistoricPacuFilletKgPerCycle'
    | 'toughMeatKgPerCycle'
    | 'squidMeatKgPerCycle'
  >;
  allRows: ReadonlyArray<Pick<WorkbenchFlowRow, 'materialId' | 'produced'>>;
}): number {
  const cs = wb.critterSummary;
  let omeletteProd = 0;
  let rawEggProd = 0;
  for (const row of wb.allRows) {
    if (row.materialId === 'omelette') omeletteProd = row.produced;
    else if (row.materialId === 'raw_egg') rawEggProd = row.produced;
  }
  return (
    cs.meatKgPerCycle * getRanchFoodEquivKcalPerKg('meat') +
    cs.pacuFilletKgPerCycle * getRanchFoodEquivKcalPerKg('pacu_fillet') +
    cs.shellfishMeatKgPerCycle * getRanchFoodEquivKcalPerKg('shellfish_meat') +
    cs.prehistoricPacuFilletKgPerCycle * getRanchFoodEquivKcalPerKg('prehistoric_pacu_fillet') +
    omeletteProd * getRanchFoodEquivKcalPerKg('omelette') +
    rawEggProd * getRanchFoodEquivKcalPerKg('raw_egg') +
    cs.toughMeatKgPerCycle * getRanchFoodEquivKcalPerKg('tough_meat') +
    cs.squidMeatKgPerCycle * getRanchFoodEquivKcalPerKg('squid_meat')
  );
}

export interface PresetFlowStatus {
  id: string;
  direction: PresetFlowDirection;
  materialId: string;
  targetPerCycle: number;
  /** Real net external intake (for 'input') or real net export (for 'output') from real units */
  actualPerCycle: number;
  /** targetPerCycle - actualPerCycle (>0 means remaining/shortfall; <0 means exceeded/surplus) */
  remainingPerCycle: number;
  status: 'met' | 'under' | 'over';
}

export interface SolverDiagnostics {
  iterations: number;
  maxIterations: number;
  converged: boolean;
  damped: boolean;
  oscillatingSlotKeys: string[];
  maxResidualPct: number;
}

export interface ModuleContribution {
  inputs?: Array<{ materialId: string; amountPerCycle: number }>;
  outputs?: Array<{ materialId: string; amountPerCycle: number }>;
  powerProducedW?: number;
  powerProducedPeakW?: number;
  powerConsumedW?: number;
  powerConsumedMinW?: number;
  powerConsumedPeakW?: number;
  heatKdtu?: number;
  bom?: Array<{ materialId: string; amountKg: number }>;
  coolingItems?: CoolingHeatItem[];
}

export type ModuleContributor = (
  mod: import('../../types/oni').UserCustomModule,
  enabledDlcs?: DlcId[],
) => ModuleContribution | null;

export interface SapTreeFoodConsumptionRow {
  buildingId: string;
  foodName: string;
  materialId: string;
  iconKey?: string;
  kcalPerKg: number;
  massKgPerCycle: number;
  kcalPerCycle: number;
  sapKgPerCycle: number;
  isRawMaterial: boolean;
}

export interface WorkbenchAnalysis {
  netInputs: WorkbenchFlowRow[];
  netOutputs: WorkbenchFlowRow[];
  internalFlows: WorkbenchFlowRow[];
  liveGrazingLoops: LiveGrazingLoopRow[];
  livePredationLoops: LivePredationLoopRow[];
  allRows: WorkbenchFlowRow[];
  sapTreeFoodConsumptions: SapTreeFoodConsumptionRow[];
  presetFlowStatuses: PresetFlowStatus[];
  powerProducedW: number;
  powerProducedPeakW: number;
  powerConsumedW: number;
  powerConsumedMinW: number;
  powerConsumedPeakW: number;
  netPowerW: number;
  netHeatKdtu: number;
  potentialTurbineW: number;
  smartStorageCount: number;
  bom: Array<{ materialId: string; amountKg: number }>;
  requiredDlcs: DlcId[];
  buildingDetails: Record<string, BuildingPowerDutyDetail>;
  wireTier: WireTierRecommendation;
  logistics: LogisticsSummary;
  critterSummary: ModuleCritterSummary;
  hasStochasticBuildings: boolean;
  coolingAnalysis: ModuleCoolingAnalysis;
  solverDiagnostics: SolverDiagnostics;
}

export function resolveEffectiveAutoDutyBasis(
  entry: Pick<BuildingEntry, 'autoDutyBasis'>,
  r: { logisticsSpec?: unknown; inputs: unknown[]; outputs: unknown[] } | undefined,
): AutoDutyBasis | null {
  if (!r || r.logisticsSpec) return null;
  if (entry.autoDutyBasis === 'demand') {
    if (r.outputs.length > 0) return 'demand';
    return r.inputs.length > 0 ? 'supply' : null;
  }
  if (entry.autoDutyBasis === 'supply') {
    if (r.inputs.length > 0) return 'supply';
    return r.outputs.length > 0 ? 'demand' : null;
  }
  if (r.inputs.length > 0) return 'supply';
  if (r.outputs.length > 0) return 'demand';
  return null;
}

export function resolveEffectiveAutoDutyMaterialId(
  entry: Pick<BuildingEntry, 'autoDutyMaterialId'>,
  basis: AutoDutyBasis | null,
  r: { inputs: Array<{ materialId: string }>; outputs: Array<{ materialId: string }> } | undefined,
): string | null {
  if (!r || !basis || !entry.autoDutyMaterialId) return null;
  const list = basis === 'supply' ? r.inputs : r.outputs;
  return list.some((io) => io.materialId === entry.autoDutyMaterialId)
    ? entry.autoDutyMaterialId
    : null;
}

export function formatDutyPct(pct: number): string {
  if (!Number.isFinite(pct) || pct <= 1e-6) return '0';
  if (pct < 0.001) return '<0.001';
  if (pct < 0.01) return Number(pct.toFixed(3)).toString();
  if (pct < 1) return Number(pct.toFixed(2)).toString();
  if (pct >= 100) return Math.round(pct).toString();
  return Math.abs(pct - Math.round(pct)) < 0.05
    ? Math.round(pct).toString()
    : Number(pct.toFixed(1)).toString();
}

export function roundDutyPctForInput(pct: number): number {
  if (!Number.isFinite(pct) || pct <= 1e-6) return 0;
  if (pct < 0.01) return Number(pct.toFixed(3));
  if (pct < 1) return Number(pct.toFixed(2));
  return Number(pct.toFixed(1));
}

export function formatAvgPowerW(w: number): string {
  if (!Number.isFinite(w) || Math.abs(w) <= 1e-6) return '0';
  const abs = Math.abs(w);
  if (abs < 0.01) return w < 0 ? '>-0.01' : '<0.01';
  if (abs < 1) return Number(w.toFixed(2)).toString();
  if (abs < 10) return Number(w.toFixed(1)).toString();
  return Math.round(w).toString();
}

export const MAX_UNLIMITED_PHASE_DUTY_PCT = 10000;

export function isUnlimitedPhaseChangeRecipe(
  r:
    | {
        category: string;
        powerW: number;
        heatKdtu: number;
        logisticsSpec?: unknown;
        inputs: unknown[];
        outputs: unknown[];
      }
    | undefined,
): boolean {
  return Boolean(
    r &&
      r.category === 'thermal_phase' &&
      r.powerW === 0 &&
      r.heatKdtu === 0 &&
      !r.logisticsSpec &&
      r.inputs.length > 0 &&
      r.outputs.length > 0,
  );
}

export function clampBuildingDutyPct(
  pct: number,
  r?: Parameters<typeof isUnlimitedPhaseChangeRecipe>[0],
): number {
  const safe = Number.isFinite(pct) ? pct : 0;
  const maxPct = isUnlimitedPhaseChangeRecipe(r) ? MAX_UNLIMITED_PHASE_DUTY_PCT : 100;
  return Math.max(0, Math.min(maxPct, safe));
}

export function getWireTier(peakLoadW: number, avgLoadW: number): WireTierRecommendation {
  const needTransformerHint = peakLoadW > 2000 && avgLoadW < 1800;
  if (peakLoadW <= 1000) {
    return {
      label: '普通电线 (1 kW)',
      maxW: 1000,
      color: '#00E676',
      needTransformerHint: false,
    };
  }
  if (peakLoadW <= 2000) {
    return {
      label: '导线 (2 kW)',
      maxW: 2000,
      color: '#00D2FF',
      needTransformerHint: false,
    };
  }
  if (peakLoadW <= 20000) {
    return {
      label: '高负荷电线 (20 kW)',
      maxW: 20000,
      color: '#FFD600',
      needTransformerHint,
    };
  }
  return {
    label: '高负荷导线 (50 kW)',
    maxW: 50000,
    color: '#FF4B4B',
    needTransformerHint,
  };
}

export function makeDutyRange(pct: number, zeroPower: boolean): [number, number] {
  if (zeroPower) {
    const r = Math.round(pct);
    return [r, r];
  }
  if (pct <= 0.1) return [0, 0];
  const low = Math.max(1, Math.round(pct * 0.78));
  const high = Math.min(100, Math.round(Math.max(pct * 1.22, pct + 6)));
  return [Math.min(low, high), high];
}

export interface FormattedFlowTemp {
  label: string;
  title: string;
  badgeClass: string;
}

function formatTempValue(t: number): string {
  return Math.abs(t - Math.round(t)) < 0.05 ? Math.round(t).toString() : t.toFixed(1);
}

export function formatFlowOutputTemp(
  row: Pick<WorkbenchFlowRow, 'outputTempC' | 'outputTempMinC' | 'outputTempMaxC'> &
    Partial<Pick<WorkbenchFlowRow, 'materialId' | 'produced'>>,
): FormattedFlowTemp | null {
  if (row.outputTempC === undefined || !Number.isFinite(row.outputTempC)) {
    if (row.materialId && (row.produced === undefined || row.produced > 1e-4)) {
      const mat = ALL_MATERIAL_MAP[row.materialId];
      if (!mat?.unitType || mat.unitType === 'mass') {
        return {
          label: '随温',
          title: '游戏内无固定出料温度（产物温度随输入原料、建筑本体或环境温度决定）',
          badgeClass: 'text-oni-text-subtle bg-oni-bg/60 border-oni-border/70 border-dashed',
        };
      }
    }
    return null;
  }
  const avg = row.outputTempC;
  const hasRange =
    row.outputTempMinC !== undefined &&
    row.outputTempMaxC !== undefined &&
    row.outputTempMaxC - row.outputTempMinC >= 1;
  const label = hasRange
    ? `${formatTempValue(row.outputTempMinC!)}~${formatTempValue(row.outputTempMaxC!)}°C`
    : `${formatTempValue(avg)}°C`;
  const title = hasRange
    ? `多源产物加权均温 ${formatTempValue(avg)}°C（范围 ${formatTempValue(row.outputTempMinC!)}°C ~ ${formatTempValue(row.outputTempMaxC!)}°C）`
    : `产物出料温度 ${formatTempValue(avg)}°C`;
  const badgeClass =
    avg >= 100
      ? 'text-oni-heat bg-oni-heat/10 border-oni-heat/30'
      : avg >= 60
        ? 'text-oni-power bg-oni-power/10 border-oni-power/30'
        : avg <= 10
          ? 'text-oni-oxygen bg-oni-oxygen/10 border-oni-oxygen/30'
          : 'text-oni-text-muted bg-oni-bg border-oni-border';
  return { label, title, badgeClass };
}
