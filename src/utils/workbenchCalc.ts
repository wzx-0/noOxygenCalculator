import {
  ALL_BUILDING_MAP,
  ALL_MATERIAL_MAP,
  getActiveBuildingMap,
  getActiveBuildings,
} from '../data/activeCatalog';
import { CRITTERS, CRITTER_MAP } from '../data/critters';
import { computePlantEffectiveRates } from './plantGrowth';
import {
  AQUATUNER_PWATER_HEAT_KDTU,
  COOLING_TARGET_PRESETS,
  CoolingHeatItem,
  DEFAULT_COOLING_TARGET_TEMP_C,
  HOT_SOURCE_THRESHOLD_C,
  ModuleCoolingAnalysis,
  STEAM_TURBINE_MAX_HEAT_KDTU,
  buildCoolingHeatItem,
  calculateGeyserMetrics,
  createDefaultGeyserInstance,
  finalizeCoolingAnalysis,
} from '../data/geysers';

export {
  AQUATUNER_PWATER_HEAT_KDTU,
  COOLING_TARGET_PRESETS,
  DEFAULT_COOLING_TARGET_TEMP_C,
  HOT_SOURCE_THRESHOLD_C,
  STEAM_TURBINE_MAX_HEAT_KDTU,
};
export type { CoolingHeatItem, ModuleCoolingAnalysis };
import { WIKI_PLANTS, WIKI_PLANT_MAP } from '../data/wikiGraph';
import {
  AutoDutyBasis,
  BuildingEntry,
  DlcId,
  GeyserInstance,
  ModuleDomain,
  PresetFlowDirection,
  ProductionModuleTemplate,
  StochasticYieldMode,
  TimeUnit,
  UserCustomModule,
  WorkbenchEntry,
} from '../types/oni';
import {
  AppliedByproductProcessingResult,
  CritterEggAndSpaceMetrics,
  applyCritterByproductProcessing,
  computeCritterEggAndSpaceMetrics,
  computeCritterMetabolismMult,
  getSupportMultiplier,
  isStochasticBuilding,
  isStochasticFlow,
  normalizeLegacyBuildingEntry,
  resolveBuildingEffectiveRecipe,
  resolveStochasticFlowAmount,
} from './calculations';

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

export function isUnlimitedPhaseChangeRecipe(
  r: { category: string; powerW: number; heatKdtu: number; logisticsSpec?: unknown; inputs: unknown[]; outputs: unknown[] } | undefined,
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

export interface ModuleCritterSummary {
  totalCritters: number;
  totalTilesNeeded: number;
  totalStables96: number;
  totalEggsPerCycle: number;
  meatKgPerCycle: number;
  pacuFilletKgPerCycle: number;
  toughMeatKgPerCycle: number;
  rawEggKgPerCycle: number;
  eggShellKgPerCycle: number;
  perCritter: Record<string, CritterEggAndSpaceMetrics>;
  perCritterProcessing: Record<string, AppliedByproductProcessingResult>;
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

export interface WorkbenchAnalysis {
  netInputs: WorkbenchFlowRow[];
  netOutputs: WorkbenchFlowRow[];
  internalFlows: WorkbenchFlowRow[];
  liveGrazingLoops: LiveGrazingLoopRow[];
  allRows: WorkbenchFlowRow[];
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
}

const DOMAIN_DEFAULT_PREFIX: Record<ModuleDomain, string> = {
  industrial: '新建工业模块',
  ranching: '新建养殖模块',
  farming: '新建种植模块',
  hybrid: '新建混合养种模块',
};

export function createBlankCustomModule(
  domain: ModuleDomain = 'industrial',
  customName?: string,
): UserCustomModule {
  return {
    id: `umod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: customName || DOMAIN_DEFAULT_PREFIX[domain],
    domain,
    notes: '',
    updatedAt: new Date().toISOString(),
    buildings: [],
    critters: [],
    plants: [],
    geysers: [],
    extraBom: [],
    presetFlows: [],
  };
}

export function createCustomModuleFromTemplate(
  tpl: ProductionModuleTemplate,
  nameSuffix = '',
): UserCustomModule {
  const ts = Date.now();
  return {
    id: `umod-${ts}-${Math.random().toString(36).slice(2, 6)}`,
    name: `${tpl.name}${nameSuffix}`,
    domain: tpl.domain,
    notes: `${tpl.description}\n${(tpl.ratioAdvice || []).map((r) => `• ${r}`).join('\n')}`,
    updatedAt: new Date().toISOString(),
    buildings: tpl.buildings.map((b, idx) => ({
      instanceId: `ub-${ts}-${idx}-${b.buildingId}`,
      buildingId: b.buildingId,
      count: b.count,
      uptimePercent: b.uptimePercent,
      supportEnabled: Boolean(b.supportEnabled),
      supportStacks: b.supportStacks || 1,
    })),
    critters: (tpl.critters || []).map((c, idx) => ({
      uid: `uc-${ts}-${idx}-${c.critterId}`,
      critterId: c.critterId,
      dietId: c.dietId,
      count: c.count,
      tameHappy: c.tameHappy ?? true,
      aquaticGroomed: c.aquaticGroomed ?? true,
      happinessBonus: c.happinessBonus,
      eggMode: c.eggMode ?? 'hatch_meat',
      incubationBoost: c.incubationBoost,
      seaquineMilkMode: c.seaquineMilkMode,
      processingOptions: c.processingOptions ? { ...c.processingOptions } : undefined,
    })),
    plants: (tpl.plants || []).map((p, idx) => ({
      uid: `up-${ts}-${idx}-${p.plantId}`,
      plantId: p.plantId,
      count: p.count,
      wild: Boolean(p.wild),
      flowerPot: p.flowerPot,
      critterBoost: p.critterBoost,
      farmerTouch: p.farmerTouch,
    })),
    geysers: (tpl.defaultGeysers || []).map((g) => {
      const inst = createDefaultGeyserInstance(g.geyserId, g.label, g.geotunerCount || 0);
      return { ...inst, count: Math.max(1, g.count) };
    }),
    extraBom: (tpl.extraBom || []).map((e) => ({ ...e })),
    presetFlows: [],
  };
}

export function duplicateCustomModule(mod: UserCustomModule): UserCustomModule {
  const ts = Date.now();
  return {
    ...mod,
    id: `umod-${ts}-${Math.random().toString(36).slice(2, 6)}`,
    name: `${mod.name} (副本)`,
    updatedAt: new Date().toISOString(),
    buildings: mod.buildings.map((b, i) => ({
      ...b,
      instanceId: `ub-${ts}-${i}`,
      extraRecipes: b.extraRecipes ? b.extraRecipes.map((s) => ({ ...s })) : undefined,
    })),
    critters: mod.critters.map((c, i) => ({
      ...c,
      uid: `uc-${ts}-${i}`,
      processingOptions: c.processingOptions ? { ...c.processingOptions } : undefined,
    })),
    plants: mod.plants.map((p, i) => ({ ...p, uid: `up-${ts}-${i}` })),
    geysers: mod.geysers.map((g, i) => ({ ...g, instanceId: `ug-${ts}-${i}` })),
    extraBom: mod.extraBom.map((e) => ({ ...e })),
    presetFlows: (mod.presetFlows || []).map((pf, i) => ({ ...pf, id: `pf-${ts}-${i}` })),
  };
}

function getWireTier(peakLoadW: number, avgLoadW: number): WireTierRecommendation {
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

function makeDutyRange(pct: number, zeroPower: boolean): [number, number] {
  if (zeroPower) {
    const r = Math.round(pct);
    return [r, r];
  }
  if (pct <= 0.1) return [0, 0];
  const low = Math.max(1, Math.round(pct * 0.78));
  const high = Math.min(100, Math.round(Math.max(pct * 1.22, pct + 6)));
  return [Math.min(low, high), high];
}

export function computeCustomModuleAnalysis(
  mod: UserCustomModule,
  pipeWireFactor = 1.0,
  enabledDlcs?: DlcId[],
  stochasticYieldMode: StochasticYieldMode = 'expected',
): WorkbenchAnalysis {
  const bldMap = enabledDlcs ? getActiveBuildingMap(enabledDlcs) : ALL_BUILDING_MAP;
  const flows = new Map<string, { prod: number; cons: number }>();
  const stochasticRanges = new Map<
    string,
    { hasStochastic: boolean; min: number; expected: number; max: number }
  >();
  const bomMap = new Map<string, number>();
  const dlcs = new Set<DlcId>(['base']);

  let powerProducedW = 0;
  let powerProducedPeakW = 0;
  let powerConsumedW = 0;
  let powerConsumedMinW = 0;
  let powerConsumedPeakW = 0;
  let baseHeatKdtu = 0;
  let potentialTurbineW = 0;
  let smartStorageCount = 0;

  let hasSteamTurbine = false;
  let hasStochasticBuildings = false;
  let solidHandlingBuildings = 0;
  let totalCritters = 0;
  let totalPlants = 0;

  const addCons = (matId: string, amt: number) => {
    if (amt <= 0) return;
    const cur = flows.get(matId) || { prod: 0, cons: 0 };
    cur.cons += amt;
    flows.set(matId, cur);
  };

  const addProd = (
    matId: string,
    amt: number,
    stochBounds?: { min: number; expected: number; max: number },
  ) => {
    if (amt <= 0 && !stochBounds) return;
    const cur = flows.get(matId) || { prod: 0, cons: 0 };
    const prevProd = cur.prod;
    if (amt > 0) {
      cur.prod += amt;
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
  };

  for (const ex of mod.extraBom) {
    bomMap.set(ex.materialId, (bomMap.get(ex.materialId) || 0) + ex.amountKg * pipeWireFactor);
  }

  // Collect external boundary preset flows (used ONLY as solver supply/demand boundary & progress tracking, never mutating real net flows)
  const presetInputByMat = new Map<string, number>();
  const presetOutputByMat = new Map<string, number>();
  for (const pf of mod.presetFlows || []) {
    if (!pf || !pf.materialId || !(pf.amountPerCycle > 0)) continue;
    if (pf.direction === 'input') {
      presetInputByMat.set(pf.materialId, (presetInputByMat.get(pf.materialId) || 0) + pf.amountPerCycle);
    } else if (pf.direction === 'output') {
      presetOutputByMat.set(pf.materialId, (presetOutputByMat.get(pf.materialId) || 0) + pf.amountPerCycle);
    }
  }

  // PASS 1A: Collect BOM, flags, Critters, Plants, Geysers, and Manual Non-Logistics Buildings
  const staticProd = new Map<string, number>();
  const staticCons = new Map<string, number>();
  const addStaticProd = (matId: string, amt: number) => {
    if (amt <= 0) return;
    staticProd.set(matId, (staticProd.get(matId) || 0) + amt);
  };
  const addStaticCons = (matId: string, amt: number) => {
    if (amt <= 0) return;
    staticCons.set(matId, (staticCons.get(matId) || 0) + amt);
  };

  for (const entry of mod.buildings) {
    const r = bldMap[entry.buildingId];
    if (!r || entry.count <= 0) continue;
    dlcs.add(r.dlc);
    if (isStochasticBuilding(r)) hasStochasticBuildings = true;
    if (r.id === 'smart_storage_bin') smartStorageCount += entry.count;
    if (
      r.id === 'steam_turbine' ||
      r.id === 'steam_turbine_closed_loop' ||
      r.id === 'steam_condenser_cycle'
    ) {
      hasSteamTurbine = true;
    }

    const ceilCount = Math.ceil(entry.count);
    for (const c of r.construction ?? []) {
      bomMap.set(c.materialId, (bomMap.get(c.materialId) || 0) + c.amountKg * ceilCount);
    }
  }

  // Critters
  const perCritterMetrics: Record<string, CritterEggAndSpaceMetrics> = {};
  const perCritterProcessing: Record<string, AppliedByproductProcessingResult> = {};
  let totalCritterTiles = 0;
  let totalCritterStables96 = 0;
  let totalEggsPerCycle = 0;
  let critterMeatKg = 0;
  let critterFilletKg = 0;
  let critterToughMeatKg = 0;
  let critterRawEggKg = 0;
  let critterEggShellKg = 0;

  for (const c of mod.critters) {
    const spec = CRITTER_MAP[c.critterId];
    if (!spec || c.count <= 0) continue;
    dlcs.add(spec.dlc);
    totalCritters += c.count;
    const diet = spec.diets.find((d) => d.id === c.dietId) || spec.diets[0];
    if (!diet) continue;

    const metaMult = computeCritterMetabolismMult(spec.isAquatic, c.tameHappy, c.aquaticGroomed);
    const scale = c.count * metaMult;

    if (diet.input) {
      addCons(diet.input.materialId, diet.input.amountPerCycle * scale);
      addStaticCons(diet.input.materialId, diet.input.amountPerCycle * scale);
    }

    const metrics = computeCritterEggAndSpaceMetrics(
      spec,
      c.count,
      c.tameHappy,
      c.aquaticGroomed,
      c.eggMode,
      c.incubationBoost,
      c.seaquineMilkMode,
      c.happinessBonus,
    );
    perCritterMetrics[c.uid] = metrics;
    totalCritterTiles += metrics.totalTilesNeeded;
    totalCritterStables96 += metrics.roomsNeeded96;
    totalEggsPerCycle += metrics.totalEggsPerCycle;

    if (metrics.meatKgPerCycle > 0) {
      addProd(metrics.meatMaterialId, metrics.meatKgPerCycle);
      addStaticProd(metrics.meatMaterialId, metrics.meatKgPerCycle);
      if (metrics.meatMaterialId === 'meat') critterMeatKg += metrics.meatKgPerCycle;
      else if (metrics.meatMaterialId === 'pacu_fillet') critterFilletKg += metrics.meatKgPerCycle;
      else critterToughMeatKg += metrics.meatKgPerCycle;
    }
    if (metrics.rawEggKgPerCycle > 0) {
      const eggMatId = metrics.eggMode === 'bin_heat_omelette' ? 'omelette' : 'raw_egg';
      addProd(eggMatId, metrics.rawEggKgPerCycle);
      addStaticProd(eggMatId, metrics.rawEggKgPerCycle);
      critterRawEggKg += metrics.rawEggKgPerCycle;
    }

    const rawByproducts: Array<{ materialId: string; amountPerCycle: number; sourceTag: string }> = [];
    for (const out of diet.outputs) {
      rawByproducts.push({
        materialId: out.materialId,
        amountPerCycle: out.amountPerCycle * scale,
        sourceTag: spec.name,
      });
    }
    if (metrics.starvationPassiveOutput && metrics.starvationPassiveOutput.amountPerCycle > 0) {
      rawByproducts.push({
        materialId: metrics.starvationPassiveOutput.materialId,
        amountPerCycle: metrics.starvationPassiveOutput.amountPerCycle,
        sourceTag: `${spec.name}散养区活体(约${Math.round(metrics.starvationLiveCount)}只)`,
      });
    }
    if (spec.shearingOutputs) {
      for (const sh of spec.shearingOutputs) {
        if (spec.id === 'seaquine' && sh.materialId === 'ovolene') {
          if (metrics.seaquineOvoleneKgPerCycle > 0) {
            rawByproducts.push({
              materialId: 'ovolene',
              amountPerCycle: metrics.seaquineOvoleneKgPerCycle,
              sourceTag: `${spec.name}抽卵浆`,
            });
          }
          continue;
        }
        rawByproducts.push({
          materialId: sh.materialId,
          amountPerCycle: sh.amountPerCycle * scale,
          sourceTag: spec.name,
        });
      }
    }
    if (metrics.eggShellKgPerCycle > 0) {
      rawByproducts.push({
        materialId: 'egg_shell',
        amountPerCycle: metrics.eggShellKgPerCycle,
        sourceTag: spec.name,
      });
    }

    const processed = applyCritterByproductProcessing(rawByproducts, c.processingOptions);
    perCritterProcessing[c.uid] = processed;
    for (const inp of processed.extraInputs) {
      addCons(inp.materialId, inp.amountPerCycle);
      addStaticCons(inp.materialId, inp.amountPerCycle);
    }
    for (const out of processed.finalOutputs) {
      addProd(out.materialId, out.amountPerCycle);
      addStaticProd(out.materialId, out.amountPerCycle);
      if (out.materialId === 'egg_shell') {
        critterEggShellKg += out.amountPerCycle;
      }
    }
  }

  const critterSummary: ModuleCritterSummary = {
    totalCritters,
    totalTilesNeeded: totalCritterTiles,
    totalStables96: totalCritterStables96,
    totalEggsPerCycle,
    meatKgPerCycle: critterMeatKg,
    pacuFilletKgPerCycle: critterFilletKg,
    toughMeatKgPerCycle: critterToughMeatKg,
    rawEggKgPerCycle: critterRawEggKg,
    eggShellKgPerCycle: critterEggShellKg,
    perCritter: perCritterMetrics,
    perCritterProcessing,
  };

  // Plants
  for (const p of mod.plants) {
    const spec = WIKI_PLANT_MAP[p.plantId];
    if (!spec || p.count <= 0) continue;
    dlcs.add(spec.dlc);
    totalPlants += p.count;
    const rates = computePlantEffectiveRates(spec, {
      count: p.count,
      wild: p.wild,
      flowerPot: p.flowerPot,
      critterBoost: p.critterBoost,
      farmerTouch: p.farmerTouch,
    });
    for (const inp of rates.inputs) {
      addCons(inp.materialId, inp.amountPerCycle);
      addStaticCons(inp.materialId, inp.amountPerCycle);
    }
    for (const out of rates.outputs) {
      addProd(out.materialId, out.amountPerCycle);
      addStaticProd(out.materialId, out.amountPerCycle);
    }
  }

  // Geysers / Volcanoes (including Geotuners & two-stage Marine Drill)
  let geotunerPowerW = 0;
  let geyserDrillAvgPowerW = 0;
  let geyserDrillPeakPowerW = 0;
  for (const g of mod.geysers) {
    const m = calculateGeyserMetrics(g);
    if (!m) continue;
    dlcs.add(m.spec.dlc);
    if (m.effectiveOutputs.length > 0) {
      for (const eff of m.effectiveOutputs) {
        if (eff.amountPerCycle > 0) {
          addProd(eff.materialId, eff.amountPerCycle);
          addStaticProd(eff.materialId, eff.amountPerCycle);
        }
      }
    }
    if (m.secondaryOutputMaterialId && m.secondaryOutputKgPerCycle > 0) {
      addProd(m.secondaryOutputMaterialId, m.secondaryOutputKgPerCycle);
      addStaticProd(m.secondaryOutputMaterialId, m.secondaryOutputKgPerCycle);
    }
    if (m.drillInputMaterialId && m.drillInputKgPerCycle > 0) {
      addCons(m.drillInputMaterialId, m.drillInputKgPerCycle);
      addStaticCons(m.drillInputMaterialId, m.drillInputKgPerCycle);
    }
    if (m.drillAvgPowerW > 0) {
      geyserDrillAvgPowerW += m.drillAvgPowerW;
      geyserDrillPeakPowerW += m.drillPeakPowerW;
    }
    if (m.geotunerCount > 0 && m.geotunerConsumedKgPerCycle > 0) {
      addCons(m.geotunerMaterialId, m.geotunerConsumedKgPerCycle);
      addStaticCons(m.geotunerMaterialId, m.geotunerConsumedKgPerCycle);
      geotunerPowerW += m.geotunerPowerW;
    }
    baseHeatKdtu += m.extractableHeatKdtu;
    potentialTurbineW += m.estimatedTurbineW;
  }

  const getSlotEffRecipe = (slot: {
    buildingId: string;
    enabledStages?: string[];
    selectedFuelId?: string;
  }) => {
    const norm = normalizeLegacyBuildingEntry(slot);
    return resolveBuildingEffectiveRecipe(bldMap[norm.buildingId], norm, stochasticYieldMode);
  };
  const getSlotExpectedRecipe = (slot: {
    buildingId: string;
    enabledStages?: string[];
    selectedFuelId?: string;
  }) => {
    const norm = normalizeLegacyBuildingEntry(slot);
    return resolveBuildingEffectiveRecipe(bldMap[norm.buildingId], norm, 'expected');
  };
  const getEffRecipe = (rawEntry: BuildingEntry) => getSlotEffRecipe(rawEntry);
  const getExpectedRecipe = (rawEntry: BuildingEntry) => getSlotExpectedRecipe(rawEntry);

  interface ExpandedSlot {
    key: string;
    entry: BuildingEntry;
    slotId: string;
    slotIndex: number;
    buildingId: string;
    uptimePercent: number;
    autoDutyFromFlow: boolean;
    autoDutyBasis?: AutoDutyBasis;
    autoDutyMaterialId?: string | null;
    enabledStages?: string[];
    selectedFuelId?: string;
    effRecipe: NonNullable<ReturnType<typeof getSlotEffRecipe>>;
    expRecipe: NonNullable<ReturnType<typeof getSlotExpectedRecipe>>;
  }

  const expandNonLogisticsSlots = (entry: BuildingEntry): ExpandedSlot[] => {
    const rawSlots = [
      {
        slotId: 'primary',
        slotIndex: 0,
        buildingId: entry.buildingId,
        uptimePercent: entry.uptimePercent,
        autoDutyFromFlow: Boolean(entry.autoDutyFromFlow),
        autoDutyBasis: entry.autoDutyBasis,
        autoDutyMaterialId: entry.autoDutyMaterialId,
        enabledStages: entry.enabledStages,
        selectedFuelId: entry.selectedFuelId,
      },
      ...(entry.extraRecipes || []).map((ex, idx) => ({
        slotId: ex.slotId || `extra_${idx + 1}`,
        slotIndex: idx + 1,
        buildingId: ex.buildingId,
        uptimePercent: ex.uptimePercent,
        autoDutyFromFlow: Boolean(ex.autoDutyFromFlow),
        autoDutyBasis: ex.autoDutyBasis,
        autoDutyMaterialId: ex.autoDutyMaterialId,
        enabledStages: ex.enabledStages,
        selectedFuelId: ex.selectedFuelId,
      })),
    ];

    const out: ExpandedSlot[] = [];
    for (const s of rawSlots) {
      const effR = getSlotEffRecipe(s);
      const expR = getSlotExpectedRecipe(s);
      if (!effR || !expR || effR.logisticsSpec) continue;
      out.push({
        key: `${entry.instanceId}#${s.slotIndex}`,
        entry,
        ...s,
        effRecipe: effR,
        expRecipe: expR,
      });
    }
    return out;
  };

  // PASS 1B: Manual-only non-logistics buildings (fixed uptime, with joint multi-slot overload capping)
  interface SolverSlotItem {
    slot: ExpandedSlot;
    isAuto: boolean;
    basis: AutoDutyBasis | null;
    targetMaterialId: string | null;
  }
  const solverSlots: SolverSlotItem[] = [];
  const manualMachineSlotEffPct = new Map<string, number>();
  const manualMachineSlotRawPct = new Map<string, number>();
  const entryExpandedSlotsMap = new Map<string, ExpandedSlot[]>();

  for (const entry of mod.buildings) {
    if (entry.count <= 0) continue;
    const primaryR = getEffRecipe(entry);
    if (!primaryR || primaryR.logisticsSpec) continue;

    const slots = expandNonLogisticsSlots(entry);
    if (slots.length === 0) continue;
    entryExpandedSlotsMap.set(entry.instanceId, slots);

    const anyAuto = slots.some((s) => {
      if (!s.autoDutyFromFlow) return false;
      const b = resolveEffectiveAutoDutyBasis(s, s.expRecipe);
      return b !== null;
    });

    if (anyAuto) {
      for (const s of slots) {
        const b = s.autoDutyFromFlow ? resolveEffectiveAutoDutyBasis(s, s.expRecipe) : null;
        const targetMat = b ? resolveEffectiveAutoDutyMaterialId(s, b, s.expRecipe) : null;
        solverSlots.push({
          slot: s,
          isAuto: Boolean(s.autoDutyFromFlow && b),
          basis: b,
          targetMaterialId: targetMat,
        });
      }
      continue;
    }

    // All slots on this machine are manual: apply proportional overload cap immediately if sum > 100%
    const allUnlimited = slots.every((s) => isUnlimitedPhaseChangeRecipe(s.effRecipe));
    const rawPcts = slots.map((s) => Math.max(0, Math.min(100, s.uptimePercent)));
    const rawSum = rawPcts.reduce((acc, v) => acc + v, 0);
    const scale = !allUnlimited && rawSum > 100 ? 100 / rawSum : 1;
    const mult = getSupportMultiplier(entry);
    let touchesSolid = false;

    slots.forEach((s, idx) => {
      const rawPct = rawPcts[idx];
      const effPct = rawPct * scale;
      manualMachineSlotRawPct.set(s.key, rawPct);
      manualMachineSlotEffPct.set(s.key, effPct);

      const uptime = effPct / 100;
      const activeScale = entry.count * uptime;
      const flowScale = entry.count * uptime * mult;

      for (const inp of s.effRecipe.inputs) {
        addCons(inp.materialId, inp.amountPerCycle * flowScale);
        addStaticCons(inp.materialId, inp.amountPerCycle * flowScale);
        if (ALL_MATERIAL_MAP[inp.materialId]?.state === 'solid') touchesSolid = true;
      }
      for (let i = 0; i < s.effRecipe.outputs.length; i++) {
        const out = s.effRecipe.outputs[i];
        const expOut = s.expRecipe.outputs[i] || out;
        if (isStochasticFlow(expOut)) {
          addProd(out.materialId, out.amountPerCycle * flowScale, {
            min: resolveStochasticFlowAmount(expOut, 'conservative') * flowScale,
            expected: expOut.amountPerCycle * flowScale,
            max: resolveStochasticFlowAmount(expOut, 'optimistic') * flowScale,
          });
        } else {
          addProd(out.materialId, out.amountPerCycle * flowScale);
        }
        addStaticProd(out.materialId, out.amountPerCycle * flowScale);
        if (ALL_MATERIAL_MAP[out.materialId]?.state === 'solid') touchesSolid = true;
      }
      baseHeatKdtu += s.effRecipe.heatKdtu * activeScale + (s.effRecipe.coolantHeatKdtu || 0) * flowScale;
    });

    if (touchesSolid) solidHandlingBuildings += entry.count;
  }

  // PASS 1C: Bidirectional supply/demand auto-duty slot solver (fixed-point propagation + per-machine joint overload capping)
  const flowAutoDutyPct = new Map<string, number>();
  const flowAutoSuggestedPct = new Map<string, number>();
  const flowAutoLimitingMat = new Map<string, string | null>();
  const flowAutoResolvedBasis = new Map<string, AutoDutyBasis | null>();
  const flowAutoResolvedTargetMat = new Map<string, string | null>();

  if (solverSlots.length > 0) {
    for (const item of solverSlots) {
      const key = item.slot.key;
      const initPct = item.isAuto ? 0 : Math.max(0, Math.min(100, item.slot.uptimePercent));
      flowAutoDutyPct.set(key, initPct);
      flowAutoSuggestedPct.set(key, initPct);
      flowAutoLimitingMat.set(key, null);
      flowAutoResolvedBasis.set(key, item.basis);
      flowAutoResolvedTargetMat.set(key, item.targetMaterialId);
    }

    // Group solver slots by physical machine instanceId for joint <= 100% capping
    const slotsByMachine = new Map<string, SolverSlotItem[]>();
    for (const item of solverSlots) {
      const id = item.slot.entry.instanceId;
      const arr = slotsByMachine.get(id) || [];
      arr.push(item);
      slotsByMachine.set(id, arr);
    }

    const totalSupplyAutoFullDemandByMat = new Map<string, number>();
    const totalDemandAutoFullSupplyByMat = new Map<string, number>();

    for (const { slot, isAuto, basis, targetMaterialId } of solverSlots) {
      if (!isAuto || !basis) continue;
      const r = basis === 'demand' ? slot.expRecipe : slot.effRecipe;
      const mult = getSupportMultiplier(slot.entry);
      if (basis === 'supply') {
        for (const inp of r.inputs) {
          if (targetMaterialId && inp.materialId !== targetMaterialId) continue;
          const fullDemand = inp.amountPerCycle * slot.entry.count * mult;
          if (fullDemand > 0) {
            totalSupplyAutoFullDemandByMat.set(
              inp.materialId,
              (totalSupplyAutoFullDemandByMat.get(inp.materialId) || 0) + fullDemand,
            );
          }
        }
      } else {
        for (const out of r.outputs) {
          if (targetMaterialId && out.materialId !== targetMaterialId) continue;
          const fullSupply = out.amountPerCycle * slot.entry.count * mult;
          if (fullSupply > 0) {
            totalDemandAutoFullSupplyByMat.set(
              out.materialId,
              (totalDemandAutoFullSupplyByMat.get(out.materialId) || 0) + fullSupply,
            );
          }
        }
      }
    }

    const solverStaticProd = new Map<string, number>(staticProd);
    for (const [mId, amt] of presetInputByMat.entries()) {
      solverStaticProd.set(mId, (solverStaticProd.get(mId) || 0) + amt);
    }
    const solverStaticCons = new Map<string, number>(staticCons);
    for (const [mId, amt] of presetOutputByMat.entries()) {
      solverStaticCons.set(mId, (solverStaticCons.get(mId) || 0) + amt);
    }

    for (let iter = 0; iter < 10; iter++) {
      const currentProdByMat = new Map<string, number>(solverStaticProd);
      const currentConsByMat = new Map<string, number>(solverStaticCons);
      const participatingSupplyConsByMat = new Map<string, number>();
      const participatingDemandProdByMat = new Map<string, number>();
      const selfProdBySlot = new Map<string, Map<string, number>>();
      const selfConsBySlot = new Map<string, Map<string, number>>();

      for (const { slot, isAuto, basis, targetMaterialId } of solverSlots) {
        const r = basis === 'demand' ? slot.expRecipe : slot.effRecipe;
        const dutyFrac = (flowAutoDutyPct.get(slot.key) || 0) / 100;
        const flowScale = slot.entry.count * dutyFrac * getSupportMultiplier(slot.entry);

        const selfP = new Map<string, number>();
        for (const out of r.outputs) {
          const amt = out.amountPerCycle * flowScale;
          if (amt > 0) {
            currentProdByMat.set(out.materialId, (currentProdByMat.get(out.materialId) || 0) + amt);
            selfP.set(out.materialId, (selfP.get(out.materialId) || 0) + amt);
            if (isAuto && basis === 'demand' && (!targetMaterialId || targetMaterialId === out.materialId)) {
              participatingDemandProdByMat.set(
                out.materialId,
                (participatingDemandProdByMat.get(out.materialId) || 0) + amt,
              );
            }
          }
        }
        selfProdBySlot.set(slot.key, selfP);

        const selfC = new Map<string, number>();
        for (const inp of r.inputs) {
          const amt = inp.amountPerCycle * flowScale;
          if (amt > 0) {
            currentConsByMat.set(inp.materialId, (currentConsByMat.get(inp.materialId) || 0) + amt);
            selfC.set(inp.materialId, (selfC.get(inp.materialId) || 0) + amt);
            if (isAuto && basis === 'supply' && (!targetMaterialId || targetMaterialId === inp.materialId)) {
              participatingSupplyConsByMat.set(
                inp.materialId,
                (participatingSupplyConsByMat.get(inp.materialId) || 0) + amt,
              );
            }
          }
        }
        selfConsBySlot.set(slot.key, selfC);
      }

      // Compute uncapped desired duty per slot first
      const nextRawByKey = new Map<string, number>();
      for (const { slot, isAuto, basis, targetMaterialId } of solverSlots) {
        if (!isAuto || !basis) {
          const fixedRaw = Math.max(0, Math.min(100, slot.uptimePercent));
          nextRawByKey.set(slot.key, fixedRaw);
          flowAutoSuggestedPct.set(slot.key, fixedRaw);
          flowAutoLimitingMat.set(slot.key, null);
          continue;
        }

        const r = basis === 'demand' ? slot.expRecipe : slot.effRecipe;
        const mult = getSupportMultiplier(slot.entry);
        const selfP = selfProdBySlot.get(slot.key);
        const selfC = selfConsBySlot.get(slot.key);

        let chosenRatioPct: number | null = null;
        let limitingMat: string | null = targetMaterialId;

        if (basis === 'supply') {
          const candidateInputs = targetMaterialId
            ? r.inputs.filter((inp) => inp.materialId === targetMaterialId)
            : r.inputs;

          for (const inp of candidateInputs) {
            const fullDemand = inp.amountPerCycle * slot.entry.count * mult;
            if (fullDemand <= 0) continue;
            const selfOut = selfP?.get(inp.materialId) || 0;
            const otherProd = Math.max(0, (currentProdByMat.get(inp.materialId) || 0) - selfOut);
            if (!targetMaterialId && otherProd <= 1e-6) continue;

            const nonCompeteCons = Math.max(
              0,
              (currentConsByMat.get(inp.materialId) || 0) -
                (participatingSupplyConsByMat.get(inp.materialId) || 0),
            );
            const netAvailable = Math.max(0, otherProd - nonCompeteCons);
            const totalAutoDemand = totalSupplyAutoFullDemandByMat.get(inp.materialId) || fullDemand;
            const ratioPct = totalAutoDemand > 0 ? (netAvailable / totalAutoDemand) * 100 : 0;

            if (chosenRatioPct === null || ratioPct < chosenRatioPct) {
              chosenRatioPct = ratioPct;
              limitingMat = inp.materialId;
            }
          }
        } else {
          const candidateOutputs = targetMaterialId
            ? r.outputs.filter((out) => out.materialId === targetMaterialId)
            : r.outputs;

          for (const out of candidateOutputs) {
            const fullSupply = out.amountPerCycle * slot.entry.count * mult;
            if (fullSupply <= 0) continue;
            const selfIn = selfC?.get(out.materialId) || 0;
            const otherCons = Math.max(0, (currentConsByMat.get(out.materialId) || 0) - selfIn);
            if (!targetMaterialId && otherCons <= 1e-6) continue;

            const nonCompeteProd = Math.max(
              0,
              (currentProdByMat.get(out.materialId) || 0) -
                (participatingDemandProdByMat.get(out.materialId) || 0),
            );
            const netNeeded = Math.max(0, otherCons - nonCompeteProd);
            const totalAutoSupply = totalDemandAutoFullSupplyByMat.get(out.materialId) || fullSupply;
            const ratioPct = totalAutoSupply > 0 ? (netNeeded / totalAutoSupply) * 100 : 0;

            if (chosenRatioPct === null || ratioPct > chosenRatioPct) {
              chosenRatioPct = ratioPct;
              limitingMat = out.materialId;
            }
          }
        }

        const suggested = chosenRatioPct !== null ? Math.max(0, chosenRatioPct) : 0;
        nextRawByKey.set(slot.key, suggested);
        flowAutoSuggestedPct.set(slot.key, suggested);
        flowAutoLimitingMat.set(slot.key, limitingMat);
      }

      // Apply per-machine joint proportional overload capping (<= 100% total across all slots of a physical machine)
      let maxDelta = 0;
      for (const machineItems of slotsByMachine.values()) {
        const allUnlimited = machineItems.every((item) =>
          isUnlimitedPhaseChangeRecipe(item.slot.effRecipe),
        );
        const rawSum = machineItems.reduce(
          (acc, item) => acc + (nextRawByKey.get(item.slot.key) || 0),
          0,
        );
        const scale = !allUnlimited && rawSum > 100 ? 100 / rawSum : 1;

        for (const item of machineItems) {
          const raw = nextRawByKey.get(item.slot.key) || 0;
          const clamped = raw * scale;
          const prev = flowAutoDutyPct.get(item.slot.key) || 0;
          maxDelta = Math.max(maxDelta, Math.abs(clamped - prev));
          flowAutoDutyPct.set(item.slot.key, clamped);
        }
      }

      if (maxDelta < 1e-4) break;
    }

    // Apply converged slot flows & heat into module totals (using active stochasticYieldMode)
    const solidTouchedMachines = new Set<string>();
    for (const { slot } of solverSlots) {
      const r = slot.effRecipe;
      const expR = slot.expRecipe;
      const uptime = (flowAutoDutyPct.get(slot.key) || 0) / 100;
      const mult = getSupportMultiplier(slot.entry);
      const activeScale = slot.entry.count * uptime;
      const flowScale = slot.entry.count * uptime * mult;

      for (const inp of r.inputs) {
        addCons(inp.materialId, inp.amountPerCycle * flowScale);
        if (ALL_MATERIAL_MAP[inp.materialId]?.state === 'solid') {
          solidTouchedMachines.add(slot.entry.instanceId);
        }
      }
      for (let i = 0; i < r.outputs.length; i++) {
        const out = r.outputs[i];
        const expOut = expR.outputs[i] || out;
        if (isStochasticFlow(expOut)) {
          addProd(out.materialId, out.amountPerCycle * flowScale, {
            min: resolveStochasticFlowAmount(expOut, 'conservative') * flowScale,
            expected: expOut.amountPerCycle * flowScale,
            max: resolveStochasticFlowAmount(expOut, 'optimistic') * flowScale,
          });
        } else {
          addProd(out.materialId, out.amountPerCycle * flowScale);
        }
        if (ALL_MATERIAL_MAP[out.materialId]?.state === 'solid') {
          solidTouchedMachines.add(slot.entry.instanceId);
        }
      }

      baseHeatKdtu += r.heatKdtu * activeScale + (r.coolantHeatKdtu || 0) * flowScale;
    }
    for (const instId of solidTouchedMachines) {
      const mEntry = mod.buildings.find((b) => b.instanceId === instId);
      if (mEntry) solidHandlingBuildings += mEntry.count;
    }
  }

  // Compute medium transport workloads from material flows
  let gasFlowKgPerCycle = 0;
  let liquidFlowKgPerCycle = 0;
  let solidInputKgPerCycle = 0;
  let solidOutputKgPerCycle = 0;
  const gasItems: Array<{ materialId: string; amountPerCycle: number }> = [];
  const liquidItems: Array<{ materialId: string; amountPerCycle: number }> = [];
  const solidItems: Array<{ materialId: string; amountPerCycle: number }> = [];

  for (const [matId, v] of flows.entries()) {
    const mat = ALL_MATERIAL_MAP[matId];
    if (!mat) continue;
    if (mat.unitType && mat.unitType !== 'mass') continue;

    if (mat.state === 'gas') {
      // Steam directly inhaled by steam turbines does not need a gas pump
      if (matId === 'steam' && hasSteamTurbine) continue;
      const moveAmt = Math.max(v.prod, v.cons);
      if (moveAmt > 0.01) {
        gasFlowKgPerCycle += moveAmt;
        gasItems.push({ materialId: matId, amountPerCycle: moveAmt });
      }
    } else if (mat.state === 'liquid') {
      const moveAmt = Math.max(v.prod, v.cons);
      if (moveAmt > 0.01) {
        liquidFlowKgPerCycle += moveAmt;
        liquidItems.push({ materialId: matId, amountPerCycle: moveAmt });
      }
    } else if (mat.state === 'solid') {
      solidInputKgPerCycle += v.cons;
      solidOutputKgPerCycle += v.prod;
      const moveAmt = v.prod + v.cons;
      if (moveAmt > 0.01) {
        solidItems.push({ materialId: matId, amountPerCycle: moveAmt });
      }
    }
  }
  gasItems.sort((a, b) => b.amountPerCycle - a.amountPerCycle);
  liquidItems.sort((a, b) => b.amountPerCycle - a.amountPerCycle);
  solidItems.sort((a, b) => b.amountPerCycle - a.amountPerCycle);

  const solidTotalKgPerCycle = solidInputKgPerCycle + solidOutputKgPerCycle;

  // Tally installed logistics capacities across the module
  let installedGasPumpCap = 0;
  let installedGasPumpCount = 0;
  let installedGasPumpPeakW = 0;
  let installedLiquidPumpCap = 0;
  let installedLiquidPumpCount = 0;
  let installedLiquidPumpPeakW = 0;
  let installedLoaderCap = 0;
  let installedLoaderCount = 0;
  let installedLoaderPeakW = 0;
  let installedSweeperCount = 0;
  let installedSweeperPeakW = 0;

  for (const entry of mod.buildings) {
    const r = bldMap[entry.buildingId];
    if (!r || !r.logisticsSpec || entry.count <= 0) continue;
    const spec = r.logisticsSpec;
    const cap = (spec.maxThroughputKgPerCycle || 0) * entry.count;
    const peakW = Math.max(0, r.powerW) * entry.count;
    if (spec.medium === 'gas' && spec.role === 'pump') {
      installedGasPumpCap += cap;
      installedGasPumpCount += entry.count;
      installedGasPumpPeakW += peakW;
    } else if (spec.medium === 'liquid' && spec.role === 'pump') {
      installedLiquidPumpCap += cap;
      installedLiquidPumpCount += entry.count;
      installedLiquidPumpPeakW += peakW;
    } else if (spec.medium === 'solid' && spec.role === 'loader') {
      installedLoaderCap += cap;
      installedLoaderCount += entry.count;
      installedLoaderPeakW += peakW;
    } else if (spec.medium === 'solid' && spec.role === 'sweeper') {
      installedSweeperCount += entry.count;
      installedSweeperPeakW += peakW;
    }
  }

  // Estimate Auto-Sweeper sweep trips per cycle (grabbing batch ~180kg avg + critter drops + plant harvests)
  const estimatedSweeperTrips =
    (solidTotalKgPerCycle > 0 ? Math.max(1, solidTotalKgPerCycle / 180) : 0) +
    totalCritters * 1.8 +
    totalPlants * 0.4;
  const totalSweeperActiveSeconds = estimatedSweeperTrips * 2.8;

  // PASS 2: Compute per-building duty cycle, power envelope (min/avg/peak), heat, and per-slot breakdowns
  const buildingDetails: Record<string, BuildingPowerDutyDetail> = {};
  let logisticsHeatKdtu = 0;

  for (const entry of mod.buildings) {
    const r = getEffRecipe(entry);
    if (!r || entry.count <= 0) continue;

    const spec = r.logisticsSpec;

    // Logistics buildings remain single-slot
    if (spec) {
      const isGenerator = r.powerW < 0;
      const peakW = Math.abs(r.powerW) * entry.count;
      let flowSuggestedDutyPct: number | null = null;
      let overloaded = false;

      if (spec.medium === 'gas' && spec.role === 'pump') {
        flowSuggestedDutyPct =
          installedGasPumpCap > 0 ? (gasFlowKgPerCycle / installedGasPumpCap) * 100 : 0;
        overloaded = flowSuggestedDutyPct > 100.5;
      } else if (spec.medium === 'gas' && (spec.role === 'filter' || spec.role === 'shutoff')) {
        const cap = (spec.maxThroughputKgPerCycle || 600) * entry.count;
        flowSuggestedDutyPct = cap > 0 ? (gasFlowKgPerCycle / cap) * 100 : 0;
        overloaded = flowSuggestedDutyPct > 100.5;
      } else if (spec.medium === 'liquid' && spec.role === 'pump') {
        flowSuggestedDutyPct =
          installedLiquidPumpCap > 0 ? (liquidFlowKgPerCycle / installedLiquidPumpCap) * 100 : 0;
        overloaded = flowSuggestedDutyPct > 100.5;
      } else if (spec.medium === 'liquid' && (spec.role === 'filter' || spec.role === 'shutoff')) {
        const cap = (spec.maxThroughputKgPerCycle || 6000) * entry.count;
        flowSuggestedDutyPct = cap > 0 ? (liquidFlowKgPerCycle / cap) * 100 : 0;
        overloaded = flowSuggestedDutyPct > 100.5;
      } else if (spec.medium === 'solid' && spec.role === 'loader') {
        flowSuggestedDutyPct =
          installedLoaderCap > 0 ? (solidTotalKgPerCycle / installedLoaderCap) * 100 : 0;
        overloaded = flowSuggestedDutyPct > 100.5;
      } else if (spec.medium === 'solid' && (spec.role === 'filter' || spec.role === 'shutoff')) {
        const cap = (spec.maxThroughputKgPerCycle || 12000) * entry.count;
        flowSuggestedDutyPct = cap > 0 ? (solidTotalKgPerCycle / cap) * 100 : 0;
        overloaded = flowSuggestedDutyPct > 100.5;
      } else if (spec.medium === 'solid' && spec.role === 'sweeper') {
        const rawPct =
          installedSweeperCount > 0
            ? (totalSweeperActiveSeconds / 600) * 100 / installedSweeperCount
            : 0;
        flowSuggestedDutyPct =
          estimatedSweeperTrips > 0 ? Math.min(85, Math.max(4, rawPct)) : 0;
      } else if (spec.medium === 'thermal' && spec.role === 'cooling') {
        const heatCapPerUnit = r.id === 'thermo_aquatuner' ? 585.06 : 33.6;
        if (baseHeatKdtu > 0) {
          flowSuggestedDutyPct = (baseHeatKdtu / (heatCapPerUnit * entry.count)) * 100;
          overloaded = flowSuggestedDutyPct > 100.5;
        } else {
          flowSuggestedDutyPct = Math.round(r.defaultUptime * 100);
        }
      }

      const autoDutyMode: 'logistics' | null =
        entry.autoDutyFromFlow && flowSuggestedDutyPct !== null ? 'logistics' : null;
      const autoDutyActive = autoDutyMode !== null;
      const effectiveDutyPct = autoDutyActive
        ? Math.min(100, Math.max(0, flowSuggestedDutyPct!))
        : Math.min(100, Math.max(0, entry.uptimePercent));
      const dutyRangePct = makeDutyRange(effectiveDutyPct, r.powerW === 0);
      const avgW = peakW * (effectiveDutyPct / 100);
      const minW = 0;
      const effectiveHeatKdtu = r.heatKdtu * entry.count * (effectiveDutyPct / 100);

      if (isGenerator) {
        powerProducedW += avgW;
        powerProducedPeakW += peakW;
      } else {
        powerConsumedW += avgW;
        powerConsumedMinW += minW;
        powerConsumedPeakW += peakW;
      }
      logisticsHeatKdtu += effectiveHeatKdtu;

      buildingDetails[entry.instanceId] = {
        instanceId: entry.instanceId,
        buildingId: entry.buildingId,
        isLogistics: true,
        isUnlimitedPhaseChange: false,
        autoDutyActive,
        autoDutyMode,
        autoDutyBasis: null,
        autoDutyTargetMaterialId: null,
        limitingMaterialId: null,
        effectiveDutyPct,
        rawTotalDemandPct: flowSuggestedDutyPct ?? effectiveDutyPct,
        overloadScale:
          overloaded && flowSuggestedDutyPct && flowSuggestedDutyPct > 100
            ? 100 / flowSuggestedDutyPct
            : 1,
        recommendedCount:
          overloaded && flowSuggestedDutyPct
            ? Math.max(entry.count + 1, Math.ceil((entry.count * flowSuggestedDutyPct) / 100 - 1e-6))
            : entry.count,
        flowSuggestedDutyPct,
        dutyRangePct,
        overloaded,
        minPowerW: minW,
        avgPowerW: avgW,
        peakPowerW: peakW,
        effectiveHeatKdtu,
        isGenerator,
        isStochastic: false,
      };
      continue;
    }

    // Non-logistics physical machine (1 or more concurrent recipe slots)
    const slots = entryExpandedSlotsMap.get(entry.instanceId) || [];
    if (slots.length === 0) continue;

    const mult = getSupportMultiplier(entry);
    const allUnlimited = slots.every((s) => isUnlimitedPhaseChangeRecipe(s.effRecipe));
    const slotDetails: BuildingSlotDutyDetail[] = [];

    let rawTotalDemandPct = 0;
    let totalEffectiveDutyPct = 0;
    let totalConsAvgW = 0;
    let totalProdAvgW = 0;
    let maxConsPeakW = 0;
    let maxProdPeakW = 0;
    let totalEffectiveHeatKdtu = 0;
    let primaryByproductConflictHint: string | undefined;

    for (const s of slots) {
      const sr = s.effRecipe;
      const sExpR = s.expRecipe;
      const slotIsGen = sr.powerW < 0;
      const slotPeakW = Math.abs(sr.powerW) * entry.count;

      let slotAutoBasis: AutoDutyBasis | null = resolveEffectiveAutoDutyBasis(s, sr);
      let slotAutoTargetMat: string | null = resolveEffectiveAutoDutyMaterialId(
        s,
        slotAutoBasis,
        sr,
      );
      let slotAutoMode: 'supply' | 'demand' | null = null;
      let slotFlowSuggested: number | null = null;
      let slotDemandSuggested: number | null = null;
      let slotDemandLimiting: string | null = null;
      let slotLimiting: string | null = null;
      let slotRawDemandPct = Math.max(0, Math.min(100, s.uptimePercent));
      let slotEffDutyPct = slotRawDemandPct;

      if (flowAutoDutyPct.has(s.key)) {
        slotEffDutyPct = flowAutoDutyPct.get(s.key) ?? 0;
        slotRawDemandPct = flowAutoSuggestedPct.get(s.key) ?? slotEffDutyPct;
        const resolvedB = flowAutoResolvedBasis.get(s.key) ?? null;
        if (s.autoDutyFromFlow && resolvedB) {
          slotAutoMode = resolvedB;
          slotAutoBasis = resolvedB;
          slotAutoTargetMat = flowAutoResolvedTargetMat.get(s.key) ?? null;
          slotFlowSuggested = slotRawDemandPct;
          slotLimiting = flowAutoLimitingMat.get(s.key) ?? null;
          if (resolvedB === 'demand') {
            slotDemandSuggested = slotFlowSuggested;
            slotDemandLimiting = slotLimiting;
          }
        }
      } else if (manualMachineSlotEffPct.has(s.key)) {
        slotEffDutyPct = manualMachineSlotEffPct.get(s.key) ?? slotRawDemandPct;
        slotRawDemandPct = manualMachineSlotRawPct.get(s.key) ?? slotRawDemandPct;
      }

      // Read-only suggestion preview for manual slots
      if (!slotAutoMode && (sr.inputs.length > 0 || sr.outputs.length > 0)) {
        const curFlowScale = entry.count * (slotEffDutyPct / 100) * mult;
        let minRatioPct: number | null = null;
        let limInMat: string | null = null;
        if (sr.inputs.length > 0) {
          const targetIn = slotAutoBasis === 'supply' ? slotAutoTargetMat : null;
          const candIns = targetIn ? sr.inputs.filter((inp) => inp.materialId === targetIn) : sr.inputs;
          for (const inp of candIns) {
            const fullDemand = inp.amountPerCycle * entry.count * mult;
            if (fullDemand <= 0) continue;
            const selfOut = sr.outputs
              .filter((o) => o.materialId === inp.materialId)
              .reduce((acc, o) => acc + o.amountPerCycle * curFlowScale, 0);
            const totalProd = Math.max(
              0,
              (flows.get(inp.materialId)?.prod || 0) +
                (presetInputByMat.get(inp.materialId) || 0) -
                selfOut,
            );
            if (!targetIn && totalProd <= 1e-6) continue;
            const selfCons = inp.amountPerCycle * curFlowScale;
            const otherCons = Math.max(0, (flows.get(inp.materialId)?.cons || 0) - selfCons);
            const availForMe = Math.max(0, totalProd - otherCons);
            const ratioPct = (availForMe / fullDemand) * 100;
            if (minRatioPct === null || ratioPct < minRatioPct) {
              minRatioPct = ratioPct;
              limInMat = inp.materialId;
            }
          }
        }

        let maxDemPct: number | null = null;
        let limOutMat: string | null = null;
        if (sExpR.outputs.length > 0) {
          const targetOut = slotAutoBasis === 'demand' ? slotAutoTargetMat : null;
          const candOuts = targetOut
            ? sExpR.outputs.filter((out) => out.materialId === targetOut)
            : sExpR.outputs;
          for (const out of candOuts) {
            const fullSupply = out.amountPerCycle * entry.count * mult;
            if (fullSupply <= 0) continue;
            const selfIn = sr.inputs
              .filter((i) => i.materialId === out.materialId)
              .reduce((acc, i) => acc + i.amountPerCycle * curFlowScale, 0);
            const totalCons = Math.max(
              0,
              (flows.get(out.materialId)?.cons || 0) +
                (presetOutputByMat.get(out.materialId) || 0) -
                selfIn,
            );
            if (!targetOut && totalCons <= 1e-6) continue;
            const selfProd = out.amountPerCycle * curFlowScale;
            const otherProd = Math.max(0, (flows.get(out.materialId)?.prod || 0) - selfProd);
            const needForMe = Math.max(0, totalCons - otherProd);
            const ratioPct = (needForMe / fullSupply) * 100;
            if (maxDemPct === null || ratioPct > maxDemPct) {
              maxDemPct = ratioPct;
              limOutMat = out.materialId;
            }
          }
        }

        if (maxDemPct !== null) {
          slotDemandSuggested = maxDemPct;
          slotDemandLimiting = limOutMat;
        }
        if (slotAutoBasis === 'demand' && maxDemPct !== null) {
          slotFlowSuggested = maxDemPct;
          slotLimiting = limOutMat;
        } else if (minRatioPct !== null) {
          slotFlowSuggested = minRatioPct;
          slotLimiting = limInMat;
        } else if (maxDemPct !== null) {
          slotFlowSuggested = maxDemPct;
          slotLimiting = limOutMat;
        }
      }

      if (
        s.slotIndex === 0 &&
        slotAutoMode !== 'demand' &&
        (slotFlowSuggested === null || slotFlowSuggested <= 0.01) &&
        mod.critters.length > 0
      ) {
        for (const inp of sr.inputs) {
          const conflictingCritter = mod.critters.find(
            (c) =>
              c.count > 0 &&
              c.processingOptions &&
              c.processingOptions[inp.materialId] &&
              c.processingOptions[inp.materialId] !== 'raw',
          );
          if (conflictingCritter) {
            const cName = CRITTER_MAP[conflictingCritter.critterId]?.name || conflictingCritter.critterId;
            const mName = ALL_MATERIAL_MAP[inp.materialId]?.name || inp.materialId;
            primaryByproductConflictHint = `${cName}已开启内置「${mName}」副产物加工，请将其切回「原样」以交由本建筑核算使用率`;
            break;
          }
        }
      }

      const slotAvgW = slotPeakW * (slotEffDutyPct / 100);
      const slotHeatKdtu =
        sr.heatKdtu * entry.count * (slotEffDutyPct / 100) +
        (sr.coolantHeatKdtu || 0) * entry.count * (slotEffDutyPct / 100) * getSupportMultiplier(entry);

      rawTotalDemandPct += slotRawDemandPct;
      totalEffectiveDutyPct += slotEffDutyPct;
      totalEffectiveHeatKdtu += slotHeatKdtu;
      if (slotIsGen) {
        totalProdAvgW += slotAvgW;
        maxProdPeakW = Math.max(maxProdPeakW, slotPeakW);
      } else {
        totalConsAvgW += slotAvgW;
        maxConsPeakW = Math.max(maxConsPeakW, slotPeakW);
      }

      slotDetails.push({
        slotId: s.slotId,
        slotIndex: s.slotIndex,
        buildingId: s.buildingId,
        autoDutyActive: slotAutoMode !== null,
        autoDutyMode: slotAutoMode,
        autoDutyBasis: slotAutoBasis,
        autoDutyTargetMaterialId: slotAutoTargetMat,
        limitingMaterialId: slotLimiting,
        rawDemandPct: slotRawDemandPct,
        effectiveDutyPct: slotEffDutyPct,
        flowSuggestedDutyPct: slotFlowSuggested,
        demandSuggestedDutyPct: slotDemandSuggested,
        demandLimitingMaterialId: slotDemandLimiting,
        avgPowerW: slotAvgW,
        effectiveHeatKdtu: slotHeatKdtu,
        isGenerator: slotIsGen,
        isStochastic: isStochasticBuilding(bldMap[s.buildingId]),
      });
    }

    const primarySlot = slotDetails[0];
    const overloaded = !allUnlimited && rawTotalDemandPct > 100.5;
    const overloadScale = !allUnlimited && rawTotalDemandPct > 100 ? 100 / rawTotalDemandPct : 1;
    const recommendedCount = overloaded
      ? Math.max(entry.count + 1, Math.ceil((entry.count * rawTotalDemandPct) / 100 - 1e-6))
      : entry.count;

    const isGenerator = maxProdPeakW > 0 && maxConsPeakW === 0;
    const peakW = isGenerator ? maxProdPeakW : Math.max(maxConsPeakW, maxProdPeakW);
    const avgW = isGenerator ? totalProdAvgW : totalConsAvgW;
    const minW = !isGenerator && totalEffectiveDutyPct >= 95 ? maxConsPeakW : 0;

    if (totalProdAvgW > 0 || maxProdPeakW > 0) {
      powerProducedW += totalProdAvgW;
      powerProducedPeakW += maxProdPeakW;
    }
    if (totalConsAvgW > 0 || maxConsPeakW > 0) {
      powerConsumedW += totalConsAvgW;
      powerConsumedMinW += minW;
      powerConsumedPeakW += maxConsPeakW;
    }

    const dutyRangePct: [number, number] =
      totalEffectiveDutyPct >= 95
        ? [Math.round(totalEffectiveDutyPct), Math.round(totalEffectiveDutyPct)]
        : makeDutyRange(totalEffectiveDutyPct, peakW === 0);

    const anyAutoActive = slotDetails.some((sd) => sd.autoDutyActive);

    buildingDetails[entry.instanceId] = {
      instanceId: entry.instanceId,
      buildingId: entry.buildingId,
      isLogistics: false,
      isUnlimitedPhaseChange: allUnlimited,
      autoDutyActive: anyAutoActive,
      autoDutyMode: primarySlot.autoDutyMode,
      autoDutyBasis: primarySlot.autoDutyBasis,
      autoDutyTargetMaterialId: primarySlot.autoDutyTargetMaterialId,
      limitingMaterialId: primarySlot.limitingMaterialId,
      byproductConflictHint: primaryByproductConflictHint,
      effectiveDutyPct: totalEffectiveDutyPct,
      rawTotalDemandPct,
      overloadScale,
      recommendedCount,
      slotDetails,
      flowSuggestedDutyPct:
        slots.length > 1 ? rawTotalDemandPct : primarySlot.flowSuggestedDutyPct,
      demandSuggestedDutyPct: primarySlot.demandSuggestedDutyPct,
      demandLimitingMaterialId: primarySlot.demandLimitingMaterialId,
      dutyRangePct,
      overloaded,
      minPowerW: minW,
      avgPowerW: avgW,
      peakPowerW: peakW,
      effectiveHeatKdtu: totalEffectiveHeatKdtu,
      isGenerator,
      isStochastic: slotDetails.some((sd) => sd.isStochastic),
    };
  }

  // Add geotuner power (geotuners run steadily while tuned)
  if (geotunerPowerW > 0) {
    powerConsumedW += geotunerPowerW;
    powerConsumedMinW += geotunerPowerW;
    powerConsumedPeakW += geotunerPowerW;
  }
  // Add intermittent two-stage fissure Marine Drill power
  if (geyserDrillAvgPowerW > 0) {
    powerConsumedW += geyserDrillAvgPowerW;
    powerConsumedPeakW += geyserDrillPeakPowerW;
  }

  const netHeatKdtu = baseHeatKdtu + logisticsHeatKdtu;

  // PASS 3: Build 4-Channel Logistics Estimates & Recommendations
  const channels: LogisticsChannelEstimate[] = [];

  // 3A. Gas Pumping Channel
  {
    const needed = gasFlowKgPerCycle > 0.1;
    const useMini = gasFlowKgPerCycle <= 30;
    const recId = useMini ? 'mini_gas_pump' : 'gas_pump';
    const recSpec = bldMap[recId];
    const recCap = recSpec.logisticsSpec?.maxThroughputKgPerCycle || 300;
    const recCount = needed ? Math.max(1, Math.ceil(gasFlowKgPerCycle / recCap)) : 0;

    let status: LogisticsChannelEstimate['status'] = 'not_needed';
    let missingCount = 0;
    if (needed) {
      if (installedGasPumpCount === 0) {
        status = 'missing';
        missingCount = recCount;
      } else if (installedGasPumpCap < gasFlowKgPerCycle - 0.5) {
        status = 'underpowered';
        const deficit = gasFlowKgPerCycle - installedGasPumpCap;
        missingCount = Math.max(1, Math.ceil(deficit / recCap));
      } else {
        status = 'ok';
      }
    }

    const effectiveCap =
      installedGasPumpCount > 0 ? installedGasPumpCap : recCount * recCap;
    const rawDuty = needed && effectiveCap > 0 ? (gasFlowKgPerCycle / effectiveCap) * 100 : 0;
    const clampedDuty = Math.min(100, rawDuty);
    const peakW =
      installedGasPumpCount > 0 ? installedGasPumpPeakW : recCount * recSpec.powerW;
    const avgW = peakW * (clampedDuty / 100);

    let missingAvgPowerW = 0;
    let missingPeakPowerW = 0;
    if (missingCount > 0) {
      const totalAfterCap = installedGasPumpCap + missingCount * recCap;
      const dutyAfter = Math.min(100, (gasFlowKgPerCycle / totalAfterCap) * 100);
      missingPeakPowerW = missingCount * recSpec.powerW;
      const totalAfterAvg =
        (installedGasPumpPeakW + missingPeakPowerW) * (dutyAfter / 100);
      missingAvgPowerW = Math.max(0, totalAfterAvg - (installedGasPumpCount > 0 ? avgW : 0));
    }

    channels.push({
      id: 'gas_pump',
      label: '气体抽排 (气泵)',
      medium: 'gas',
      flowKgPerCycle: gasFlowKgPerCycle,
      topMaterials: gasItems.slice(0, 3),
      recommendedBuildingId: recId,
      recommendedCount: recCount,
      installedCount: installedGasPumpCount,
      installedCapacityKgPerCycle: installedGasPumpCap,
      estimatedDutyPct: rawDuty,
      dutyRangePct: makeDutyRange(clampedDuty, false),
      avgPowerW: avgW,
      peakPowerW: peakW,
      missingCount,
      missingAvgPowerW,
      missingPeakPowerW,
      status,
      tip: useMini
        ? '流量 ≤50 g/s，优先用小型气泵 (60 W 零发热) 更省峰值电力。'
        : '每台标准气泵上限 500 g/s (300 kg/周期)，多气混合建议配合气压传感或 10 W 关断阀。',
    });
  }

  // 3B. Liquid Pumping Channel
  {
    const needed = liquidFlowKgPerCycle > 0.1;
    const useMini = liquidFlowKgPerCycle <= 450;
    const recId = useMini ? 'mini_liquid_pump' : 'liquid_pump';
    const recSpec = bldMap[recId];
    const recCap = recSpec.logisticsSpec?.maxThroughputKgPerCycle || 6000;
    const recCount = needed ? Math.max(1, Math.ceil(liquidFlowKgPerCycle / recCap)) : 0;

    let status: LogisticsChannelEstimate['status'] = 'not_needed';
    let missingCount = 0;
    if (needed) {
      if (installedLiquidPumpCount === 0) {
        status = 'missing';
        missingCount = recCount;
      } else if (installedLiquidPumpCap < liquidFlowKgPerCycle - 0.5) {
        status = 'underpowered';
        const deficit = liquidFlowKgPerCycle - installedLiquidPumpCap;
        missingCount = Math.max(1, Math.ceil(deficit / recCap));
      } else {
        status = 'ok';
      }
    }

    const effectiveCap =
      installedLiquidPumpCount > 0 ? installedLiquidPumpCap : recCount * recCap;
    const rawDuty = needed && effectiveCap > 0 ? (liquidFlowKgPerCycle / effectiveCap) * 100 : 0;
    const clampedDuty = Math.min(100, rawDuty);
    const peakW =
      installedLiquidPumpCount > 0 ? installedLiquidPumpPeakW : recCount * recSpec.powerW;
    const avgW = peakW * (clampedDuty / 100);

    let missingAvgPowerW = 0;
    let missingPeakPowerW = 0;
    if (missingCount > 0) {
      const totalAfterCap = installedLiquidPumpCap + missingCount * recCap;
      const dutyAfter = Math.min(100, (liquidFlowKgPerCycle / totalAfterCap) * 100);
      missingPeakPowerW = missingCount * recSpec.powerW;
      const totalAfterAvg =
        (installedLiquidPumpPeakW + missingPeakPowerW) * (dutyAfter / 100);
      missingAvgPowerW = Math.max(0, totalAfterAvg - (installedLiquidPumpCount > 0 ? avgW : 0));
    }

    channels.push({
      id: 'liquid_pump',
      label: '液体输送 (水泵/液泵)',
      medium: 'liquid',
      flowKgPerCycle: liquidFlowKgPerCycle,
      topMaterials: liquidItems.slice(0, 3),
      recommendedBuildingId: recId,
      recommendedCount: recCount,
      installedCount: installedLiquidPumpCount,
      installedCapacityKgPerCycle: installedLiquidPumpCap,
      estimatedDutyPct: rawDuty,
      dutyRangePct: makeDutyRange(clampedDuty, false),
      avgPowerW: avgW,
      peakPowerW: peakW,
      missingCount,
      missingAvgPowerW,
      missingPeakPowerW,
      status,
      tip: useMini
        ? '小流量 ≤750 g/s 可用小型液泵 (60 W 峰值低)；若追求极致省平均电耗，标准液泵按实际流量仅 ~5%~8% 使用率 (12~18 W)。'
        : '每台液泵上限 10 kg/s (6,000 kg/周期)，管满即停机，实际平均功耗远低于 240 W 峰值。',
    });
  }

  // 3C. Solid Conveyor Loader Channel
  {
    const needed = solidTotalKgPerCycle > 1;
    const recId = 'conveyor_loader';
    const recSpec = bldMap[recId];
    const recCap = recSpec.logisticsSpec?.maxThroughputKgPerCycle || 12000;
    const recCount = needed ? Math.max(1, Math.ceil(solidTotalKgPerCycle / recCap)) : 0;

    let status: LogisticsChannelEstimate['status'] = 'not_needed';
    let missingCount = 0;
    if (needed) {
      if (installedLoaderCount === 0) {
        status = 'missing';
        missingCount = recCount;
      } else if (installedLoaderCap < solidTotalKgPerCycle - 1) {
        status = 'underpowered';
        const deficit = solidTotalKgPerCycle - installedLoaderCap;
        missingCount = Math.max(1, Math.ceil(deficit / recCap));
      } else {
        status = 'ok';
      }
    }

    const effectiveCap = installedLoaderCount > 0 ? installedLoaderCap : recCount * recCap;
    const rawDuty = needed && effectiveCap > 0 ? (solidTotalKgPerCycle / effectiveCap) * 100 : 0;
    const clampedDuty = Math.min(100, rawDuty);
    const peakW = installedLoaderCount > 0 ? installedLoaderPeakW : recCount * recSpec.powerW;
    const avgW = peakW * (clampedDuty / 100);

    let missingAvgPowerW = 0;
    let missingPeakPowerW = 0;
    if (missingCount > 0) {
      const totalAfterCap = installedLoaderCap + missingCount * recCap;
      const dutyAfter = Math.min(100, (solidTotalKgPerCycle / totalAfterCap) * 100);
      missingPeakPowerW = missingCount * recSpec.powerW;
      const totalAfterAvg =
        (installedLoaderPeakW + missingPeakPowerW) * (dutyAfter / 100);
      missingAvgPowerW = Math.max(0, totalAfterAvg - (installedLoaderCount > 0 ? avgW : 0));
    }

    channels.push({
      id: 'conveyor_loader',
      label: '固体运载 (运输装载器)',
      medium: 'solid',
      flowKgPerCycle: solidTotalKgPerCycle,
      topMaterials: solidItems.slice(0, 3),
      recommendedBuildingId: recId,
      recommendedCount: recCount,
      installedCount: installedLoaderCount,
      installedCapacityKgPerCycle: installedLoaderCap,
      estimatedDutyPct: rawDuty,
      dutyRangePct: makeDutyRange(clampedDuty, false),
      avgPowerW: avgW,
      peakPowerW: peakW,
      missingCount,
      missingAvgPowerW,
      missingPeakPowerW,
      status,
      tip: '轨道上限 20 kg/s (12,000 kg/周期)，仅出货时消耗 120 W；可配无电运输存放器/滑槽作为终点。',
    });
  }

  // 3D. Auto-Sweeper Channel
  {
    const needed = solidTotalKgPerCycle > 1 || totalCritters > 0 || totalPlants > 0;
    const recId = 'auto_sweeper';
    const recSpec = bldMap[recId];
    const recCount = needed
      ? Math.max(
          1,
          Math.min(
            6,
            Math.ceil((solidHandlingBuildings + Math.ceil(totalCritters / 8) + Math.ceil(totalPlants / 12)) / 3),
          ),
        )
      : 0;

    let status: LogisticsChannelEstimate['status'] = 'not_needed';
    let missingCount = 0;
    if (needed) {
      if (installedSweeperCount === 0) {
        status = 'missing';
        missingCount = recCount;
      } else {
        status = 'ok';
      }
    }

    const activeCount = installedSweeperCount > 0 ? installedSweeperCount : recCount;
    const duty =
      needed && activeCount > 0
        ? Math.min(85, Math.max(4, (totalSweeperActiveSeconds / 600) * 100 / activeCount))
        : 0;
    const peakW =
      installedSweeperCount > 0 ? installedSweeperPeakW : recCount * recSpec.powerW;
    const avgW = peakW * (duty / 100);

    const missingAvgPowerW = missingCount > 0 ? avgW : 0;
    const missingPeakPowerW = missingCount > 0 ? missingCount * recSpec.powerW : 0;

    channels.push({
      id: 'auto_sweeper',
      label: '自动装填 / 扫蛋 (自动清扫器)',
      medium: 'solid',
      flowKgPerCycle: solidTotalKgPerCycle,
      topMaterials: solidItems.slice(0, 3),
      recommendedBuildingId: recId,
      recommendedCount: recCount,
      installedCount: installedSweeperCount,
      installedCapacityKgPerCycle: installedSweeperCount * 60000,
      estimatedDutyPct: duty,
      dutyRangePct: makeDutyRange(duty, false),
      avgPowerW: avgW,
      peakPowerW: peakW,
      missingCount,
      missingAvgPowerW,
      missingPeakPowerW,
      status,
      tip: '仅抓举瞬间消耗 120 W，常规牧场/窑炉/发电机自动装料使用率约 5%~25% (均值 6~30 W/台)。',
    });
  }

  const missingExtraAvgW = channels.reduce((s, c) => s + c.missingAvgPowerW, 0);
  const missingExtraPeakW = channels.reduce((s, c) => s + c.missingPeakPowerW, 0);
  const hasMissingOrUnderpowered = channels.some(
    (c) => c.status === 'missing' || c.status === 'underpowered',
  );

  const logistics: LogisticsSummary = {
    gasFlowKgPerCycle,
    liquidFlowKgPerCycle,
    solidInputKgPerCycle,
    solidOutputKgPerCycle,
    solidTotalKgPerCycle,
    channels,
    missingExtraAvgW,
    missingExtraPeakW,
    totalWithRecAvgConsumedW: powerConsumedW + missingExtraAvgW,
    totalWithRecPeakConsumedW: powerConsumedPeakW + missingExtraPeakW,
    hasMissingOrUnderpowered,
  };

  const wireTier = getWireTier(
    Math.max(powerConsumedPeakW, powerProducedPeakW),
    powerConsumedW,
  );

  // Classify internal animal/plant loops (eat harvest vs fertilize plant) + live-plant grazing (maturity)
  const plantOutMats = new Map<string, string[]>();
  const plantInMats = new Map<string, string[]>();
  for (const p of mod.plants) {
    const spec = WIKI_PLANT_MAP[p.plantId];
    if (!spec || p.count <= 0) continue;
    const pShort = spec.name.split('(')[0].trim();
    for (const o of spec.outputs) {
      if (o.amountPerCycle > 0) {
        const list = plantOutMats.get(o.materialId) || [];
        if (!list.includes(pShort)) list.push(pShort);
        plantOutMats.set(o.materialId, list);
      }
    }
    for (const i of spec.inputs) {
      if (i.amountPerCycle > 0 && !p.wild && !p.flowerPot) {
        const list = plantInMats.get(i.materialId) || [];
        if (!list.includes(pShort)) list.push(pShort);
        plantInMats.set(i.materialId, list);
      }
    }
  }

  const critterInMats = new Map<string, string[]>();
  const critterOutMats = new Map<string, string[]>();
  const liveGrazingLoops: LiveGrazingLoopRow[] = [];

  for (const c of mod.critters) {
    const spec = CRITTER_MAP[c.critterId];
    if (!spec || c.count <= 0) continue;
    const diet = spec.diets.find((d) => d.id === c.dietId) || spec.diets[0];
    if (!diet) continue;
    const cShort = spec.name.split('(')[0].trim();
    if (diet.input && diet.input.amountPerCycle > 0) {
      const list = critterInMats.get(diet.input.materialId) || [];
      if (!list.includes(cShort)) list.push(cShort);
      critterInMats.set(diet.input.materialId, list);
    }
    for (const o of diet.outputs) {
      if (o.amountPerCycle > 0) {
        const list = critterOutMats.get(o.materialId) || [];
        if (!list.includes(cShort)) list.push(cShort);
        critterOutMats.set(o.materialId, list);
      }
    }
    if (diet.livePlant) {
      const meta = computeCritterMetabolismMult(spec.isAquatic, c.tameHappy, c.aquaticGroomed);
      const canonicalId = diet.livePlant.plantId;
      const matchedEntries = mod.plants.filter((p) => {
        const ps = WIKI_PLANT_MAP[p.plantId];
        if (!ps || p.count <= 0) return false;
        if (canonicalId && p.plantId === canonicalId) return true;
        const pClean = ps.name.split('(')[0].trim();
        return (
          ps.name.includes(diet.livePlant!.plantName) ||
          diet.livePlant!.plantName.includes(pClean) ||
          ps.enName.toLowerCase().includes(diet.livePlant!.enPlantName.toLowerCase())
        );
      });
      const installedPlants = matchedEntries.reduce((s, p) => s + p.count, 0);
      const wildMode = matchedEntries.length > 0 && matchedEntries.every((p) => p.wild);
      const perCritter = wildMode
        ? diet.livePlant.wildPerCritter
        : diet.livePlant.domesticPerCritter;
      const requiredPlants = Math.ceil(perCritter * c.count * meta - 1e-6);
      liveGrazingLoops.push({
        critterId: spec.id,
        critterName: cShort,
        critterCount: c.count,
        plantId: matchedEntries[0]?.plantId || canonicalId,
        plantName: diet.livePlant.plantName,
        requiredPlants,
        installedPlants,
        wildMode,
        satisfied: installedPlants + 1e-6 >= requiredPlants,
      });
    }
  }

  const allRows: WorkbenchFlowRow[] = Array.from(flows.entries())
    .map(([materialId, v]) => {
      const internalUsed = Math.min(v.prod, v.cons);
      let loopKind: WorkbenchFlowRow['loopKind'];
      let loopNote: string | undefined;
      if (internalUsed > 0.001) {
        const pOuts = plantOutMats.get(materialId);
        const cIns = critterInMats.get(materialId);
        const cOuts = critterOutMats.get(materialId);
        const pIns = plantInMats.get(materialId);
        if (pOuts && cIns) {
          loopKind = 'eat_harvest';
          loopNote = `吃产出 · ${cIns.join('/')} ← ${pOuts.join('/')}`;
        } else if (cOuts && pIns) {
          loopKind = 'fertilize_plant';
          loopNote = `排泄供植 · ${pIns.join('/')} ← ${cOuts.join('/')}`;
        } else {
          loopKind = 'industrial';
        }
      }
      const stoch = stochasticRanges.get(materialId);
      return {
        materialId,
        produced: v.prod,
        consumed: v.cons,
        net: v.prod - v.cons,
        internalUsed,
        loopKind,
        loopNote,
        ...(stoch?.hasStochastic
          ? {
              hasStochasticSource: true,
              minProduced: stoch.min,
              expectedProduced: stoch.expected,
              maxProduced: stoch.max,
            }
          : {}),
      };
    })
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));

  const netInputs = allRows
    .filter((r) => r.net < -0.001)
    .sort((a, b) => a.net - b.net);
  const netOutputs = allRows
    .filter((r) => r.net > 0.001)
    .sort((a, b) => b.net - a.net);
  const internalFlows = allRows
    .filter((r) => r.internalUsed > 0.001)
    .sort((a, b) => b.internalUsed - a.internalUsed);

  const bom = Array.from(bomMap.entries())
    .map(([materialId, amountKg]) => ({ materialId, amountKg }))
    .sort((a, b) => b.amountKg - a.amountKg);

  const presetFlowStatuses: PresetFlowStatus[] = (mod.presetFlows || [])
    .filter((pf) => pf && pf.materialId)
    .map((pf) => {
      const target = Math.max(0, Number(pf.amountPerCycle) || 0);
      const row = flows.get(pf.materialId);
      const actual =
        pf.direction === 'input'
          ? Math.max(0, (row?.cons || 0) - (row?.prod || 0))
          : Math.max(0, (row?.prod || 0) - (row?.cons || 0));
      const remaining = target - actual;
      const tol = Math.max(0.05, target * 0.002);
      let status: PresetFlowStatus['status'] = 'met';
      if (target > 0) {
        if (remaining > tol) status = 'under';
        else if (remaining < -tol) status = 'over';
        else status = 'met';
      } else if (actual > 0.05) {
        status = 'over';
      }
      return {
        id: pf.id,
        direction: pf.direction,
        materialId: pf.materialId,
        targetPerCycle: target,
        actualPerCycle: actual,
        remainingPerCycle: remaining,
        status,
      };
    });

  // PASS 4: High-temperature output sensible heat & Steam Chamber cooling analysis (independent of netHeatKdtu)
  const coolingTargetTempC = Math.max(
    -50,
    Math.min(
      300,
      Number.isFinite(mod.coolingTargetTempC as number)
        ? (mod.coolingTargetTempC as number)
        : DEFAULT_COOLING_TARGET_TEMP_C,
    ),
  );
  const coolingItems: CoolingHeatItem[] = [];
  let hasHotCoolingSources = false;
  let existingTurbines = 0;
  let existingAquatuners = 0;

  for (const entry of mod.buildings) {
    if (entry.count <= 0) continue;
    if (
      entry.buildingId === 'steam_turbine' ||
      entry.buildingId === 'steam_turbine_closed_loop' ||
      entry.buildingId === 'steam_condenser_cycle'
    ) {
      existingTurbines += entry.count;
    } else if (entry.buildingId === 'ir_steam_engine_generator') {
      existingTurbines += entry.count / 3;
    } else if (entry.buildingId === 'thermo_aquatuner') {
      existingAquatuners += entry.count;
    }

    const detail = buildingDetails[entry.instanceId];
    const mult = getSupportMultiplier(entry);
    const slots = entryExpandedSlotsMap.get(entry.instanceId);
    const slotList =
      slots && slots.length > 0
        ? slots.map((s) => ({
            buildingId: s.buildingId,
            effRecipe: s.effRecipe,
            effDutyPct:
              detail?.slotDetails?.find((sd) => sd.slotIndex === s.slotIndex)?.effectiveDutyPct ??
              Math.max(0, Math.min(100, s.uptimePercent)),
          }))
        : (() => {
            const normEntry = normalizeLegacyBuildingEntry(entry);
            const effRecipe = getEffRecipe(entry);
            if (!effRecipe) return [];
            return [
              {
                buildingId: normEntry.buildingId,
                effRecipe,
                effDutyPct:
                  detail?.effectiveDutyPct ?? Math.max(0, Math.min(100, entry.uptimePercent)),
              },
            ];
          })();

    for (const sItem of slotList) {
      const rawRecipe = bldMap[sItem.buildingId];
      if (!rawRecipe) continue;
      const flowScale = entry.count * (sItem.effDutyPct / 100) * mult;
      if (flowScale <= 0) continue;

      const sourceLabel = `${rawRecipe.name}${entry.count > 1 ? ` ×${entry.count}` : ''}`;
      const coolantHeat = (sItem.effRecipe.coolantHeatKdtu || 0) * flowScale;
      if (coolantHeat > 0.01) {
        hasHotCoolingSources = true;
        const primaryOut = sItem.effRecipe.outputs[0];
        coolingItems.push({
          sourceKind: 'coolant',
          sourceId: `${entry.instanceId}-coolant`,
          sourceName: `${sourceLabel} (冷却液精炼热)`,
          materialId: primaryOut?.materialId || 'water',
          amountPerCycle: primaryOut ? primaryOut.amountPerCycle * flowScale : 0,
          massGs: primaryOut ? (primaryOut.amountPerCycle * flowScale * 1000) / 600 : 0,
          shc: 4.179,
          outputTempC: 200,
          targetTempC: 125,
          heatKdtu: coolantHeat,
          highTempHeatKdtu: coolantHeat,
          lowTempHeatKdtu: 0,
        });
      }
      for (const out of sItem.effRecipe.outputs) {
        const outTemp = out.outputTempC ?? rawRecipe.outputTempC ?? sItem.effRecipe.outputTempC;
        if (outTemp === undefined || !Number.isFinite(outTemp)) continue;
        const mat = ALL_MATERIAL_MAP[out.materialId];
        if (mat?.unitType && mat.unitType !== 'mass') continue;
        const totalAmount = out.amountPerCycle * flowScale;
        if (totalAmount <= 0) continue;
        if (outTemp >= HOT_SOURCE_THRESHOLD_C) {
          hasHotCoolingSources = true;
        }
        if (outTemp > coolingTargetTempC) {
          const item = buildCoolingHeatItem({
            sourceKind: 'building',
            sourceId: entry.instanceId,
            sourceName: sourceLabel,
            materialId: out.materialId,
            amountPerCycle: totalAmount,
            outputTempC: outTemp,
            targetTempC: coolingTargetTempC,
            shcOverride: mat?.shc,
          });
          if (item && item.heatKdtu > 0.01) {
            coolingItems.push(item);
          }
        }
      }
    }
  }

  for (const g of mod.geysers) {
    const m = calculateGeyserMetrics(g);
    if (!m || m.overallKgPerCycle <= 0) continue;
    if (m.tunedTempC >= HOT_SOURCE_THRESHOLD_C) {
      hasHotCoolingSources = true;
    }
    if (m.tunedTempC > coolingTargetTempC) {
      const sourceLabel = `${g.customLabel || m.spec.name}${g.count > 1 ? ` ×${g.count}` : ''}`;
      for (const eff of m.effectiveOutputs) {
        if (eff.amountPerCycle <= 0) continue;
        const item = buildCoolingHeatItem({
          sourceKind: 'geyser',
          sourceId: g.instanceId,
          sourceName: sourceLabel,
          materialId: eff.materialId,
          amountPerCycle: eff.amountPerCycle,
          outputTempC: m.tunedTempC,
          targetTempC: coolingTargetTempC,
        });
        if (item && item.heatKdtu > 0.01) {
          coolingItems.push(item);
        }
      }
    }
  }

  const coolingAnalysis = finalizeCoolingAnalysis(
    coolingItems,
    coolingTargetTempC,
    hasHotCoolingSources,
    existingTurbines,
    existingAquatuners,
  );

  return {
    netInputs,
    netOutputs,
    internalFlows,
    liveGrazingLoops,
    allRows,
    presetFlowStatuses,
    powerProducedW,
    powerProducedPeakW,
    powerConsumedW,
    powerConsumedMinW,
    powerConsumedPeakW,
    netPowerW: powerProducedW - powerConsumedW,
    netHeatKdtu,
    potentialTurbineW,
    smartStorageCount,
    bom,
    requiredDlcs: Array.from(dlcs),
    buildingDetails,
    wireTier,
    logistics,
    critterSummary,
    hasStochasticBuildings,
    coolingAnalysis,
  };
}

/**
 * Add or top-up closed-loop Steam Turbines or Thermo Aquatuners into a module
 * based on its coolingAnalysis recommendation without duplicating entries.
 */
export function applyCoolingEquipmentToModule(
  mod: UserCustomModule,
  kind: 'steam_turbine' | 'thermo_aquatuner',
  targetCount: number,
  exactRatioCount?: number,
): UserCustomModule {
  const desired = Math.max(1, Math.ceil(targetCount));
  const turbineIds = new Set([
    'steam_turbine_closed_loop',
    'steam_turbine',
    'steam_condenser_cycle',
  ]);

  const matching = mod.buildings.filter((b) =>
    kind === 'steam_turbine' ? turbineIds.has(b.buildingId) : b.buildingId === 'thermo_aquatuner',
  );
  const currentTotal = matching.reduce((s, b) => s + Math.max(0, b.count), 0);
  if (desired <= currentTotal) return mod;

  const delta = desired - currentTotal;
  const dutyPct =
    exactRatioCount && exactRatioCount > 0
      ? Math.max(5, Math.min(100, Math.round((exactRatioCount / desired) * 100)))
      : kind === 'steam_turbine'
        ? 100
        : 50;

  if (matching.length > 0) {
    // Prefer topping up closed-loop turbine if present, otherwise first matching entry
    const preferred =
      (kind === 'steam_turbine'
        ? matching.find((b) => b.buildingId === 'steam_turbine_closed_loop')
        : matching[0]) || matching[0];
    return {
      ...mod,
      updatedAt: new Date().toISOString(),
      buildings: mod.buildings.map((b) =>
        b.instanceId === preferred.instanceId ? { ...b, count: b.count + delta } : b,
      ),
    };
  }

  const buildingId = kind === 'steam_turbine' ? 'steam_turbine_closed_loop' : 'thermo_aquatuner';
  const newEntry: BuildingEntry = {
    instanceId: `ub-cool-${Date.now()}-${kind}-${Math.random().toString(36).slice(2, 5)}`,
    buildingId,
    count: desired,
    uptimePercent: dutyPct,
    autoDutyFromFlow: false,
    supportEnabled: false,
    supportStacks: 1,
  };

  return {
    ...mod,
    updatedAt: new Date().toISOString(),
    buildings: [...mod.buildings, newEntry],
  };
}

/**
 * Mapping from raw metal ore materialId to the corresponding Industrial Revolution
 * Plasma Furnace smelting recipe ID (98% yield molten metal + slag).
 */
export const PLASMA_FURNACE_ORE_RECIPE_MAP: Record<string, string> = {
  copper_ore: 'ir_plasma_furnace',
  iron_ore: 'ir_plasma_furnace_iron',
  gold_amalgam: 'ir_plasma_furnace_gold',
  aluminum_ore: 'ir_plasma_furnace_aluminum',
  wolframite: 'ir_plasma_furnace_tungsten',
  cobalt_ore: 'ir_plasma_furnace_cobalt',
  nickel_ore: 'ir_plasma_furnace_nickel',
  silver_ore: 'ir_plasma_furnace_silver',
  zinc_ore: 'ir_plasma_furnace_zinc',
  pyrite: 'ir_plasma_furnace_pyrite',
  electrum: 'ir_plasma_furnace_electrum',
  cinnabar_ore: 'ir_plasma_furnace_cinnabar',
};

export interface PlasmaSmeltOrePlanItem {
  oreId: string;
  recipeId: string;
  oreKgPerCycle: number;
  exactFurnaces: number;
  sandKgPerCycle: number;
  hydrogenKgPerCycle: number;
  heatKdtu: number;
  highTempHeatKdtu: number;
  lowTempHeatKdtu: number;
  outputs: Array<{
    materialId: string;
    amountPerCycle: number;
    outputTempC: number;
    heatKdtu: number;
  }>;
}

export interface PlasmaSmeltPlan {
  items: PlasmaSmeltOrePlanItem[];
  totalOreKgPerCycle: number;
  totalSandKgPerCycle: number;
  totalHydrogenKgPerCycle: number;
  totalExactFurnaces: number;
  recommendedFurnaces: number;
  avgPowerW: number;
  /** Cooling heat of the molten metals + slag generated by smelting these ores (kDTU/s) */
  smeltCoolingHeatKdtu: number;
  /** Raw ore cooling heat that would be replaced when feeding hot ores straight into the furnace (kDTU/s) */
  replacedRawOreHeatKdtu: number;
  /** Projected total cooling heat after smelting (existing non-smelted cooling + new molten smelt cooling) */
  projectedTotalHeatKdtu: number;
  projectedExactTurbines: number;
  projectedRecommendedTurbines: number;
  projectedTurbinePowerW: number;
  projectedExactAquatuners: number;
  projectedRecommendedAquatuners: number;
}

/**
 * Detect all net-surplus smeltable ores (e.g. from Asteroid Auger / Mk II Drills) in a module,
 * plan the exact Plasma Furnace smelting duty, and estimate the thermal cooling load for all
 * resulting molten metals + slag down to the module's coolingTargetTempC.
 */
export function computePlasmaSmeltPlan(
  analysis: WorkbenchAnalysis,
  enabledDlcs: DlcId[] = ['base'],
): PlasmaSmeltPlan | null {
  if (!enabledDlcs.includes('industrial_rev')) return null;

  const targetTempC = analysis.coolingAnalysis.targetTempC;
  const items: PlasmaSmeltOrePlanItem[] = [];
  const smeltCoolingItems: CoolingHeatItem[] = [];
  const smeltedOreAmounts = new Map<string, number>();

  let totalOreKgPerCycle = 0;
  let totalSandKgPerCycle = 0;
  let totalHydrogenKgPerCycle = 0;
  let totalExactFurnaces = 0;
  let avgPowerW = 0;

  for (const out of analysis.netOutputs) {
    if (out.net <= 0.01) continue;
    const recipeId = PLASMA_FURNACE_ORE_RECIPE_MAP[out.materialId];
    if (!recipeId) continue;
    const recipe = ALL_BUILDING_MAP[recipeId];
    if (!recipe) continue;

    const oreInput = recipe.inputs.find((i) => i.materialId === out.materialId);
    if (!oreInput || oreInput.amountPerCycle <= 0) continue;

    const exactFurnaces = out.net / oreInput.amountPerCycle;
    const sandIn = recipe.inputs.find((i) => i.materialId === 'sand')?.amountPerCycle || 0;
    const h2In = recipe.inputs.find((i) => i.materialId === 'hydrogen')?.amountPerCycle || 0;
    const sandKgPerCycle = sandIn * exactFurnaces;
    const hydrogenKgPerCycle = h2In * exactFurnaces;

    let itemHeatKdtu = 0;
    let itemHighKdtu = 0;
    let itemLowKdtu = 0;
    const plannedOutputs: PlasmaSmeltOrePlanItem['outputs'] = [];

    for (const rOut of recipe.outputs) {
      const amt = rOut.amountPerCycle * exactFurnaces;
      const outTemp = rOut.outputTempC ?? recipe.outputTempC ?? 1526.85;
      let heat = 0;
      if (outTemp > targetTempC) {
        const mat = ALL_MATERIAL_MAP[rOut.materialId];
        const ci = buildCoolingHeatItem({
          sourceKind: 'building',
          sourceId: `plasma-preview-${recipeId}`,
          sourceName: `${recipe.name} (预估)`,
          materialId: rOut.materialId,
          amountPerCycle: amt,
          outputTempC: outTemp,
          targetTempC,
          shcOverride: mat?.shc,
        });
        if (ci && ci.heatKdtu > 0.01) {
          smeltCoolingItems.push(ci);
          heat = ci.heatKdtu;
          itemHeatKdtu += ci.heatKdtu;
          itemHighKdtu += ci.highTempHeatKdtu;
          itemLowKdtu += ci.lowTempHeatKdtu;
        }
      }
      plannedOutputs.push({
        materialId: rOut.materialId,
        amountPerCycle: amt,
        outputTempC: outTemp,
        heatKdtu: heat,
      });
    }

    items.push({
      oreId: out.materialId,
      recipeId,
      oreKgPerCycle: out.net,
      exactFurnaces,
      sandKgPerCycle,
      hydrogenKgPerCycle,
      heatKdtu: itemHeatKdtu,
      highTempHeatKdtu: itemHighKdtu,
      lowTempHeatKdtu: itemLowKdtu,
      outputs: plannedOutputs,
    });
    smeltedOreAmounts.set(out.materialId, out.net);
    totalOreKgPerCycle += out.net;
    totalSandKgPerCycle += sandKgPerCycle;
    totalHydrogenKgPerCycle += hydrogenKgPerCycle;
    totalExactFurnaces += exactFurnaces;
    avgPowerW += (recipe.powerW || 0) * exactFurnaces;
  }

  if (items.length === 0) return null;

  items.sort((a, b) => b.heatKdtu - a.heatKdtu);

  const smeltCoolingHeatKdtu = smeltCoolingItems.reduce((s, it) => s + it.heatKdtu, 0);

  // Subtract raw ore cooling heat for ores that will be fed straight into the Plasma Furnace
  // so projected total cooling doesn't double-count cooling the raw ore before smelting.
  let replacedRawOreHeatKdtu = 0;
  const remainingExistingItems: CoolingHeatItem[] = [];
  const remainingSmeltBudget = new Map(smeltedOreAmounts);

  for (const existing of analysis.coolingAnalysis.items) {
    const budget = remainingSmeltBudget.get(existing.materialId) || 0;
    if (existing.sourceKind === 'building' && budget > 0.01 && existing.amountPerCycle > 0) {
      const consumedFrac = Math.min(1, budget / existing.amountPerCycle);
      remainingSmeltBudget.set(
        existing.materialId,
        Math.max(0, budget - existing.amountPerCycle * consumedFrac),
      );
      replacedRawOreHeatKdtu += existing.heatKdtu * consumedFrac;
      const keepFrac = 1 - consumedFrac;
      if (keepFrac > 0.005) {
        remainingExistingItems.push({
          ...existing,
          amountPerCycle: existing.amountPerCycle * keepFrac,
          massGs: existing.massGs * keepFrac,
          heatKdtu: existing.heatKdtu * keepFrac,
          highTempHeatKdtu: existing.highTempHeatKdtu * keepFrac,
          lowTempHeatKdtu: existing.lowTempHeatKdtu * keepFrac,
        });
      }
    } else {
      remainingExistingItems.push(existing);
    }
  }

  const projected = finalizeCoolingAnalysis(
    [...remainingExistingItems, ...smeltCoolingItems],
    targetTempC,
    true,
    analysis.coolingAnalysis.existingTurbines,
    analysis.coolingAnalysis.existingAquatuners,
  );

  return {
    items,
    totalOreKgPerCycle,
    totalSandKgPerCycle,
    totalHydrogenKgPerCycle,
    totalExactFurnaces,
    recommendedFurnaces: Math.max(1, Math.ceil(totalExactFurnaces)),
    avgPowerW,
    smeltCoolingHeatKdtu,
    replacedRawOreHeatKdtu,
    projectedTotalHeatKdtu: projected.totalHeatKdtu,
    projectedExactTurbines: projected.exactTurbines,
    projectedRecommendedTurbines: projected.recommendedTurbines,
    projectedTurbinePowerW: projected.estimatedTurbinePowerW,
    projectedExactAquatuners: projected.exactAquatuners,
    projectedRecommendedAquatuners: projected.recommendedAquatuners,
  };
}

/**
 * Add or update Plasma Furnace recipes for every net-surplus smeltable ore in the module,
 * pre-bound with supply-driven autoDuty so each recipe tracks 100% of the mine/module ore output.
 */
export function applyPlasmaSmeltingToModule(
  mod: UserCustomModule,
  plan: PlasmaSmeltPlan,
): UserCustomModule {
  if (!plan || plan.items.length === 0) return mod;

  const nextBuildings = [...mod.buildings];
  const now = Date.now();

  for (let i = 0; i < plan.items.length; i++) {
    const item = plan.items[i];
    const neededCount = Math.max(1, Math.ceil(item.exactFurnaces));
    const existingIdx = nextBuildings.findIndex((b) => b.buildingId === item.recipeId);
    if (existingIdx >= 0) {
      const cur = nextBuildings[existingIdx];
      nextBuildings[existingIdx] = {
        ...cur,
        count: Math.max(cur.count, neededCount),
        uptimePercent: 100,
        autoDutyFromFlow: true,
        autoDutyBasis: 'supply',
        autoDutyMaterialId: item.oreId,
      };
    } else {
      nextBuildings.push({
        instanceId: `ub-plasma-${now}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        buildingId: item.recipeId,
        count: neededCount,
        uptimePercent: 100,
        autoDutyFromFlow: true,
        autoDutyBasis: 'supply',
        autoDutyMaterialId: item.oreId,
        supportEnabled: false,
        supportStacks: 1,
      });
    }
  }

  return {
    ...mod,
    updatedAt: new Date().toISOString(),
    buildings: nextBuildings,
  };
}

export type MineProcessorKind = 'plasma_furnace' | 'adv_metal_refinery' | 'arc_furnace';

export const ADV_REFINERY_ORE_RECIPE_MAP: Record<string, string> = {
  copper_ore: 'ir_adv_metal_refinery_copper',
  iron_ore: 'ir_adv_metal_refinery_iron',
  gold_amalgam: 'ir_adv_metal_refinery_gold',
  aluminum_ore: 'ir_adv_metal_refinery_aluminum',
  wolframite: 'ir_adv_metal_refinery_tungsten',
  cobalt_ore: 'ir_adv_metal_refinery_cobalt',
  nickel_ore: 'ir_adv_metal_refinery_nickel',
  silver_ore: 'ir_adv_metal_refinery_silver',
  zinc_ore: 'ir_adv_metal_refinery_zinc',
  pyrite: 'ir_adv_metal_refinery_pyrite',
  electrum: 'ir_adv_metal_refinery_electrum',
  cinnabar_ore: 'ir_adv_metal_refinery_cinnabar',
};

export const ARC_FURNACE_MATERIAL_RECIPE_MAP: Record<string, string> = {
  high_grade_metallic_sand: 'ir_arc_furnace_rare',
  low_grade_metallic_sand: 'ir_arc_furnace_silver_zinc',
  iron: 'ir_arc_furnace_steel',
  zinc: 'ir_arc_furnace_brass',
  silver: 'ir_arc_furnace_electrum',
  thermium: 'ir_arc_furnace_niobium',
};

export function getMineProcessorKindForBuilding(buildingId: string): MineProcessorKind | null {
  if (buildingId.startsWith('ir_plasma_furnace') || buildingId === 'ir_plasma_mercury_extractor') {
    return 'plasma_furnace';
  }
  if (buildingId.startsWith('ir_adv_metal_refinery')) {
    return 'adv_metal_refinery';
  }
  if (buildingId.startsWith('ir_arc_furnace')) {
    return 'arc_furnace';
  }
  return null;
}

export function hasMineInModule(mod: UserCustomModule): boolean {
  return mod.buildings.some(
    (b) =>
      b.count > 0 &&
      (b.buildingId.startsWith('ir_auger_drill') || b.buildingId.startsWith('ir_laser_drill')),
  );
}

export interface MineProcessorPlanItem {
  inputMaterialId: string;
  recipeId: string;
  inputKgPerCycle: number;
  exactCount: number;
  recommendedCount: number;
  dutyPct: number;
  heatKdtu: number;
  outputs: Array<{
    materialId: string;
    amountPerCycle: number;
    outputTempC?: number;
  }>;
}

export interface MineProcessorPlan {
  kind: MineProcessorKind;
  label: string;
  priority: 1 | 2 | 3;
  hasMine: boolean;
  blockedByHigherPriority: boolean;
  items: MineProcessorPlanItem[];
  totalInputKgPerCycle: number;
  totalExactCount: number;
  recommendedTotalCount: number;
  totalDutyPct: number;
  avgPowerW: number;
  totalHeatKdtu: number;
  aggregatedOutputs: Array<{ materialId: string; amountPerCycle: number }>;
  extraInputs: Array<{ materialId: string; amountPerCycle: number }>;
}

/**
 * Compute automatic utilization, counts, yields, and thermal load for
 * Plasma Furnace (Priority 1, highest), Advanced Metal Refinery (Priority 2),
 * or Selective Arc Furnace (Priority 3) based on current mine outputs in the module.
 */
export function computeMineProcessorPlan(
  mod: UserCustomModule,
  analysis: WorkbenchAnalysis,
  enabledDlcs: DlcId[] = ['base'],
  kind: MineProcessorKind,
  stochasticYieldMode: StochasticYieldMode = 'expected',
): MineProcessorPlan | null {
  if (!enabledDlcs.includes('industrial_rev')) return null;
  if (!hasMineInModule(mod)) return null;

  const meta: Record<MineProcessorKind, { label: string; priority: 1 | 2 | 3 }> = {
    plasma_furnace: { label: '等离子熔炉', priority: 1 },
    adv_metal_refinery: { label: '先进金属精炼器', priority: 2 },
    arc_furnace: { label: '选择性电弧炉', priority: 3 },
  };

  // 1. Collect gross outputs produced by all mines in this module
  const mineOutputs = new Map<string, number>();
  for (const entry of mod.buildings) {
    if (entry.count <= 0) continue;
    if (
      !entry.buildingId.startsWith('ir_auger_drill') &&
      !entry.buildingId.startsWith('ir_laser_drill')
    ) {
      continue;
    }
    const rawR = ALL_BUILDING_MAP[entry.buildingId];
    if (!rawR) continue;
    const effR = resolveBuildingEffectiveRecipe(rawR, entry, stochasticYieldMode) || rawR;
    const detail = analysis.buildingDetails[entry.instanceId];
    const effDutyFrac =
      (detail ? detail.effectiveDutyPct : Math.max(0, Math.min(100, entry.uptimePercent))) / 100;
    const flowScale = entry.count * effDutyFrac * getSupportMultiplier(entry);
    if (flowScale <= 0) continue;
    for (const o of effR.outputs) {
      if (o.amountPerCycle > 0) {
        mineOutputs.set(o.materialId, (mineOutputs.get(o.materialId) || 0) + o.amountPerCycle * flowScale);
      }
    }
  }

  // 2. Collect net surplus & consumption by existing Plasma Furnaces
  const netOutMap = new Map<string, number>();
  for (const row of analysis.netOutputs) {
    if (row.net > 0.01) netOutMap.set(row.materialId, row.net);
  }
  const plasmaConsumed = new Map<string, number>();
  for (const entry of mod.buildings) {
    if (entry.count <= 0) continue;
    if (getMineProcessorKindForBuilding(entry.buildingId) !== 'plasma_furnace') continue;
    const rawR = ALL_BUILDING_MAP[entry.buildingId];
    if (!rawR) continue;
    const detail = analysis.buildingDetails[entry.instanceId];
    const effDutyFrac =
      (detail ? detail.effectiveDutyPct : Math.max(0, Math.min(100, entry.uptimePercent))) / 100;
    const flowScale = entry.count * effDutyFrac * getSupportMultiplier(entry);
    if (flowScale <= 0) continue;
    for (const inp of rawR.inputs) {
      plasmaConsumed.set(
        inp.materialId,
        (plasmaConsumed.get(inp.materialId) || 0) + inp.amountPerCycle * flowScale,
      );
    }
  }

  const recipeMap =
    kind === 'plasma_furnace'
      ? PLASMA_FURNACE_ORE_RECIPE_MAP
      : kind === 'adv_metal_refinery'
        ? ADV_REFINERY_ORE_RECIPE_MAP
        : ARC_FURNACE_MATERIAL_RECIPE_MAP;

  const targetTempC = analysis.coolingAnalysis.targetTempC;
  const items: MineProcessorPlanItem[] = [];
  const aggOut = new Map<string, number>();
  const aggExtraIn = new Map<string, number>();

  let totalInputKg = 0;
  let totalExact = 0;
  let avgPowerW = 0;
  let totalHeatKdtu = 0;
  let anyMineOreClaimedByPlasma = false;

  for (const [matId, recipeId] of Object.entries(recipeMap)) {
    const mineAmt = mineOutputs.get(matId) || 0;
    const netAmt = netOutMap.get(matId) || 0;
    let availableKg = 0;

    if (kind === 'plasma_furnace') {
      // Highest priority: claim all mine-produced ores not yet processed by Plasma Furnace
      // (even if currently assigned to lower-priority Advanced Metal Refinery).
      const alreadyByPlasma = plasmaConsumed.get(matId) || 0;
      const fromMine = Math.max(0, mineAmt - alreadyByPlasma);
      availableKg = Math.max(fromMine, netAmt);
    } else if (kind === 'adv_metal_refinery') {
      // Priority 2: only process remaining net-surplus mine ores not claimed by Plasma Furnace
      if (mineAmt > 0.01 && netAmt <= 0.01 && (plasmaConsumed.get(matId) || 0) > 0.01) {
        anyMineOreClaimedByPlasma = true;
      }
      availableKg = Math.min(mineAmt, netAmt);
    } else {
      // Priority 3 (Selective Arc Furnace): process remaining net-surplus mine metals (e.g. mantle iron/zinc/silver)
      // or metallic sands generated from mine rock processing.
      const isSand = matId === 'low_grade_metallic_sand' || matId === 'high_grade_metallic_sand';
      availableKg = isSand ? netAmt : Math.min(mineAmt > 0.01 ? mineAmt : netAmt, netAmt);
      // Avoid double-using iron/zinc/silver if mine doesn't produce them and they weren't produced at all
      if (!isSand && mineAmt <= 0.01 && netAmt <= 0.01) availableKg = 0;
    }

    if (availableKg <= 0.01) continue;
    const recipe = ALL_BUILDING_MAP[recipeId];
    if (!recipe) continue;
    const primaryIn = recipe.inputs.find((i) => i.materialId === matId);
    if (!primaryIn || primaryIn.amountPerCycle <= 0) continue;

    const exactCount = availableKg / primaryIn.amountPerCycle;
    const recommendedCount = Math.max(1, Math.ceil(exactCount));
    const dutyPct = Math.min(100, (exactCount / recommendedCount) * 100);

    for (const inp of recipe.inputs) {
      if (inp.materialId !== matId && inp.amountPerCycle > 0) {
        aggExtraIn.set(
          inp.materialId,
          (aggExtraIn.get(inp.materialId) || 0) + inp.amountPerCycle * exactCount,
        );
      }
    }

    let itemHeat = (recipe.coolantHeatKdtu || 0) * exactCount;
    const plannedOuts: MineProcessorPlanItem['outputs'] = [];
    for (const rOut of recipe.outputs) {
      const outAmt = rOut.amountPerCycle * exactCount;
      const outTemp = rOut.outputTempC ?? recipe.outputTempC;
      aggOut.set(rOut.materialId, (aggOut.get(rOut.materialId) || 0) + outAmt);
      if (outTemp !== undefined && outTemp > targetTempC) {
        const mat = ALL_MATERIAL_MAP[rOut.materialId];
        const ci = buildCoolingHeatItem({
          sourceKind: 'building',
          sourceId: `mine-proc-preview-${recipeId}`,
          sourceName: recipe.name,
          materialId: rOut.materialId,
          amountPerCycle: outAmt,
          outputTempC: outTemp,
          targetTempC,
          shcOverride: mat?.shc,
        });
        if (ci && ci.heatKdtu > 0.01) itemHeat += ci.heatKdtu;
      }
      plannedOuts.push({ materialId: rOut.materialId, amountPerCycle: outAmt, outputTempC: outTemp });
    }

    items.push({
      inputMaterialId: matId,
      recipeId,
      inputKgPerCycle: availableKg,
      exactCount,
      recommendedCount,
      dutyPct,
      heatKdtu: itemHeat,
      outputs: plannedOuts,
    });
    totalInputKg += availableKg;
    totalExact += exactCount;
    avgPowerW += (recipe.powerW || 0) * exactCount;
    totalHeatKdtu += itemHeat;
  }

  items.sort((a, b) => b.inputKgPerCycle - a.inputKgPerCycle);

  return {
    kind,
    label: meta[kind].label,
    priority: meta[kind].priority,
    hasMine: true,
    blockedByHigherPriority: items.length === 0 && anyMineOreClaimedByPlasma,
    items,
    totalInputKgPerCycle: totalInputKg,
    totalExactCount: totalExact,
    recommendedTotalCount: items.length > 0 ? Math.max(1, Math.ceil(totalExact)) : 0,
    totalDutyPct: totalExact * 100,
    avgPowerW,
    totalHeatKdtu,
    aggregatedOutputs: Array.from(aggOut.entries())
      .map(([materialId, amountPerCycle]) => ({ materialId, amountPerCycle }))
      .sort((a, b) => b.amountPerCycle - a.amountPerCycle),
    extraInputs: Array.from(aggExtraIn.entries())
      .map(([materialId, amountPerCycle]) => ({ materialId, amountPerCycle }))
      .sort((a, b) => b.amountPerCycle - a.amountPerCycle),
  };
}

/**
 * Apply a computed MineProcessorPlan to the module.
 * When Plasma Furnace (highest priority) is applied, any lower-priority Advanced Metal Refinery
 * entries targeting the same ores are replaced so Plasma Furnace takes full priority.
 */
export function applyMineProcessorPlanToModule(
  mod: UserCustomModule,
  plan: MineProcessorPlan,
): UserCustomModule {
  if (!plan || plan.items.length === 0) return mod;

  const claimedOres = new Set(plan.items.map((it) => it.inputMaterialId));
  // Priority enforcement: Plasma Furnace supersedes lower-priority Advanced Metal Refinery for the same ores
  let nextBuildings =
    plan.kind === 'plasma_furnace'
      ? mod.buildings.filter((b) => {
          if (getMineProcessorKindForBuilding(b.buildingId) !== 'adv_metal_refinery') return true;
          const r = ALL_BUILDING_MAP[b.buildingId];
          const oreIn = r?.inputs[0]?.materialId;
          return !(oreIn && claimedOres.has(oreIn));
        })
      : [...mod.buildings];

  const now = Date.now();
  for (let i = 0; i < plan.items.length; i++) {
    const item = plan.items[i];
    const safeDuty = Math.max(1, Math.min(100, Number(item.dutyPct.toFixed(1))));
    const existingIdx = nextBuildings.findIndex((b) => b.buildingId === item.recipeId);
    if (existingIdx >= 0) {
      const cur = nextBuildings[existingIdx];
      nextBuildings[existingIdx] = {
        ...cur,
        count: Math.max(cur.count, item.recommendedCount),
        uptimePercent: safeDuty,
        autoDutyFromFlow: true,
        autoDutyBasis: 'supply',
        autoDutyMaterialId: item.inputMaterialId,
      };
    } else {
      nextBuildings.push({
        instanceId: `ub-mineproc-${plan.kind}-${now}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        buildingId: item.recipeId,
        count: item.recommendedCount,
        uptimePercent: safeDuty,
        autoDutyFromFlow: true,
        autoDutyBasis: 'supply',
        autoDutyMaterialId: item.inputMaterialId,
        supportEnabled: false,
        supportStacks: 1,
      });
    }
  }

  return {
    ...mod,
    updatedAt: new Date().toISOString(),
    buildings: nextBuildings,
  };
}

export type PresetUnitKind = 'building' | 'critter' | 'plant';

export interface PresetUnitCandidate {
  key: string;
  kind: PresetUnitKind;
  id: string;
  name: string;
  subtitle: string;
  dlc: DlcId;
  /** Matched rate per 1 unit per cycle in canonical material units */
  ratePerUnitPerCycle: number;
  /** Suggested count to match targetPerCycle (at least 1) */
  suggestedCount: number;
  /** Building-specific metadata */
  powerW?: number;
  isMultiIoForDirection?: boolean;
  /** Critter-specific metadata */
  dietId?: string;
  dietLabel?: string;
  /** Plant-specific metadata */
  wildOnly?: boolean;
}

export function isMassMaterial(materialId: string): boolean {
  const ut = ALL_MATERIAL_MAP[materialId]?.unitType;
  return !ut || ut === 'mass';
}

export function getPresetUnitLabel(materialId: string, timeUnit: TimeUnit): string {
  const mat = ALL_MATERIAL_MAP[materialId];
  if (mat?.unitType === 'power_bank') return '块/周期';
  if (mat?.unitType === 'radbolt') return '颗/周期';
  if (mat?.unitType === 'kcal') return 'kcal/周期';
  if (mat?.unitType === 'unit') return '个/周期';
  return timeUnit === 'g_per_sec' ? 'g/s' : 'kg/周期';
}

export function presetAmountToDisplay(
  amountPerCycle: number,
  materialId: string,
  timeUnit: TimeUnit,
): number {
  if (!Number.isFinite(amountPerCycle)) return 0;
  if (timeUnit === 'g_per_sec' && isMassMaterial(materialId)) {
    return Number(((amountPerCycle * 1000) / 600).toFixed(2));
  }
  return Number(amountPerCycle.toFixed(2));
}

export function displayToPresetAmount(
  displayValue: number,
  materialId: string,
  timeUnit: TimeUnit,
): number {
  if (!Number.isFinite(displayValue) || displayValue < 0) return 0;
  if (timeUnit === 'g_per_sec' && isMassMaterial(materialId)) {
    return (displayValue * 600) / 1000;
  }
  return displayValue;
}

/**
 * Find matching non-logistics Buildings, Critters, and Plants that consume (for preset 'input')
 * or produce (for preset 'output') a specific material.
 */
export function findPresetFlowCandidates(
  direction: PresetFlowDirection,
  materialId: string,
  targetPerCycle: number,
  enabledDlcs?: DlcId[],
): PresetUnitCandidate[] {
  if (!materialId) return [];
  const enabledSet = enabledDlcs ? new Set<DlcId>(['base', ...enabledDlcs]) : null;
  const target = Math.max(0, targetPerCycle || 0);
  const calcCount = (rate: number) =>
    target > 0 && rate > 1e-6 ? Math.max(1, Math.ceil(target / rate - 1e-6)) : 1;

  const buildings: PresetUnitCandidate[] = [];
  for (const b of getActiveBuildings(enabledDlcs)) {
    if (b.logisticsSpec) continue;
    if (enabledSet && !enabledSet.has(b.dlc)) continue;
    const ios = direction === 'input' ? b.inputs : b.outputs;
    let rate = 0;
    for (const io of ios) {
      if (io.materialId === materialId && io.amountPerCycle > 0) {
        rate += io.amountPerCycle;
      }
    }
    if (rate <= 1e-6) continue;
    const powerTag =
      b.powerW < 0
        ? `发电 ${Math.abs(b.powerW)}W`
        : b.powerW > 0
          ? `耗电 ${b.powerW}W`
          : '零耗电';
    buildings.push({
      key: `bld:${b.id}`,
      kind: 'building',
      id: b.id,
      name: b.name,
      subtitle: b.recipeLabel ? `${b.recipeLabel} · ${powerTag}` : powerTag,
      dlc: b.dlc,
      ratePerUnitPerCycle: rate,
      suggestedCount: calcCount(rate),
      powerW: b.powerW,
      isMultiIoForDirection: ios.length > 1,
    });
  }
  buildings.sort((a, b) => b.ratePerUnitPerCycle - a.ratePerUnitPerCycle);

  const critters: PresetUnitCandidate[] = [];
  for (const c of CRITTERS) {
    if (enabledSet && !enabledSet.has(c.dlc)) continue;
    if (direction === 'input') {
      for (const diet of c.diets) {
        if (diet.input && diet.input.materialId === materialId && diet.input.amountPerCycle > 0) {
          const rate = diet.input.amountPerCycle;
          critters.push({
            key: `crt:${c.id}:${diet.id}`,
            kind: 'critter',
            id: c.id,
            name: c.name,
            subtitle: `食谱：${diet.label}`,
            dlc: c.dlc,
            ratePerUnitPerCycle: rate,
            suggestedCount: calcCount(rate),
            dietId: diet.id,
            dietLabel: diet.label,
          });
        }
      }
    } else {
      const metrics = computeCritterEggAndSpaceMetrics(
        c,
        1,
        true,
        Boolean(c.isAquatic),
        'hatch_meat',
      );
      let passiveRate = 0;
      if (c.shearingOutputs) {
        for (const sh of c.shearingOutputs) {
          if (sh.materialId !== materialId) continue;
          if (c.id === 'seaquine' && sh.materialId === 'ovolene') {
            passiveRate += metrics.seaquineOvoleneKgPerCycle;
          } else if (sh.amountPerCycle > 0) {
            passiveRate += sh.amountPerCycle;
          }
        }
      }
      if (metrics.meatKgPerCycle > 0 && metrics.meatMaterialId === materialId) {
        passiveRate += metrics.meatKgPerCycle;
      }
      if (metrics.eggShellKgPerCycle > 0 && materialId === 'egg_shell') {
        passiveRate += metrics.eggShellKgPerCycle;
      }
      if (
        metrics.starvationPassiveOutput &&
        metrics.starvationPassiveOutput.materialId === materialId &&
        metrics.starvationPassiveOutput.amountPerCycle > 0
      ) {
        passiveRate += metrics.starvationPassiveOutput.amountPerCycle;
      }

      let matchedDietSpecific = false;
      for (const diet of c.diets) {
        let dietOut = 0;
        for (const out of diet.outputs) {
          if (out.materialId === materialId && out.amountPerCycle > 0) {
            dietOut += out.amountPerCycle;
          }
        }
        if (dietOut > 1e-6) {
          matchedDietSpecific = true;
          const totalRate = dietOut + passiveRate;
          critters.push({
            key: `crt:${c.id}:${diet.id}`,
            kind: 'critter',
            id: c.id,
            name: c.name,
            subtitle: `食谱：${diet.label}`,
            dlc: c.dlc,
            ratePerUnitPerCycle: totalRate,
            suggestedCount: calcCount(totalRate),
            dietId: diet.id,
            dietLabel: diet.label,
          });
        }
      }
      if (!matchedDietSpecific && passiveRate > 1e-6 && c.diets[0]) {
        const d0 = c.diets[0];
        critters.push({
          key: `crt:${c.id}:${d0.id}`,
          kind: 'critter',
          id: c.id,
          name: c.name,
          subtitle: `养殖副产/修剪 · 默认食谱：${d0.label}`,
          dlc: c.dlc,
          ratePerUnitPerCycle: passiveRate,
          suggestedCount: calcCount(passiveRate),
          dietId: d0.id,
          dietLabel: d0.label,
        });
      }
    }
  }
  critters.sort((a, b) => b.ratePerUnitPerCycle - a.ratePerUnitPerCycle);

  const plants: PresetUnitCandidate[] = [];
  for (const p of WIKI_PLANTS) {
    if (enabledSet && !enabledSet.has(p.dlc)) continue;
    const rates = computePlantEffectiveRates(p, { count: 1, wild: false });
    const list = direction === 'input' ? rates.inputs : rates.outputs;
    let rate = 0;
    for (const io of list) {
      if (io.materialId === materialId && io.amountPerCycle > 0) {
        rate += io.amountPerCycle;
      }
    }
    if (rate <= 1e-6) continue;
    plants.push({
      key: `plt:${p.id}`,
      kind: 'plant',
      id: p.id,
      name: p.name,
      subtitle: `${rates.wildOnly ? '仅野生' : '人工培育'} · ${p.enName}`,
      dlc: p.dlc,
      ratePerUnitPerCycle: rate,
      suggestedCount: calcCount(rate),
      wildOnly: rates.wildOnly,
    });
  }
  plants.sort((a, b) => b.ratePerUnitPerCycle - a.ratePerUnitPerCycle);

  return [...buildings, ...critters, ...plants];
}

/** Build BuildingEntry list for all missing/underpowered logistics channels so user can 1-click add them */
export function buildMissingLogisticsEntries(analysis: WorkbenchAnalysis): BuildingEntry[] {
  const ts = Date.now();
  const entries: BuildingEntry[] = [];
  for (const ch of analysis.logistics.channels) {
    if (ch.missingCount <= 0) continue;
    const r = ALL_BUILDING_MAP[ch.recommendedBuildingId];
    if (!r) continue;
    entries.push({
      instanceId: `ub-log-${ts}-${ch.id}-${Math.random().toString(36).slice(2, 5)}`,
      buildingId: r.id,
      count: ch.missingCount,
      uptimePercent: Math.max(
        5,
        Math.min(100, Math.round(ch.estimatedDutyPct || r.defaultUptime * 100)),
      ),
      autoDutyFromFlow: true,
      supportEnabled: false,
      supportStacks: 1,
    });
  }
  return entries;
}

/** Legacy adapter retained for any workbench-entry callers */
export function computeWorkbenchAnalysis(
  entries: WorkbenchEntry[],
  analyzedGeysers: GeyserInstance[],
  enabledDlcs?: DlcId[],
  stochasticYieldMode: StochasticYieldMode = 'expected',
): WorkbenchAnalysis {
  const bldMap = enabledDlcs ? getActiveBuildingMap(enabledDlcs) : ALL_BUILDING_MAP;
  const mod = createBlankCustomModule('industrial', 'temp');
  for (const e of entries) {
    if (e.nodeType === 'building') {
      const rawId = e.nodeId.replace(/^bld:/, '');
      const norm = normalizeLegacyBuildingEntry({
        buildingId: rawId,
        selectedFuelId: e.selectedFuelId,
      });
      const r = bldMap[norm.buildingId];
      mod.buildings.push({
        instanceId: e.uid,
        buildingId: norm.buildingId,
        count: e.count,
        uptimePercent: e.uptimePercent ?? (r ? Math.round(r.defaultUptime * 100) : 100),
        autoDutyFromFlow: e.autoDutyFromFlow,
        autoDutyBasis: e.autoDutyBasis,
        autoDutyMaterialId: e.autoDutyMaterialId,
        enabledStages: e.enabledStages,
        selectedFuelId: norm.selectedFuelId,
        supportEnabled: Boolean(e.supportEnabled),
        supportStacks: 1,
      });
    } else if (e.nodeType === 'critter') {
      const id = e.nodeId.replace(/^crt:/, '');
      const c = CRITTER_MAP[id];
      mod.critters.push({
        uid: e.uid,
        critterId: id,
        dietId: e.dietId || c?.diets[0]?.id || '',
        count: e.count,
        tameHappy: e.tameHappy ?? true,
        aquaticGroomed: e.aquaticGroomed ?? Boolean(c?.isAquatic),
        happinessBonus: e.happinessBonus,
        eggMode: e.eggMode ?? 'hatch_meat',
        incubationBoost: e.incubationBoost,
        seaquineMilkMode: e.seaquineMilkMode,
        processingOptions: e.processingOptions ? { ...e.processingOptions } : undefined,
      });
    } else if (e.nodeType === 'plant') {
      mod.plants.push({
        uid: e.uid,
        plantId: e.nodeId.replace(/^plt:/, ''),
        count: e.count,
        wild: Boolean(e.plantWild),
        flowerPot: e.plantFlowerPot,
        critterBoost: e.plantCritterBoost,
        farmerTouch: e.plantFarmerTouch,
      });
    } else if (e.nodeType === 'geyser') {
      const id = e.nodeId.replace(/^gey:/, '');
      const base =
        analyzedGeysers.find((g) => g.geyserId === id) ||
        createDefaultGeyserInstance(id);
      mod.geysers.push({
        ...base,
        instanceId: e.uid,
        count: Math.max(1, e.count),
        geotunerCount: e.geotunerCount ?? base.geotunerCount ?? 0,
        fissureStageMode: e.fissureStageMode ?? base.fissureStageMode,
      });
    }
  }
  return computeCustomModuleAnalysis(mod, 1.0, enabledDlcs, stochasticYieldMode);
}

export function getCustomModuleUnitCount(mod: UserCustomModule): number {
  return (
    mod.buildings.length +
    mod.critters.length +
    mod.plants.length +
    mod.geysers.length
  );
}

export function getCustomModuleNodeCountMap(mod: UserCustomModule): Map<string, number> {
  const m = new Map<string, number>();
  for (const b of mod.buildings) {
    const nid = `bld:${b.buildingId}`;
    m.set(nid, (m.get(nid) || 0) + b.count);
  }
  for (const c of mod.critters) {
    const nid = `crt:${c.critterId}`;
    m.set(nid, (m.get(nid) || 0) + c.count);
  }
  for (const p of mod.plants) {
    const nid = `plt:${p.plantId}`;
    m.set(nid, (m.get(nid) || 0) + p.count);
  }
  for (const g of mod.geysers) {
    const nid = `gey:${g.geyserId}`;
    m.set(nid, (m.get(nid) || 0) + g.count);
  }
  return m;
}
