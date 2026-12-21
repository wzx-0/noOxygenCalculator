import type { EntityPickerOption, PickerAutoAlignPlan } from '../components/EntityPicker';
import {
  ALL_GEYSER_MAP,
  ALL_MATERIAL_MAP,
  type BuildingRecipeGroupInfo,
} from '../data/activeCatalog';
import { CRITTER_MAP } from '../data/critters';
import { isWildOnlyPlant } from '../data/envSpecs';
import { calculateGeyserMetrics } from '../data/geysers';
import { WIKI_PLANTS, WIKI_PLANT_MAP, type EcoConverterSpec } from '../data/plants';
import type {
  BuildingRecipe,
  CritterDietOption,
  CritterSpec,
  DlcId,
  GeyserInstance,
  GeyserSpec,
  LivePlantGrazing,
  MaterialItem,
  WikiGraphNode,
} from '../types/oni';
import { computeCritterEggAndSpaceMetrics } from './calculations';
import {
  getBuildingDisplay,
  getCritterDisplay,
  getDlcMeta,
  getGeyserDisplay,
  getPlantDisplay,
} from './entityDisplay';
import type { EntityIconCategory } from './entityIcons';

export const REC_GROUP_DEFICIT = '可补缺口 · 缺失生产源';
export const REC_GROUP_AVAILABLE = '可用现有原料';
export const REC_SHORT_DEFICIT = '可补缺口';
export const REC_SHORT_AVAILABLE = '可用原料';

const FLOW_EPSILON = 0.01;
const MAX_RECOMMENDATIONS_PER_GROUP = 24;

export interface PickerRecommendationContext {
  /** Net-deficit material IDs mapped to positive deficit magnitude (kg/cycle or native unit/cycle) */
  deficitByMaterial: Record<string, number>;
  /** Available/supplied material IDs mapped to positive supply rate (kg/cycle or native unit/cycle) */
  availableByMaterial: Record<string, number>;
  /** Positive net-surplus material IDs mapped to net surplus magnitude (preferred target for available alignment) */
  surplusByMaterial?: Record<string, number>;
  /** Subset of availableByMaterial that have positive net surplus (prioritized higher in '可用现有原料') */
  surplusMaterialIds?: Set<string>;
  /** Live plant IDs currently needed (shortfall > 0) by critters in this workspace, mapped to critter names */
  neededLivePlants?: Record<string, string[]>;
  /** Exact live plant shortfall count (domestic equivalent) keyed by plantId */
  neededLivePlantShortfall?: Record<string, number>;
  /** Live plant IDs already planted (count > 0) in this workspace */
  plantedPlantIds?: Set<string>;
  /** Domestic-equivalent planted count keyed by plantId (wild plants count as 0.25x each) */
  plantedDomesticEquivById?: Record<string, number>;
  /** Enabled DLCs used to filter DLC-gated critter diets */
  enabledDlcs?: DlcId[];
}

export interface DecodedPickerSelection {
  entityId: string;
  matchedDietId?: string;
  matchedFuelId?: string;
  recommendationKind?: 'deficit' | 'available';
}

export interface ResolvedPickerAddPlan extends DecodedPickerSelection {
  autoAlign?: PickerAutoAlignPlan;
}

export function decodePickerSelection(value: string): DecodedPickerSelection {
  if (value.startsWith('srch:bld:')) {
    const rest = value.slice('srch:bld:'.length);
    const sep = rest.indexOf('::');
    if (sep >= 0) {
      return {
        entityId: rest.slice(0, sep),
        matchedFuelId: rest.slice(sep + 2) || undefined,
      };
    }
    return { entityId: rest };
  }
  if (value.startsWith('srch:crt:')) {
    const rest = value.slice('srch:crt:'.length);
    const sep = rest.indexOf('::');
    if (sep >= 0) {
      return {
        entityId: rest.slice(0, sep),
        matchedDietId: rest.slice(sep + 2) || undefined,
      };
    }
    return { entityId: rest };
  }
  if (value.startsWith('rec:def:bld:')) {
    return { entityId: value.slice('rec:def:bld:'.length), recommendationKind: 'deficit' };
  }
  if (value.startsWith('rec:avail:bld:')) {
    return { entityId: value.slice('rec:avail:bld:'.length), recommendationKind: 'available' };
  }
  if (value.startsWith('rec:def:crt:') || value.startsWith('rec:avail:crt:')) {
    const isDef = value.startsWith('rec:def:crt:');
    const rest = value.slice(isDef ? 'rec:def:crt:'.length : 'rec:avail:crt:'.length);
    const sep = rest.indexOf('::');
    if (sep >= 0) {
      return {
        entityId: rest.slice(0, sep),
        matchedDietId: rest.slice(sep + 2) || undefined,
        recommendationKind: isDef ? 'deficit' : 'available',
      };
    }
    return { entityId: rest, recommendationKind: isDef ? 'deficit' : 'available' };
  }
  if (value.startsWith('rec:def:plt:')) {
    return { entityId: value.slice('rec:def:plt:'.length), recommendationKind: 'deficit' };
  }
  if (value.startsWith('rec:avail:plt:')) {
    return { entityId: value.slice('rec:avail:plt:'.length), recommendationKind: 'available' };
  }
  return { entityId: value };
}

export function resolvePickerAddPlan(
  selectedValue: string,
  options: EntityPickerOption[],
): ResolvedPickerAddPlan {
  const decoded = decodePickerSelection(selectedValue);
  const matchedOption = options.find((o) => o.value === selectedValue);
  return {
    ...decoded,
    matchedFuelId: decoded.matchedFuelId || matchedOption?.autoAlign?.matchedFuelId,
    autoAlign: matchedOption?.autoAlign,
  };
}

export function resolveEffectivePickerValue(
  currentValue: string,
  options: EntityPickerOption[],
  fallbackValue = '',
): string {
  if (options.some((o) => o.value === currentValue)) {
    return currentValue;
  }
  const decoded = decodePickerSelection(currentValue);
  if (decoded.recommendationKind || currentValue.startsWith('srch:')) {
    const direct = options.find((o) => o.value === decoded.entityId);
    if (direct) return direct.value;
  }
  const firstRegular = options.find((o) => !o.searchOnly && !o.value.startsWith('rec:'));
  return firstRegular?.value || options[0]?.value || fallbackValue;
}

function getMatShortName(materialId: string): string {
  const m = ALL_MATERIAL_MAP[materialId];
  return m ? m.name.split('(')[0].trim() : materialId;
}

function formatMatNames(materialIds: string[], limit = 2): string {
  const names = materialIds.map(getMatShortName);
  if (names.length <= limit) return names.join('、');
  return `${names.slice(0, limit).join('、')}等${names.length}项`;
}

function resolveLivePlantId(lp?: LivePlantGrazing): string | undefined {
  if (!lp) return undefined;
  if (lp.plantId && WIKI_PLANT_MAP[lp.plantId]) return lp.plantId;
  const cleanName = lp.plantName.split('(')[0].trim();
  const cleanEn = lp.enPlantName.trim().toLowerCase();
  const found = WIKI_PLANTS.find(
    (p) =>
      p.name.split('(')[0].trim() === cleanName ||
      p.enName.trim().toLowerCase() === cleanEn,
  );
  return found?.id;
}

function hasActiveContext(ctx?: PickerRecommendationContext): boolean {
  if (!ctx) return false;
  return (
    Object.keys(ctx.deficitByMaterial).length > 0 ||
    Object.keys(ctx.availableByMaterial).length > 0 ||
    Boolean(ctx.neededLivePlants && Object.keys(ctx.neededLivePlants).length > 0) ||
    Boolean(ctx.plantedPlantIds && ctx.plantedPlantIds.size > 0)
  );
}

function collectLivePlantNeeds(
  critters: Array<{ critterId: string; dietId: string; count: number }>,
  plantedDomesticEquivById: Record<string, number>,
  enabledDlcs?: DlcId[],
): {
  neededLivePlants: Record<string, string[]>;
  neededLivePlantShortfall: Record<string, number>;
} {
  const neededLivePlants: Record<string, string[]> = {};
  const requiredByPlant: Record<string, number> = {};
  for (const entry of critters) {
    if (entry.count <= 0) continue;
    const spec = CRITTER_MAP[entry.critterId];
    if (!spec) continue;
    if (enabledDlcs && !enabledDlcs.includes(spec.dlc)) continue;
    const diet = spec.diets.find((d) => d.id === entry.dietId) || spec.diets[0];
    if (!diet?.livePlant) continue;
    const plantId = resolveLivePlantId(diet.livePlant);
    if (!plantId) continue;
    requiredByPlant[plantId] =
      (requiredByPlant[plantId] || 0) + diet.livePlant.domesticPerCritter * entry.count;
    const cName = spec.name.split('(')[0].trim();
    const arr = neededLivePlants[plantId] || [];
    if (!arr.includes(cName)) arr.push(cName);
    neededLivePlants[plantId] = arr;
  }

  const neededLivePlantShortfall: Record<string, number> = {};
  for (const [plantId, req] of Object.entries(requiredByPlant)) {
    const installed = plantedDomesticEquivById[plantId] || 0;
    const shortfall = Math.ceil(req - installed - 1e-6);
    if (shortfall > 0) {
      neededLivePlantShortfall[plantId] = shortfall;
    } else {
      delete neededLivePlants[plantId];
    }
  }
  return { neededLivePlants, neededLivePlantShortfall };
}

export function buildWorkbenchPickerContext(params: {
  flows: Array<{ materialId: string; produced: number; consumed: number; net: number }>;
  presetFlows?: Array<{ materialId: string; direction: 'input' | 'output'; amountPerCycle: number }>;
  critters: Array<{ critterId: string; dietId: string; count: number }>;
  plants: Array<{ plantId: string; count: number; wild?: boolean }>;
  enabledDlcs: DlcId[];
}): PickerRecommendationContext {
  const deficitByMaterial: Record<string, number> = {};
  const availableByMaterial: Record<string, number> = {};
  const surplusByMaterial: Record<string, number> = {};
  const surplusMaterialIds = new Set<string>();

  for (const f of params.flows) {
    if (f.net < -FLOW_EPSILON) {
      deficitByMaterial[f.materialId] = Math.abs(f.net);
    }
    if (f.net > FLOW_EPSILON) {
      surplusMaterialIds.add(f.materialId);
      surplusByMaterial[f.materialId] = f.net;
      availableByMaterial[f.materialId] = Math.max(
        availableByMaterial[f.materialId] || 0,
        f.net,
        f.produced,
      );
    } else if (f.produced > FLOW_EPSILON) {
      availableByMaterial[f.materialId] = Math.max(
        availableByMaterial[f.materialId] || 0,
        f.produced,
      );
    }
  }

  if (params.presetFlows) {
    for (const pf of params.presetFlows) {
      if (pf.amountPerCycle <= FLOW_EPSILON) continue;
      if (pf.direction === 'input') {
        availableByMaterial[pf.materialId] = Math.max(
          availableByMaterial[pf.materialId] || 0,
          pf.amountPerCycle,
        );
      }
    }
  }

  const plantedDomesticEquivById: Record<string, number> = {};
  const plantedPlantIds = new Set<string>();
  for (const p of params.plants) {
    if (p.count <= 0) continue;
    const factor = p.wild ? 0.25 : 1;
    plantedDomesticEquivById[p.plantId] =
      (plantedDomesticEquivById[p.plantId] || 0) + p.count * factor;
    plantedPlantIds.add(p.plantId);
  }

  const { neededLivePlants, neededLivePlantShortfall } = collectLivePlantNeeds(
    params.critters,
    plantedDomesticEquivById,
    params.enabledDlcs,
  );

  return {
    deficitByMaterial,
    availableByMaterial,
    surplusByMaterial,
    surplusMaterialIds,
    neededLivePlants,
    neededLivePlantShortfall,
    plantedPlantIds,
    plantedDomesticEquivById,
    enabledDlcs: params.enabledDlcs,
  };
}

export function buildRanchingPickerContext(params: {
  critterInputs: Record<string, number>;
  critterOutputs: Record<string, number>;
  plantInputs: Record<string, number>;
  plantOutputs: Record<string, number>;
  livePlants: Array<{ critterName: string; plantId?: string; count: number; installedCount: number }>;
  plants: Array<{ plantId: string; count: number; wild?: boolean }>;
  enabledDlcs: DlcId[];
}): PickerRecommendationContext {
  const deficitByMaterial: Record<string, number> = {};
  const availableByMaterial: Record<string, number> = {};
  const surplusByMaterial: Record<string, number> = {};
  const surplusMaterialIds = new Set<string>();

  const allMats = new Set<string>([
    ...Object.keys(params.critterInputs),
    ...Object.keys(params.critterOutputs),
    ...Object.keys(params.plantInputs),
    ...Object.keys(params.plantOutputs),
  ]);

  for (const matId of allMats) {
    const out = (params.critterOutputs[matId] || 0) + (params.plantOutputs[matId] || 0);
    const inp = (params.critterInputs[matId] || 0) + (params.plantInputs[matId] || 0);
    const net = out - inp;
    if (net < -FLOW_EPSILON) {
      deficitByMaterial[matId] = Math.abs(net);
    }
    if (net > FLOW_EPSILON) {
      surplusMaterialIds.add(matId);
      surplusByMaterial[matId] = net;
      availableByMaterial[matId] = out;
    } else if (out > FLOW_EPSILON) {
      availableByMaterial[matId] = out;
    }
  }

  const neededLivePlants: Record<string, string[]> = {};
  const neededLivePlantShortfall: Record<string, number> = {};
  for (const lp of params.livePlants) {
    if (!lp.plantId || lp.count <= lp.installedCount) continue;
    const arr = neededLivePlants[lp.plantId] || [];
    if (!arr.includes(lp.critterName)) arr.push(lp.critterName);
    neededLivePlants[lp.plantId] = arr;
    neededLivePlantShortfall[lp.plantId] = Math.max(
      neededLivePlantShortfall[lp.plantId] || 0,
      Math.ceil(lp.count - lp.installedCount),
    );
  }

  const plantedDomesticEquivById: Record<string, number> = {};
  const plantedPlantIds = new Set<string>();
  for (const p of params.plants) {
    if (p.count <= 0) continue;
    const factor = p.wild ? 0.25 : 1;
    plantedDomesticEquivById[p.plantId] =
      (plantedDomesticEquivById[p.plantId] || 0) + p.count * factor;
    plantedPlantIds.add(p.plantId);
  }

  return {
    deficitByMaterial,
    availableByMaterial,
    surplusByMaterial,
    surplusMaterialIds,
    neededLivePlants,
    neededLivePlantShortfall,
    plantedPlantIds,
    plantedDomesticEquivById,
    enabledDlcs: params.enabledDlcs,
  };
}

export function buildColonyPickerContext(params: {
  rows: Array<{
    materialId: string;
    producedPerCycle: number;
    consumedPerCycle: number;
    netPerCycle: number;
  }>;
  ranches: Array<{ critterId: string; dietId: string; count: number }>;
  plants: Array<{ plantId: string; count: number; wild?: boolean }>;
  enabledDlcs: DlcId[];
}): PickerRecommendationContext {
  const deficitByMaterial: Record<string, number> = {};
  const availableByMaterial: Record<string, number> = {};
  const surplusByMaterial: Record<string, number> = {};
  const surplusMaterialIds = new Set<string>();

  for (const row of params.rows) {
    if (row.netPerCycle < -FLOW_EPSILON) {
      deficitByMaterial[row.materialId] = Math.abs(row.netPerCycle);
    }
    if (row.netPerCycle > FLOW_EPSILON) {
      surplusMaterialIds.add(row.materialId);
      surplusByMaterial[row.materialId] = row.netPerCycle;
      availableByMaterial[row.materialId] = Math.max(row.netPerCycle, row.producedPerCycle);
    } else if (row.producedPerCycle > FLOW_EPSILON) {
      availableByMaterial[row.materialId] = row.producedPerCycle;
    }
  }

  const plantedDomesticEquivById: Record<string, number> = {};
  const plantedPlantIds = new Set<string>();
  for (const p of params.plants) {
    if (p.count <= 0) continue;
    const factor = p.wild ? 0.25 : 1;
    plantedDomesticEquivById[p.plantId] =
      (plantedDomesticEquivById[p.plantId] || 0) + p.count * factor;
    plantedPlantIds.add(p.plantId);
  }

  const { neededLivePlants, neededLivePlantShortfall } = collectLivePlantNeeds(
    params.ranches,
    plantedDomesticEquivById,
    params.enabledDlcs,
  );

  return {
    deficitByMaterial,
    availableByMaterial,
    surplusByMaterial,
    surplusMaterialIds,
    neededLivePlants,
    neededLivePlantShortfall,
    plantedPlantIds,
    plantedDomesticEquivById,
    enabledDlcs: params.enabledDlcs,
  };
}

function collectBuildingFlows(b: BuildingRecipe): {
  inAmounts: Record<string, number>;
  outAmounts: Record<string, number>;
  fuelIds: Set<string>;
} {
  const inAmounts: Record<string, number> = {};
  const outAmounts: Record<string, number> = {};
  const fuelIds = new Set<string>();

  for (const inp of b.inputs) {
    if (inp.amountPerCycle > 0) {
      inAmounts[inp.materialId] = (inAmounts[inp.materialId] || 0) + inp.amountPerCycle;
    }
  }
  for (const out of b.outputs) {
    if (out.amountPerCycle > 0) {
      outAmounts[out.materialId] = (outAmounts[out.materialId] || 0) + out.amountPerCycle;
    }
  }
  if (b.fuelOptions) {
    for (const f of b.fuelOptions) {
      if (f.amountPerCycle > 0) {
        fuelIds.add(f.materialId);
        inAmounts[f.materialId] = Math.max(inAmounts[f.materialId] || 0, f.amountPerCycle);
      }
    }
  }
  if (b.stages) {
    for (const st of b.stages) {
      for (const inp of st.inputs) {
        if (inp.amountPerCycle > 0) {
          inAmounts[inp.materialId] = (inAmounts[inp.materialId] || 0) + inp.amountPerCycle;
        }
      }
      for (const out of st.outputs) {
        if (out.amountPerCycle > 0) {
          outAmounts[out.materialId] = (outAmounts[out.materialId] || 0) + out.amountPerCycle;
        }
      }
    }
  }
  return { inAmounts, outAmounts, fuelIds };
}

function buildBuildingIoSummary(b: BuildingRecipe, fallback: string): string {
  const fuelMatSet = new Set((b.fuelOptions || []).map((f) => f.materialId));
  const hasFuelOptions = Boolean(b.fuelOptions && b.fuelOptions.length > 1);
  const inParts = b.inputs
    .filter((i) => i.amountPerCycle > 0 && !(hasFuelOptions && fuelMatSet.has(i.materialId)))
    .map((i) => getMatShortName(i.materialId));
  if (hasFuelOptions) inParts.push('可选燃料');
  const outParts = b.outputs
    .filter((o) => o.amountPerCycle > 0)
    .map((o) => getMatShortName(o.materialId));
  const inStr = inParts.slice(0, 3).join('+');
  const outStr = outParts.slice(0, 3).join('+');
  if (inStr && outStr) return `${inStr} → ${outStr}`;
  if (inStr) return `耗 ${inStr}`;
  if (outStr) return `产 ${outStr}`;
  return fallback;
}

function computeBuildingAutoAlign(
  b: BuildingRecipe,
  kind: 'deficit' | 'available',
  primaryMat: string,
  targetRate: number,
  perMachineRate: number,
  fuelIds: Set<string>,
): PickerAutoAlignPlan | undefined {
  if (!Number.isFinite(targetRate) || targetRate <= FLOW_EPSILON) return undefined;
  if (!Number.isFinite(perMachineRate) || perMachineRate <= 1e-6) return undefined;
  const exactMachines = targetRate / perMachineRate;
  const suggestedCount = Math.max(1, Math.min(99, Math.ceil(exactMachines - 1e-4)));
  const rawDuty = (exactMachines / suggestedCount) * 100;
  const suggestedUptimePercent = Math.max(1, Math.min(100, Math.round(rawDuty)));
  const basis: 'supply' | 'demand' = kind === 'deficit' ? 'demand' : 'supply';
  const matchedFuelId =
    kind === 'available' && fuelIds.has(primaryMat) ? primaryMat : undefined;

  // Bind autoDutyMaterialId when the recipe directly exposes that material on the matching side
  const ioList = basis === 'demand' ? b.outputs : b.inputs;
  const hasDirectIo =
    ioList.some((io) => io.materialId === primaryMat && io.amountPerCycle > 0) ||
    Boolean(matchedFuelId);

  const summaryLabel =
    suggestedUptimePercent >= 100
      ? `${suggestedCount}台`
      : `${suggestedCount}台·${suggestedUptimePercent}%`;

  return {
    kind,
    suggestedCount,
    suggestedUptimePercent,
    autoDutyBasis: b.logisticsSpec ? undefined : basis,
    autoDutyMaterialId: !b.logisticsSpec && hasDirectIo ? primaryMat : undefined,
    matchedFuelId,
    summaryLabel,
  };
}

function buildBuildingRecommendations(
  buildings: BuildingRecipe[],
  ctx: PickerRecommendationContext,
): EntityPickerOption[] {
  const groupCounts = new Map<string, number>();
  for (const b of buildings) {
    if (b.machineGroup) {
      groupCounts.set(b.machineGroup, (groupCounts.get(b.machineGroup) || 0) + 1);
    }
  }

  interface ScoredBuilding {
    building: BuildingRecipe;
    matchedMats: string[];
    score: number;
    machineKey: string;
    primaryMat: string;
    autoAlign?: PickerAutoAlignPlan;
  }

  const deficitCandidates: ScoredBuilding[] = [];
  const availableCandidates: ScoredBuilding[] = [];

  for (const b of buildings) {
    const { inAmounts, outAmounts, fuelIds } = collectBuildingFlows(b);
    const machineKey = b.machineGroup || b.id;

    // 1. Deficit producer matching (net output > 0 for at least one deficit material)
    const matchedDeficits: Array<{ matId: string; deficitAmt: number; outAmt: number }> = [];
    for (const [matId, outAmt] of Object.entries(outAmounts)) {
      const defAmt = ctx.deficitByMaterial[matId];
      if (!defAmt || defAmt <= FLOW_EPSILON) continue;
      const inAmt = inAmounts[matId] || 0;
      if (outAmt <= inAmt + 1e-6) continue;
      matchedDeficits.push({ matId, deficitAmt: defAmt, outAmt: outAmt - inAmt });
    }
    if (matchedDeficits.length > 0) {
      matchedDeficits.sort((a, bItem) => bItem.deficitAmt - a.deficitAmt);
      let inputReadyCount = 0;
      const netInputKeys = Object.keys(inAmounts).filter(
        (m) => (inAmounts[m] || 0) > (outAmounts[m] || 0) + 1e-6,
      );
      for (const inpId of netInputKeys) {
        if ((ctx.availableByMaterial[inpId] || 0) > FLOW_EPSILON) {
          inputReadyCount += 1;
        }
      }
      const allInputsReady = netInputKeys.length > 0 && inputReadyCount === netInputKeys.length;
      const score =
        matchedDeficits.length * 1000 +
        matchedDeficits.reduce((sum, m) => sum + Math.log10(1 + m.deficitAmt) * 120, 0) +
        inputReadyCount * 180 +
        (allInputsReady ? 220 : 0) -
        (b.logisticsSpec ? 500 : 0) -
        (b.category === 'thermal_phase' ? 120 : 0);

      const primary = matchedDeficits[0];
      deficitCandidates.push({
        building: b,
        matchedMats: matchedDeficits.map((m) => m.matId),
        score,
        machineKey,
        primaryMat: primary.matId,
        autoAlign: computeBuildingAutoAlign(
          b,
          'deficit',
          primary.matId,
          primary.deficitAmt,
          primary.outAmt,
          fuelIds,
        ),
      });
    }

    // 2. Available material consumer matching (net input > 0 for at least one available material)
    const matchedAvail: Array<{
      matId: string;
      availAmt: number;
      targetAmt: number;
      inAmt: number;
      isSurplus: boolean;
    }> = [];
    const netInputKeys = Object.keys(inAmounts).filter(
      (m) => (inAmounts[m] || 0) > (outAmounts[m] || 0) + 1e-6,
    );
    for (const matId of netInputKeys) {
      const availAmt = ctx.availableByMaterial[matId];
      if (!availAmt || availAmt <= FLOW_EPSILON) continue;
      const surplusAmt = ctx.surplusByMaterial?.[matId];
      const isSurplus = Boolean(ctx.surplusMaterialIds?.has(matId));
      matchedAvail.push({
        matId,
        availAmt,
        targetAmt: surplusAmt && surplusAmt > FLOW_EPSILON ? surplusAmt : availAmt,
        inAmt: (inAmounts[matId] || 0) - (outAmounts[matId] || 0),
        isSurplus,
      });
    }
    if (matchedAvail.length > 0) {
      matchedAvail.sort((a, bItem) => {
        if (a.isSurplus !== bItem.isSurplus) return a.isSurplus ? -1 : 1;
        return bItem.targetAmt - a.targetAmt;
      });
      const surplusCount = matchedAvail.filter((m) => m.isSurplus).length;
      const allInputsAvail = netInputKeys.length > 0 && matchedAvail.length === netInputKeys.length;
      const score =
        surplusCount * 1200 +
        matchedAvail.length * 500 +
        (allInputsAvail ? 350 : 0) +
        matchedAvail.reduce((sum, m) => sum + Math.log10(1 + m.availAmt) * 80, 0) -
        (b.logisticsSpec ? 400 : 0) -
        (b.category === 'thermal_phase' ? 80 : 0);

      const primary = matchedAvail[0];
      availableCandidates.push({
        building: b,
        matchedMats: matchedAvail.map((m) => m.matId),
        score,
        machineKey,
        primaryMat: primary.matId,
        autoAlign: computeBuildingAutoAlign(
          b,
          'available',
          primary.matId,
          primary.targetAmt,
          primary.inAmt,
          fuelIds,
        ),
      });
    }
  }

  const pickDiverseTop = (
    list: ScoredBuilding[],
    maxPerMachine: number,
    maxPerMachineAndMat: number,
  ): ScoredBuilding[] => {
    list.sort((a, b) => b.score - a.score);
    const out: ScoredBuilding[] = [];
    const perMachine = new Map<string, number>();
    const perMachineMat = new Map<string, number>();
    for (const item of list) {
      if (out.length >= MAX_RECOMMENDATIONS_PER_GROUP) break;
      const mCount = perMachine.get(item.machineKey) || 0;
      const mmKey = `${item.machineKey}::${item.primaryMat}`;
      const mmCount = perMachineMat.get(mmKey) || 0;
      if (mCount >= maxPerMachine || mmCount >= maxPerMachineAndMat) continue;
      perMachine.set(item.machineKey, mCount + 1);
      perMachineMat.set(mmKey, mmCount + 1);
      out.push(item);
    }
    return out;
  };

  const topDeficits = pickDiverseTop(deficitCandidates, 3, 1);
  const topAvailable = pickDiverseTop(availableCandidates, 2, 1);

  const makeRecOption = (
    item: ScoredBuilding,
    kind: 'deficit' | 'available',
  ): EntityPickerOption => {
    const b = item.building;
    const disp = getBuildingDisplay(b);
    const isMulti = Boolean(b.machineGroup && (groupCounts.get(b.machineGroup) || 0) > 1);
    const rawRecipeLabel = (b.recipeLabel || disp.purpose || b.name).split('(')[0].trim();
    const shortRecipe =
      rawRecipeLabel.length > 16 ? `${rawRecipeLabel.slice(0, 16)}…` : rawRecipeLabel;
    const baseName = isMulti ? b.machineName || disp.name : disp.name;
    const label = isMulti && shortRecipe && shortRecipe !== baseName
      ? `${baseName} · ${shortRecipe}`
      : disp.name;
    const ioSummary = buildBuildingIoSummary(b, disp.purpose);
    const prefixParts: string[] = [];
    if (item.autoAlign) prefixParts.push(`自动对齐 ${item.autoAlign.summaryLabel}`);
    if (isMulti) prefixParts.push('锁配方');
    const subtitle =
      prefixParts.length > 0 ? `${prefixParts.join(' · ')} · ${ioSummary}` : ioSummary;
    const matKeywords = [
      ...b.inputs.map((i) => ALL_MATERIAL_MAP[i.materialId]?.name || i.materialId),
      ...b.outputs.map((o) => ALL_MATERIAL_MAP[o.materialId]?.name || o.materialId),
      ...(b.fuelOptions || []).map((f) => f.label || ALL_MATERIAL_MAP[f.materialId]?.name || f.materialId),
    ].join(' ');

    const isDef = kind === 'deficit';
    return {
      value: `${isDef ? 'rec:def:bld:' : 'rec:avail:bld:'}${b.id}`,
      label,
      badge: disp.dlcShort,
      badgeColor: disp.dlcColor,
      rightTag: `${isDef ? '产' : '耗'} ${formatMatNames(item.matchedMats, 2)}`,
      rightTagColor: isDef ? 'var(--oni-heat)' : 'var(--oni-bio)',
      highlight: true,
      highlightTone: isDef ? 'heat' : 'bio',
      subtitle,
      group: isDef ? REC_GROUP_DEFICIT : REC_GROUP_AVAILABLE,
      groupShortLabel: isDef ? REC_SHORT_DEFICIT : REC_SHORT_AVAILABLE,
      groupTone: isDef ? 'heat' : 'bio',
      dedupeKey: `bld:${b.id}`,
      autoAlign: item.autoAlign,
      iconCategory: 'building',
      iconEntityId: b.machineGroup || b.id,
      iconKey: b.iconKey,
      accentColor: disp.dlcColor,
      searchText: `${label} ${disp.name} ${b.name} ${b.enName} ${b.id} ${b.machineName || ''} ${b.recipeLabel || ''} ${disp.dlcShort} ${disp.purpose} ${b.modSubmodule || ''} ${matKeywords} ${isDef ? '缺口 缺失生产源 补缺口' : '可用 现有原料'}`,
    };
  };

  return [
    ...topDeficits.map((item) => makeRecOption(item, 'deficit')),
    ...topAvailable.map((item) => makeRecOption(item, 'available')),
  ];
}

export function buildBuildingPickerOptions(
  buildings: BuildingRecipe[],
  grouped = true,
  collapseByMachine = true,
  context?: PickerRecommendationContext,
): EntityPickerOption[] {
  const ordered = grouped
    ? [
        ...buildings.filter((b) => Boolean(b.logisticsSpec)),
        ...buildings.filter((b) => !b.logisticsSpec && b.category === 'thermal_phase'),
        ...buildings.filter((b) => !b.logisticsSpec && b.category !== 'thermal_phase'),
      ]
    : buildings;

  const recOptions = hasActiveContext(context)
    ? buildBuildingRecommendations(buildings, context!)
    : [];

  if (!collapseByMachine) {
    const baseOptions: EntityPickerOption[] = ordered.map((b) => {
      const disp = getBuildingDisplay(b);
      const matKeywords = [
        ...b.inputs.map((i) => ALL_MATERIAL_MAP[i.materialId]?.name || i.materialId),
        ...b.outputs.map((o) => ALL_MATERIAL_MAP[o.materialId]?.name || o.materialId),
      ].join(' ');
      const group = grouped
        ? b.logisticsSpec
          ? '传输 / 泵 / 辅助'
          : b.category === 'thermal_phase'
            ? '热力相变 / 裂解'
            : '常规工业 / 电力 / 制氧'
        : recOptions.length > 0
          ? '全部建筑'
          : undefined;
      return {
        value: b.id,
        label: disp.name,
        badge: disp.dlcShort,
        badgeColor: disp.dlcColor,
        subtitle: disp.purpose,
        group,
        dedupeKey: `bld:${b.id}`,
        iconCategory: 'building',
        iconEntityId: b.machineGroup || b.id,
        iconKey: b.iconKey,
        accentColor: disp.dlcColor,
        searchText: `${disp.name} ${b.name} ${b.enName} ${b.id} ${disp.dlcShort} ${disp.purpose} ${b.modSubmodule || ''} ${matKeywords}`,
      };
    });
    return [...recOptions, ...baseOptions];
  }

  // Collapse sibling recipes sharing the same machineGroup into 1 entry per machine.
  // Users add the machine once, then switch its recipe/purpose directly on the card.
  const buckets: { key: string; items: BuildingRecipe[] }[] = [];
  const bucketMap = new Map<string, { key: string; items: BuildingRecipe[] }>();
  for (const b of ordered) {
    const key = b.machineGroup ? `grp:${b.machineGroup}` : `id:${b.id}`;
    let bucket = bucketMap.get(key);
    if (!bucket) {
      bucket = { key, items: [] };
      bucketMap.set(key, bucket);
      buckets.push(bucket);
    }
    bucket.items.push(b);
  }

  const searchRecipeShortcuts: EntityPickerOption[] = [];

  const baseOptions: EntityPickerOption[] = buckets.map(({ items }) => {
    const rep = items[0];
    const disp = getBuildingDisplay(rep);
    const isMulti = items.length > 1;
    const label = isMulti ? rep.machineName || disp.name : disp.name;
    const parentKey = isMulti
      ? `bld_grp:${rep.machineGroup}`
      : rep.fuelOptions && rep.fuelOptions.length > 1
        ? `bld_fuel:${rep.id}`
        : undefined;

    const group = grouped
      ? rep.logisticsSpec
        ? '传输 / 泵 / 辅助'
        : rep.category === 'thermal_phase'
          ? '热力相变 / 裂解'
          : '常规工业 / 电力 / 制氧'
      : recOptions.length > 0
        ? '全部建筑'
        : undefined;

    let subtitle = disp.purpose;
    if (isMulti) {
      const previewLabels = items
        .slice(0, 3)
        .map((it) => {
          const raw = (it.recipeLabel || getBuildingDisplay(it).purpose || it.name)
            .split('(')[0]
            .trim();
          return raw.length > 14 ? `${raw.slice(0, 14)}…` : raw;
        })
        .filter(Boolean);
      const previewStr = previewLabels.join(' / ');
      const ellipsis = items.length > 3 ? ' 等' : '';
      subtitle = `含 ${items.length} 种配方 · 加入后选用途${previewStr ? `（${previewStr}${ellipsis}）` : ''}`;
    }

    const searchParts = new Set<string>();
    searchParts.add(label);
    if (rep.machineGroup) searchParts.add(rep.machineGroup);
    if (rep.machineName) searchParts.add(rep.machineName);
    const primaryParts = new Set<string>([
      label,
      disp.name,
      rep.machineName || '',
      rep.machineGroup || '',
      rep.enName,
      rep.id,
    ]);

    for (const it of items) {
      const itDisp = getBuildingDisplay(it);
      searchParts.add(itDisp.name);
      searchParts.add(it.name);
      searchParts.add(it.enName);
      searchParts.add(it.id);
      searchParts.add(itDisp.dlcShort);
      if (it.recipeLabel) searchParts.add(it.recipeLabel);
      if (itDisp.purpose) searchParts.add(itDisp.purpose);
      if (it.modSubmodule) searchParts.add(it.modSubmodule);
      if (it.foodSpec) {
        searchParts.add(it.foodSpec.foodName);
        if (it.foodSpec.enFoodName) searchParts.add(it.foodSpec.enFoodName);
      }
      for (const inp of it.inputs) {
        const m = ALL_MATERIAL_MAP[inp.materialId];
        searchParts.add(m?.name || inp.materialId);
        if (m?.enName) searchParts.add(m.enName);
      }
      if (it.fuelOptions) {
        for (const f of it.fuelOptions) {
          const m = ALL_MATERIAL_MAP[f.materialId];
          searchParts.add(f.label || m?.name || f.materialId);
          if (m?.enName) searchParts.add(m.enName);
          searchParts.add(f.materialId);
        }
      }
      for (const out of it.outputs) {
        const m = ALL_MATERIAL_MAP[out.materialId];
        searchParts.add(m?.name || out.materialId);
        if (m?.enName) searchParts.add(m.enName);
      }

      // Emit searchOnly direct recipe shortcuts for multi-recipe machines so searching a material
      // immediately surfaces and auto-locks the matching recipe when added.
      if (isMulti && parentKey) {
        const rawRecipeLabel = (
          it.foodSpec?.foodName ||
          it.recipeLabel ||
          itDisp.purpose ||
          it.name
        )
          .split('(')[0]
          .trim();
        const shortRecipe =
          rawRecipeLabel.length > 18 ? `${rawRecipeLabel.slice(0, 18)}…` : rawRecipeLabel;
        const baseName = it.machineName || label;
        const shortcutLabel =
          shortRecipe && shortRecipe !== baseName ? `${baseName} · ${shortRecipe}` : itDisp.name;
        const ioSummary = it.foodSpec
          ? `耗 ${it.foodSpec.massKgPerCycle} kg (${Math.round(it.foodSpec.kcalPerCycle).toLocaleString('en-US')} kcal) → 产 树液 ${it.outputs[0]?.amountPerCycle ?? 0} kg/周期`
          : buildBuildingIoSummary(it, itDisp.purpose);
        const itMatKeywords = [
          it.foodSpec?.foodName || '',
          it.foodSpec?.enFoodName || '',
          ...it.inputs.flatMap((inp) => {
            const m = ALL_MATERIAL_MAP[inp.materialId];
            return m ? [m.name, m.enName, m.id] : [inp.materialId];
          }),
          ...it.outputs.flatMap((out) => {
            const m = ALL_MATERIAL_MAP[out.materialId];
            return m ? [m.name, m.enName, m.id] : [out.materialId];
          }),
          ...(it.fuelOptions || []).flatMap((f) => {
            const m = ALL_MATERIAL_MAP[f.materialId];
            return m ? [f.label || '', m.name, m.enName, m.id] : [f.label || '', f.materialId];
          }),
        ].join(' ');

        searchRecipeShortcuts.push({
          value: `srch:bld:${it.id}`,
          label: shortcutLabel,
          badge: it.foodSpec
            ? `${itDisp.dlcShort} · ${it.foodSpec.kcalPerKg.toLocaleString('en-US')} kcal/kg`
            : itDisp.dlcShort,
          badgeColor: itDisp.dlcColor,
          rightTag: it.foodSpec
            ? `树液 ${it.outputs[0]?.amountPerCycle ?? 0} kg/c`
            : '自动带出配方',
          rightTagColor: 'var(--oni-oxygen)',
          subtitle: ioSummary,
          group: '匹配配方 · 自动带出',
          searchOnly: true,
          searchChildOfKey: parentKey,
          dedupeKey: `bld:${it.id}`,
          iconCategory: 'building',
          iconEntityId: it.machineGroup || it.id,
          iconKey: it.iconKey,
          accentColor: itDisp.dlcColor,
          searchText: `${shortcutLabel} ${baseName} ${itDisp.name} ${it.name} ${it.enName} ${it.id} ${it.recipeLabel || ''} ${itDisp.dlcShort} ${itDisp.purpose} ${it.modSubmodule || ''} ${itMatKeywords}`,
        });
      }

      // Emit searchOnly fuel shortcuts when a building supports selectable fuelOptions
      if (it.fuelOptions && it.fuelOptions.length > 1 && parentKey) {
        const baseName = isMulti ? it.machineName || label : itDisp.name;
        const rawRecipeLabel = isMulti
          ? (it.recipeLabel || itDisp.purpose || it.name).split('(')[0].trim()
          : '';
        for (const f of it.fuelOptions) {
          const fMat = ALL_MATERIAL_MAP[f.materialId];
          const fName = f.label || fMat?.name || f.materialId;
          const fuelShortcutLabel = rawRecipeLabel && rawRecipeLabel !== baseName
            ? `${baseName} · ${rawRecipeLabel} (${fName})`
            : `${baseName} · ${fName}燃料`;
          const fuelIo = `燃料 ${fName} ${f.amountPerCycle} kg/周期 · ${buildBuildingIoSummary(it, itDisp.purpose)}`;
          searchRecipeShortcuts.push({
            value: `srch:bld:${it.id}::${f.materialId}`,
            label: fuelShortcutLabel,
            badge: itDisp.dlcShort,
            badgeColor: itDisp.dlcColor,
            rightTag: `锁燃料 ${fName}`,
            rightTagColor: 'var(--oni-warm)',
            subtitle: fuelIo,
            group: '匹配配方 · 自动带出',
            searchOnly: true,
            searchChildOfKey: parentKey,
            dedupeKey: `bld:${it.id}::${f.materialId}`,
            iconCategory: 'building',
            iconEntityId: it.machineGroup || it.id,
            iconKey: it.iconKey,
            accentColor: itDisp.dlcColor,
            searchText: `${fuelShortcutLabel} ${fName} ${fMat?.enName || ''} ${f.materialId} ${it.name} ${it.enName} ${it.id}`,
          });
        }
      }
    }

    return {
      value: rep.id,
      label,
      badge: isMulti ? `${disp.dlcShort} · ${items.length}配方` : disp.dlcShort,
      badgeColor: disp.dlcColor,
      subtitle,
      group,
      dedupeKey: isMulti ? `bld_grp:${rep.machineGroup}` : `bld:${rep.id}`,
      searchParentKey: parentKey,
      primarySearchText: Array.from(primaryParts).filter(Boolean).join(' '),
      iconCategory: 'building',
      iconEntityId: rep.machineGroup || rep.id,
      iconKey: rep.iconKey,
      accentColor: disp.dlcColor,
      searchText: Array.from(searchParts).join(' '),
    };
  });

  return [...recOptions, ...searchRecipeShortcuts, ...baseOptions];
}

/**
 * Builds searchable EntityPicker options for switching sibling recipes on a multi-recipe
 * building card (including consolidated thermal phase-change groups).
 */
export function buildRecipeGroupPickerOptions(
  recipeGroup: BuildingRecipeGroupInfo,
): EntityPickerOption[] {
  return recipeGroup.options.map((opt) => {
    const b = opt.building;
    const disp = getBuildingDisplay(b);
    const fuelMatSet = new Set((b.fuelOptions || []).map((f) => f.materialId));
    const hasFuelOptions = Boolean(b.fuelOptions && b.fuelOptions.length > 1);
    const inSummaryParts = b.inputs
      .filter((i) => !(hasFuelOptions && fuelMatSet.has(i.materialId)))
      .map((i) => ALL_MATERIAL_MAP[i.materialId]?.name || i.materialId);
    if (hasFuelOptions) {
      inSummaryParts.push('可选燃料');
    }
    const inSummary = inSummaryParts.join(' + ');
    const outSummary = b.outputs
      .map((o) => ALL_MATERIAL_MAP[o.materialId]?.name || o.materialId)
      .join(' + ');
    const ioSummary =
      inSummary && outSummary
        ? `${inSummary} → ${outSummary}`
        : inSummary
          ? `消耗 ${inSummary}`
          : outSummary
            ? `产出 ${outSummary}`
            : disp.purpose;

    // Pick the most recognizable material icon for each recipe (input for thermal phase/generators, output for crafters)
    const iconMatId =
      b.category === 'thermal_phase' || b.powerW < 0
        ? b.inputs[0]?.materialId || b.outputs[0]?.materialId
        : b.outputs[0]?.materialId || b.inputs[0]?.materialId;
    const iconMat = iconMatId ? ALL_MATERIAL_MAP[iconMatId] : undefined;

    const powerTag =
      b.powerW < 0
        ? `发电 +${Math.abs(b.powerW)}W`
        : b.powerW > 0
          ? `${b.powerW}W`
          : b.category === 'thermal_phase'
            ? '相变'
            : '0W';

    const searchParts = [
      opt.recipeLabel,
      b.name,
      b.enName,
      b.id,
      disp.dlcShort,
      b.note || '',
      ...b.inputs.flatMap((i) => {
        const m = ALL_MATERIAL_MAP[i.materialId];
        return m ? [m.name, m.enName, m.id] : [i.materialId];
      }),
      ...(b.fuelOptions || []).flatMap((f) => {
        const m = ALL_MATERIAL_MAP[f.materialId];
        return m ? [f.label || '', m.name, m.enName, m.id] : [f.label || '', f.materialId];
      }),
      ...b.outputs.flatMap((o) => {
        const m = ALL_MATERIAL_MAP[o.materialId];
        return m ? [m.name, m.enName, m.id] : [o.materialId];
      }),
    ].join(' ');

    return {
      value: opt.buildingId,
      label: opt.recipeLabel,
      badge: `${disp.dlcShort} · ${powerTag}`,
      badgeColor: disp.dlcColor,
      subtitle: ioSummary,
      iconCategory: iconMat ? 'material' : 'building',
      iconEntityId: iconMat ? iconMat.id : b.machineGroup || b.id,
      iconKey: iconMat ? iconMat.iconKey : b.iconKey,
      accentColor: disp.dlcColor,
      searchText: searchParts,
    };
  });
}

function buildCritterDietSummary(c: CritterSpec, d: CritterDietOption): string {
  const inputStr = d.input
    ? `吃 ${getMatShortName(d.input.materialId)}`
    : d.livePlant
      ? `啃食 ${d.livePlant.plantName.split('(')[0].trim()}`
      : '无喂食消耗';
  const outNames = Array.from(
    new Set([
      ...d.outputs.filter((o) => o.amountPerCycle > 0).map((o) => getMatShortName(o.materialId)),
      ...(c.shearingOutputs || [])
        .filter((s) => s.amountPerCycle > 0)
        .map((s) => getMatShortName(s.materialId)),
    ]),
  ).slice(0, 3);
  return outNames.length > 0 ? `${inputStr} → 产 ${outNames.join('/')}` : inputStr;
}

function buildCritterRecommendations(
  critters: CritterSpec[],
  ctx: PickerRecommendationContext,
): EntityPickerOption[] {
  interface ScoredCritter {
    critter: CritterSpec;
    diet: CritterDietOption;
    isMultiDiet: boolean;
    rightTag: string;
    score: number;
    primaryKey: string;
    autoAlign?: PickerAutoAlignPlan;
  }

  const deficitCandidates: ScoredCritter[] = [];
  const availableCandidates: ScoredCritter[] = [];

  for (const c of critters) {
    const enabledDiets = c.diets.filter(
      (d) => !d.dlc || !ctx.enabledDlcs || ctx.enabledDlcs.includes(d.dlc),
    );
    const diets = enabledDiets.length > 0 ? enabledDiets : c.diets;
    const isMultiDiet = diets.length > 1;

    // Common non-diet per-1-critter output rates (tame & happy)
    const perCritterCommonOut: Record<string, number> = {};
    const singleMetrics = computeCritterEggAndSpaceMetrics(
      c,
      1,
      true,
      c.isAquatic,
      'hatch_meat',
      'natural',
      c.id === 'seaquine' ? 'sustain_milk' : undefined,
    );
    if (singleMetrics.meatKgPerCycle > 0) {
      perCritterCommonOut[singleMetrics.meatMaterialId] =
        (perCritterCommonOut[singleMetrics.meatMaterialId] || 0) + singleMetrics.meatKgPerCycle;
    }
    if (singleMetrics.eggShellKgPerCycle > 0) {
      perCritterCommonOut['egg_shell'] =
        (perCritterCommonOut['egg_shell'] || 0) + singleMetrics.eggShellKgPerCycle;
    }
    if (singleMetrics.rawEggKgPerCycle > 0) {
      perCritterCommonOut['raw_egg'] =
        (perCritterCommonOut['raw_egg'] || 0) + singleMetrics.rawEggKgPerCycle;
      perCritterCommonOut['omelette'] =
        (perCritterCommonOut['omelette'] || 0) + singleMetrics.rawEggKgPerCycle;
    }
    for (const sh of c.shearingOutputs || []) {
      if (c.id === 'seaquine' && sh.materialId === 'ovolene') {
        if (singleMetrics.seaquineOvoleneKgPerCycle > 0) {
          perCritterCommonOut['ovolene'] =
            (perCritterCommonOut['ovolene'] || 0) + singleMetrics.seaquineOvoleneKgPerCycle;
        }
        continue;
      }
      if (sh.amountPerCycle > 0) {
        perCritterCommonOut[sh.materialId] =
          (perCritterCommonOut[sh.materialId] || 0) + sh.amountPerCycle;
      }
    }

    // Group deficit matches per critter by matched output signature so same-output diets don't duplicate
    const bestDeficitBySig = new Map<string, ScoredCritter>();

    for (const d of diets) {
      const perCritterOut: Record<string, number> = { ...perCritterCommonOut };
      for (const out of d.outputs) {
        if (out.amountPerCycle > 0) {
          perCritterOut[out.materialId] = (perCritterOut[out.materialId] || 0) + out.amountPerCycle;
        }
      }

      // 1. Deficit producer match
      const matchedDeficits: Array<{
        matId: string;
        deficitAmt: number;
        perCritterRate: number;
        isDietDirect: boolean;
      }> = [];
      for (const [matId, rate] of Object.entries(perCritterOut)) {
        if (rate <= 1e-6) continue;
        const defAmt = ctx.deficitByMaterial[matId];
        if (!defAmt || defAmt <= FLOW_EPSILON) continue;
        if (d.input && d.input.materialId === matId) continue;
        const isDietDirect = d.outputs.some((o) => o.materialId === matId && o.amountPerCycle > 0);
        matchedDeficits.push({ matId, deficitAmt: defAmt, perCritterRate: rate, isDietDirect });
      }
      if (matchedDeficits.length > 0) {
        matchedDeficits.sort((a, b) => {
          if (a.isDietDirect !== b.isDietDirect) return a.isDietDirect ? -1 : 1;
          return b.deficitAmt - a.deficitAmt;
        });
        const lpId = resolveLivePlantId(d.livePlant);
        const feedAvailable =
          Boolean(d.input && (ctx.availableByMaterial[d.input.materialId] || 0) > FLOW_EPSILON) ||
          Boolean(lpId && ctx.plantedPlantIds?.has(lpId));
        const feedSurplus = Boolean(d.input && ctx.surplusMaterialIds?.has(d.input.materialId));
        const score =
          matchedDeficits.length * 1000 +
          matchedDeficits.filter((m) => m.isDietDirect).length * 250 +
          matchedDeficits.reduce((s, m) => s + Math.log10(1 + m.deficitAmt) * 120, 0) +
          (feedSurplus ? 320 : feedAvailable ? 200 : 0);

        const primary = matchedDeficits[0];
        const suggestedCount = Math.max(
          1,
          Math.min(96, Math.ceil(primary.deficitAmt / primary.perCritterRate - 1e-4)),
        );
        const autoAlign: PickerAutoAlignPlan = {
          kind: 'deficit',
          suggestedCount,
          summaryLabel: `${suggestedCount}只`,
        };

        const sig = matchedDeficits.map((m) => m.matId).sort().join(',');
        const candidate: ScoredCritter = {
          critter: c,
          diet: d,
          isMultiDiet,
          rightTag: `产 ${formatMatNames(matchedDeficits.map((m) => m.matId), 2)}`,
          score,
          primaryKey: `${c.id}::${primary.matId}`,
          autoAlign,
        };
        const prev = bestDeficitBySig.get(sig);
        if (!prev || candidate.score > prev.score) {
          bestDeficitBySig.set(sig, candidate);
        }
      }

      // 2. Available material or already-planted live plant consumer match
      const lpId = resolveLivePlantId(d.livePlant);
      const livePlantPlanted = Boolean(lpId && ctx.plantedPlantIds?.has(lpId));
      const directAvailAmt = d.input ? ctx.availableByMaterial[d.input.materialId] || 0 : 0;
      if (livePlantPlanted || directAvailAmt > FLOW_EPSILON) {
        const isSurplus = Boolean(d.input && ctx.surplusMaterialIds?.has(d.input.materialId));
        const score =
          (livePlantPlanted ? 1300 : 0) +
          (isSurplus ? 1200 : directAvailAmt > FLOW_EPSILON ? 600 : 0) +
          Math.log10(1 + directAvailAmt) * 80;
        const rightTag = livePlantPlanted
          ? `啃食 ${d.livePlant!.plantName.split('(')[0].trim()}`
          : `吃 ${getMatShortName(d.input!.materialId)}`;

        let suggestedCount = Math.max(
          1,
          Math.min(8, Math.floor(96 / Math.max(1, c.tilesPerCritter))),
        );
        if (livePlantPlanted && lpId && d.livePlant && d.livePlant.domesticPerCritter > 0) {
          const domEquiv = ctx.plantedDomesticEquivById?.[lpId] || 0;
          if (domEquiv > 0) {
            suggestedCount = Math.max(
              1,
              Math.min(96, Math.floor(domEquiv / d.livePlant.domesticPerCritter + 1e-4)),
            );
          }
        } else if (d.input && d.input.amountPerCycle > 1e-6) {
          const surplusAmt = ctx.surplusByMaterial?.[d.input.materialId];
          const targetAmt =
            surplusAmt && surplusAmt > FLOW_EPSILON ? surplusAmt : directAvailAmt;
          suggestedCount = Math.max(
            1,
            Math.min(96, Math.floor(targetAmt / d.input.amountPerCycle + 1e-4)),
          );
        }

        const autoAlign: PickerAutoAlignPlan = {
          kind: 'available',
          suggestedCount,
          summaryLabel: `${suggestedCount}只`,
        };

        availableCandidates.push({
          critter: c,
          diet: d,
          isMultiDiet,
          rightTag,
          score,
          primaryKey: `${c.id}::${d.id}`,
          autoAlign,
        });
      }
    }

    for (const best of bestDeficitBySig.values()) {
      deficitCandidates.push(best);
    }
  }

  const pickTop = (list: ScoredCritter[], maxPerCritter: number): ScoredCritter[] => {
    list.sort((a, b) => b.score - a.score);
    const out: ScoredCritter[] = [];
    const perCritter = new Map<string, number>();
    for (const item of list) {
      if (out.length >= MAX_RECOMMENDATIONS_PER_GROUP) break;
      const cnt = perCritter.get(item.critter.id) || 0;
      if (cnt >= maxPerCritter) continue;
      perCritter.set(item.critter.id, cnt + 1);
      out.push(item);
    }
    return out;
  };

  const topDeficits = pickTop(deficitCandidates, 2);
  const topAvailable = pickTop(availableCandidates, 2);

  const makeRecOption = (
    item: ScoredCritter,
    kind: 'deficit' | 'available',
  ): EntityPickerOption => {
    const { critter: c, diet: d, isMultiDiet } = item;
    const disp = getCritterDisplay(c);
    const shortDiet = d.label.split('(')[0].trim();
    const compactDiet = shortDiet.length > 14 ? `${shortDiet.slice(0, 14)}…` : shortDiet;
    const label = isMultiDiet ? `${disp.name} · ${compactDiet}` : disp.name;
    const summary = buildCritterDietSummary(c, d);
    const prefixParts: string[] = [];
    if (item.autoAlign) prefixParts.push(`自动对齐 ${item.autoAlign.summaryLabel}`);
    if (isMultiDiet) prefixParts.push('锁饲料');
    const subtitle =
      prefixParts.length > 0 ? `${prefixParts.join(' · ')} · ${summary}` : summary;
    const matKeywords = [
      d.label,
      d.input ? ALL_MATERIAL_MAP[d.input.materialId]?.name || d.input.materialId : '',
      d.livePlant ? `${d.livePlant.plantName} ${d.livePlant.enPlantName}` : '',
      ...d.outputs.map((o) => ALL_MATERIAL_MAP[o.materialId]?.name || o.materialId),
      ...(c.shearingOutputs || []).map((s) => ALL_MATERIAL_MAP[s.materialId]?.name || s.materialId),
    ].join(' ');
    const isDef = kind === 'deficit';
    return {
      value: `${isDef ? 'rec:def:crt:' : 'rec:avail:crt:'}${c.id}::${d.id}`,
      label,
      badge: disp.dlcShort,
      badgeColor: disp.dlcColor,
      rightTag: item.rightTag,
      rightTagColor: isDef ? 'var(--oni-heat)' : 'var(--oni-bio)',
      highlight: true,
      highlightTone: isDef ? 'heat' : 'bio',
      subtitle,
      group: isDef ? REC_GROUP_DEFICIT : REC_GROUP_AVAILABLE,
      groupShortLabel: isDef ? REC_SHORT_DEFICIT : REC_SHORT_AVAILABLE,
      groupTone: isDef ? 'heat' : 'bio',
      dedupeKey: isMultiDiet ? `crt:${c.id}::${d.id}` : `crt:${c.id}`,
      autoAlign: item.autoAlign,
      iconCategory: 'critter',
      iconEntityId: c.id,
      iconKey: c.iconKey,
      accentColor: disp.dlcColor,
      searchText: `${label} ${disp.name} ${c.name} ${c.enName} ${c.id} ${disp.dlcShort} ${disp.purpose} ${matKeywords} ${isDef ? '缺口 缺失生产源 补缺口' : '可用 现有原料'}`,
    };
  };

  return [
    ...topDeficits.map((item) => makeRecOption(item, 'deficit')),
    ...topAvailable.map((item) => makeRecOption(item, 'available')),
  ];
}

export function buildCritterPickerOptions(
  critters: CritterSpec[],
  context?: PickerRecommendationContext,
): EntityPickerOption[] {
  const recOptions = hasActiveContext(context)
    ? buildCritterRecommendations(critters, context!)
    : [];

  const searchDietShortcuts: EntityPickerOption[] = [];

  const baseOptions: EntityPickerOption[] = critters.map((c) => {
    const disp = getCritterDisplay(c);
    const isMultiDiet = c.diets.length > 1;
    const parentKey = isMultiDiet ? `crt:${c.id}` : undefined;
    const matKeywords = [
      ...c.diets.flatMap((d) => [
        d.label,
        d.input ? ALL_MATERIAL_MAP[d.input.materialId]?.name || d.input.materialId : '',
        d.livePlant ? `${d.livePlant.plantName} ${d.livePlant.enPlantName}` : '',
        ...d.outputs.map((o) => ALL_MATERIAL_MAP[o.materialId]?.name || o.materialId),
      ]),
      ...(c.shearingOutputs || []).map((s) => ALL_MATERIAL_MAP[s.materialId]?.name || s.materialId),
    ].join(' ');

    if (isMultiDiet && parentKey) {
      for (const d of c.diets) {
        const shortDiet = d.label.split('(')[0].trim();
        const compactDiet = shortDiet.length > 16 ? `${shortDiet.slice(0, 16)}…` : shortDiet;
        const dietMatKeywords = [
          d.label,
          d.input
            ? [
                ALL_MATERIAL_MAP[d.input.materialId]?.name || d.input.materialId,
                ALL_MATERIAL_MAP[d.input.materialId]?.enName || '',
                d.input.materialId,
              ].join(' ')
            : '',
          d.livePlant ? `${d.livePlant.plantName} ${d.livePlant.enPlantName}` : '',
          ...d.outputs.flatMap((o) => {
            const m = ALL_MATERIAL_MAP[o.materialId];
            return m ? [m.name, m.enName, m.id] : [o.materialId];
          }),
          ...(c.shearingOutputs || []).flatMap((s) => {
            const m = ALL_MATERIAL_MAP[s.materialId];
            return m ? [m.name, m.enName, m.id] : [s.materialId];
          }),
        ].join(' ');

        searchDietShortcuts.push({
          value: `srch:crt:${c.id}::${d.id}`,
          label: `${disp.name} · ${compactDiet}`,
          badge: disp.dlcShort,
          badgeColor: disp.dlcColor,
          rightTag: '自动带出食谱',
          rightTagColor: 'var(--oni-oxygen)',
          subtitle: buildCritterDietSummary(c, d),
          group: '匹配食谱 · 自动带出',
          searchOnly: true,
          searchChildOfKey: parentKey,
          dedupeKey: `crt:${c.id}::${d.id}`,
          iconCategory: 'critter',
          iconEntityId: c.id,
          iconKey: c.iconKey,
          accentColor: disp.dlcColor,
          searchText: `${disp.name} ${c.name} ${c.enName} ${c.id} ${disp.dlcShort} ${dietMatKeywords}`,
        });
      }
    }

    return {
      value: c.id,
      label: disp.name,
      badge: disp.dlcShort,
      badgeColor: disp.dlcColor,
      subtitle: disp.purpose,
      group: c.isAquatic ? '水生小动物' : '陆生 / 飞行小动物',
      dedupeKey: `crt:${c.id}`,
      searchParentKey: parentKey,
      primarySearchText: `${disp.name} ${c.name} ${c.enName} ${c.id}`,
      iconCategory: 'critter',
      iconEntityId: c.id,
      iconKey: c.iconKey,
      accentColor: disp.dlcColor,
      searchText: `${disp.name} ${c.name} ${c.enName} ${c.id} ${disp.dlcShort} ${disp.purpose} ${matKeywords}`,
    };
  });

  return [...recOptions, ...searchDietShortcuts, ...baseOptions];
}

function buildPlantRecommendations(
  plants: EcoConverterSpec[],
  ctx: PickerRecommendationContext,
): EntityPickerOption[] {
  interface ScoredPlant {
    plant: EcoConverterSpec;
    rightTag: string;
    score: number;
    autoAlign?: PickerAutoAlignPlan;
  }

  const deficitCandidates: ScoredPlant[] = [];
  const availableCandidates: ScoredPlant[] = [];

  for (const p of plants) {
    const wildOnly = isWildOnlyPlant(p.id);
    const yieldMult = wildOnly ? 0.25 : 1;

    // 1. Deficit producer or needed live plant for critters
    const liveCritters = ctx.neededLivePlants?.[p.id] || [];
    const matchedDeficits: Array<{ matId: string; deficitAmt: number; outPerPlant: number }> = [];
    for (const out of p.outputs) {
      if (out.amountPerCycle <= 0) continue;
      const defAmt = ctx.deficitByMaterial[out.materialId];
      if (!defAmt || defAmt <= FLOW_EPSILON) continue;
      matchedDeficits.push({
        matId: out.materialId,
        deficitAmt: defAmt,
        outPerPlant: out.amountPerCycle * yieldMult,
      });
    }

    if (liveCritters.length > 0 || matchedDeficits.length > 0) {
      matchedDeficits.sort((a, b) => b.deficitAmt - a.deficitAmt);
      const inputsReady = p.inputs.filter(
        (i) => i.amountPerCycle > 0 && (ctx.availableByMaterial[i.materialId] || 0) > FLOW_EPSILON,
      ).length;
      const score =
        liveCritters.length * 2200 +
        matchedDeficits.length * 1000 +
        matchedDeficits.reduce((s, m) => s + Math.log10(1 + m.deficitAmt) * 120, 0) +
        inputsReady * 150;
      const rightTag =
        liveCritters.length > 0
          ? `供 ${liveCritters.slice(0, 2).join('、')} 啃食`
          : `产 ${formatMatNames(matchedDeficits.map((m) => m.matId), 2)}`;

      let suggestedCount = 4;
      if (liveCritters.length > 0) {
        const shortfall = ctx.neededLivePlantShortfall?.[p.id] || 1;
        suggestedCount = Math.max(1, Math.min(200, Math.ceil(shortfall * (wildOnly ? 4 : 1))));
      } else if (matchedDeficits.length > 0 && matchedDeficits[0].outPerPlant > 1e-6) {
        suggestedCount = Math.max(
          1,
          Math.min(200, Math.ceil(matchedDeficits[0].deficitAmt / matchedDeficits[0].outPerPlant - 1e-4)),
        );
      }

      deficitCandidates.push({
        plant: p,
        rightTag,
        score,
        autoAlign: {
          kind: 'deficit',
          suggestedCount,
          summaryLabel: `${suggestedCount}株`,
        },
      });
    }

    // 2. Consumes available fertilizer / irrigation / gas
    const activeInputs = p.inputs.filter((i) => i.amountPerCycle > 0);
    const matchedAvail: Array<{
      matId: string;
      availAmt: number;
      targetAmt: number;
      inPerPlant: number;
      isSurplus: boolean;
    }> = [];
    for (const inp of activeInputs) {
      const availAmt = ctx.availableByMaterial[inp.materialId];
      if (!availAmt || availAmt <= FLOW_EPSILON) continue;
      const surplusAmt = ctx.surplusByMaterial?.[inp.materialId];
      matchedAvail.push({
        matId: inp.materialId,
        availAmt,
        targetAmt: surplusAmt && surplusAmt > FLOW_EPSILON ? surplusAmt : availAmt,
        inPerPlant: inp.amountPerCycle,
        isSurplus: Boolean(ctx.surplusMaterialIds?.has(inp.materialId)),
      });
    }
    if (matchedAvail.length > 0) {
      matchedAvail.sort((a, b) => {
        if (a.isSurplus !== b.isSurplus) return a.isSurplus ? -1 : 1;
        return b.targetAmt - a.targetAmt;
      });
      const surplusCount = matchedAvail.filter((m) => m.isSurplus).length;
      const allReady = activeInputs.length > 0 && matchedAvail.length === activeInputs.length;
      const score =
        surplusCount * 1200 +
        matchedAvail.length * 500 +
        (allReady ? 350 : 0) +
        matchedAvail.reduce((s, m) => s + Math.log10(1 + m.availAmt) * 80, 0);

      const primary = matchedAvail[0];
      const suggestedCount = wildOnly
        ? 4
        : Math.max(
            1,
            Math.min(200, Math.floor(primary.targetAmt / primary.inPerPlant + 1e-4)),
          );

      availableCandidates.push({
        plant: p,
        rightTag: `耗 ${formatMatNames(matchedAvail.map((m) => m.matId), 2)}`,
        score,
        autoAlign: {
          kind: 'available',
          suggestedCount,
          summaryLabel: `${suggestedCount}株`,
        },
      });
    }
  }

  deficitCandidates.sort((a, b) => b.score - a.score);
  availableCandidates.sort((a, b) => b.score - a.score);

  const makeRecOption = (
    item: ScoredPlant,
    kind: 'deficit' | 'available',
  ): EntityPickerOption => {
    const p = item.plant;
    const disp = getPlantDisplay(p);
    const matKeywords = [
      ...p.inputs.map((i) => ALL_MATERIAL_MAP[i.materialId]?.name || i.materialId),
      ...p.outputs.map((o) => ALL_MATERIAL_MAP[o.materialId]?.name || o.materialId),
    ].join(' ');
    const isDef = kind === 'deficit';
    const subtitle = item.autoAlign
      ? `自动对齐 ${item.autoAlign.summaryLabel} · ${disp.purpose}`
      : disp.purpose;
    return {
      value: `${isDef ? 'rec:def:plt:' : 'rec:avail:plt:'}${p.id}`,
      label: disp.name,
      badge: disp.dlcShort,
      badgeColor: disp.dlcColor,
      rightTag: item.rightTag,
      rightTagColor: isDef ? 'var(--oni-heat)' : 'var(--oni-bio)',
      highlight: true,
      highlightTone: isDef ? 'heat' : 'bio',
      subtitle,
      group: isDef ? REC_GROUP_DEFICIT : REC_GROUP_AVAILABLE,
      groupShortLabel: isDef ? REC_SHORT_DEFICIT : REC_SHORT_AVAILABLE,
      groupTone: isDef ? 'heat' : 'bio',
      dedupeKey: `plt:${p.id}`,
      autoAlign: item.autoAlign,
      iconCategory: 'plant',
      iconEntityId: p.id,
      iconKey: p.iconKey,
      accentColor: disp.dlcColor,
      searchText: `${disp.name} ${p.name} ${p.enName} ${p.id} ${disp.dlcShort} ${disp.purpose} ${matKeywords} ${item.rightTag} ${isDef ? '缺口 缺失生产源 补缺口' : '可用 现有原料'}`,
    };
  };

  return [
    ...deficitCandidates
      .slice(0, MAX_RECOMMENDATIONS_PER_GROUP)
      .map((item) => makeRecOption(item, 'deficit')),
    ...availableCandidates
      .slice(0, MAX_RECOMMENDATIONS_PER_GROUP)
      .map((item) => makeRecOption(item, 'available')),
  ];
}

export function buildPlantPickerOptions(
  plants: EcoConverterSpec[],
  context?: PickerRecommendationContext,
): EntityPickerOption[] {
  const recOptions = hasActiveContext(context)
    ? buildPlantRecommendations(plants, context!)
    : [];

  const baseOptions: EntityPickerOption[] = plants.map((p) => {
    const disp = getPlantDisplay(p);
    const matKeywords = [
      ...p.inputs.map((i) => ALL_MATERIAL_MAP[i.materialId]?.name || i.materialId),
      ...p.outputs.map((o) => ALL_MATERIAL_MAP[o.materialId]?.name || o.materialId),
    ].join(' ');
    return {
      value: p.id,
      label: disp.name,
      badge: disp.dlcShort,
      badgeColor: disp.dlcColor,
      subtitle: disp.purpose,
      group: recOptions.length > 0 ? '全部植物' : undefined,
      dedupeKey: `plt:${p.id}`,
      iconCategory: 'plant',
      iconEntityId: p.id,
      iconKey: p.iconKey,
      accentColor: disp.dlcColor,
      searchText: `${disp.name} ${p.name} ${p.enName} ${p.id} ${disp.dlcShort} ${disp.purpose} ${matKeywords}`,
    };
  });

  return [...recOptions, ...baseOptions];
}

export function buildGeyserPickerOptions(
  wikiGeysers: GeyserSpec[],
  analyzedGeysers: GeyserInstance[] = [],
  prefixValues = false,
): EntityPickerOption[] {
  const result: EntityPickerOption[] = [];

  if (prefixValues && analyzedGeysers.length > 0) {
    for (const ag of analyzedGeysers) {
      const spec = ALL_GEYSER_MAP[ag.geyserId];
      const m = calculateGeyserMetrics(ag);
      const outMat = spec ? ALL_MATERIAL_MAP[spec.outputMaterialId]?.name || spec.outputMaterialId : '';
      result.push({
        value: `user:${ag.instanceId}`,
        label: ag.customLabel,
        badge: '已分析',
        badgeColor: 'var(--oni-oxygen)',
        subtitle: m
          ? `${m.overallAvgGs.toFixed(0)} g/s · ${outMat}${m.geotunerCount > 0 ? ` · 调谐×${m.geotunerCount}` : ''}`
          : outMat,
        group: '已分析的间歇泉',
        iconCategory: 'geyser',
        iconEntityId: ag.geyserId,
        iconKey: spec?.iconKey,
        accentColor: 'var(--oni-oxygen)',
        searchText: `${ag.customLabel} ${spec?.name || ''} ${spec?.enName || ''} ${outMat} 已分析`,
      });
    }
  }

  for (const g of wikiGeysers) {
    const disp = getGeyserDisplay(g);
    const outMat = ALL_MATERIAL_MAP[g.outputMaterialId]?.name || g.outputMaterialId;
    result.push({
      value: prefixValues ? `wiki:${g.id}` : g.id,
      label: disp.name,
      badge: disp.dlcShort,
      badgeColor: disp.dlcColor,
      subtitle: disp.purpose,
      group: prefixValues && analyzedGeysers.length > 0 ? 'Wiki 标准间歇泉与火山' : undefined,
      iconCategory: 'geyser',
      iconEntityId: g.id,
      iconKey: g.iconKey,
      accentColor: disp.dlcColor,
      searchText: `${disp.name} ${g.name} ${g.enName} ${g.id} ${disp.dlcShort} ${disp.purpose} ${outMat}`,
    });
  }

  return result;
}

const MATERIAL_STATE_GROUP: Record<MaterialItem['state'], string> = {
  gas: '气体',
  liquid: '液体',
  solid: '固体 / 矿石 / 食物',
  special: '特殊 / 能源',
};

export function buildMaterialPickerOptions(
  materials: MaterialItem[],
  searchIndexById?: Record<string, string>,
): EntityPickerOption[] {
  return materials.map((m) => {
    const group = MATERIAL_STATE_GROUP[m.state] || '物质';
    const extraSearch = searchIndexById?.[m.id] || '';
    return {
      value: m.id,
      label: m.name,
      badge: group.split(' ')[0],
      badgeColor: 'var(--oni-oxygen)',
      subtitle: m.enName,
      group,
      iconCategory: 'material',
      iconEntityId: m.id,
      iconKey: m.iconKey,
      accentColor: 'var(--oni-oxygen)',
      searchText: `${m.name} ${m.enName} ${m.id} ${group} ${m.note || ''} ${extraSearch}`,
    };
  });
}

const WIKI_NODE_GROUP_META: Record<
  WikiGraphNode['type'],
  { label: string; iconCategory: EntityIconCategory; color: string }
> = {
  building: { label: '机器建筑', iconCategory: 'building', color: 'var(--oni-power)' },
  critter: { label: '养殖动物', iconCategory: 'critter', color: 'var(--oni-bio)' },
  plant: { label: '种植植物', iconCategory: 'plant', color: 'var(--oni-teal)' },
  geyser: { label: '间歇泉 / 火山', iconCategory: 'geyser', color: 'var(--oni-mod)' },
  material: { label: '物质 / 矿石', iconCategory: 'material', color: 'var(--oni-oxygen)' },
};

export function buildWikiNodePickerOptions(
  nodes: WikiGraphNode[],
  buildingMap?: Record<string, BuildingRecipe>,
): EntityPickerOption[] {
  return nodes.map((n) => {
    const typeMeta = WIKI_NODE_GROUP_META[n.type];
    const dlcMeta = getDlcMeta(n.dlc);
    const rawId = n.id.includes(':') ? n.id.slice(n.id.indexOf(':') + 1) : n.id;
    const bld = n.type === 'building' && buildingMap ? buildingMap[rawId] : undefined;
    return {
      value: n.id,
      label: n.label,
      badge: dlcMeta.short,
      badgeColor: dlcMeta.color,
      subtitle: n.wikiNote || n.enLabel,
      group: typeMeta.label,
      iconCategory: typeMeta.iconCategory,
      iconEntityId: bld?.machineGroup || rawId,
      iconKey: bld?.iconKey,
      accentColor: typeMeta.color,
      searchText: `${n.label} ${n.enLabel} ${n.id} ${dlcMeta.short} ${typeMeta.label} ${n.wikiNote || ''}`,
    };
  });
}
