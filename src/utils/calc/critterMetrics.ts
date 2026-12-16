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
    if (tameHappy) return 0.65; // Tame without Aquatic Grooming Station (ungroomed / glum penalty)
    return 0.25; // Wild
  }
  return tameHappy ? 1.0 : 0.25;
}

export function computeEggsPerCycle(
  critter: { isAquatic: boolean; eggsPerCycleHappy: number; eggsPerCycleWild: number },
  tameHappy: boolean,
  aquaticGroomed: boolean,
  happinessBonus = 0,
): number {
  const safeBonus = Math.max(0, Math.min(8, happinessBonus || 0));
  const totalHappiness = 4 + safeBonus;
  // ONI U60 official formula: each +1 happiness above 0 adds +225% of base wild rate (so H=4 -> 10x, H=7 -> 16.75x, H=10 -> 23.5x).
  const scaledHappyRate =
    safeBonus === 0
      ? critter.eggsPerCycleHappy
      : critter.eggsPerCycleWild > 0 && Math.abs(critter.eggsPerCycleHappy / critter.eggsPerCycleWild - 10) < 0.05
        ? critter.eggsPerCycleWild * (1 + 2.25 * totalHappiness)
        : critter.eggsPerCycleHappy * ((1 + 2.25 * totalHappiness) / 10);

  if (critter.isAquatic) {
    if (tameHappy && aquaticGroomed) return scaledHappyRate;
    if (tameHappy) return critter.eggsPerCycleHappy * 0.45;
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
  /** Surplus eggs/cycle available for excess slaughter / starvation room / bin inactivation / cracking */
  excessEggsPerCycle: number;
  /** Steady-state live critters resident in starvation room (only >0 in hatch_starve mode) */
  starvationLiveCount: number;
  /** Steady-state incubating excess eggs in starvation room (only >0 in hatch_starve mode) */
  starvationEggBufferCount: number;
  /** Steady-state total entities (live + eggs) in starvation room */
  starvationTotalPeakCount: number;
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
  meatMaterialId: 'meat' | 'pacu_fillet' | 'tough_meat';
  meatKgPerCycle: number;
  rawEggKgPerCycle: number;
  eggShellKgPerCycle: number;
  /** Side-by-side comparison yields for Hatch vs Crack/Bin Egg (excess eggs + replacement meat) */
  hatchMeatKgPerCycle: number;
  hatchEggShellKgPerCycle: number;
  crackRawEggKgPerCycle: number;
  crackEggShellKgPerCycle: number;
  /** Discrete startup simulation from 1 egg (0% incubation) -> steady state */
  startup: CritterStartupSimulationResult;
}

export function getCritterEggMassKg(
  critter: Pick<CritterSpec, 'id' | 'eggShellKgPerEgg' | 'eggsPerCycleHappy'>,
): number {
  if (critter.eggsPerCycleHappy <= 0) return 0;
  // Standard ONI rule: hatching drops 50% of egg mass as Egg Shell; cracking splits 50% Raw Egg + 50% Egg Shell.
  // Pokeshell / Oakshell / Sanishell drop molts instead of egg_shell on hatch (eggShellKgPerEgg = 0), while their roe weighs 2 kg when cracked.
  return critter.eggShellKgPerEgg > 0 ? critter.eggShellKgPerEgg * 2 : 2;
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

  const effectiveBonus = tameHappy && (!critter.isAquatic || aquaticGroomed) ? Math.max(0, Math.min(8, happinessBonus || 0)) : 0;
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
  const meatMaterialId: 'meat' | 'pacu_fillet' | 'tough_meat' =
    critter.meatType === 'pacu_fillet'
      ? 'pacu_fillet'
      : critter.meatType === 'tough_meat'
        ? 'tough_meat'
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
  // replacement eggs MUST hatch (yielding dying-adult meat + hatch shell), ONLY excess eggs yield Raw Egg + crack shell!
  const crackRawEggKgPerCycle =
    excessEggsPerCycle > 0 && eggMassKg > 0 ? excessEggsPerCycle * (eggMassKg * 0.5) : 0;
  const crackReplacementMeatKgPerCycle =
    replacementEggsPerCycle > 0 && critter.meatKgPerDeath > 0
      ? replacementEggsPerCycle * critter.meatKgPerDeath
      : 0;
  const crackEggShellKgPerCycle =
    replacementEggsPerCycle * critter.eggShellKgPerEgg + crackRawEggKgPerCycle;

  const isOmeletteMode =
    resolvedMode === 'bin_heat_omelette' || resolvedMode === 'crack_grill_omelette';
  const meatKgPerCycle = isOmeletteMode ? crackReplacementMeatKgPerCycle : hatchMeatKgPerCycle;
  const rawEggKgPerCycle = isOmeletteMode ? crackRawEggKgPerCycle : 0;
  const eggShellKgPerCycle = isOmeletteMode ? crackEggShellKgPerCycle : hatchEggShellKgPerCycle;
  const autoHeatedOmeletteKcalPerCycle =
    resolvedMode === 'bin_heat_omelette' ? rawEggKgPerCycle * 2800 : 0;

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
    starvationPassiveOutput,
    seaquineOvoleneKgPerCycle,
    autoHeatedOmeletteKcalPerCycle,
    tilesPerCritter,
    maxPer96Room,
    totalTilesNeeded,
    roomsNeeded96,
    eggMassKg,
    meatMaterialId,
    meatKgPerCycle,
    rawEggKgPerCycle,
    eggShellKgPerCycle,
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
