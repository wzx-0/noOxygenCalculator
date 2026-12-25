import { CRITTER_MAP } from '../../data/critters';
import { WIKI_PLANT_MAP } from '../../data/plants';
import type {
  CritterDietOption,
  CritterSpec,
  EggOutputMode,
  ExtraCritterDietSlot,
  IncubationBoostMode,
  LivePreyGroup,
  LivePreySpec,
  PlantCritterBoost,
  PlantMutationId,
  SeaquineMilkMode,
} from '../../types/oni';
import { computePlantEffectiveRates } from '../plantGrowth';
import {
  type CritterEggAndSpaceMetrics,
  type CritterMeatMaterialId,
  computeCritterEggAndSpaceMetrics,
  computeCritterMetabolismMult,
} from './critterMetrics';

export const LIVE_PREY_VIRTUAL_PREFIX = 'live_prey:';

export const LIVE_PREY_GROUP_META: Record<
  LivePreyGroup,
  { label: string; shortLabel: string; unitLabel: string; consumptionUnit: 'kcal' | 'count' }
> = {
  rhex_land_prey: {
    label: '活体陆生猎物 (霸王鹦捕食)',
    shortLabel: '陆生活体猎物',
    unitLabel: 'kcal',
    consumptionUnit: 'kcal',
  },
  aquatic_pacu: {
    label: '活体帕库鱼类 (颚鱼捕食)',
    shortLabel: '活体帕库',
    unitLabel: 'kcal',
    consumptionUnit: 'kcal',
  },
  flying_critter: {
    label: '活体飞行小动物 (露饵花捕食)',
    shortLabel: '飞行活体',
    unitLabel: '只',
    consumptionUnit: 'count',
  },
};

export function getLivePreyVirtualMaterialId(group: LivePreyGroup): string {
  return `${LIVE_PREY_VIRTUAL_PREFIX}${group}`;
}

export function parseLivePreyGroupFromMaterialId(materialId: string): LivePreyGroup | null {
  if (!materialId.startsWith(LIVE_PREY_VIRTUAL_PREFIX)) return null;
  const raw = materialId.slice(LIVE_PREY_VIRTUAL_PREFIX.length) as LivePreyGroup;
  return raw in LIVE_PREY_GROUP_META ? raw : null;
}

export function getLivePreyVirtualLabel(materialId: string): string | null {
  const group = parseLivePreyGroupFromMaterialId(materialId);
  return group ? LIVE_PREY_GROUP_META[group].label : null;
}

/**
 * Caloric value of 1 live head of a critter species based on its raw meat drop.
 * Pacu Fillet = 1,000 kcal/kg; Meat / Tough Meat / Shellfish = 1,600 kcal/kg.
 */
export function getCritterLivePreyKcalPerHead(
  spec: Pick<CritterSpec, 'meatKgPerDeath' | 'meatType'>,
): number {
  if (!spec || spec.meatKgPerDeath <= 0) return 0;
  let kcalPerKg = 1600;
  if (
    spec.meatType === 'pacu_fillet' ||
    spec.meatType === 'shellfish_meat' ||
    spec.meatType === 'prehistoric_pacu_fillet'
  ) {
    kcalPerKg = 1000;
  } else if (spec.meatType === 'squid_meat') {
    kcalPerKg = 800;
  }
  return spec.meatKgPerDeath * kcalPerKg;
}

/**
 * Resolve the effective preferred prey critterId for a LivePreySpec, ensuring it is in compatiblePreyIds.
 */
export function resolvePreferredPreyCritterId(
  livePrey: LivePreySpec,
  preferredPreyCritterId?: string,
): string {
  if (
    preferredPreyCritterId &&
    livePrey.compatiblePreyIds.includes(preferredPreyCritterId) &&
    CRITTER_MAP[preferredPreyCritterId]
  ) {
    return preferredPreyCritterId;
  }
  return livePrey.defaultPreyCritterId;
}

/**
 * Effective kcal per live head for a specific predator LivePreySpec (honors preyKcalOverrides, e.g. Jawbo eating Merpip).
 */
export function getCritterEffectivePreyKcal(
  livePrey: Pick<LivePreySpec, 'consumptionUnit' | 'preyKcalOverrides'>,
  preyCritterId: string,
): number {
  if (livePrey.consumptionUnit !== 'kcal') return 1;
  const ov = livePrey.preyKcalOverrides?.[preyCritterId];
  if (typeof ov === 'number' && ov > 0) return ov;
  const preySpec = CRITTER_MAP[preyCritterId];
  return preySpec ? getCritterLivePreyKcalPerHead(preySpec) : 0;
}

/**
 * Overkill / partial-eat drop metrics (SolidConsumerMonitor.cs:153-166 + Butcherable.CreateDrops).
 * Returns dead meat dropped per whole kill and the effective excretion multiplier if that dropped meat is also eaten.
 */
export function getLivePreyOverkillMetrics(
  livePrey: Pick<LivePreySpec, 'consumptionUnit' | 'maxMealKcal' | 'overkillDeadRateRatio' | 'preyKcalOverrides'>,
  preyCritterId: string,
): { isOverkill: boolean; deadMeatKgPerKill: number; outputMultiplier: number } {
  if (
    livePrey.consumptionUnit !== 'kcal' ||
    !livePrey.maxMealKcal ||
    livePrey.maxMealKcal <= 0
  ) {
    return { isOverkill: false, deadMeatKgPerKill: 0, outputMultiplier: 1 };
  }
  const preySpec = CRITTER_MAP[preyCritterId];
  const kcalPerHead = getCritterEffectivePreyKcal(livePrey, preyCritterId);
  if (!preySpec || kcalPerHead <= livePrey.maxMealKcal + 1e-6) {
    return { isOverkill: false, deadMeatKgPerKill: 0, outputMultiplier: 1 };
  }
  const liveFrac = Math.min(1, livePrey.maxMealKcal / kcalPerHead);
  const deadFrac = Math.max(0, 1 - liveFrac);
  const deadRateRatio = livePrey.overkillDeadRateRatio ?? 1;
  const outputMultiplier = liveFrac + deadFrac * deadRateRatio;
  const deadMeatKgPerKill = preySpec.meatKgPerDeath > 0 ? preySpec.meatKgPerDeath * deadFrac : 0;
  return { isOverkill: true, deadMeatKgPerKill, outputMultiplier };
}

/**
 * Number of live heads of `preyCritterId` required per 1.0 scaled predator unit per cycle.
 */
export function getRequiredLivePreyHeadsPerPredatorUnit(
  livePrey: LivePreySpec,
  preyCritterId: string,
): number {
  if (livePrey.amountPerCycle <= 0) return 0;
  if (livePrey.consumptionUnit === 'count') {
    return livePrey.amountPerCycle;
  }
  const kcalPerHead = getCritterEffectivePreyKcal(livePrey, preyCritterId);
  if (kcalPerHead <= 0) return 0;
  return livePrey.amountPerCycle / kcalPerHead;
}

export interface PlantLivePreySpawnerSpec {
  plantId: string;
  critterId: string;
  headsPerHarvest: number;
  baseGrowthCycles: number;
}

/**
 * Plants whose harvest spawns live critters instead of solid crops
 * (verified against ButterflyPlantConfig.cs: CropVal("Butterfly", 3000f) => 1 live Mimika per 5 cycles domestic).
 */
export const PLANT_LIVE_PREY_SPAWNER_MAP: Record<string, PlantLivePreySpawnerSpec> = {
  plant_mimika_bud: {
    plantId: 'plant_mimika_bud',
    critterId: 'mimika',
    headsPerHarvest: 1,
    baseGrowthCycles: 5,
  },
};

export function getPlantSpawnedLivePreySpec(plantId: string): PlantLivePreySpawnerSpec | null {
  return PLANT_LIVE_PREY_SPAWNER_MAP[plantId] || null;
}

export function getPlantLivePreySpawnerForCritter(
  critterId: string,
): PlantLivePreySpawnerSpec | null {
  for (const sp of Object.values(PLANT_LIVE_PREY_SPAWNER_MAP)) {
    if (sp.critterId === critterId) return sp;
  }
  return null;
}

export function computePlantLivePreyHeadsPerCycle(
  plant: Pick<
    LivePredationPlantInput,
    'plantId' | 'count' | 'wild' | 'flowerPot' | 'critterBoost' | 'farmerTouch' | 'mutation'
  >,
  spacedOutEnabled = true,
): number {
  const spawner = PLANT_LIVE_PREY_SPAWNER_MAP[plant.plantId];
  const spec = WIKI_PLANT_MAP[plant.plantId];
  if (!spawner || !spec || plant.count <= 0) return 0;
  const rates = computePlantEffectiveRates(spec, {
    count: plant.count,
    wild: plant.wild,
    flowerPot: plant.flowerPot,
    critterBoost: plant.critterBoost,
    farmerTouch: plant.farmerTouch,
    mutation: plant.mutation,
    spacedOutEnabled,
  });
  return (
    (plant.count * rates.harvestFrequencyMultiplier * spawner.headsPerHarvest) /
    spawner.baseGrowthCycles
  );
}

/**
 * Compute excess live prey heads/cycle produced by 1 tame happy breeder of `preyCritterId`
 * (or 1 domestic host plant for plant-spawned critters like Mimika from Mimika Bud).
 */
export function getLivePreyExcessRatePerBreeder(
  preyCritterId: string,
  opts?: {
    tameHappy?: boolean;
    aquaticGroomed?: boolean;
    happinessBonus?: number;
    seaquineMilkMode?: SeaquineMilkMode;
  },
): number {
  const plantSpawner = getPlantLivePreySpawnerForCritter(preyCritterId);
  if (plantSpawner) {
    return plantSpawner.headsPerHarvest / plantSpawner.baseGrowthCycles;
  }
  const spec = CRITTER_MAP[preyCritterId];
  if (!spec) return 0;
  const m = computeCritterEggAndSpaceMetrics(
    spec,
    1,
    opts?.tameHappy ?? true,
    opts?.aquaticGroomed ?? spec.isAquatic,
    'hatch_live_prey',
    'natural',
    opts?.seaquineMilkMode ?? 'sustain_milk',
    opts?.happinessBonus ?? 0,
  );
  return m.livePreyHeadsPerCycle;
}

export interface LivePredationCritterInput {
  uid: string;
  critterId: string;
  dietId: string;
  count: number;
  tameHappy: boolean;
  aquaticGroomed: boolean;
  eggMode?: EggOutputMode;
  incubationBoost?: IncubationBoostMode;
  seaquineMilkMode?: SeaquineMilkMode;
  happinessBonus?: number;
  preferredPreyCritterId?: string;
  extraDiets?: ExtraCritterDietSlot[];
}

export interface LivePredationPlantInput {
  uid: string;
  plantId: string;
  count: number;
  wild: boolean;
  flowerPot?: boolean;
  critterBoost?: PlantCritterBoost;
  farmerTouch?: boolean;
  mutation?: PlantMutationId;
  preferredPreyCritterId?: string;
}

export interface ResolvedDietSlotShare {
  slotIndex: number; // 0 = primary, 1+ = extraDiets
  dietId: string;
  diet: CritterDietOption;
  isPrimary: boolean;
  /** Effective fraction of the flock's total diet (0..1, sum across all slots = 1) */
  share: number;
  /** Effective scale = count * metaMult * share */
  effectiveScale: number;
  /** Excretion output multiplier after overkill/partial-eat dead-meat drop averaging (default 1.0) */
  outputMultiplier?: number;
  preferredPreyCritterId?: string;
  /** For secondary diets: actual internal input consumed per cycle (kg/c or live heads/c) */
  internalConsumedAmount?: number;
  internalConsumedMaterialId?: string;
  internalConsumedPreyId?: string;
}

export interface ResolvedCritterDietBreakdown {
  uid: string;
  critterId: string;
  totalScale: number;
  hasExtraDiets: boolean;
  primaryShare: number;
  slots: ResolvedDietSlotShare[];
}

export interface LivePredationLoopRow {
  predatorUid: string;
  predatorKind: 'critter' | 'plant';
  predatorId: string;
  predatorName: string;
  predatorCount: number;
  /** Effective diet share (1.0 for plants or single-diet critters, <1.0 when mixed via extraDiets) */
  predatorDietShare: number;
  preyGroup: LivePreyGroup;
  consumptionUnit: 'kcal' | 'count';
  preferredPreyCritterId: string;
  preferredPreyName: string;
  /** Required live prey heads/cycle expressed in preferredPreyCritterId equivalent */
  requiredHeadsPerCycle: number;
  /** Required kcal/cycle when consumptionUnit === 'kcal' */
  requiredKcalPerCycle: number;
  /** Matched live prey heads/cycle (in preferredPrey equivalent) */
  suppliedHeadsPerCycle: number;
  /** Shortfall heads/cycle (in preferredPrey equivalent, 0 if satisfied) */
  deficitHeadsPerCycle: number;
  /** Suggested extra breeders (or host plants when recommendedSourceKind==='plant') needed to clear deficit */
  suggestedExtraBreeders: number;
  /** Total breeders (or host plants when recommendedSourceKind==='plant') needed to satisfy full requiredHeadsPerCycle */
  totalRecommendedBreeders: number;
  /** Whether the recommended live-prey producer is a breeding critter or a spawning plant (e.g. Mimika Bud -> Mimika) */
  recommendedSourceKind?: 'critter' | 'plant';
  /** Plant ID when recommendedSourceKind === 'plant' (e.g. 'plant_mimika_bud') */
  recommendedSourcePlantId?: string;
  /** Actual donor species matched (may include fallback species in same preyGroup) */
  donorSpeciesNames: string[];
  /** Steady-state incubating egg buffer count across matched donor breeders */
  eggBufferCount: number;
  /** Dead meat dropped per whole kill when prey kcal > maxMealKcal (0 when exact match) */
  overkillDeadMeatKgPerKill: number;
  /** Effective excretion output multiplier (e.g. 0.625 for Rhex eating Hatch = 80 / 128 kg/c) */
  effectiveOutputMultiplier: number;
  /** True when preferredPreyCritterId can only be hunted as a baby */
  isBabyOnlyPreferredPrey: boolean;
  satisfied: boolean;
}

export interface LivePreySupplyStatus {
  uid: string;
  critterId: string;
  critterName: string;
  suppliedHeadsPerCycle: number;
  consumedHeadsPerCycle: number;
  overflowHeadsPerCycle: number;
  overflowMeatMaterialId: CritterMeatMaterialId;
  overflowMeatKgPerCycle: number;
  eggBufferCount: number;
}

export interface OverflowMeatFlow {
  critterUid: string;
  critterId: string;
  critterName: string;
  materialId: CritterMeatMaterialId;
  amountPerCycle: number;
  overflowHeads: number;
}

export interface LivePredationResolutionResult {
  dietBreakdowns: Record<string, ResolvedCritterDietBreakdown>;
  livePredationLoops: LivePredationLoopRow[];
  preySupplyStatuses: Record<string, LivePreySupplyStatus>;
  overflowMeatFlows: OverflowMeatFlow[];
}

interface InternalSupplyBucket {
  critterId: string;
  critterName: string;
  meatMaterialId: CritterMeatMaterialId;
  meatKgPerDeath: number;
  kcalPerHead: number;
  totalHeads: number;
  remainingHeads: number;
  totalEggBuffer: number;
  contributors: Array<{
    uid: string;
    heads: number;
    eggBuffer: number;
    sourceKind?: 'critter' | 'plant';
  }>;
}

/**
 * Single-pass deterministic resolver shared by Workbench Stage 1, RanchingModule, and ColonyBalance.
 *
 * 1) Resolves secondary internal-loop diets (`extraDiets`) on critters:
 *    - Primary diet defaults to 100%; each extra diet consumes available internal supply
 *      (materials or live prey) and deducts its achieved share from the primary diet.
 * 2) Matches all live-prey demands (critter livePrey diets + predatory plants like Lura)
 *    against `hatch_live_prey` breeder supply buckets:
 *    - Pass 1: Targeted match on each predator's preferredPreyCritterId (proportional when contested).
 *    - Pass 2: Compatible preyGroup fallback in deterministic catalog order.
 * 3) Converts any unconsumed overflow live prey heads into starvation/old-age dead meat
 *    (`overflowHeads * meatKgPerDeath`), preventing double-counting of eaten live prey.
 */
export function resolveCritterDietsAndLivePredation(params: {
  critters: LivePredationCritterInput[];
  critterMetrics: Record<string, CritterEggAndSpaceMetrics>;
  plants: LivePredationPlantInput[];
  /** Net available internal material supply before critter diets (from fixed lifecycle, plants, geysers, manual buildings) */
  availableInternalMaterialSupply: Map<string, number>;
  spacedOutEnabled: boolean;
}): LivePredationResolutionResult {
  const { critters, critterMetrics, plants, spacedOutEnabled } = params;

  // Clone mutable internal supply pool for single-pass secondary-diet consumption
  const availMat = new Map<string, number>();
  for (const [k, v] of params.availableInternalMaterialSupply.entries()) {
    if (v > 1e-6) availMat.set(k, v);
  }

  // Build live prey supply buckets from all critters in hatch_live_prey mode
  const supplyBuckets = new Map<string, InternalSupplyBucket>();
  // Exact live-prey reservations already deducted from bucket.remainingHeads by extraDiets in Step 1
  interface PreReservedTake {
    suppliedPrefEquiv: number;
    donorSpeciesNames: Set<string>;
    matchedEggBuffer: number;
    weightedOutMultSum: number;
  }
  const preReservedBySlotKey = new Map<string, PreReservedTake>();

  for (const c of critters) {
    const spec = CRITTER_MAP[c.critterId];
    const m = critterMetrics[c.uid];
    if (!spec || !m || c.count <= 0) continue;
    if (m.eggMode !== 'hatch_live_prey' || m.livePreyHeadsPerCycle <= 1e-6) continue;

    let bucket = supplyBuckets.get(spec.id);
    if (!bucket) {
      bucket = {
        critterId: spec.id,
        critterName: spec.name.split('(')[0].trim(),
        meatMaterialId: m.meatMaterialId,
        meatKgPerDeath: spec.meatKgPerDeath,
        kcalPerHead: getCritterLivePreyKcalPerHead(spec),
        totalHeads: 0,
        remainingHeads: 0,
        totalEggBuffer: 0,
        contributors: [],
      };
      supplyBuckets.set(spec.id, bucket);
    }
    bucket.totalHeads += m.livePreyHeadsPerCycle;
    bucket.remainingHeads += m.livePreyHeadsPerCycle;
    bucket.totalEggBuffer += m.livePreyEggBufferCount;
    bucket.contributors.push({
      uid: c.uid,
      heads: m.livePreyHeadsPerCycle,
      eggBuffer: m.livePreyEggBufferCount,
      sourceKind: 'critter',
    });
  }

  // Also collect live prey spawned by host plants (e.g. Mimika Bud -> live Mimika)
  for (const p of plants) {
    const spawner = PLANT_LIVE_PREY_SPAWNER_MAP[p.plantId];
    if (!spawner || p.count <= 0) continue;
    const heads = computePlantLivePreyHeadsPerCycle(p, spacedOutEnabled);
    if (heads <= 1e-6) continue;
    const critSpec = CRITTER_MAP[spawner.critterId];
    const plantSpec = WIKI_PLANT_MAP[p.plantId];
    let bucket = supplyBuckets.get(spawner.critterId);
    if (!bucket) {
      bucket = {
        critterId: spawner.critterId,
        critterName:
          plantSpec?.name.split('(')[0].trim() ||
          critSpec?.name.split('(')[0].trim() ||
          spawner.critterId,
        meatMaterialId: critSpec?.meatType || 'meat',
        meatKgPerDeath: 0,
        kcalPerHead: critSpec ? getCritterLivePreyKcalPerHead(critSpec) : 0,
        totalHeads: 0,
        remainingHeads: 0,
        totalEggBuffer: 0,
        contributors: [],
      };
      supplyBuckets.set(spawner.critterId, bucket);
    }
    bucket.totalHeads += heads;
    bucket.remainingHeads += heads;
    bucket.contributors.push({
      uid: p.uid,
      heads,
      eggBuffer: 0,
      sourceKind: 'plant',
    });
  }

  // Helper: find best existing breeder / host-plant supply rate for preferred prey
  const breederRateForPrey = (preyId: string): number => {
    const plantSpawner = getPlantLivePreySpawnerForCritter(preyId);
    if (plantSpawner) {
      const matchingPlants = plants.filter(
        (p) => p.plantId === plantSpawner.plantId && p.count > 0,
      );
      if (matchingPlants.length > 0) {
        let totalHeads = 0;
        let totalCount = 0;
        for (const mp of matchingPlants) {
          totalHeads += computePlantLivePreyHeadsPerCycle(mp, spacedOutEnabled);
          totalCount += mp.count;
        }
        if (totalCount > 0 && totalHeads > 1e-6) {
          return totalHeads / totalCount;
        }
      }
      return plantSpawner.headsPerHarvest / plantSpawner.baseGrowthCycles;
    }

    const matching = critters.filter((c) => c.critterId === preyId && c.count > 0);
    if (matching.length > 0) {
      let totalExcess = 0;
      let totalCount = 0;
      for (const mc of matching) {
        const mm = critterMetrics[mc.uid];
        if (mm && mm.excessEggsPerCycle > 0) {
          totalExcess += mm.excessEggsPerCycle;
          totalCount += mc.count;
        }
      }
      if (totalCount > 0 && totalExcess > 1e-6) {
        return totalExcess / totalCount;
      }
    }
    return getLivePreyExcessRatePerBreeder(preyId);
  };

  // Step 1: Resolve primary + extraDiets shares for each critter (single-pass deterministic)
  const dietBreakdowns: Record<string, ResolvedCritterDietBreakdown> = {};

  for (const c of critters) {
    const spec = CRITTER_MAP[c.critterId];
    if (!spec || c.count <= 0) continue;
    const primaryDiet = spec.diets.find((d) => d.id === c.dietId) || spec.diets[0];
    if (!primaryDiet) continue;

    const metaMult = computeCritterMetabolismMult(spec.isAquatic, c.tameHappy, c.aquaticGroomed);
    const totalScale = c.count * metaMult;
    const rawExtras = (c.extraDiets || []).filter(
      (ex) => ex && ex.dietId && ex.dietId !== primaryDiet.id,
    );

    if (rawExtras.length === 0) {
      dietBreakdowns[c.uid] = {
        uid: c.uid,
        critterId: spec.id,
        totalScale,
        hasExtraDiets: false,
        primaryShare: 1,
        slots: [
          {
            slotIndex: 0,
            dietId: primaryDiet.id,
            diet: primaryDiet,
            isPrimary: true,
            share: 1,
            effectiveScale: totalScale,
            preferredPreyCritterId: primaryDiet.livePrey
              ? resolvePreferredPreyCritterId(primaryDiet.livePrey, c.preferredPreyCritterId)
              : undefined,
          },
        ],
      };
      continue;
    }

    let remainingShare = 1;
    const seenDietIds = new Set<string>([primaryDiet.id]);
    const extraResolved: ResolvedDietSlotShare[] = [];

    rawExtras.forEach((ex, idx) => {
      if (seenDietIds.has(ex.dietId)) return;
      const exDiet = spec.diets.find((d) => d.id === ex.dietId);
      if (!exDiet) return;
      seenDietIds.add(exDiet.id);

      let achievedShare = 0;
      let internalConsumedAmount: number | undefined;
      let internalConsumedMaterialId: string | undefined;
      let internalConsumedPreyId: string | undefined;
      const resolvedPreyId = exDiet.livePrey
        ? resolvePreferredPreyCritterId(exDiet.livePrey, ex.preferredPreyCritterId)
        : undefined;

      if (remainingShare > 1e-6 && totalScale > 1e-6) {
        if (exDiet.input && exDiet.input.amountPerCycle > 0) {
          const matId = exDiet.input.materialId;
          const fullDemand = exDiet.input.amountPerCycle * totalScale;
          const avail = availMat.get(matId) || 0;
          if (avail > 1e-6 && fullDemand > 1e-6) {
            achievedShare = Math.min(remainingShare, avail / fullDemand);
            const used = achievedShare * fullDemand;
            availMat.set(matId, Math.max(0, avail - used));
            internalConsumedAmount = used;
            internalConsumedMaterialId = matId;
          }
        } else if (exDiet.livePrey && resolvedPreyId) {
          // Reserve directly from bucket.remainingHeads so Step 3A/3B never double-claim pre-reserved prey
          const lp = exDiet.livePrey;
          const prefHeadsPerUnit = getRequiredLivePreyHeadsPerPredatorUnit(lp, resolvedPreyId);
          const fullPrefHeads = prefHeadsPerUnit * totalScale;
          if (fullPrefHeads > 1e-6) {
            const orderedIds = [
              resolvedPreyId,
              ...lp.compatiblePreyIds.filter((id) => id !== resolvedPreyId),
            ];
            let availPrefEquiv = 0;
            const prefKcal = getCritterEffectivePreyKcal(lp, resolvedPreyId);
            for (const candId of orderedIds) {
              const bucket = supplyBuckets.get(candId);
              if (!bucket || bucket.remainingHeads <= 1e-6) continue;
              const candKcal = getCritterEffectivePreyKcal(lp, candId);
              const ratio =
                lp.consumptionUnit === 'kcal' && prefKcal > 0 ? candKcal / prefKcal : 1;
              availPrefEquiv += bucket.remainingHeads * ratio;
            }
            if (availPrefEquiv > 1e-6) {
              achievedShare = Math.min(remainingShare, availPrefEquiv / fullPrefHeads);
              let needPrefEquiv = achievedShare * fullPrefHeads;
              const takeRecord: PreReservedTake = {
                suppliedPrefEquiv: 0,
                donorSpeciesNames: new Set(),
                matchedEggBuffer: 0,
                weightedOutMultSum: 0,
              };
              for (const candId of orderedIds) {
                if (needPrefEquiv <= 1e-6) break;
                const bucket = supplyBuckets.get(candId);
                if (!bucket || bucket.remainingHeads <= 1e-6) continue;
                const candKcal = getCritterEffectivePreyKcal(lp, candId);
                const ratio =
                  lp.consumptionUnit === 'kcal' && prefKcal > 0 ? candKcal / prefKcal : 1;
                if (ratio <= 1e-6) continue;
                const takeHeads = Math.min(bucket.remainingHeads, needPrefEquiv / ratio);
                const takePrefEquiv = takeHeads * ratio;
                bucket.remainingHeads = Math.max(0, bucket.remainingHeads - takeHeads);
                needPrefEquiv -= takePrefEquiv;
                takeRecord.suppliedPrefEquiv += takePrefEquiv;
                if (takeHeads > 1e-6) {
                  takeRecord.donorSpeciesNames.add(bucket.critterName);
                  const shareOfBucket = bucket.totalHeads > 1e-6 ? takeHeads / bucket.totalHeads : 0;
                  takeRecord.matchedEggBuffer += bucket.totalEggBuffer * shareOfBucket;
                  const ov = getLivePreyOverkillMetrics(lp, candId);
                  takeRecord.weightedOutMultSum += takePrefEquiv * ov.outputMultiplier;
                }
              }
              preReservedBySlotKey.set(`${c.uid}#${idx + 1}`, takeRecord);
              internalConsumedAmount = takeRecord.suppliedPrefEquiv;
              internalConsumedPreyId = resolvedPreyId;
            }
          }
        }
      }

      remainingShare = Math.max(0, remainingShare - achievedShare);
      extraResolved.push({
        slotIndex: idx + 1,
        dietId: exDiet.id,
        diet: exDiet,
        isPrimary: false,
        share: achievedShare,
        effectiveScale: totalScale * achievedShare,
        preferredPreyCritterId: resolvedPreyId,
        internalConsumedAmount,
        internalConsumedMaterialId,
        internalConsumedPreyId,
      });
    });

    const primarySlot: ResolvedDietSlotShare = {
      slotIndex: 0,
      dietId: primaryDiet.id,
      diet: primaryDiet,
      isPrimary: true,
      share: remainingShare,
      effectiveScale: totalScale * remainingShare,
      preferredPreyCritterId: primaryDiet.livePrey
        ? resolvePreferredPreyCritterId(primaryDiet.livePrey, c.preferredPreyCritterId)
        : undefined,
    };

    dietBreakdowns[c.uid] = {
      uid: c.uid,
      critterId: spec.id,
      totalScale,
      hasExtraDiets: true,
      primaryShare: remainingShare,
      slots: [primarySlot, ...extraResolved],
    };
  }

  // Step 2: Collect all active live-prey demands (critter livePrey slots + predatory plants)
  interface PendingPreyDemand {
    predatorUid: string;
    slotRef?: ResolvedDietSlotShare;
    predatorKind: 'critter' | 'plant';
    predatorId: string;
    predatorName: string;
    predatorCount: number;
    predatorDietShare: number;
    livePrey: LivePreySpec;
    preferredPreyCritterId: string;
    requiredHeadsPerCycle: number;
    requiredKcalPerCycle: number;
    prefKcalPerHead: number;
    suppliedHeadsPerCycle: number;
    donorSpeciesNames: Set<string>;
    matchedEggBuffer: number;
    weightedOutMultSum: number;
    isPreReserved: boolean;
  }

  const demands: PendingPreyDemand[] = [];

  for (const c of critters) {
    const spec = CRITTER_MAP[c.critterId];
    const bd = dietBreakdowns[c.uid];
    if (!spec || !bd || c.count <= 0) continue;
    const shortName = spec.name.split('(')[0].trim();

    for (const slot of bd.slots) {
      if (!slot.diet.livePrey || slot.effectiveScale <= 1e-6) continue;
      const lp = slot.diet.livePrey;
      const prefId = resolvePreferredPreyCritterId(lp, slot.preferredPreyCritterId);
      const headsPerUnit = getRequiredLivePreyHeadsPerPredatorUnit(lp, prefId);
      const reqHeads = headsPerUnit * slot.effectiveScale;
      if (reqHeads <= 1e-6) continue;
      const prefKcal = getCritterEffectivePreyKcal(lp, prefId);
      const preRes = preReservedBySlotKey.get(`${c.uid}#${slot.slotIndex}`);
      demands.push({
        predatorUid: c.uid,
        slotRef: slot,
        predatorKind: 'critter',
        predatorId: spec.id,
        predatorName: shortName,
        predatorCount: c.count,
        predatorDietShare: slot.share,
        livePrey: lp,
        preferredPreyCritterId: prefId,
        requiredHeadsPerCycle: reqHeads,
        requiredKcalPerCycle: lp.consumptionUnit === 'kcal' ? lp.amountPerCycle * slot.effectiveScale : 0,
        prefKcalPerHead: prefKcal,
        suppliedHeadsPerCycle: preRes ? preRes.suppliedPrefEquiv : 0,
        donorSpeciesNames: preRes ? new Set(preRes.donorSpeciesNames) : new Set(),
        matchedEggBuffer: preRes ? preRes.matchedEggBuffer : 0,
        weightedOutMultSum: preRes ? preRes.weightedOutMultSum : 0,
        isPreReserved: Boolean(preRes),
      });
    }
  }

  for (const p of plants) {
    const spec = WIKI_PLANT_MAP[p.plantId];
    if (!spec || !spec.livePrey || p.count <= 0) continue;
    const rates = computePlantEffectiveRates(spec, {
      count: p.count,
      wild: p.wild,
      flowerPot: p.flowerPot,
      critterBoost: p.critterBoost,
      farmerTouch: p.farmerTouch,
      mutation: p.mutation,
      spacedOutEnabled,
    });
    const lp = spec.livePrey;
    const prefId = resolvePreferredPreyCritterId(lp, p.preferredPreyCritterId);
    const scale = p.count * rates.harvestFrequencyMultiplier;
    const headsPerUnit = getRequiredLivePreyHeadsPerPredatorUnit(lp, prefId);
    const reqHeads = headsPerUnit * scale;
    if (reqHeads <= 1e-6) continue;
    const prefKcal = getCritterEffectivePreyKcal(lp, prefId);
    demands.push({
      predatorUid: p.uid,
      predatorKind: 'plant',
      predatorId: spec.id,
      predatorName: spec.name.split('(')[0].trim(),
      predatorCount: p.count,
      predatorDietShare: 1,
      livePrey: lp,
      preferredPreyCritterId: prefId,
      requiredHeadsPerCycle: reqHeads,
      requiredKcalPerCycle: lp.consumptionUnit === 'kcal' ? lp.amountPerCycle * scale : 0,
      prefKcalPerHead: prefKcal,
      suppliedHeadsPerCycle: 0,
      donorSpeciesNames: new Set(),
      matchedEggBuffer: 0,
      weightedOutMultSum: 0,
      isPreReserved: false,
    });
  }

  // Step 3A: Targeted match on each non-pre-reserved demand's preferredPreyCritterId (proportional if contested)
  const demandsByPreferred = new Map<string, PendingPreyDemand[]>();
  for (const d of demands) {
    if (d.isPreReserved) continue;
    const list = demandsByPreferred.get(d.preferredPreyCritterId) || [];
    list.push(d);
    demandsByPreferred.set(d.preferredPreyCritterId, list);
  }

  for (const [preyId, list] of demandsByPreferred.entries()) {
    const bucket = supplyBuckets.get(preyId);
    if (!bucket || bucket.remainingHeads <= 1e-6) continue;
    const totalReq = list.reduce((s, d) => s + d.requiredHeadsPerCycle, 0);
    if (totalReq <= 1e-6) continue;
    const grantRatio = Math.min(1, bucket.remainingHeads / totalReq);
    for (const d of list) {
      const taken = d.requiredHeadsPerCycle * grantRatio;
      d.suppliedHeadsPerCycle += taken;
      bucket.remainingHeads = Math.max(0, bucket.remainingHeads - taken);
      if (taken > 1e-6) {
        d.donorSpeciesNames.add(bucket.critterName);
        const shareOfBucket = bucket.totalHeads > 1e-6 ? taken / bucket.totalHeads : 0;
        d.matchedEggBuffer += bucket.totalEggBuffer * shareOfBucket;
        const ov = getLivePreyOverkillMetrics(d.livePrey, preyId);
        d.weightedOutMultSum += taken * ov.outputMultiplier;
      }
    }
  }

  // Step 3B: Compatible preyGroup fallback for any remaining unmet non-pre-reserved demands
  for (const d of demands) {
    if (d.isPreReserved) continue;
    let remainingPrefNeed = Math.max(0, d.requiredHeadsPerCycle - d.suppliedHeadsPerCycle);
    if (remainingPrefNeed <= 1e-6) continue;
    for (const compatId of d.livePrey.compatiblePreyIds) {
      if (remainingPrefNeed <= 1e-6) break;
      if (compatId === d.preferredPreyCritterId) continue;
      const bucket = supplyBuckets.get(compatId);
      if (!bucket || bucket.remainingHeads <= 1e-6) continue;
      const candKcal = getCritterEffectivePreyKcal(d.livePrey, compatId);
      const convRatio =
        d.livePrey.consumptionUnit === 'kcal' && d.prefKcalPerHead > 0
          ? candKcal / d.prefKcalPerHead
          : 1;
      if (convRatio <= 1e-6) continue;
      const availInPrefEquiv = bucket.remainingHeads * convRatio;
      const takePrefEquiv = Math.min(remainingPrefNeed, availInPrefEquiv);
      const takeActualHeads = takePrefEquiv / convRatio;
      bucket.remainingHeads = Math.max(0, bucket.remainingHeads - takeActualHeads);
      d.suppliedHeadsPerCycle += takePrefEquiv;
      remainingPrefNeed = Math.max(0, remainingPrefNeed - takePrefEquiv);
      if (takeActualHeads > 1e-6) {
        d.donorSpeciesNames.add(bucket.critterName);
        const shareOfBucket = bucket.totalHeads > 1e-6 ? takeActualHeads / bucket.totalHeads : 0;
        d.matchedEggBuffer += bucket.totalEggBuffer * shareOfBucket;
        const ov = getLivePreyOverkillMetrics(d.livePrey, compatId);
        d.weightedOutMultSum += takePrefEquiv * ov.outputMultiplier;
      }
    }
  }

  // Step 4: Build LivePredationLoopRow[] and apply overkill outputMultiplier to critter slots
  const livePredationLoops: LivePredationLoopRow[] = demands.map((d) => {
    const deficit = Math.max(0, d.requiredHeadsPerCycle - d.suppliedHeadsPerCycle);
    const plantSpawner = getPlantLivePreySpawnerForCritter(d.preferredPreyCritterId);
    const ratePerBreeder = breederRateForPrey(d.preferredPreyCritterId);
    const suggestedExtraBreeders =
      deficit > 1e-4 && ratePerBreeder > 1e-6 ? Math.ceil(deficit / ratePerBreeder - 1e-6) : 0;
    const totalRecommendedBreeders =
      ratePerBreeder > 1e-6 ? Math.ceil(d.requiredHeadsPerCycle / ratePerBreeder - 1e-6) : 0;
    const prefSpec = CRITTER_MAP[d.preferredPreyCritterId];
    const prefOv = getLivePreyOverkillMetrics(d.livePrey, d.preferredPreyCritterId);
    const totalForWeight = d.suppliedHeadsPerCycle + deficit;
    const effectiveOutputMultiplier =
      totalForWeight > 1e-6
        ? (d.weightedOutMultSum + deficit * prefOv.outputMultiplier) / totalForWeight
        : prefOv.outputMultiplier;
    if (d.slotRef) {
      d.slotRef.outputMultiplier = effectiveOutputMultiplier;
    }
    const isBabyOnlyPreferredPrey = Boolean(
      d.livePrey.babyOnlyPreyIds?.includes(d.preferredPreyCritterId),
    );
    return {
      predatorUid: d.predatorUid,
      predatorKind: d.predatorKind,
      predatorId: d.predatorId,
      predatorName: d.predatorName,
      predatorCount: d.predatorCount,
      predatorDietShare: d.predatorDietShare,
      preyGroup: d.livePrey.preyGroup,
      consumptionUnit: d.livePrey.consumptionUnit,
      preferredPreyCritterId: d.preferredPreyCritterId,
      preferredPreyName: prefSpec ? prefSpec.name.split('(')[0].trim() : d.preferredPreyCritterId,
      requiredHeadsPerCycle: d.requiredHeadsPerCycle,
      requiredKcalPerCycle: d.requiredKcalPerCycle,
      suppliedHeadsPerCycle: d.suppliedHeadsPerCycle,
      deficitHeadsPerCycle: deficit,
      suggestedExtraBreeders,
      totalRecommendedBreeders,
      recommendedSourceKind: plantSpawner ? 'plant' : 'critter',
      recommendedSourcePlantId: plantSpawner?.plantId,
      donorSpeciesNames: Array.from(d.donorSpeciesNames),
      eggBufferCount: d.matchedEggBuffer,
      overkillDeadMeatKgPerKill: prefOv.deadMeatKgPerKill,
      effectiveOutputMultiplier,
      isBabyOnlyPreferredPrey,
      satisfied: deficit <= 1e-4,
    };
  });

  // Step 5: Compute per-breeder LivePreySupplyStatus and convert unconsumed overflow to starvation meat
  const preySupplyStatuses: Record<string, LivePreySupplyStatus> = {};
  const overflowMeatFlows: OverflowMeatFlow[] = [];

  for (const bucket of supplyBuckets.values()) {
    const totalConsumed = Math.max(0, bucket.totalHeads - bucket.remainingHeads);
    const totalOverflow = Math.max(0, bucket.remainingHeads);
    for (const contrib of bucket.contributors) {
      const share = bucket.totalHeads > 1e-6 ? contrib.heads / bucket.totalHeads : 0;
      const consumed = totalConsumed * share;
      const overflow = totalOverflow * share;
      const overflowMeatKg =
        contrib.sourceKind !== 'plant' && overflow > 1e-6 && bucket.meatKgPerDeath > 0
          ? overflow * bucket.meatKgPerDeath
          : 0;
      preySupplyStatuses[contrib.uid] = {
        uid: contrib.uid,
        critterId: bucket.critterId,
        critterName: bucket.critterName,
        suppliedHeadsPerCycle: contrib.heads,
        consumedHeadsPerCycle: consumed,
        overflowHeadsPerCycle: overflow,
        overflowMeatMaterialId: bucket.meatMaterialId,
        overflowMeatKgPerCycle: overflowMeatKg,
        eggBufferCount: contrib.eggBuffer,
      };
      if (overflowMeatKg > 1e-6) {
        overflowMeatFlows.push({
          critterUid: contrib.uid,
          critterId: bucket.critterId,
          critterName: bucket.critterName,
          materialId: bucket.meatMaterialId,
          amountPerCycle: overflowMeatKg,
          overflowHeads: overflow,
        });
      }
    }
  }

  return {
    dietBreakdowns,
    livePredationLoops,
    preySupplyStatuses,
    overflowMeatFlows,
  };
}
