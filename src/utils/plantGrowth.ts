import { ALL_MATERIAL_MAP } from '../data/activeCatalog';
import { isWildOnlyPlant } from '../data/envSpecs';
import { getPlantMutationSpec, PLANT_MUTATION_MAP, WIKI_PLANT_MAP } from '../data/plants';
import {
  PlantCritterBoost,
  PlantMutationId,
  PlantMutationSpec,
  ResourceFlow,
} from '../types/oni';

export interface PlantCritterBoostOption {
  id: PlantCritterBoost;
  label: string;
  shortLabel: string;
  bonus: number; // additive fraction of domestic base speed (e.g. 0.25 = +25%)
  note: string;
}

/**
 * Official ONI plant critter pollination / rubbing growth bonuses (additive to base speed).
 * These critter buffs are mutually exclusive on a single plant in ONI.
 */
export const PLANT_CRITTER_BOOST_OPTIONS: PlantCritterBoostOption[] = [
  {
    id: 'none',
    label: '无授粉加速 (+0%)',
    shortLabel: '无授粉',
    bonus: 0,
    note: '标准生长速率',
  },
  {
    id: 'sweetle',
    label: '甜素甲虫照料 (+5%)',
    shortLabel: '甜素 +5%',
    bonus: 0.05,
    note: '甜素甲虫触碰提供 +5% 生长速度',
  },
  {
    id: 'mimika',
    label: '拟芽虫授粉 (+25%)',
    shortLabel: '拟芽 +25%',
    bonus: 0.25,
    note: '史前拟芽虫 (Mimika) 授粉提供 +25% 生长速度',
  },
  {
    id: 'grubgrub',
    label: '甜素甲虫/虫果果虫磨蹭 (+50%)',
    shortLabel: '果虫 +50%',
    bonus: 0.5,
    note: '果虫 (Grubgrub) 磨蹭提供 +50% 生长速度',
  },
];

export const PLANT_CRITTER_BOOST_MAP: Record<PlantCritterBoost, PlantCritterBoostOption> =
  Object.fromEntries(
    PLANT_CRITTER_BOOST_OPTIONS.map((o) => [o.id, o]),
  ) as Record<PlantCritterBoost, PlantCritterBoostOption>;

/**
 * Official ONI Farm Station "Farmer's Touch" (微肥):
 * +100% additive growth speed, consuming 5 kg Fertilizer per plant per cycle.
 */
export const FARMER_TOUCH_BONUS = 1.0;
export const FARMER_TOUCH_FERTILIZER_KG_PER_CYCLE = 5;

/** Multi-tile tree plants that cannot be placed in a Flower Pot even if solid-fertilized */
const NON_POTTABLE_PLANTS = new Set<string>(['plant_bonbon_tree', 'plant_arbor_tree']);

export interface MinimalPlantSpec {
  id: string;
  growthCycles?: number;
  mutatable?: boolean;
  inputs: ResourceFlow[];
  outputs: ResourceFlow[];
}

export function canPlantMutate(plant: { id: string; mutatable?: boolean }): boolean {
  if (typeof plant.mutatable === 'boolean') return plant.mutatable;
  return Boolean(WIKI_PLANT_MAP[plant.id]?.mutatable);
}

export function normalizePlantMutation(
  plant: { id: string; mutatable?: boolean },
  mutation?: PlantMutationId | string,
  spacedOutEnabled = true,
): PlantMutationId {
  if (!spacedOutEnabled || !canPlantMutate(plant)) return 'original';
  if (!mutation || mutation === 'original') return 'original';
  return PLANT_MUTATION_MAP[mutation as PlantMutationId] ? (mutation as PlantMutationId) : 'original';
}

/**
 * Returns true when a plant is eligible for the ONI Flower Pot Trick (花盆白嫖):
 * - Can be domesticated (not wild_only) and fits a pot (not multi-tile trees like Bonbon/Arbor)
 * - Requires at least one solid fertilizer input
 * - Does NOT require any liquid irrigation input (liquid pipes cannot be bypassed by a flower pot)
 */
export function canPlantUseFlowerPot(plant: MinimalPlantSpec): boolean {
  if (isWildOnlyPlant(plant.id)) return false;
  if (NON_POTTABLE_PLANTS.has(plant.id)) return false;
  if (!plant.inputs || plant.inputs.length === 0) return false;

  let hasSolid = false;
  for (const inp of plant.inputs) {
    const mat = ALL_MATERIAL_MAP[inp.materialId];
    if (!mat) continue;
    if (mat.state === 'liquid') return false;
    if (mat.state === 'solid') hasSolid = true;
  }
  return hasSolid;
}

export interface PlantGrowthOptions {
  count: number;
  wild?: boolean;
  flowerPot?: boolean;
  critterBoost?: PlantCritterBoost;
  farmerTouch?: boolean;
  mutation?: PlantMutationId;
  /** Whether Spaced Out! DLC is enabled (defaults to true if omitted by callers) */
  spacedOutEnabled?: boolean;
}

export interface ComputedPlantRates {
  wildOnly: boolean;
  canFlowerPot: boolean;
  canMutate: boolean;
  effectiveWild: boolean;
  effectiveFlowerPot: boolean;
  critterBoost: PlantCritterBoost;
  critterBonus: number;
  effectiveFarmerTouch: boolean;
  farmerTouchBonus: number;
  /** Resolved active Spaced Out! mutation ('original' when normal, non-mutatable, or Spaced Out! disabled) */
  mutation: PlantMutationId;
  mutationSpec: PlantMutationSpec;
  /** True when entry has a saved mutation but Spaced Out! DLC is currently disabled */
  mutationInactiveDueToDlc: boolean;
  /** Base domestic growth duration in cycles */
  baseGrowthCycles: number;
  /** Actual growth duration in cycles accounting for wild, boosts, and mutation MaturityMax */
  effectiveGrowthCycles: number;
  /** Absolute ONI additive growth rate fraction (e.g. 0.25 wild, 1.0 domestic/pot, 2.5 pot+grubgrub+farmerTouch) */
  growthSpeedFraction: number;
  /** Harvest frequency multiplier relative to domestic baseline (growthSpeedFraction / (1 + maturityMaxMod)) */
  harvestFrequencyMultiplier: number;
  /** Harvest yield amount multiplier per harvest (1 + yieldAmountMod) */
  yieldFactor: number;
  /** Fertilizer & liquid irrigation multiplier (1 + fertilizerUsageMod) */
  fertilizerMultiplier: number;
  /** Final multiplier applied directly to primary spec.outputs (accounts for wild_only, maturityMaxMod, yieldAmountMod) */
  outputMultiplier: number;
  /** Total per-cycle inputs for all `count` plants (merged by materialId) */
  inputs: Array<{ materialId: string; amountPerCycle: number }>;
  /** Total per-cycle outputs for all `count` plants (primary + mutation bonus crops merged by materialId) */
  outputs: Array<{ materialId: string; amountPerCycle: number }>;
  /** Per-cycle mutation bonus outputs (e.g. Licey +1 meal_lice/harvest, Exuberant +4 kg rot_pile/harvest) */
  bonusOutputs: Array<{ materialId: string; amountPerCycle: number }>;
  /** Compact cultivation mode label for reports/tooltips */
  modeLabel: string;
}

export function computePlantEffectiveRates(
  plant: MinimalPlantSpec,
  opts: PlantGrowthOptions,
): ComputedPlantRates {
  const count = Math.max(0, opts.count || 0);
  const wildOnly = isWildOnlyPlant(plant.id);
  const canFlowerPot = canPlantUseFlowerPot(plant);
  const canMutateFlag = canPlantMutate(plant);
  const spacedOutEnabled = opts.spacedOutEnabled ?? true;

  const hasSavedMutation =
    Boolean(opts.mutation) &&
    opts.mutation !== 'original' &&
    Boolean(PLANT_MUTATION_MAP[opts.mutation as PlantMutationId]);
  const mutationInactiveDueToDlc = canMutateFlag && hasSavedMutation && !spacedOutEnabled;

  const effectiveMutation = normalizePlantMutation(plant, opts.mutation, spacedOutEnabled);
  const mutationSpec = getPlantMutationSpec(effectiveMutation);

  const effectiveWild = wildOnly || Boolean(opts.wild);
  const effectiveFlowerPot = !effectiveWild && canFlowerPot && Boolean(opts.flowerPot);

  const critterBoost: PlantCritterBoost =
    opts.critterBoost && PLANT_CRITTER_BOOST_MAP[opts.critterBoost] ? opts.critterBoost : 'none';
  const critterBonus = PLANT_CRITTER_BOOST_MAP[critterBoost].bonus;

  // Farm Station Farmer's Touch applies only to domesticated or flower-potted crops (not wild)
  const effectiveFarmerTouch = !effectiveWild && Boolean(opts.farmerTouch);
  const farmerTouchBonus = effectiveFarmerTouch ? FARMER_TOUCH_BONUS : 0;

  const baseSpeed = effectiveWild ? 0.25 : 1.0;
  const growthSpeedFraction = baseSpeed + critterBonus + farmerTouchBonus;

  const maturityFactor = Math.max(0.05, 1 + mutationSpec.maturityMaxMod);
  const yieldFactor = Math.max(0, 1 + mutationSpec.yieldAmountMod);
  const fertilizerMultiplier = Math.max(0, 1 + mutationSpec.fertilizerUsageMod);

  const baseGrowthCycles = Math.max(
    0.5,
    plant.growthCycles ?? WIKI_PLANT_MAP[plant.id]?.growthCycles ?? 4,
  );
  const effectiveGrowthCycles = (baseGrowthCycles * maturityFactor) / growthSpeedFraction;

  // For wild_only plants, Wiki spec.outputs already represent their native 25% wild yield,
  // so critter pollination (+25% Mimika -> 50% speed) scales their output by growthSpeedFraction / 0.25.
  const harvestFrequencyMultiplier = wildOnly
    ? growthSpeedFraction / 0.25 / maturityFactor
    : growthSpeedFraction / maturityFactor;
  const outputMultiplier = harvestFrequencyMultiplier * yieldFactor;

  // Compute merged inputs
  const inputMap = new Map<string, number>();
  const addInput = (materialId: string, amt: number) => {
    if (amt <= 0) return;
    inputMap.set(materialId, (inputMap.get(materialId) || 0) + amt);
  };

  if (!effectiveWild && count > 0) {
    for (const inp of plant.inputs) {
      const mat = ALL_MATERIAL_MAP[inp.materialId];
      if (effectiveFlowerPot && mat?.state === 'solid') {
        // Flower Pot Trick eliminates solid fertilizer inputs while keeping gas absorption (e.g. CO2/Cl2)
        continue;
      }
      // ONI FertilizerUsageMod scales solid fertilizer and liquid irrigation, NOT atmospheric gas absorption
      const isFertOrIrrig = !mat || mat.state === 'solid' || mat.state === 'liquid';
      const scale = isFertOrIrrig ? fertilizerMultiplier : 1;
      addInput(inp.materialId, inp.amountPerCycle * count * scale);
    }
    if (effectiveFarmerTouch) {
      addInput('fertilizer', FARMER_TOUCH_FERTILIZER_KG_PER_CYCLE * count);
    }
  }

  const inputs = Array.from(inputMap.entries()).map(([materialId, amountPerCycle]) => ({
    materialId,
    amountPerCycle,
  }));

  // Compute merged outputs (primary + mutation bonus crops)
  const outputMap = new Map<string, number>();
  const addOutput = (materialId: string, amt: number) => {
    if (amt <= 0) return;
    outputMap.set(materialId, (outputMap.get(materialId) || 0) + amt);
  };

  for (const out of plant.outputs) {
    addOutput(out.materialId, out.amountPerCycle * count * outputMultiplier);
  }

  const bonusOutputs: Array<{ materialId: string; amountPerCycle: number }> = [];
  if (mutationSpec.bonusCrop && count > 0 && effectiveGrowthCycles > 0) {
    const bonusAmt = (mutationSpec.bonusCrop.amountPerHarvest * count) / effectiveGrowthCycles;
    if (bonusAmt > 0) {
      bonusOutputs.push({
        materialId: mutationSpec.bonusCrop.materialId,
        amountPerCycle: bonusAmt,
      });
      addOutput(mutationSpec.bonusCrop.materialId, bonusAmt);
    }
  }

  const outputs = Array.from(outputMap.entries()).map(([materialId, amountPerCycle]) => ({
    materialId,
    amountPerCycle,
  }));

  const parts: string[] = [];
  if (wildOnly) parts.push('仅野生');
  else if (effectiveWild) parts.push('野生');
  else if (effectiveFlowerPot) parts.push('花盆白嫖');
  else parts.push('培育');

  if (effectiveMutation !== 'original') {
    parts.push(`变异·${mutationSpec.name}`);
  }
  if (critterBoost !== 'none') {
    parts.push(PLANT_CRITTER_BOOST_MAP[critterBoost].shortLabel);
  }
  if (effectiveFarmerTouch) {
    parts.push('微肥+100%');
  }

  return {
    wildOnly,
    canFlowerPot,
    canMutate: canMutateFlag,
    effectiveWild,
    effectiveFlowerPot,
    critterBoost,
    critterBonus,
    effectiveFarmerTouch,
    farmerTouchBonus,
    mutation: effectiveMutation,
    mutationSpec,
    mutationInactiveDueToDlc,
    baseGrowthCycles,
    effectiveGrowthCycles,
    growthSpeedFraction,
    harvestFrequencyMultiplier,
    yieldFactor,
    fertilizerMultiplier,
    outputMultiplier,
    inputs,
    outputs,
    bonusOutputs,
    modeLabel: parts.join(' · '),
  };
}
