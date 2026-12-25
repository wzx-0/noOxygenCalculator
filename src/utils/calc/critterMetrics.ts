import {
  BYPRODUCT_PROCESSORS_BY_INPUT,
  BYPRODUCT_PROCESSOR_MAP,
} from '../../data/critters';
import type {
  CritterByproductProcessor,
  CritterLifecycleSpec,
  CritterSpec,
  EggOutputMode,
  IncubationBoostMode,
  ResolvedEggOutputMode,
  SeaquineMilkMode,
} from '../../types/oni';
import {
  type CritterStartupSimulationResult,
  getCritterLifecycleSpec,
  getIncubationSpeedMultiplier,
  getMaxHappinessBonus,
  resolveEggOutputMode,
  simulateCritterStartupToSteadyState,
} from '../critterLifecycle';

export function computeCritterMetabolismMult(
  isAquatic: boolean,
  tameHappy: boolean,
  aquaticGroomed: boolean,
): number {
  if (isAquatic) {
    if (tameHappy && aquaticGroomed) return 1.0;
    if (tameHappy) return 0.2; // Tame Glum (-1 happiness): HappinessMonitor -80% metabolism
    return 0.25; // Wild
  }
  return tameHappy ? 1.0 : 0.25;
}

export function computeEggsPerCycle(
  critter: { id?: string; isAquatic: boolean; eggsPerCycleHappy: number; eggsPerCycleWild: number },
  tameHappy: boolean,
  aquaticGroomed: boolean,
  happinessBonus = 0,
): number {
  const maxBonus = getMaxHappinessBonus(critter.id);
  const safeBonus = Math.max(0, Math.min(maxBonus, happinessBonus || 0));
  const totalHappiness = 4 + safeBonus;
  // ONI U60 official formula: each +1 happiness above 0 adds +225% of base wild rate (so H=4 -> 10x, H=7 -> 16.75x, H=10 -> 23.5x, Beakon H=12 -> 28x).
  const scaledHappyRate =
    safeBonus === 0
      ? critter.eggsPerCycleHappy
      : critter.eggsPerCycleWild > 0 && Math.abs(critter.eggsPerCycleHappy / critter.eggsPerCycleWild - 10) < 0.05
        ? critter.eggsPerCycleWild * (1 + 2.25 * totalHappiness)
        : critter.eggsPerCycleHappy * ((1 + 2.25 * totalHappiness) / 10);

  if (critter.isAquatic) {
    if (tameHappy && aquaticGroomed) return scaledHappyRate;
    if (tameHappy) return critter.eggsPerCycleWild; // Tame Glum (-1 happiness): +0% fertility bonus -> 1x wild rate
    return critter.eggsPerCycleWild;
  }
  return tameHappy ? scaledHappyRate : critter.eggsPerCycleWild;
}

export interface StarvationPassiveOutputSummary {
  materialId: string;
  amountPerCycle: number;
  perCritterRate: number;
  note: string;
}

export type CritterMeatMaterialId =
  | 'meat'
  | 'pacu_fillet'
  | 'tough_meat'
  | 'squid_meat'
  | 'shellfish_meat'
  | 'prehistoric_pacu_fillet';

export interface CritterEggAndSpaceMetrics {
  canLayEggs: boolean;
  eggMode: ResolvedEggOutputMode;
  incubationBoost: IncubationBoostMode;
  seaquineMilkMode: SeaquineMilkMode;
  /** Extra happiness above standard groomed (+4) */
  happinessBonus: number;
  /** Effective total happiness (0 wild, 4+bonus groomed tame) */
  totalHappiness: number;
  /** Adult daily fertility gain in %/cycle (e.g. 156.67%/c for 25c critter at H=+10) */
  adultFertilityPctPerCycle: number;
  lifecycle: CritterLifecycleSpec;
  /** True when user picked hatch_drown for an aquatic/amphibious critter that cannot drown */
  drownBlockedWarning: boolean;
  /** Lifecycle-averaged egg laying rate per slot per cycle (accounting for baby stage in self-replacing ranch) */
  eggsPerCritterPerCycle: number;
  /** Cycles per egg for 1 critter slot (null if non-egg-laying or 0 egg rate) */
  eggIntervalCycles: number | null;
  totalEggsPerCycle: number;
  /** Eggs/cycle that MUST hatch to replace aging adults (count / lifespanCycles) */
  replacementEggsPerCycle: number;
  /** True when totalEggsPerCycle >= required replacement rate (herd is self-sustaining) */
  isSelfSustaining: boolean;
  /** Surplus eggs/cycle available for excess slaughter / starvation room / live prey / bin inactivation / cracking */
  excessEggsPerCycle: number;
  /** Steady-state live critters resident in starvation room (only >0 in hatch_starve mode) */
  starvationLiveCount: number;
  /** Steady-state incubating excess eggs in starvation room (only >0 in hatch_starve mode) */
  starvationEggBufferCount: number;
  /** Steady-state total entities (live + eggs) in starvation room */
  starvationTotalPeakCount: number;
  /** Live prey heads/cycle supplied to predators (only >0 in hatch_live_prey mode) */
  livePreyHeadsPerCycle: number;
  /** Steady-state incubating excess eggs in isolated hatching room (only >0 in hatch_live_prey mode) */
  livePreyEggBufferCount: number;
  /** Passive material secreted by live critters in starvation room (e.g. Slogo/Glidgo Mucin) */
  starvationPassiveOutput: StarvationPassiveOutputSummary | null;
  /** Dynamic Seaquine Ovolene output (kg/cycle) considering -50% fertility per 100 kg milking */
  seaquineOvoleneKgPerCycle: number;
  /** Ambient heated omelette kcal/cycle if bin_heat_omelette (2800 kcal per kg raw egg, 0 power/labor) */
  autoHeatedOmeletteKcalPerCycle: number;
  tilesPerCritter: number;
  maxPer96Room: number;
  totalTilesNeeded: number;
  roomsNeeded96: number;
  eggMassKg: number;
  meatMaterialId: CritterMeatMaterialId;
  /** Old-age replacement adult meat (kg/cycle), always produced when breeders replace aging adults */
  replacementMeatKgPerCycle: number;
  meatKgPerCycle: number;
  rawEggKgPerCycle: number;
  eggShellKgPerCycle: number;
  /** Extra outputs dropped at the Egg Cracker only in crack_grill_omelette mode (e.g. LightBug 5 kg NaturalResin/egg). */
  crackBonusOutputs: Array<{ materialId: string; amountPerCycle: number }>;
  /** Non-meat adult death drops (e.g. Spigot Seal 50 kg Tallow, Pokeshell 60 kg CrabShell, Oakshell 500 kg CrabWoodShell). */
  deathDropOutputs: Array<{ materialId: string; amountPerCycle: number }>;
  /** Side-by-side comparison yields for Hatch vs Crack/Bin Egg (excess eggs + replacement meat) */
  hatchMeatKgPerCycle: number;
  hatchEggShellKgPerCycle: number;
  crackRawEggKgPerCycle: number;
  crackEggShellKgPerCycle: number;
  /** Discrete startup simulation from 1 egg (0% incubation) -> steady state */
  startup: CritterStartupSimulationResult;
}

export function getCritterRawEggKgPerEgg(
  critter: Pick<CritterSpec, 'eggShellKgPerEgg' | 'rawEggKgPerEgg' | 'eggsPerCycleHappy'>,
): number {
  if (critter.eggsPerCycleHappy <= 0) return 0;
  // Standard ONI critters split egg mass 50% Raw Egg / 50% Egg Shell.
  // Exceptions (Pacu/Beakon/Snail/Squid = 0% shell, Jawbo/Orehull = 1/3 shell, Gnit = preventEggDrops,
  // LightBug = 0.5 kg on storage bin inactivation vs 0.1 kg at Egg Cracker) specify rawEggKgPerEgg explicitly.
  return critter.rawEggKgPerEgg !== undefined
    ? Math.max(0, critter.rawEggKgPerEgg)
    : Math.max(0, critter.eggShellKgPerEgg);
}

export function getCritterCrackRawEggKgPerEgg(
  critter: Pick<
    CritterSpec,
    'eggShellKgPerEgg' | 'rawEggKgPerEgg' | 'crackRawEggKgPerEgg' | 'eggsPerCycleHappy'
  >,
): number {
  if (critter.eggsPerCycleHappy <= 0) return 0;
  if (critter.crackRawEggKgPerEgg !== undefined) {
    return Math.max(0, critter.crackRawEggKgPerEgg);
  }
  return getCritterRawEggKgPerEgg(critter);
}

export function getCritterCrackEggShellKgPerEgg(
  critter: Pick<CritterSpec, 'eggShellKgPerEgg' | 'crackEggShellKgPerEgg' | 'eggsPerCycleHappy'>,
): number {
  if (critter.eggsPerCycleHappy <= 0) return 0;
  if (critter.crackEggShellKgPerEgg !== undefined) {
    return Math.max(0, critter.crackEggShellKgPerEgg);
  }
  return Math.max(0, critter.eggShellKgPerEgg);
}

export function getCritterEggMassKg(
  critter: Pick<CritterSpec, 'id' | 'eggShellKgPerEgg' | 'rawEggKgPerEgg' | 'eggsPerCycleHappy'>,
): number {
  if (critter.eggsPerCycleHappy <= 0) return 0;
  return Math.max(0, critter.eggShellKgPerEgg) + getCritterRawEggKgPerEgg(critter);
}

/**
 * Calibrated cooked-equivalent kcal/kg for ranch food summaries (raw_egg & squid_meat stay raw kcal).
 * Matches TUNING/FOOD.cs & SmokerConfig.cs:
 *   meat -> CookedMeat 2,000 | pacu_fillet / shellfish_meat -> CookedFish 1,600
 *   prehistoric_pacu_fillet -> SmokedFish 4*2800/6 = 1,866.67 | tough_meat -> SmokedDinosaurMeat 3.2*5000/6 = 2,666.67
 *   squid_meat -> raw 800 | raw_egg -> raw 1,600 | omelette -> CookedEgg 2,800
 */
export function getRanchFoodEquivKcalPerKg(materialId: string): number {
  switch (materialId) {
    case 'pacu_fillet':
    case 'shellfish_meat':
      return 1600;
    case 'prehistoric_pacu_fillet':
      return (4 * 2800) / 6;
    case 'tough_meat':
      return (3.2 * 5000) / 6;
    case 'squid_meat':
      return 800;
    case 'raw_egg':
      return 1600;
    case 'omelette':
      return 2800;
    case 'meat':
    default:
      return 2000;
  }
}

export function computeCritterEggAndSpaceMetrics(
  critter: Pick<
    CritterSpec,
    | 'id'
    | 'isAquatic'
    | 'eggsPerCycleHappy'
    | 'eggsPerCycleWild'
    | 'tilesPerCritter'
    | 'meatKgPerDeath'
    | 'meatType'
    | 'eggShellKgPerEgg'
    | 'rawEggKgPerEgg'
    | 'crackEggShellKgPerEgg'
    | 'crackRawEggKgPerEgg'
    | 'crackBonusOutputsPerEgg'
    | 'deathDropOutputs'
  >,
  count: number,
  tameHappy: boolean,
  aquaticGroomed: boolean,
  eggMode?: EggOutputMode,
  incubationBoost: IncubationBoostMode = 'natural',
  seaquineMilkMode: SeaquineMilkMode = 'sustain_milk',
  happinessBonus = 0,
): CritterEggAndSpaceMetrics {
  const safeCount = Math.max(0, count);
  const canLayEggs = critter.eggsPerCycleHappy > 0;
  const lifecycle = getCritterLifecycleSpec(critter.id);
  const resolvedMode = resolveEggOutputMode(eggMode, canLayEggs, lifecycle);
  const drownBlockedWarning = canLayEggs && resolvedMode === 'hatch_drown' && !lifecycle.canDrown;

  const maxBonus = getMaxHappinessBonus(critter.id);
  const effectiveBonus =
    tameHappy && (!critter.isAquatic || aquaticGroomed)
      ? Math.max(0, Math.min(maxBonus, happinessBonus || 0))
      : 0;
  const totalHappiness = !tameHappy
    ? 0
    : critter.isAquatic && !aquaticGroomed
      ? 1
      : 4 + effectiveBonus;

  // Adult laying rate while mature (eggs/cycle/adult)
  const adultBaseEggsPerCycle = computeEggsPerCycle(
    critter,
    tameHappy,
    aquaticGroomed,
    effectiveBonus,
  );
  const adultFertilityPctPerCycle = adultBaseEggsPerCycle * 100;

  const adultLifespan = Math.max(1, lifecycle.lifespanCycles - lifecycle.babyCycles);
  // Full-lifecycle steady-state slot average: each self-replacing ranch slot spends babyCycles maturing + adultLifespan laying
  const adultFraction =
    lifecycle.lifespanCycles > 0 && lifecycle.lifespanCycles < 999
      ? adultLifespan / lifecycle.lifespanCycles
      : 1;
  const slotBaseEggsPerCycle = adultBaseEggsPerCycle * adultFraction;
  const requiredRepPerCritter =
    canLayEggs && lifecycle.lifespanCycles > 0 && lifecycle.lifespanCycles < 999
      ? 1 / lifecycle.lifespanCycles
      : 0;

  // Seaquine special mechanic: milking 100 kg Ovolene at >=75% fertility deducts 50% fertility (0.5 egg progress)
  // => 1.0 egg progress diverted to milking produces 200 kg Ovolene.
  const isSeaquine = critter.id === 'seaquine';
  let eggsPerCritterPerCycle = slotBaseEggsPerCycle;
  let seaquineOvoleneKgPerCycle = 0;

  if (isSeaquine && safeCount > 0) {
    if (seaquineMilkMode === 'full_milk') {
      eggsPerCritterPerCycle = 0;
      seaquineOvoleneKgPerCycle = safeCount * slotBaseEggsPerCycle * 200;
    } else if (seaquineMilkMode === 'sustain_milk') {
      const reservedForRep = Math.min(slotBaseEggsPerCycle, requiredRepPerCritter);
      const milkableFertility = Math.max(0, slotBaseEggsPerCycle - reservedForRep);
      eggsPerCritterPerCycle = reservedForRep;
      seaquineOvoleneKgPerCycle = safeCount * milkableFertility * 200;
    } else {
      // 'none': full breeding, 0 Ovolene
      eggsPerCritterPerCycle = slotBaseEggsPerCycle;
      seaquineOvoleneKgPerCycle = 0;
    }
  }

  const eggIntervalCycles =
    eggsPerCritterPerCycle > 0.0001 ? 1 / eggsPerCritterPerCycle : null;
  const totalEggsPerCycle = eggsPerCritterPerCycle * safeCount;

  const requiredReplacementEggsPerCycle = canLayEggs ? safeCount * requiredRepPerCritter : 0;
  const isSelfSustaining =
    canLayEggs && totalEggsPerCycle + 1e-6 >= requiredReplacementEggsPerCycle;
  const replacementEggsPerCycle = canLayEggs
    ? Math.min(totalEggsPerCycle, requiredReplacementEggsPerCycle)
    : 0;
  const excessEggsPerCycle = Math.max(0, totalEggsPerCycle - replacementEggsPerCycle);

  // Starvation-room steady-state population & passive secretions (e.g. Slogo/Glidgo Mucin in hatch_starve)
  const effectiveStarveLife = Math.min(lifecycle.lifespanCycles, lifecycle.starveCycles);
  const starvationLiveCount =
    resolvedMode === 'hatch_starve' && excessEggsPerCycle > 0
      ? excessEggsPerCycle * effectiveStarveLife
      : 0;
  const starvationEggBufferCount =
    resolvedMode === 'hatch_starve' && excessEggsPerCycle > 0
      ? excessEggsPerCycle * lifecycle.incubationCycles
      : 0;
  const starvationTotalPeakCount = starvationLiveCount + starvationEggBufferCount;
  const starvationPassiveOutput: StarvationPassiveOutputSummary | null =
    resolvedMode === 'hatch_starve' &&
    lifecycle.starvationPassiveOutput &&
    starvationLiveCount > 0.01
      ? {
          materialId: lifecycle.starvationPassiveOutput.materialId,
          amountPerCycle: starvationLiveCount * lifecycle.starvationPassiveOutput.amountPerCycle,
          perCritterRate: lifecycle.starvationPassiveOutput.amountPerCycle,
          note: lifecycle.starvationPassiveOutput.note,
        }
      : null;

  const tilesPerCritter = critter.tilesPerCritter;
  const maxPer96Room = tilesPerCritter > 0 ? Math.max(1, Math.floor(96 / tilesPerCritter)) : 99;
  const totalTilesNeeded = safeCount * tilesPerCritter;
  const roomsNeeded96 =
    safeCount > 0 && tilesPerCritter > 0 ? Math.ceil(safeCount / maxPer96Room) : 0;

  const eggMassKg = getCritterEggMassKg(critter);
  const rawEggPerEggKg = getCritterRawEggKgPerEgg(critter);
  const crackRawEggPerEggKg = getCritterCrackRawEggKgPerEgg(critter);
  const crackEggShellPerEggKg = getCritterCrackEggShellKgPerEgg(critter);
  const meatMaterialId: CritterMeatMaterialId =
    critter.meatType === 'pacu_fillet'
      ? 'pacu_fillet'
      : critter.meatType === 'shellfish_meat'
        ? 'shellfish_meat'
        : critter.meatType === 'prehistoric_pacu_fillet'
          ? 'prehistoric_pacu_fillet'
          : critter.meatType === 'tough_meat'
            ? 'tough_meat'
            : critter.meatType === 'squid_meat'
              ? 'squid_meat'
              : 'meat';

  // Hatch-all modes (hatch_drown / hatch_starve): replacement eggs replace dying adults + excess eggs hatch & die
  const hatchMeatKgPerCycle =
    totalEggsPerCycle > 0 && critter.meatKgPerDeath > 0
      ? totalEggsPerCycle * critter.meatKgPerDeath
      : 0;
  const hatchEggShellKgPerCycle =
    totalEggsPerCycle > 0 && critter.eggShellKgPerEgg > 0
      ? totalEggsPerCycle * critter.eggShellKgPerEgg
      : 0;

  // Egg-to-Omelette modes (bin_heat_omelette / crack_grill_omelette):
  // - Replacement eggs ALWAYS hatch (using prefab Mass × eggShellRatio for shell + adult meat).
  // - bin_heat_omelette inactivates excess eggs via IncubationMonitor (uses prefab Mass × eggShellRatio).
  // - crack_grill_omelette cracks excess eggs via EggCrackerConfig (uses eggMassToDrop × eggShellRatio; differs for LightBugs!).
  // Live-prey mode (hatch_live_prey):
  // - Replacement eggs hatch to maintain breeders (yielding old-age replacementMeatKgPerCycle + egg shells).
  // - Excess eggs hatch naturally into livePreyHeadsPerCycle (yielding egg shells, NO automatic dead meat until overflow resolver).
  const isBinHeatMode = resolvedMode === 'bin_heat_omelette';
  const isCrackMode = resolvedMode === 'crack_grill_omelette';
  const isOmeletteMode = isBinHeatMode || isCrackMode;
  const isLivePreyMode = resolvedMode === 'hatch_live_prey';
  const excessRawEggUnitKg = isCrackMode ? crackRawEggPerEggKg : rawEggPerEggKg;
  const excessShellUnitKg = isCrackMode ? crackEggShellPerEggKg : critter.eggShellKgPerEgg;

  const crackRawEggKgPerCycle =
    excessEggsPerCycle > 0 && excessRawEggUnitKg > 0 ? excessEggsPerCycle * excessRawEggUnitKg : 0;
  const replacementMeatKgPerCycle =
    replacementEggsPerCycle > 0 && critter.meatKgPerDeath > 0
      ? replacementEggsPerCycle * critter.meatKgPerDeath
      : 0;
  const crackEggShellKgPerCycle =
    replacementEggsPerCycle * Math.max(0, critter.eggShellKgPerEgg) +
    excessEggsPerCycle * Math.max(0, excessShellUnitKg);

  const livePreyHeadsPerCycle = isLivePreyMode ? excessEggsPerCycle : 0;
  const effIncubationCycles =
    lifecycle.incubationCycles / Math.max(1, getIncubationSpeedMultiplier(incubationBoost));
  const livePreyEggBufferCount =
    isLivePreyMode && excessEggsPerCycle > 0 ? excessEggsPerCycle * effIncubationCycles : 0;

  const meatKgPerCycle =
    isOmeletteMode || isLivePreyMode ? replacementMeatKgPerCycle : hatchMeatKgPerCycle;
  const rawEggKgPerCycle = isOmeletteMode ? crackRawEggKgPerCycle : 0;
  const eggShellKgPerCycle = isOmeletteMode ? crackEggShellKgPerCycle : hatchEggShellKgPerCycle;
  const crackBonusOutputs =
    isCrackMode &&
    excessEggsPerCycle > 0 &&
    critter.crackBonusOutputsPerEgg &&
    critter.crackBonusOutputsPerEgg.length > 0
      ? critter.crackBonusOutputsPerEgg
          .filter((b) => b.amountPerEgg > 0)
          .map((b) => ({
            materialId: b.materialId,
            amountPerCycle: excessEggsPerCycle * b.amountPerEgg,
          }))
      : [];
  const deathCountPerCycle =
    isOmeletteMode || isLivePreyMode ? replacementEggsPerCycle : totalEggsPerCycle;
  const deathDropOutputs =
    deathCountPerCycle > 0 && critter.deathDropOutputs && critter.deathDropOutputs.length > 0
      ? critter.deathDropOutputs
          .filter((d) => d.amountPerDeath > 0)
          .map((d) => ({
            materialId: d.materialId,
            amountPerCycle: deathCountPerCycle * d.amountPerDeath,
          }))
      : [];
  const autoHeatedOmeletteKcalPerCycle = isBinHeatMode ? rawEggKgPerCycle * 2800 : 0;

  // Pass adult laying rate to discrete simulator (it simulates babyCycles + adultLifespan explicitly!)
  const startup = simulateCritterStartupToSteadyState(
    critter,
    Math.max(1, safeCount),
    adultBaseEggsPerCycle,
    resolvedMode,
    incubationBoost,
    seaquineMilkMode,
  );

  return {
    canLayEggs,
    eggMode: resolvedMode,
    incubationBoost,
    seaquineMilkMode,
    happinessBonus: effectiveBonus,
    totalHappiness,
    adultFertilityPctPerCycle,
    lifecycle,
    drownBlockedWarning,
    eggsPerCritterPerCycle,
    eggIntervalCycles,
    totalEggsPerCycle,
    replacementEggsPerCycle,
    isSelfSustaining,
    excessEggsPerCycle,
    starvationLiveCount,
    starvationEggBufferCount,
    starvationTotalPeakCount,
    livePreyHeadsPerCycle,
    livePreyEggBufferCount,
    starvationPassiveOutput,
    seaquineOvoleneKgPerCycle,
    autoHeatedOmeletteKcalPerCycle,
    tilesPerCritter,
    maxPer96Room,
    totalTilesNeeded,
    roomsNeeded96,
    eggMassKg,
    meatMaterialId,
    replacementMeatKgPerCycle,
    meatKgPerCycle,
    rawEggKgPerCycle,
    eggShellKgPerCycle,
    crackBonusOutputs,
    deathDropOutputs,
    hatchMeatKgPerCycle,
    hatchEggShellKgPerCycle,
    crackRawEggKgPerCycle,
    crackEggShellKgPerCycle,
    startup,
  };
}

export interface ProcessableByproductGroup {
  inputMaterialId: string;
  rawAmountPerCycle: number;
  activeProcessor: CritterByproductProcessor | null;
  processors: CritterByproductProcessor[];
}

export interface AppliedByproductProcessingResult {
  finalOutputs: Array<{
    materialId: string;
    amountPerCycle: number;
    sourceTag: string;
    fromProcessor?: string;
  }>;
  extraInputs: Array<{
    materialId: string;
    amountPerCycle: number;
    sourceTag: string;
  }>;
  processableGroups: ProcessableByproductGroup[];
}

/**
 * Applies any selected critter byproduct processors (e.g. Ovolene -> Caviar + Mucin,
 * Brackene -> Brackwax/Plastic + Brine, Coquina -> Pearl + Lime, Molt/Egg Shell -> Lime, etc.).
 */
export function applyCritterByproductProcessing(
  rawOutputs: Array<{ materialId: string; amountPerCycle: number; sourceTag: string }>,
  processingOptions?: Record<string, string>,
): AppliedByproductProcessingResult {
  const finalOutputs: AppliedByproductProcessingResult['finalOutputs'] = [];
  const extraInputs: AppliedByproductProcessingResult['extraInputs'] = [];
  const rawByMat = new Map<string, number>();

  for (const item of rawOutputs) {
    if (item.amountPerCycle <= 0) continue;
    rawByMat.set(item.materialId, (rawByMat.get(item.materialId) || 0) + item.amountPerCycle);

    const chosenId = processingOptions?.[item.materialId];
    const proc =
      chosenId && chosenId !== 'raw' ? BYPRODUCT_PROCESSOR_MAP[chosenId] : undefined;

    if (proc && proc.inputMaterialId === item.materialId) {
      if (proc.extraInputsPerKg) {
        for (const extra of proc.extraInputsPerKg) {
          extraInputs.push({
            materialId: extra.materialId,
            amountPerCycle: item.amountPerCycle * extra.ratio,
            sourceTag: `(${proc.station})`,
          });
        }
      }
      for (const out of proc.outputsPerKg) {
        finalOutputs.push({
          materialId: out.materialId,
          amountPerCycle: item.amountPerCycle * out.ratio,
          sourceTag: `${item.sourceTag} · ${proc.station}`,
          fromProcessor: proc.id,
        });
      }
    } else {
      finalOutputs.push({
        materialId: item.materialId,
        amountPerCycle: item.amountPerCycle,
        sourceTag: item.sourceTag,
      });
    }
  }

  const processableGroups: ProcessableByproductGroup[] = [];
  for (const [matId, amt] of rawByMat.entries()) {
    const processors = BYPRODUCT_PROCESSORS_BY_INPUT[matId];
    if (!processors || processors.length === 0) continue;
    const chosenId = processingOptions?.[matId];
    const activeProcessor =
      chosenId && chosenId !== 'raw' && BYPRODUCT_PROCESSOR_MAP[chosenId]?.inputMaterialId === matId
        ? BYPRODUCT_PROCESSOR_MAP[chosenId]
        : null;
    processableGroups.push({
      inputMaterialId: matId,
      rawAmountPerCycle: amt,
      activeProcessor,
      processors,
    });
  }

  return {
    finalOutputs,
    extraInputs,
    processableGroups,
  };
}
