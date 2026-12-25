import { SHARED_CATALOG } from '../data/sharedCatalog';
import {
  CritterLifecycleSpec,
  CritterSpec,
  EggOutputMode,
  IncubationBoostMode,
  ResolvedEggOutputMode,
  SeaquineMilkMode,
} from '../types/oni';

/**
 * Official ONI Wiki (U60 + All DLCs) critter lifecycle table loaded from shared/catalog.json (SSOT).
 * Standard ONI formula: natural incubation = 20% of lifespan (e.g. 100c -> 20c, 150c -> 30c, 25c -> 5c);
 * juvenile baby stage = 5 cycles across egg-laying species; Storage Bin egg inactivation = 10 cycles (-10%/c).
 */
export const STORAGE_BIN_INACTIVATE_CYCLES = 10;
export const OMELETTE_HEAT_TEMP_C = 71.1; // Raw Egg cooks into Omelette above 70.85°C (~71.1°C safe target)

const DEFAULT_LAND_100: CritterLifecycleSpec = {
  lifespanCycles: 100,
  incubationCycles: 20,
  babyCycles: 5,
  starveCycles: 10,
  canDrown: true,
};

export const CRITTER_LIFECYCLE_MAP: Record<string, CritterLifecycleSpec> =
  SHARED_CATALOG.critterLifecycles;

export function getCritterLifecycleSpec(critterId: string): CritterLifecycleSpec {
  return CRITTER_LIFECYCLE_MAP[critterId] || DEFAULT_LAND_100;
}

export function getIncubationSpeedMultiplier(boost?: IncubationBoostMode): number {
  if (boost === 'incubator_lullaby') return 5;
  if (boost === 'cuddle_pip') return 2;
  return 1;
}

export function getIncubationBoostLabel(boost?: IncubationBoostMode): string {
  if (boost === 'incubator_lullaby') return '通电孵化器唱摇篮曲 (5×)';
  if (boost === 'cuddle_pip') return '毛绒树鼠拥抱 (2×)';
  return '自然地面/无电孵化 (1×)';
}

export function resolveEggOutputMode(
  mode: EggOutputMode | undefined,
  canLayEggs: boolean,
  lifecycle: CritterLifecycleSpec,
): ResolvedEggOutputMode {
  if (!canLayEggs) return lifecycle.canDrown ? 'hatch_drown' : 'hatch_starve';
  if (mode === 'bin_heat_omelette') return 'bin_heat_omelette';
  if (mode === 'crack_grill_omelette' || mode === 'crack_egg') return 'crack_grill_omelette';
  if (mode === 'hatch_live_prey') return 'hatch_live_prey';
  if (mode === 'hatch_starve') return 'hatch_starve';
  if (mode === 'hatch_drown') return 'hatch_drown';
  // Legacy 'hatch_meat' or undefined: pick drown for drownable land critters, starve for aquatic/amphibious
  return lifecycle.canDrown ? 'hatch_drown' : 'hatch_starve';
}

export function getEggModeShortLabel(mode: ResolvedEggOutputMode): string {
  switch (mode) {
    case 'hatch_drown':
      return '孵化淹死产肉';
    case 'hatch_starve':
      return '孵化饿死产肉';
    case 'hatch_live_prey':
      return '自然孵化作活体饲料';
    case 'bin_heat_omelette':
      return '箱子失活+加热煎蛋';
    case 'crack_grill_omelette':
      return '敲蛋桌+烤炉煎蛋';
  }
}

export function getSeaquineMilkModeLabel(mode: SeaquineMilkMode): string {
  switch (mode) {
    case 'none':
      return '不抽卵浆 (全繁殖)';
    case 'sustain_milk':
      return '自持补种+余量抽卵浆';
    case 'full_milk':
      return '满负荷抽卵浆 (0产蛋)';
  }
}

export interface HappinessBonusOption {
  bonus: number;
  totalHappiness: number;
  shortLabel: string;
  label: string;
  multText: string;
}

/**
 * ONI U60 official critter happiness -> reproduction scaling:
 * Base tame groomed = +4 happiness (1 + 4 * 2.25 = 10x wild rate).
 * Every extra +1 happiness adds +225% of base wild rate (+15%/cycle for 25c critters, +3.75%/cycle for 100c critters).
 * Standard critters cap at +6 extra bonus (Condo +1 + Brackene +5 => total +10, 23.5x).
 * Beakon (ParrotFish) uniquely gains +2 extra happiness from SurfaceAirConsumed (breathing O2 at water surface),
 * raising its cap to +8 extra bonus (Condo +1 + Surface O2 +2 + Brackene +5 => total +12, 28x).
 */
export const STANDARD_MAX_HAPPINESS_BONUS = 6;
export const BEAKON_MAX_HAPPINESS_BONUS = 8;

export function getMaxHappinessBonus(critterId?: string): number {
  return critterId === 'beakon' ? BEAKON_MAX_HAPPINESS_BONUS : STANDARD_MAX_HAPPINESS_BONUS;
}

export const HAPPINESS_BONUS_OPTIONS: HappinessBonusOption[] = [
  {
    bonus: 0,
    totalHappiness: 4,
    shortLabel: '幸福+4 (标准梳理)',
    label: '标准梳理 (总幸福 +4 · 10×)',
    multText: '10×',
  },
  {
    bonus: 1,
    totalHappiness: 5,
    shortLabel: '幸福+5 (公寓)',
    label: '梳理+公寓 +1 (总幸福 +5 · 12.25×)',
    multText: '12.25×',
  },
  {
    bonus: 3,
    totalHappiness: 7,
    shortLabel: '幸福+7 (直饮器·墨汁)',
    label: '直饮器喝墨汁 +3 (总幸福 +7 · 16.75×)',
    multText: '16.75×',
  },
  {
    bonus: 4,
    totalHappiness: 8,
    shortLabel: '幸福+8 (墨汁+公寓)',
    label: '墨汁+公寓 +4 (总幸福 +8 · 19×)',
    multText: '19×',
  },
  {
    bonus: 5,
    totalHappiness: 9,
    shortLabel: '幸福+9 (直饮器·咸乳)',
    label: '直饮器喝咸乳 +5 (总幸福 +9 · 21.25×)',
    multText: '21.25×',
  },
  {
    bonus: 6,
    totalHappiness: 10,
    shortLabel: '幸福+10 (满配咸乳+公寓)',
    label: '满配咸乳+公寓 +6 (总幸福 +10 · 23.5×)',
    multText: '23.5×',
  },
];

export const BEAKON_HAPPINESS_BONUS_OPTIONS: HappinessBonusOption[] = [
  {
    bonus: 0,
    totalHappiness: 4,
    shortLabel: '幸福+4 (标准梳理)',
    label: '标准梳理 (总幸福 +4 · 10×)',
    multText: '10×',
  },
  {
    bonus: 1,
    totalHappiness: 5,
    shortLabel: '幸福+5 (水下公寓)',
    label: '梳理+水下公寓 +1 (总幸福 +5 · 12.25×)',
    multText: '12.25×',
  },
  {
    bonus: 2,
    totalHappiness: 6,
    shortLabel: '幸福+6 (吸氧+2)',
    label: '梳理+水面吸氧 +2 (总幸福 +6 · 14.5×)',
    multText: '14.5×',
  },
  {
    bonus: 3,
    totalHappiness: 7,
    shortLabel: '幸福+7 (吸氧+公寓/墨汁)',
    label: '吸氧+公寓 / 直饮器墨汁 +3 (总幸福 +7 · 16.75×)',
    multText: '16.75×',
  },
  {
    bonus: 4,
    totalHappiness: 8,
    shortLabel: '幸福+8 (墨汁+公寓)',
    label: '墨汁+水下公寓 +4 (总幸福 +8 · 19×)',
    multText: '19×',
  },
  {
    bonus: 5,
    totalHappiness: 9,
    shortLabel: '幸福+9 (吸氧+墨汁/咸乳)',
    label: '吸氧+墨汁 / 直饮器咸乳 +5 (总幸福 +9 · 21.25×)',
    multText: '21.25×',
  },
  {
    bonus: 6,
    totalHappiness: 10,
    shortLabel: '幸福+10 (吸氧+墨汁+公寓/咸乳+公寓)',
    label: '吸氧+墨汁+公寓 / 咸乳+公寓 +6 (总幸福 +10 · 23.5×)',
    multText: '23.5×',
  },
  {
    bonus: 7,
    totalHappiness: 11,
    shortLabel: '幸福+11 (吸氧+咸乳)',
    label: '吸氧+直饮器咸乳 +7 (总幸福 +11 · 25.75×)',
    multText: '25.75×',
  },
  {
    bonus: 8,
    totalHappiness: 12,
    shortLabel: '幸福+12 (满配吸氧+咸乳+公寓)',
    label: '满配吸氧+咸乳+水下公寓 +8 (总幸福 +12 · 28×)',
    multText: '28×',
  },
];

export function getHappinessBonusOptions(critterId?: string): HappinessBonusOption[] {
  return critterId === 'beakon' ? BEAKON_HAPPINESS_BONUS_OPTIONS : HAPPINESS_BONUS_OPTIONS;
}

export function getHappinessBonusShortLabel(bonus?: number, critterId?: string): string {
  const safe = Math.max(0, Math.min(getMaxHappinessBonus(critterId), bonus ?? 0));
  const found = getHappinessBonusOptions(critterId).find((o) => o.bonus === safe);
  if (found) return found.shortLabel;
  return `幸福+${4 + safe}`;
}

export interface CritterStartupSimulationResult {
  canSimulate: boolean;
  reasonIfBlocked?: string;
  targetCount: number;
  effectiveIncubationCycles: number;
  babyCycles: number;
  adultLifespanCycles: number;
  disposalLagCycles: number;
  /** Cycle when starter egg matures into adult (incubation + baby) */
  firstAdultCycle: number | null;
  /** Cycle when starter adult lays its very first egg */
  firstOffspringEggCycle: number | null;
  /** Cycle when live adult population first hits targetCount */
  targetAdultsReachedCycle: number | null;
  /** Cycle when the first excess meat/raw_egg/omelette actually finishes disposal */
  firstExcessOutputCycle: number | null;
  /** Cycle when target population is reached AND excess pipeline reaches steady cadence */
  steadyStateCycle: number | null;
  /** Number of founder/early adults that died of old age during ramp-up and needed replacement */
  oldAgeDeathsDuringRamp: number;
  /** Estimated steady-state starving hatchlings residing in starvation chamber (hatch_starve) */
  starvingBufferCritters: number;
  /** Estimated steady-state eggs sitting in storage bin awaiting inactivation (bin_heat_omelette) */
  binBufferEggs: number;
  /** True when Seaquine full_milk prevents self-expansion from 1 egg */
  blockedBySeaquineFullMilk: boolean;
  /** Summary stages for compact visual timeline */
  stages: Array<{ label: string; startCycle: number; endCycle: number; note: string }>;
}

/**
 * Discrete-event simulation from 1 single 0%-incubation egg to targetCount steady-state output.
 * Models incubation -> 5-cycle babyhood -> adult periodic egg laying (with Seaquine -50% milk drop)
 * -> replacement of old-age deaths -> excess egg disposal lag (drown / starve / storage-bin 10c / crack).
 */
export function simulateCritterStartupToSteadyState(
  critter: Pick<CritterSpec, 'id' | 'isAquatic' | 'eggsPerCycleHappy' | 'eggsPerCycleWild' | 'meatKgPerDeath'>,
  targetCount: number,
  eggsPerCritterPerCycleBase: number,
  resolvedEggMode: ResolvedEggOutputMode,
  incubationBoost: IncubationBoostMode = 'natural',
  seaquineMilkMode: SeaquineMilkMode = 'sustain_milk',
): CritterStartupSimulationResult {
  const lifecycle = getCritterLifecycleSpec(critter.id);
  const boostMult = getIncubationSpeedMultiplier(incubationBoost);
  const effIncub = lifecycle.incubationCycles > 0 ? lifecycle.incubationCycles / boostMult : 0;
  const adultLifespan = Math.max(1, lifecycle.lifespanCycles - lifecycle.babyCycles);
  const safeTarget = Math.max(1, Math.round(targetCount));

  const disposalLag =
    resolvedEggMode === 'hatch_drown' || resolvedEggMode === 'hatch_live_prey'
      ? effIncub + 0.25
      : resolvedEggMode === 'hatch_starve'
        ? effIncub + lifecycle.starveCycles
        : resolvedEggMode === 'bin_heat_omelette'
          ? STORAGE_BIN_INACTIVATE_CYCLES
          : 0.25;

  const isSeaquine = critter.id === 'seaquine';
  const repRatePerCritter = 1 / adultLifespan;
  const effEggRatePerCritter =
    isSeaquine && seaquineMilkMode === 'full_milk'
      ? 0
      : isSeaquine && seaquineMilkMode === 'sustain_milk'
        ? Math.min(eggsPerCritterPerCycleBase, repRatePerCritter)
        : eggsPerCritterPerCycleBase;
  const steadyExcessEggsPerCycle = Math.max(
    0,
    safeTarget * (effEggRatePerCritter - repRatePerCritter),
  );
  const starvingBufferCritters =
    resolvedEggMode === 'hatch_starve' ? steadyExcessEggsPerCycle * lifecycle.starveCycles : 0;
  const binBufferEggs =
    resolvedEggMode === 'bin_heat_omelette'
      ? steadyExcessEggsPerCycle * STORAGE_BIN_INACTIVATE_CYCLES
      : 0;

  if (critter.eggsPerCycleHappy <= 0 || lifecycle.incubationCycles <= 0) {
    return {
      canSimulate: false,
      reasonIfBlocked: '该生物不通过产蛋繁殖（无单蛋爬坡周期）',
      targetCount: safeTarget,
      effectiveIncubationCycles: effIncub,
      babyCycles: lifecycle.babyCycles,
      adultLifespanCycles: adultLifespan,
      disposalLagCycles: disposalLag,
      firstAdultCycle: null,
      firstOffspringEggCycle: null,
      targetAdultsReachedCycle: null,
      firstExcessOutputCycle: null,
      steadyStateCycle: null,
      oldAgeDeathsDuringRamp: 0,
      starvingBufferCritters: 0,
      binBufferEggs: 0,
      blockedBySeaquineFullMilk: false,
      stages: [],
    };
  }

  if (isSeaquine && seaquineMilkMode === 'full_milk') {
    const firstAdult = effIncub + lifecycle.babyCycles;
    const firstMilk = firstAdult + (eggsPerCritterPerCycleBase > 0 ? 0.75 / eggsPerCritterPerCycleBase : 0);
    return {
      canSimulate: true,
      reasonIfBlocked: '满负荷抽卵浆每次达 75% 繁育度即扣 50%，无法自行产蛋扩繁，需独立种池补种',
      targetCount: safeTarget,
      effectiveIncubationCycles: effIncub,
      babyCycles: lifecycle.babyCycles,
      adultLifespanCycles: adultLifespan,
      disposalLagCycles: disposalLag,
      firstAdultCycle: Number(firstAdult.toFixed(1)),
      firstOffspringEggCycle: null,
      targetAdultsReachedCycle: safeTarget === 1 ? Number(firstAdult.toFixed(1)) : null,
      firstExcessOutputCycle: Number(firstMilk.toFixed(1)),
      steadyStateCycle: safeTarget === 1 ? Number(firstMilk.toFixed(1)) : null,
      oldAgeDeathsDuringRamp: 0,
      starvingBufferCritters: 0,
      binBufferEggs: 0,
      blockedBySeaquineFullMilk: true,
      stages: [
        {
          label: '首蛋孵化',
          startCycle: 0,
          endCycle: Number(effIncub.toFixed(1)),
          note: `${effIncub.toFixed(1)} 周期`,
        },
        {
          label: '幼年成长',
          startCycle: Number(effIncub.toFixed(1)),
          endCycle: Number(firstAdult.toFixed(1)),
          note: `${lifecycle.babyCycles} 周期`,
        },
        {
          label: '首次抽卵浆 (75%→25%)',
          startCycle: Number(firstAdult.toFixed(1)),
          endCycle: Number(firstMilk.toFixed(1)),
          note: '满抽不产蛋，需种池补种',
        },
      ],
    };
  }

  // Cannot self-sustain if wild/ungroomed egg rate <= 1 egg per adult lifetime
  const eggsPerAdultLife = eggsPerCritterPerCycleBase * adultLifespan;
  if (eggsPerCritterPerCycleBase <= 0 || eggsPerAdultLife <= 1.0001) {
    const firstAdult = effIncub + lifecycle.babyCycles;
    const firstEgg =
      eggsPerCritterPerCycleBase > 0 ? firstAdult + 1 / eggsPerCritterPerCycleBase : null;
    return {
      canSimulate: true,
      reasonIfBlocked:
        '当前野生/未驯化产蛋率仅约每代 1 枚（仅能 1:1 维持原有数量，无法从 1 枚蛋扩张至目标数量）',
      targetCount: safeTarget,
      effectiveIncubationCycles: effIncub,
      babyCycles: lifecycle.babyCycles,
      adultLifespanCycles: adultLifespan,
      disposalLagCycles: disposalLag,
      firstAdultCycle: Number(firstAdult.toFixed(1)),
      firstOffspringEggCycle: firstEgg !== null ? Number(firstEgg.toFixed(1)) : null,
      targetAdultsReachedCycle: safeTarget === 1 ? Number(firstAdult.toFixed(1)) : null,
      firstExcessOutputCycle: null,
      steadyStateCycle: null,
      oldAgeDeathsDuringRamp: 0,
      starvingBufferCritters: 0,
      binBufferEggs: 0,
      blockedBySeaquineFullMilk: false,
      stages: [
        {
          label: '首蛋孵化',
          startCycle: 0,
          endCycle: Number(effIncub.toFixed(1)),
          note: `${effIncub.toFixed(1)} 周期`,
        },
        {
          label: '幼年成长',
          startCycle: Number(effIncub.toFixed(1)),
          endCycle: Number(firstAdult.toFixed(1)),
          note: `${lifecycle.babyCycles} 周期`,
        },
      ],
    };
  }

  // Discrete simulation with dt = 0.25 cycle
  const dt = 0.25;
  const maxCycles = 900;
  const incubStep = effIncub > 0 ? dt / effIncub : 1;
  const fertStep = eggsPerCritterPerCycleBase * dt;

  // Replacement eggs & babies growing to fill targetCount
  const repEggs: number[] = [0]; // Starts with 1 egg at 0% incubation!
  const babies: number[] = [];
  const adults: Array<{ age: number; fertility: number }> = [];
  const excessFinishCycles: number[] = [];

  let firstAdultCycle: number | null = null;
  let firstOffspringEggCycle: number | null = null;
  let targetAdultsReachedCycle: number | null = null;
  let firstExcessOutputCycle: number | null = null;
  let oldAgeDeathsDuringRamp = 0;

  // Pre-seed replacement lead time: start hatching a replacement egg before an adult dies of old age
  const replaceLeadCycles = effIncub + lifecycle.babyCycles;

  for (let step = 1; step <= Math.round(maxCycles / dt); step++) {
    const t = step * dt;

    // 1. Advance replacement eggs
    for (let i = repEggs.length - 1; i >= 0; i--) {
      repEggs[i] += incubStep;
      if (repEggs[i] >= 1 - 1e-9) {
        repEggs.splice(i, 1);
        babies.push(0);
      }
    }

    // 2. Advance babies
    for (let i = babies.length - 1; i >= 0; i--) {
      babies[i] += dt;
      if (babies[i] >= lifecycle.babyCycles - 1e-9) {
        babies.splice(i, 1);
        adults.push({ age: lifecycle.babyCycles, fertility: 0 });
        if (firstAdultCycle === null) firstAdultCycle = t;
      }
    }

    // 3. Advance adults (age + fertility + old-age deaths)
    for (let i = adults.length - 1; i >= 0; i--) {
      const a = adults[i];
      a.age += dt;
      if (a.age >= lifecycle.lifespanCycles - 1e-9) {
        adults.splice(i, 1);
        if (targetAdultsReachedCycle === null) {
          oldAgeDeathsDuringRamp += 1;
        }
        continue;
      }
      a.fertility += fertStep;

      // Count how many adults will die within replaceLeadCycles so we proactively keep replacement eggs
      const dyingSoon = adults.filter(
        (x) => lifecycle.lifespanCycles - x.age <= replaceLeadCycles,
      ).length;
      const desiredPipeline = safeTarget + dyingSoon;
      const currentPipeline = adults.length + babies.length + repEggs.length;
      const needReplacementEgg = currentPipeline < desiredPipeline;

      // Seaquine special sustain_milk logic: once pipeline is full & no dying adult needs replacement,
      // milk at 75% fertility (-50% fertility -> 25%) instead of laying excess egg
      if (isSeaquine && seaquineMilkMode === 'sustain_milk' && !needReplacementEgg) {
        if (a.fertility >= 0.75 - 1e-9) {
          a.fertility -= 0.5;
          if (firstExcessOutputCycle === null) {
            firstExcessOutputCycle = t; // First Ovolene harvest!
          }
        }
        continue;
      }

      if (a.fertility >= 1 - 1e-9) {
        a.fertility -= 1;
        if (firstOffspringEggCycle === null) firstOffspringEggCycle = t;

        if (needReplacementEgg) {
          repEggs.push(0);
        } else {
          const finishT = t + disposalLag;
          excessFinishCycles.push(finishT);
          if (firstExcessOutputCycle === null || finishT < firstExcessOutputCycle) {
            firstExcessOutputCycle = finishT;
          }
        }
      }
    }

    if (targetAdultsReachedCycle === null && adults.length >= safeTarget) {
      targetAdultsReachedCycle = t;
    }

    // Stop once target reached AND at least one post-full-population excess output has completed
    if (
      targetAdultsReachedCycle !== null &&
      firstExcessOutputCycle !== null &&
      t >= targetAdultsReachedCycle + disposalLag + 1 / Math.max(0.05, eggsPerCritterPerCycleBase)
    ) {
      break;
    }
  }

  // Steady state is reached once targetCount adults are active AND excess eggs laid at full capacity finish disposal
  let steadyStateCycle: number | null = null;
  if (targetAdultsReachedCycle !== null) {
    if (isSeaquine && seaquineMilkMode === 'sustain_milk') {
      // Once full population is reached, next 75% milking hits steady Ovolene cadence
      steadyStateCycle =
        targetAdultsReachedCycle + 0.5 / Math.max(0.01, eggsPerCritterPerCycleBase);
    } else {
      // Excess egg laid at full population takes disposalLag to materialize as steady meat/omelette
      const postFullCycle = targetAdultsReachedCycle + disposalLag;
      steadyStateCycle =
        firstExcessOutputCycle !== null
          ? Math.max(postFullCycle, firstExcessOutputCycle)
          : postFullCycle;
    }
  }

  const stages: CritterStartupSimulationResult['stages'] = [];
  if (firstAdultCycle !== null) {
    stages.push({
      label: '首蛋孵化',
      startCycle: 0,
      endCycle: Number(effIncub.toFixed(1)),
      note: `${effIncub.toFixed(1)} 周期`,
    });
    stages.push({
      label: '幼年成长',
      startCycle: Number(effIncub.toFixed(1)),
      endCycle: Number(firstAdultCycle.toFixed(1)),
      note: `${lifecycle.babyCycles} 周期`,
    });
  }
  if (firstAdultCycle !== null && targetAdultsReachedCycle !== null) {
    if (targetAdultsReachedCycle > firstAdultCycle + 0.1) {
      stages.push({
        label: `扩繁至目标 ${safeTarget} 只`,
        startCycle: Number(firstAdultCycle.toFixed(1)),
        endCycle: Number(targetAdultsReachedCycle.toFixed(1)),
        note:
          oldAgeDeathsDuringRamp > 0
            ? `含 ${oldAgeDeathsDuringRamp} 次老死补种`
            : '无中途老死损耗',
      });
    }
  }
  if (targetAdultsReachedCycle !== null && steadyStateCycle !== null) {
    const tailLabel =
      isSeaquine && seaquineMilkMode === 'sustain_milk'
        ? '满编抽卵浆稳态'
        : resolvedEggMode === 'hatch_drown'
          ? '多余蛋孵化淹死延迟'
          : resolvedEggMode === 'hatch_live_prey'
            ? '多余蛋自然孵化供活体捕食'
            : resolvedEggMode === 'hatch_starve'
              ? '多余蛋孵化+饿死延迟'
              : resolvedEggMode === 'bin_heat_omelette'
                ? '箱子10周期失活+加热煎蛋'
                : '敲蛋桌即时出粮';
    stages.push({
      label: tailLabel,
      startCycle: Number(targetAdultsReachedCycle.toFixed(1)),
      endCycle: Number(steadyStateCycle.toFixed(1)),
      note: `+${Math.max(0, steadyStateCycle - targetAdultsReachedCycle).toFixed(1)} 周期`,
    });
  }

  return {
    canSimulate: true,
    targetCount: safeTarget,
    effectiveIncubationCycles: Number(effIncub.toFixed(2)),
    babyCycles: lifecycle.babyCycles,
    adultLifespanCycles: adultLifespan,
    disposalLagCycles: Number(disposalLag.toFixed(2)),
    firstAdultCycle: firstAdultCycle !== null ? Number(firstAdultCycle.toFixed(1)) : null,
    firstOffspringEggCycle:
      firstOffspringEggCycle !== null ? Number(firstOffspringEggCycle.toFixed(1)) : null,
    targetAdultsReachedCycle:
      targetAdultsReachedCycle !== null ? Number(targetAdultsReachedCycle.toFixed(1)) : null,
    firstExcessOutputCycle:
      firstExcessOutputCycle !== null ? Number(firstExcessOutputCycle.toFixed(1)) : null,
    steadyStateCycle: steadyStateCycle !== null ? Number(steadyStateCycle.toFixed(1)) : null,
    oldAgeDeathsDuringRamp,
    starvingBufferCritters: Number(starvingBufferCritters.toFixed(1)),
    binBufferEggs: Number(binBufferEggs.toFixed(1)),
    blockedBySeaquineFullMilk: false,
    stages,
  };
}
