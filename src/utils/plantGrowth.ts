import { ALL_MATERIAL_MAP } from '../data/activeCatalog';
import { isWildOnlyPlant } from '../data/envSpecs';
import { PlantCritterBoost, ResourceFlow } from '../types/oni';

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
  inputs: ResourceFlow[];
  outputs: ResourceFlow[];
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
}

export interface ComputedPlantRates {
  wildOnly: boolean;
  canFlowerPot: boolean;
  effectiveWild: boolean;
  effectiveFlowerPot: boolean;
  critterBoost: PlantCritterBoost;
  critterBonus: number;
  effectiveFarmerTouch: boolean;
  farmerTouchBonus: number;
  /** Absolute ONI growth speed fraction (e.g. 0.25 wild, 1.0 domestic/pot, 2.5 pot+grubgrub+farmerTouch) */
  growthSpeedFraction: number;
  /** Multiplier applied directly to spec.outputs (accounts for wild_only plants whose baseline is already wild 25%) */
  outputMultiplier: number;
  /** Total per-cycle inputs for all `count` plants (merged by materialId) */
  inputs: Array<{ materialId: string; amountPerCycle: number }>;
  /** Total per-cycle outputs for all `count` plants */
  outputs: Array<{ materialId: string; amountPerCycle: number }>;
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

  // For wild_only plants, Wiki spec.outputs already represent their native 25% wild yield,
  // so critter pollination (+25% Mimika -> 50% speed) scales their output by growthSpeedFraction / 0.25.
  const outputMultiplier = wildOnly ? growthSpeedFraction / 0.25 : growthSpeedFraction;

  // Compute merged inputs
  const inputMap = new Map<string, number>();
  const addInput = (materialId: string, amt: number) => {
    if (amt <= 0) return;
    inputMap.set(materialId, (inputMap.get(materialId) || 0) + amt);
  };

  if (!effectiveWild && count > 0) {
    for (const inp of plant.inputs) {
      if (effectiveFlowerPot) {
        const mat = ALL_MATERIAL_MAP[inp.materialId];
        // Flower Pot Trick eliminates solid fertilizer inputs while keeping gas absorption (e.g. CO2/Cl2)
        if (mat?.state === 'solid') continue;
      }
      addInput(inp.materialId, inp.amountPerCycle * count);
    }
    if (effectiveFarmerTouch) {
      addInput('fertilizer', FARMER_TOUCH_FERTILIZER_KG_PER_CYCLE * count);
    }
  }

  const inputs = Array.from(inputMap.entries()).map(([materialId, amountPerCycle]) => ({
    materialId,
    amountPerCycle,
  }));

  const outputs = plant.outputs.map((out) => ({
    materialId: out.materialId,
    amountPerCycle: out.amountPerCycle * count * outputMultiplier,
  }));

  const parts: string[] = [];
  if (wildOnly) parts.push('仅野生');
  else if (effectiveWild) parts.push('野生');
  else if (effectiveFlowerPot) parts.push('花盆白嫖');
  else parts.push('培育');

  if (critterBoost !== 'none') {
    parts.push(PLANT_CRITTER_BOOST_MAP[critterBoost].shortLabel);
  }
  if (effectiveFarmerTouch) {
    parts.push('微肥+100%');
  }

  return {
    wildOnly,
    canFlowerPot,
    effectiveWild,
    effectiveFlowerPot,
    critterBoost,
    critterBonus,
    effectiveFarmerTouch,
    farmerTouchBonus,
    growthSpeedFraction,
    outputMultiplier,
    inputs,
    outputs,
    modeLabel: parts.join(' · '),
  };
}
