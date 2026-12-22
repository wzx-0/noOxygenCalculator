import {
  ALL_BUILDING_MAP,
  getActiveBuildings,
  getActiveMaterialMap,
  getDlcCatalogKey,
  isIndustrialRevEnabled,
} from '../data/activeCatalog';
import { getAllLoadedContentPacks } from '../data/contentPackRegistry';
import { CRITTERS, CRITTER_MAP } from '../data/critters';
import { getPlantOutputMultiplier, isWildOnlyPlant } from '../data/envSpecs';
import { WIKI_PLANTS, WIKI_PLANT_MAP } from '../data/plants';
import { type FoodEnergySpec, SHARED_CATALOG } from '../data/sharedCatalog';
import {
  BuildingEntry,
  DlcId,
  EggOutputMode,
  ModuleCritterItem,
  ModulePlantItem,
  ResourceFlow,
} from '../types/oni';
import {
  LIVE_PREY_GROUP_META,
  computeCritterEggAndSpaceMetrics,
  getCritterLivePreyKcalPerHead,
  getLivePreyVirtualMaterialId,
  isStochasticBuilding,
  isStochasticFlow,
  parseLivePreyGroupFromMaterialId,
} from './calculations';
import type { LivePreyGroup } from '../types/oni';

export type ProducerKind = 'building' | 'critter' | 'plant';
export type { FoodEnergySpec };

/**
 * Food energy metadata loaded from SSOT (shared/catalog.json -> core-catalog.json).
 */
export const FOOD_ENERGY_BY_MATERIAL: Record<string, FoodEnergySpec> =
  SHARED_CATALOG.foodEnergyByMaterial || {};

export function getFoodEnergySpec(materialId: string): FoodEnergySpec | null {
  return FOOD_ENERGY_BY_MATERIAL[materialId] || null;
}

export interface ProducerCandidate {
  /** Unique key e.g. "bld:electrolyzer", "crt:stone_hatch:igneous", "crt:pacu:algae_pacu:egg", "plt:plant_clampum" */
  key: string;
  kind: ProducerKind;
  entityId: string;
  dietId?: string;
  /** Egg handling mode applied when converting critter candidates into module entries */
  eggMode?: EggOutputMode;
  dlc: DlcId;
  label: string;
  /** Clean display title without bracket prefix for icon-based pickers */
  displayName?: string;
  /** Concise mode/route note for picker subtitle */
  routeTag?: string;
  /** Unified icon key for EntityIcon */
  iconKey?: string;
  unitLabel: '台' | '只' | '株';
  /** Amount of the queried output material produced per 1 unit per cycle */
  outputPerUnitPerCycle: number;
  /** All inputs per 1 unit per cycle */
  inputsPerUnit: ResourceFlow[];
  /** All outputs per 1 unit per cycle */
  outputsPerUnit: ResourceFlow[];
  powerW: number;
  heatKdtu: number;
  tilesPerCritter?: number;
  isWildOnly?: boolean;
  /** True when the candidate produces probabilistic/range mining outputs (reverse solver always uses expected yield) */
  isStochastic?: boolean;
  /** Ranking hint (lower = preferred default) */
  priority: number;
}

export interface ReverseChainStep {
  stepId: string;
  depth: number;
  materialId: string;
  requiredPerCycle: number;
  selectedKey: string; // '__external__' or ProducerCandidate.key
  selectedProducer: ProducerCandidate | null;
  candidates: ProducerCandidate[];
  exactUnits: number;
  appliedUnits: number;
  /** Suggested operating uptime% when a building is rounded up above exactUnits */
  suggestedUptimePercent?: number;
  actualOutputPerCycle: number;
  stoppedReason?: 'external' | 'max_depth' | 'cycle_guard' | 'no_producer';
}

export interface AggregatedProducerUnit {
  candidate: ProducerCandidate;
  exactUnits: number;
  appliedUnits: number;
  suggestedUptimePercent?: number;
}

export interface ReverseLoopFeedbackRow {
  materialId: string;
  /** Feedback loop ratio: cycle demand fed back / ancestor demand (>0) */
  feedbackRatio: number;
  /** Multiplier 1 / (1 - r) when 0 < r < 0.98, else 1 */
  amplificationFactor: number;
  /** Amount cycled internally per cycle */
  cycledPerCycle: number;
  /** True when r >= 0.98 (self-sustaining or positive-gain loop) */
  selfSustaining: boolean;
}

export interface ReverseBalanceResult {
  targetMaterialId: string;
  targetAmountPerCycle: number;
  maxDepth: number;
  roundUp: boolean;
  amplifyClosedLoop?: boolean;
  closedLoopMultiplier?: number;
  steps: ReverseChainStep[];
  aggregatedUnits: AggregatedProducerUnit[];
  externalInputs: Array<{ materialId: string; amountPerCycle: number }>;
  netOutputs: Array<{ materialId: string; amountPerCycle: number }>;
  loopFeedbackRows: ReverseLoopFeedbackRow[];
  netPowerW: number;
  netHeatKdtu: number;
  totalCritterTiles: number;
}

const PREFERRED_PRODUCER_BY_MATERIAL: Record<string, string> =
  SHARED_CATALOG.preferredProducers || {};

/** Raw earth/geyser/base resources that usually stop recursion unless overridden */
const NATURAL_LEAF_MATERIALS = new Set<string>(
  SHARED_CATALOG.naturalLeafMaterials || [
    'water',
    'polluted_water',
    'salt_water',
    'brine',
    'polluted_brine',
    'sandstone',
    'igneous_rock',
    'granite',
    'sedimentary_rock',
    'abyssalite',
    'iron_ore',
    'copper_ore',
    'gold_amalgam',
    'aluminum_ore',
    'cobalt_ore',
    'wolframite',
    'uranium_ore',
    'cinnabar_ore',
    'nickel_ore',
    'graphite',
    'niobium',
    'regolith',
    'snow',
    'ice',
    'dirt',
    'carbon_dioxide',
    'chlorine',
    'natural_gas',
    'sulfur',
  ],
);

const PRODUCER_INDEX_CACHE = new Map<string, Map<string, ProducerCandidate[]>>();

export function buildProducerIndex(
  enabledDlcs: DlcId[],
  options?: { autoHeatOmelette?: boolean },
): Map<string, ProducerCandidate[]> {
  const autoHeatOmelette = Boolean(options?.autoHeatOmelette);
  const cacheKey = `${getDlcCatalogKey(enabledDlcs)}|${autoHeatOmelette ? '1' : '0'}`;
  const cached = PRODUCER_INDEX_CACHE.get(cacheKey);
  if (cached) return cached;

  const index = new Map<string, ProducerCandidate[]>();

  const pushCandidate = (materialId: string, cand: ProducerCandidate) => {
    if (cand.outputPerUnitPerCycle <= 0) return;
    const list = index.get(materialId) || [];
    list.push(cand);
    index.set(materialId, list);
  };

  // 1. Buildings (at 100% uptime, no support buff baseline)
  const activeBuildings = getActiveBuildings(enabledDlcs);
  const irOn = isIndustrialRevEnabled(enabledDlcs);
  const packOverrides: Record<string, string> = {};
  for (const pack of getAllLoadedContentPacks()) {
    if (pack.packId === 'industrial_rev' && !irOn) continue;
    Object.assign(packOverrides, pack.preferredProducerOverrides || {});
  }
  const getPreferredKey = (matId: string): string | undefined =>
    packOverrides[matId] || PREFERRED_PRODUCER_BY_MATERIAL[matId];

  for (const b of activeBuildings) {
    if (!enabledDlcs.includes(b.dlc)) continue;
    if (b.outputs.length === 0) continue;
    // Egg Cracker has zero modeled inputs in catalog; raw_egg must be backed by real egg-laying critters
    if (b.id === 'egg_cracker') continue;
    const isStochastic = isStochasticBuilding(b);
    for (const out of b.outputs) {
      if (out.amountPerCycle <= 0) continue;
      const key = `bld:${b.id}`;
      const isPreferred = getPreferredKey(out.materialId) === key;
      const isThermal = b.category === 'thermal_phase';
      const outIsStochastic = isStochasticFlow(out);
      const routeTag = outIsStochastic
        ? '随机产出 · 按期望反推'
        : isStochastic
          ? '含随机伴生 · 期望口径'
          : b.vanillaOverrideSummary
            ? '工业革命改版'
            : undefined;
      pushCandidate(out.materialId, {
        key,
        kind: 'building',
        entityId: b.id,
        dlc: b.dlc,
        label: `[建筑] ${b.name}${outIsStochastic ? ' (随机期望)' : b.vanillaOverrideSummary ? ' (工业革命改版)' : ''}`,
        displayName: b.name,
        routeTag,
        iconKey: b.iconKey,
        unitLabel: '台',
        outputPerUnitPerCycle: out.amountPerCycle,
        inputsPerUnit: b.inputs,
        outputsPerUnit: b.outputs,
        powerW: b.powerW,
        heatKdtu: b.heatKdtu,
        isStochastic: outIsStochastic || isStochastic,
        priority: isPreferred ? 0 : isThermal ? 25 : outIsStochastic ? 16 : 10,
      });
    }
  }

  // Build SSOT mapping of prey critterId -> compatible LivePreyGroup[] from catalog plants & critters
  const preyGroupsByCritter = new Map<string, Set<LivePreyGroup>>();
  const registerPreySpec = (lp?: { preyGroup: LivePreyGroup; compatiblePreyIds: string[] }) => {
    if (!lp) return;
    for (const pid of lp.compatiblePreyIds) {
      let set = preyGroupsByCritter.get(pid);
      if (!set) {
        set = new Set<LivePreyGroup>();
        preyGroupsByCritter.set(pid, set);
      }
      set.add(lp.preyGroup);
    }
  };
  for (const p of WIKI_PLANTS) registerPreySpec(p.livePrey);
  for (const c of CRITTERS) {
    for (const d of c.diets) registerPreySpec(d.livePrey);
  }

  // 2. Plants (domestic 1.0x or wild_only natural yield)
  for (const p of WIKI_PLANTS) {
    if (!enabledDlcs.includes(p.dlc)) continue;
    if (p.outputs.length === 0) continue;
    const wildOnly = isWildOnlyPlant(p.id);
    const mult = getPlantOutputMultiplier(p.id, wildOnly);
    const effectiveInputs: ResourceFlow[] = wildOnly ? [] : [...p.inputs];
    if (p.livePrey && p.livePrey.amountPerCycle > 0) {
      effectiveInputs.push({
        materialId: getLivePreyVirtualMaterialId(p.livePrey.preyGroup),
        amountPerCycle: p.livePrey.amountPerCycle * mult,
      });
    }
    const effectiveOutputs = p.outputs.map((o) => ({
      materialId: o.materialId,
      amountPerCycle: o.amountPerCycle * mult,
    }));
    const cleanPlantName = p.name.split('(')[0].trim();

    for (const out of effectiveOutputs) {
      if (out.amountPerCycle <= 0) continue;
      const key = `plt:${p.id}`;
      const isPreferred = getPreferredKey(out.materialId) === key;
      pushCandidate(out.materialId, {
        key,
        kind: 'plant',
        entityId: p.id,
        dlc: p.dlc,
        label: `[植物] ${cleanPlantName}${wildOnly ? ' (仅野生)' : ''}`,
        displayName: cleanPlantName,
        routeTag: wildOnly ? '仅野生种植' : '人工栽培',
        iconKey: p.iconKey,
        unitLabel: '株',
        outputPerUnitPerCycle: out.amountPerCycle,
        inputsPerUnit: effectiveInputs,
        outputsPerUnit: effectiveOutputs,
        powerW: 0,
        heatKdtu: 0,
        isWildOnly: wildOnly,
        priority: isPreferred ? 0 : wildOnly ? 45 : 18,
      });
    }
  }

  // 3. Critters (tame & happy baseline, per diet)
  for (const c of CRITTERS) {
    if (!enabledDlcs.includes(c.dlc)) continue;
    const meatMetrics = computeCritterEggAndSpaceMetrics(c, 1, true, c.isAquatic, 'hatch_meat');
    const livePreyMetrics =
      c.eggsPerCycleHappy > 0
        ? computeCritterEggAndSpaceMetrics(c, 1, true, c.isAquatic, 'hatch_live_prey')
        : null;
    const eggMetrics =
      c.eggsPerCycleHappy > 0
        ? computeCritterEggAndSpaceMetrics(c, 1, true, c.isAquatic, 'crack_grill_omelette')
        : null;
    const binHeatMetrics =
      c.eggsPerCycleHappy > 0
        ? computeCritterEggAndSpaceMetrics(c, 1, true, c.isAquatic, 'bin_heat_omelette')
        : null;
    const autoHeatMetrics = autoHeatOmelette ? binHeatMetrics : null;
    const compatibleGroups = preyGroupsByCritter.get(c.id);

    for (const diet of c.diets) {
      const inputs: ResourceFlow[] = [];
      if (diet.input && diet.input.amountPerCycle > 0) {
        inputs.push({ materialId: diet.input.materialId, amountPerCycle: diet.input.amountPerCycle });
      }
      if (diet.livePrey && diet.livePrey.amountPerCycle > 0) {
        inputs.push({
          materialId: getLivePreyVirtualMaterialId(diet.livePrey.preyGroup),
          amountPerCycle: diet.livePrey.amountPerCycle,
        });
      }
      if (diet.livePlant?.plantFertilizer) {
        inputs.push({
          materialId: diet.livePlant.plantFertilizer.materialId,
          amountPerCycle:
            diet.livePlant.plantFertilizer.amountPerCycle * diet.livePlant.domesticPerCritter,
        });
      }

      const dietShort = diet.label.split('(')[0].trim();

      const buildBaseOutMap = (m: typeof meatMetrics) => {
        const map = new Map<string, number>();
        const addOut = (matId: string, amt: number) => {
          if (amt <= 0) return;
          map.set(matId, (map.get(matId) || 0) + amt);
        };
        for (const o of diet.outputs) addOut(o.materialId, o.amountPerCycle);
        for (const sh of c.shearingOutputs || []) {
          if (c.id === 'seaquine' && sh.materialId === 'ovolene') {
            if (m.seaquineOvoleneKgPerCycle > 0) addOut('ovolene', m.seaquineOvoleneKgPerCycle);
          } else {
            addOut(sh.materialId, sh.amountPerCycle);
          }
        }
        for (const drop of m.deathDropOutputs) {
          if (drop.amountPerCycle > 0) addOut(drop.materialId, drop.amountPerCycle);
        }
        return { map, addOut };
      };

      // 3a. Standard hatch-for-meat ranching candidates
      const { map: meatOutMap, addOut: addMeatOut } = buildBaseOutMap(meatMetrics);
      if (meatMetrics.meatKgPerCycle > 0) {
        addMeatOut(meatMetrics.meatMaterialId, meatMetrics.meatKgPerCycle);
      }
      if (meatMetrics.eggShellKgPerCycle > 0) {
        addMeatOut('egg_shell', meatMetrics.eggShellKgPerCycle);
      }
      const meatOutputs: ResourceFlow[] = Array.from(meatOutMap.entries()).map(
        ([materialId, amountPerCycle]) => ({
          materialId,
          amountPerCycle,
        }),
      );

      for (const out of meatOutputs) {
        const key = `crt:${c.id}:${diet.id}`;
        const isPreferred = getPreferredKey(out.materialId) === key;
        pushCandidate(out.materialId, {
          key,
          kind: 'critter',
          entityId: c.id,
          dietId: diet.id,
          eggMode: 'hatch_meat',
          dlc: c.dlc,
          label: `[动物] ${c.name} · ${dietShort}`,
          displayName: c.name,
          routeTag: dietShort,
          iconKey: c.iconKey,
          unitLabel: '只',
          outputPerUnitPerCycle: out.amountPerCycle,
          inputsPerUnit: inputs,
          outputsPerUnit: meatOutputs,
          powerW: 0,
          heatKdtu: 0,
          tilesPerCritter: c.tilesPerCritter,
          priority: isPreferred ? 0 : 22,
        });
      }

      // 3b. Dedicated egg-laying candidates for raw_egg (used by Mushroom Quiche, Omelette, etc.)
      if (eggMetrics && eggMetrics.rawEggKgPerCycle > 1e-4) {
        const { map: eggOutMap, addOut: addEggOut } = buildBaseOutMap(eggMetrics);
        addEggOut('raw_egg', eggMetrics.rawEggKgPerCycle);
        if (eggMetrics.eggShellKgPerCycle > 0) {
          addEggOut('egg_shell', eggMetrics.eggShellKgPerCycle);
        }
        for (const bonus of eggMetrics.crackBonusOutputs) {
          if (bonus.amountPerCycle > 0) {
            addEggOut(bonus.materialId, bonus.amountPerCycle);
          }
        }
        if (eggMetrics.meatKgPerCycle > 0) {
          addEggOut(eggMetrics.meatMaterialId, eggMetrics.meatKgPerCycle);
        }
        const eggOutputs: ResourceFlow[] = Array.from(eggOutMap.entries()).map(
          ([materialId, amountPerCycle]) => ({
            materialId,
            amountPerCycle,
          }),
        );
        const eggKey = `crt:${c.id}:${diet.id}:egg`;
        const isPreferredEgg = getPreferredKey('raw_egg') === eggKey;
        pushCandidate('raw_egg', {
          key: eggKey,
          kind: 'critter',
          entityId: c.id,
          dietId: diet.id,
          eggMode: 'crack_grill_omelette',
          dlc: c.dlc,
          label: `[动物产蛋] ${c.name} · ${dietShort}`,
          displayName: c.name,
          routeTag: `${dietShort} · 敲蛋产蛋液`,
          iconKey: c.iconKey,
          unitLabel: '只',
          outputPerUnitPerCycle: eggMetrics.rawEggKgPerCycle,
          inputsPerUnit: inputs,
          outputsPerUnit: eggOutputs,
          powerW: 0,
          heatKdtu: 0,
          tilesPerCritter: c.tilesPerCritter,
          priority: isPreferredEgg ? 0 : 14,
        });
      }

      // 3b-2. Dedicated bin-heat inactivation Omelette candidates (used by Mushroom Quiche Omelette route & direct omelette target)
      if (binHeatMetrics && binHeatMetrics.rawEggKgPerCycle > 1e-4) {
        const { map: omOutMap, addOut: addOmOut } = buildBaseOutMap(binHeatMetrics);
        addOmOut('omelette', binHeatMetrics.rawEggKgPerCycle);
        if (binHeatMetrics.eggShellKgPerCycle > 0) {
          addOmOut('egg_shell', binHeatMetrics.eggShellKgPerCycle);
        }
        if (binHeatMetrics.meatKgPerCycle > 0) {
          addOmOut(binHeatMetrics.meatMaterialId, binHeatMetrics.meatKgPerCycle);
        }
        const omOutputs: ResourceFlow[] = Array.from(omOutMap.entries()).map(
          ([materialId, amountPerCycle]) => ({
            materialId,
            amountPerCycle,
          }),
        );
        const omKey = `crt:${c.id}:${diet.id}:omelette`;
        const isPreferredOm = getPreferredKey('omelette') === omKey;
        pushCandidate('omelette', {
          key: omKey,
          kind: 'critter',
          entityId: c.id,
          dietId: diet.id,
          eggMode: 'bin_heat_omelette',
          dlc: c.dlc,
          label: `[热室煎蛋] ${c.name} · ${dietShort}`,
          displayName: c.name,
          routeTag: `${dietShort} · 产蛋失活加热 (>70.85°C 免烤炉)`,
          iconKey: c.iconKey,
          unitLabel: '只',
          outputPerUnitPerCycle: binHeatMetrics.rawEggKgPerCycle,
          inputsPerUnit: inputs,
          outputsPerUnit: omOutputs,
          powerW: 0,
          heatKdtu: 0,
          tilesPerCritter: c.tilesPerCritter,
          priority: isPreferredOm ? 0 : 12,
        });
      }

      // 3c. Auto-heated Omelette candidates (>71.1°C thermal room, 0W no Electric Grill)
      if (autoHeatMetrics && autoHeatMetrics.autoHeatedOmeletteKcalPerCycle > 1e-4) {
        const { map: heatOutMap, addOut: addHeatOut } = buildBaseOutMap(autoHeatMetrics);
        addHeatOut('food_kcal', autoHeatMetrics.autoHeatedOmeletteKcalPerCycle);
        if (autoHeatMetrics.eggShellKgPerCycle > 0) {
          addHeatOut('egg_shell', autoHeatMetrics.eggShellKgPerCycle);
        }
        if (autoHeatMetrics.meatKgPerCycle > 0) {
          addHeatOut(autoHeatMetrics.meatMaterialId, autoHeatMetrics.meatKgPerCycle);
        }
        const heatOutputs: ResourceFlow[] = Array.from(heatOutMap.entries()).map(
          ([materialId, amountPerCycle]) => ({
            materialId,
            amountPerCycle,
          }),
        );
        const autoKey = `crt:${c.id}:${diet.id}:auto_omelette`;
        const isPreferredAuto = getPreferredKey('raw_egg') === `crt:${c.id}:${diet.id}:egg`;
        pushCandidate('food_kcal', {
          key: autoKey,
          kind: 'critter',
          entityId: c.id,
          dietId: diet.id,
          eggMode: 'bin_heat_omelette',
          dlc: c.dlc,
          label: `[热室煎蛋] ${c.name} · ${dietShort}`,
          displayName: `${c.name} · 热室自动煎蛋`,
          routeTag: `${dietShort} · >71.1°C 箱子失活免烤炉`,
          iconKey: c.iconKey,
          unitLabel: '只',
          outputPerUnitPerCycle: autoHeatMetrics.autoHeatedOmeletteKcalPerCycle,
          inputsPerUnit: inputs,
          outputsPerUnit: heatOutputs,
          powerW: 0,
          heatKdtu: 0,
          tilesPerCritter: c.tilesPerCritter,
          priority: isPreferredAuto ? 0 : 12,
        });
      }
      // 3d. Live-prey feeder candidates (hatch_live_prey: excess eggs hatch naturally as live prey)
      if (
        compatibleGroups &&
        compatibleGroups.size > 0 &&
        livePreyMetrics &&
        livePreyMetrics.livePreyHeadsPerCycle > 1e-4
      ) {
        const kcalPerHead = getCritterLivePreyKcalPerHead(c);
        for (const group of compatibleGroups) {
          const meta = LIVE_PREY_GROUP_META[group];
          const outputUnitsPerBreeder =
            meta.consumptionUnit === 'kcal'
              ? livePreyMetrics.livePreyHeadsPerCycle * kcalPerHead
              : livePreyMetrics.livePreyHeadsPerCycle;
          if (outputUnitsPerBreeder <= 1e-4) continue;
          const virtualMatId = getLivePreyVirtualMaterialId(group);
          const { map: lpOutMap, addOut: addLpOut } = buildBaseOutMap(livePreyMetrics);
          addLpOut(virtualMatId, outputUnitsPerBreeder);
          if (livePreyMetrics.meatKgPerCycle > 0) {
            addLpOut(livePreyMetrics.meatMaterialId, livePreyMetrics.meatKgPerCycle);
          }
          if (livePreyMetrics.eggShellKgPerCycle > 0) {
            addLpOut('egg_shell', livePreyMetrics.eggShellKgPerCycle);
          }
          const lpOutputs: ResourceFlow[] = Array.from(lpOutMap.entries()).map(
            ([materialId, amountPerCycle]) => ({
              materialId,
              amountPerCycle,
            }),
          );
          const lpKey = `crt:${c.id}:${diet.id}:live_prey`;
          const isPreferredLp = getPreferredKey(virtualMatId) === lpKey;
          pushCandidate(virtualMatId, {
            key: lpKey,
            kind: 'critter',
            entityId: c.id,
            dietId: diet.id,
            eggMode: 'hatch_live_prey',
            dlc: c.dlc,
            label: `[活体饲料] ${c.name} · ${dietShort}`,
            displayName: `${c.name} · 活体饲料`,
            routeTag: `${dietShort} · 自然孵化供捕食`,
            iconKey: c.iconKey,
            unitLabel: '只',
            outputPerUnitPerCycle: outputUnitsPerBreeder,
            inputsPerUnit: inputs,
            outputsPerUnit: lpOutputs,
            powerW: 0,
            heatKdtu: 0,
            tilesPerCritter: c.tilesPerCritter,
            priority: isPreferredLp ? 0 : 16,
          });
        }
      }
    }
  }

  // Sort candidates per material: priority asc, then output rate desc
  for (const list of index.values()) {
    list.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return b.outputPerUnitPerCycle - a.outputPerUnitPerCycle;
    });
  }

  PRODUCER_INDEX_CACHE.set(cacheKey, index);
  return index;
}

export function getProducibleMaterialIds(enabledDlcs: DlcId[]): string[] {
  const index = buildProducerIndex(enabledDlcs);
  const activeMatMap = getActiveMaterialMap(enabledDlcs);
  return Array.from(index.keys())
    .filter((id) => Boolean(activeMatMap[id]))
    .sort((a, b) => (activeMatMap[a]?.name || a).localeCompare(activeMatMap[b]?.name || b, 'zh-CN'));
}

export function getProducerSearchIndex(enabledDlcs: DlcId[]): Record<string, string> {
  const index = buildProducerIndex(enabledDlcs);
  const out: Record<string, string> = {};
  for (const [matId, list] of index.entries()) {
    out[matId] = list.map((c) => c.label).join(' ').toLowerCase();
  }
  return out;
}

export function solveReverseProductionChain(params: {
  targetMaterialId: string;
  targetAmountPerCycle: number;
  maxDepth: number;
  enabledDlcs: DlcId[];
  producerOverrides?: Record<string, string>;
  roundUp?: boolean;
  /** 'all' expands every non-leaf input; 'primary_only' expands only 1 primary internal input per layer and leaves others external unless overridden */
  expandMode?: 'all' | 'primary_only';
  /** When true and targeting Omelette, bypass Electric Grill & raw_egg and use >71.1°C thermal room auto-omelette critters */
  autoHeatOmelette?: boolean;
  /** When true and the root target feeds back into itself with 0 < r < 0.98, amplify gross demand by 1/(1-r) to deliver net target */
  amplifyClosedLoop?: boolean;
}): ReverseBalanceResult {
  const {
    targetMaterialId,
    targetAmountPerCycle,
    maxDepth,
    enabledDlcs,
    producerOverrides = {},
    roundUp = true,
    expandMode = 'all',
    autoHeatOmelette = false,
    amplifyClosedLoop = false,
  } = params;

  const index = buildProducerIndex(enabledDlcs, { autoHeatOmelette });
  let steps: ReverseChainStep[] = [];
  let aggregatedMap = new Map<string, AggregatedProducerUnit>();
  let loopFeedbackMap = new Map<string, ReverseLoopFeedbackRow>();
  let stepCounter = 0;
  let activeRoundUp = roundUp;

  const expand = (
    materialId: string,
    requiredPerCycle: number,
    depth: number,
    ancestors: Map<string, number>,
    defaultExternal: boolean = false,
  ) => {
    if (requiredPerCycle <= 1e-4) return;
    const candidates = index.get(materialId) || [];
    const stepId = `step-${++stepCounter}-${materialId}`;
    const rawOverrideKey = producerOverrides[materialId];
    // When auto-heat omelette mode is active for Omelette root, automatically redirect electric_grill_omelette to preferred auto_omelette critter
    let overrideKey = rawOverrideKey;
    if (
      autoHeatOmelette &&
      depth === 1 &&
      materialId === 'food_kcal' &&
      (!rawOverrideKey || rawOverrideKey === 'bld:electric_grill_omelette')
    ) {
      const preferredAuto = candidates.find((c) => c.eggMode === 'bin_heat_omelette');
      if (preferredAuto) {
        overrideKey = preferredAuto.key;
      }
    }
    const hasExplicitProducer = Boolean(
      overrideKey && overrideKey !== '__external__' && candidates.some((c) => c.key === overrideKey),
    );

    // Cycle feedback detection & closed-loop amplification tracking
    if (ancestors.has(materialId)) {
      const ancestorReq = ancestors.get(materialId) || requiredPerCycle;
      const ratio = ancestorReq > 1e-6 ? requiredPerCycle / ancestorReq : 0;
      const selfSustaining = ratio >= 0.98;
      const amplificationFactor = selfSustaining ? 1 : 1 / Math.max(0.02, 1 - ratio);
      const existingLoop = loopFeedbackMap.get(materialId);
      if (!existingLoop || ratio > existingLoop.feedbackRatio) {
        loopFeedbackMap.set(materialId, {
          materialId,
          feedbackRatio: ratio,
          amplificationFactor,
          cycledPerCycle: requiredPerCycle,
          selfSustaining,
        });
      }
      steps.push({
        stepId,
        depth,
        materialId,
        requiredPerCycle,
        selectedKey: '__external__',
        selectedProducer: null,
        candidates,
        exactUnits: 0,
        appliedUnits: 0,
        actualOutputPerCycle: 0,
        stoppedReason: 'cycle_guard',
      });
      return;
    }

    // No producer available
    if (candidates.length === 0) {
      steps.push({
        stepId,
        depth,
        materialId,
        requiredPerCycle,
        selectedKey: '__external__',
        selectedProducer: null,
        candidates: [],
        exactUnits: 0,
        appliedUnits: 0,
        actualOutputPerCycle: 0,
        stoppedReason: 'no_producer',
      });
      return;
    }

    // Explicit external override
    if (depth > 1 && overrideKey === '__external__') {
      steps.push({
        stepId,
        depth,
        materialId,
        requiredPerCycle,
        selectedKey: '__external__',
        selectedProducer: null,
        candidates,
        exactUnits: 0,
        appliedUnits: 0,
        actualOutputPerCycle: 0,
        stoppedReason: 'external',
      });
      return;
    }

    // Primary-only secondary input defaults to external unless user explicitly selected an internal producer
    if (defaultExternal && !hasExplicitProducer) {
      steps.push({
        stepId,
        depth,
        materialId,
        requiredPerCycle,
        selectedKey: '__external__',
        selectedProducer: null,
        candidates,
        exactUnits: 0,
        appliedUnits: 0,
        actualOutputPerCycle: 0,
        stoppedReason: 'external',
      });
      return;
    }

    // Max depth exceeded (only auto-stop when user has NOT explicitly overridden this input to internal)
    if (depth > maxDepth && !hasExplicitProducer) {
      steps.push({
        stepId,
        depth,
        materialId,
        requiredPerCycle,
        selectedKey: '__external__',
        selectedProducer: null,
        candidates,
        exactUnits: 0,
        appliedUnits: 0,
        actualOutputPerCycle: 0,
        stoppedReason: 'max_depth',
      });
      return;
    }

    // Determine selected producer
    let selectedKey: string;
    if (hasExplicitProducer && overrideKey) {
      selectedKey = overrideKey;
    } else if (depth > 1 && NATURAL_LEAF_MATERIALS.has(materialId)) {
      // Natural raw inputs default to external supply at upstream layers unless user explicitly picks a producer
      selectedKey = '__external__';
    } else {
      selectedKey = candidates[0].key;
    }

    if (selectedKey === '__external__') {
      steps.push({
        stepId,
        depth,
        materialId,
        requiredPerCycle,
        selectedKey: '__external__',
        selectedProducer: null,
        candidates,
        exactUnits: 0,
        appliedUnits: 0,
        actualOutputPerCycle: 0,
        stoppedReason: 'external',
      });
      return;
    }

    const producer = candidates.find((c) => c.key === selectedKey) || candidates[0];
    const exactUnits = requiredPerCycle / producer.outputPerUnitPerCycle;
    const appliedUnits = activeRoundUp
      ? Math.max(1, Math.ceil(exactUnits - 1e-6))
      : Number(exactUnits.toFixed(2));
    const suggestedUptimePercent =
      producer.kind === 'building' && exactUnits < appliedUnits - 1e-4
        ? Math.max(1, Math.min(100, Math.round((exactUnits / appliedUnits) * 100)))
        : 100;
    // Buildings throttle naturally to exact demand (uptime%); critters/plants run at integer headcount when rounded up
    const effectiveScale =
      producer.kind === 'building' ? exactUnits : activeRoundUp ? appliedUnits : exactUnits;
    const actualOutputPerCycle = effectiveScale * producer.outputPerUnitPerCycle;

    steps.push({
      stepId,
      depth,
      materialId,
      requiredPerCycle,
      selectedKey: producer.key,
      selectedProducer: producer,
      candidates,
      exactUnits,
      appliedUnits,
      suggestedUptimePercent: producer.kind === 'building' ? suggestedUptimePercent : undefined,
      actualOutputPerCycle,
    });

    const existing = aggregatedMap.get(producer.key);
    if (existing) {
      existing.exactUnits += exactUnits;
      existing.appliedUnits = activeRoundUp
        ? Math.max(1, Math.ceil(existing.exactUnits - 1e-6))
        : Number(existing.exactUnits.toFixed(2));
      if (producer.kind === 'building') {
        existing.suggestedUptimePercent =
          existing.exactUnits < existing.appliedUnits - 1e-4
            ? Math.max(1, Math.min(100, Math.round((existing.exactUnits / existing.appliedUnits) * 100)))
            : 100;
      }
    } else {
      aggregatedMap.set(producer.key, {
        candidate: producer,
        exactUnits,
        appliedUnits,
        suggestedUptimePercent: producer.kind === 'building' ? suggestedUptimePercent : undefined,
      });
    }

    // Recurse on upstream inputs:
    const nextAncestors = new Map(ancestors);
    nextAncestors.set(materialId, requiredPerCycle);
    const scaleForInputs = effectiveScale;
    const isFoodDishRoot = depth === 1 && materialId === 'food_kcal';
    const isPrimaryOnly = expandMode === 'primary_only' && !isFoodDishRoot;
    let internalPicked = 0;

    for (const inp of producer.inputsPerUnit) {
      const inpReq = inp.amountPerCycle * scaleForInputs;
      if (inpReq <= 1e-4) continue;
      let forceExt = false;
      if (isPrimaryOnly) {
        const childOverride = producerOverrides[inp.materialId];
        const childCands = index.get(inp.materialId) || [];
        const hasChildInternal = Boolean(
          childOverride &&
          childOverride !== '__external__' &&
          childCands.some((c) => c.key === childOverride)
        );
        const canAutoExpand =
          !NATURAL_LEAF_MATERIALS.has(inp.materialId) &&
          childCands.length > 0 &&
          !nextAncestors.has(inp.materialId);
        if (hasChildInternal) {
          forceExt = false;
        } else if (internalPicked === 0 && canAutoExpand) {
          internalPicked++;
          forceExt = false;
        } else {
          forceExt = true;
        }
      }
      expand(inp.materialId, inpReq, depth + 1, nextAncestors, forceExt);
    }
  };

  const safeTarget = Math.max(0.01, targetAmountPerCycle);
  let closedLoopMultiplier = 1;

  if (amplifyClosedLoop) {
    // Measure true continuous feedback ratio r without integer rounding distortion
    activeRoundUp = false;
    expand(targetMaterialId, safeTarget, 1, new Map<string, number>(), false);
    const rootLoop = loopFeedbackMap.get(targetMaterialId);
    if (rootLoop && !rootLoop.selfSustaining && rootLoop.feedbackRatio > 1e-4 && rootLoop.feedbackRatio < 0.98) {
      closedLoopMultiplier = 1 / Math.max(0.02, 1 - rootLoop.feedbackRatio);
    }
    // Re-run cleanly with user's roundUp setting and amplified gross target
    steps = [];
    aggregatedMap = new Map<string, AggregatedProducerUnit>();
    loopFeedbackMap = new Map<string, ReverseLoopFeedbackRow>();
    stepCounter = 0;
    activeRoundUp = roundUp;
    expand(targetMaterialId, safeTarget * closedLoopMultiplier, 1, new Map<string, number>(), false);
  } else {
    activeRoundUp = roundUp;
    expand(targetMaterialId, safeTarget, 1, new Map<string, number>(), false);
  }

  const loopFeedbackRows = Array.from(loopFeedbackMap.values());

  // Compute aggregated net flows, power, heat, critter space
  const aggregatedUnits = Array.from(aggregatedMap.values());
  const flowMap = new Map<string, { prod: number; cons: number }>();
  let netPowerW = 0;
  let netHeatKdtu = 0;
  let totalCritterTiles = 0;

  for (const item of aggregatedUnits) {
    const effectiveCount = item.candidate.kind === 'building' ? item.exactUnits : item.appliedUnits;
    netPowerW -= item.candidate.powerW * effectiveCount;
    netHeatKdtu += item.candidate.heatKdtu * effectiveCount;
    if (item.candidate.kind === 'critter' && item.candidate.tilesPerCritter) {
      totalCritterTiles += Math.ceil(item.appliedUnits) * item.candidate.tilesPerCritter;
    }
    for (const inp of item.candidate.inputsPerUnit) {
      const cur = flowMap.get(inp.materialId) || { prod: 0, cons: 0 };
      cur.cons += inp.amountPerCycle * effectiveCount;
      flowMap.set(inp.materialId, cur);
    }
    for (const out of item.candidate.outputsPerUnit) {
      const cur = flowMap.get(out.materialId) || { prod: 0, cons: 0 };
      cur.prod += out.amountPerCycle * effectiveCount;
      flowMap.set(out.materialId, cur);
    }
  }

  const externalInputs: Array<{ materialId: string; amountPerCycle: number }> = [];
  const netOutputs: Array<{ materialId: string; amountPerCycle: number }> = [];
  for (const [materialId, v] of flowMap.entries()) {
    const net = v.prod - v.cons;
    if (net < -0.01) externalInputs.push({ materialId, amountPerCycle: -net });
    else if (net > 0.01) netOutputs.push({ materialId, amountPerCycle: net });
  }
  externalInputs.sort((a, b) => b.amountPerCycle - a.amountPerCycle);
  netOutputs.sort((a, b) => b.amountPerCycle - a.amountPerCycle);

  return {
    targetMaterialId,
    targetAmountPerCycle,
    maxDepth,
    roundUp,
    amplifyClosedLoop,
    closedLoopMultiplier,
    steps,
    aggregatedUnits,
    externalInputs,
    netOutputs,
    loopFeedbackRows,
    netPowerW,
    netHeatKdtu,
    totalCritterTiles,
  };
}

/** Convert an aggregated reverse-balance result into workbench module entities */
export function buildModuleEntitiesFromReverseResult(result: ReverseBalanceResult): {
  buildings: BuildingEntry[];
  critters: ModuleCritterItem[];
  plants: ModulePlantItem[];
} {
  const ts = Date.now();
  const buildings: BuildingEntry[] = [];
  const critters: ModuleCritterItem[] = [];
  const plants: ModulePlantItem[] = [];

  const chosenPreyByGroup = new Map<LivePreyGroup, string>();
  for (const step of result.steps) {
    const grp = parseLivePreyGroupFromMaterialId(step.materialId);
    if (grp && step.selectedProducer?.kind === 'critter') {
      chosenPreyByGroup.set(grp, step.selectedProducer.entityId);
    }
  }

  result.aggregatedUnits.forEach((item, idx) => {
    const c = item.candidate;
    const count = Math.max(1, Math.ceil(item.appliedUnits));
    if (c.kind === 'building') {
      const bSpec = ALL_BUILDING_MAP[c.entityId];
      if (!bSpec) return;
      // Always match actual operating uptime% when exactUnits < count so e.g. 1 Musher at 20% uptime matches 8,000 kcal
      const suggestedUptime =
        item.exactUnits < count - 1e-4
          ? Math.max(1, Math.min(100, Math.round((item.exactUnits / count) * 100)))
          : 100;
      // For stochastic multi-output drills/mills, pre-bind autoDutyBasis='demand' to the driving target mineral
      const drivingStep = result.steps.find((s) => s.selectedKey === c.key);
      const isStoch = isStochasticBuilding(bSpec);
      buildings.push({
        instanceId: `ub-rev-${ts}-${idx}-${c.entityId}`,
        buildingId: c.entityId,
        count,
        uptimePercent: suggestedUptime,
        ...(isStoch && drivingStep
          ? {
              autoDutyBasis: 'demand' as const,
              autoDutyMaterialId: drivingStep.materialId,
            }
          : {}),
        supportEnabled: false,
        supportStacks: 1,
      });
    } else if (c.kind === 'critter') {
      const crtSpec = CRITTER_MAP[c.entityId];
      if (!crtSpec) return;
      const dietId = c.dietId || crtSpec.diets[0]?.id || '';
      const diet = crtSpec.diets.find((d) => d.id === dietId);
      const chosenPrey = diet?.livePrey ? chosenPreyByGroup.get(diet.livePrey.preyGroup) : undefined;
      critters.push({
        uid: `uc-rev-${ts}-${idx}-${c.entityId}`,
        critterId: c.entityId,
        dietId,
        count,
        tameHappy: true,
        aquaticGroomed: crtSpec.isAquatic,
        eggMode: c.eggMode || 'hatch_meat',
        ...(chosenPrey ? { preferredPreyCritterId: chosenPrey } : {}),
      });
    } else if (c.kind === 'plant') {
      const pltSpec = WIKI_PLANT_MAP[c.entityId];
      if (!pltSpec) return;
      const chosenPrey = pltSpec.livePrey ? chosenPreyByGroup.get(pltSpec.livePrey.preyGroup) : undefined;
      plants.push({
        uid: `up-rev-${ts}-${idx}-${c.entityId}`,
        plantId: c.entityId,
        count,
        wild: isWildOnlyPlant(c.entityId),
        ...(chosenPrey ? { preferredPreyCritterId: chosenPrey } : {}),
      });
    }
  });

  return { buildings, critters, plants };
}
