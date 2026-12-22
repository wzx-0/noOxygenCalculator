import { PlantEntry, RanchEntry } from '../types/oni';

export interface MergeDraftResult {
  nextRanches: RanchEntry[];
  nextPlants: PlantEntry[];
  ranchesAdded: number;
  ranchesUpdated: number;
  plantsAdded: number;
  plantsUpdated: number;
}

/**
 * Deep-clone ranch entries with fresh instanceIds so draft workspace and colony ledger never alias.
 */
export function cloneRanchesForDraft(src: RanchEntry[], idPrefix = 'draft-rn'): RanchEntry[] {
  const ts = Date.now();
  return src.map((r, idx) => ({
    ...r,
    instanceId: `${idPrefix}-${ts}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    processingOptions: r.processingOptions ? { ...r.processingOptions } : undefined,
    extraDiets: r.extraDiets ? r.extraDiets.map((ex) => ({ ...ex })) : undefined,
  }));
}

/**
 * Deep-clone plant entries with fresh instanceIds so draft workspace and colony ledger never alias.
 */
export function clonePlantsForDraft(src: PlantEntry[], idPrefix = 'draft-pl'): PlantEntry[] {
  const ts = Date.now();
  return src.map((p, idx) => ({
    ...p,
    instanceId: `${idPrefix}-${ts}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
  }));
}

/**
 * Deduplicating merge matching C# Mod `UserModuleStore.MergeRanches` & `MergePlants`:
 * - Ranches match by `(critterId, tameHappy, dietId)` (case-insensitive)
 * - Plants match by `(plantId, wild, flowerPot)` (case-insensitive)
 * Existing ledger entries not present in draft are preserved untouched.
 */
export function mergeDraftIntoColonyLedger(
  ledgerRanches: RanchEntry[],
  ledgerPlants: PlantEntry[],
  draftRanches: RanchEntry[],
  draftPlants: PlantEntry[],
): MergeDraftResult {
  const ts = Date.now();
  const nextRanches = ledgerRanches.map((r) => ({
    ...r,
    processingOptions: r.processingOptions ? { ...r.processingOptions } : undefined,
    extraDiets: r.extraDiets ? r.extraDiets.map((ex) => ({ ...ex })) : undefined,
  }));
  const nextPlants = ledgerPlants.map((p) => ({ ...p }));

  let ranchesAdded = 0;
  let ranchesUpdated = 0;

  for (let i = 0; i < draftRanches.length; i++) {
    const inc = draftRanches[i];
    if (!inc || !inc.critterId || inc.count <= 0) continue;

    const incCritter = inc.critterId.toLowerCase();
    const incDiet = (inc.dietId || '').toLowerCase();

    const existing = nextRanches.find((x) => {
      if (x.critterId.toLowerCase() !== incCritter) return false;
      if (Boolean(x.tameHappy) !== Boolean(inc.tameHappy)) return false;
      const xDiet = (x.dietId || '').toLowerCase();
      return !incDiet || !xDiet || xDiet === incDiet;
    });

    if (existing) {
      existing.count = inc.count;
      if (inc.dietId) existing.dietId = inc.dietId;
      existing.aquaticGroomed = inc.aquaticGroomed;
      existing.plantMode = inc.plantMode ?? existing.plantMode;
      existing.eggMode = inc.eggMode ?? existing.eggMode;
      existing.incubationBoost = inc.incubationBoost ?? existing.incubationBoost;
      existing.seaquineMilkMode = inc.seaquineMilkMode ?? existing.seaquineMilkMode;
      existing.happinessBonus = inc.happinessBonus ?? existing.happinessBonus;
      existing.preferredPreyCritterId = inc.preferredPreyCritterId ?? existing.preferredPreyCritterId;
      if (inc.extraDiets !== undefined) {
        existing.extraDiets = inc.extraDiets.map((ex) => ({ ...ex }));
      }
      if (inc.processingOptions) {
        existing.processingOptions = { ...inc.processingOptions };
      }
      ranchesUpdated++;
    } else {
      nextRanches.push({
        ...inc,
        instanceId: `rn-imp-${ts}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        processingOptions: inc.processingOptions ? { ...inc.processingOptions } : undefined,
        extraDiets: inc.extraDiets ? inc.extraDiets.map((ex) => ({ ...ex })) : undefined,
      });
      ranchesAdded++;
    }
  }

  let plantsAdded = 0;
  let plantsUpdated = 0;

  for (let i = 0; i < draftPlants.length; i++) {
    const inc = draftPlants[i];
    if (!inc || !inc.plantId || inc.count <= 0) continue;

    const incPlant = inc.plantId.toLowerCase();
    const incPot = Boolean(inc.flowerPot);
    const incMut = inc.mutation && inc.mutation !== 'original' ? inc.mutation : 'original';

    const existing = nextPlants.find(
      (x) =>
        x.plantId.toLowerCase() === incPlant &&
        Boolean(x.wild) === Boolean(inc.wild) &&
        Boolean(x.flowerPot) === incPot &&
        (x.mutation && x.mutation !== 'original' ? x.mutation : 'original') === incMut,
    );

    if (existing) {
      existing.count = inc.count;
      existing.critterBoost = inc.critterBoost ?? existing.critterBoost;
      existing.farmerTouch = inc.farmerTouch ?? existing.farmerTouch;
      existing.mutation = incMut === 'original' ? undefined : incMut;
      existing.preferredPreyCritterId = inc.preferredPreyCritterId ?? existing.preferredPreyCritterId;
      plantsUpdated++;
    } else {
      nextPlants.push({
        ...inc,
        mutation: incMut === 'original' ? undefined : incMut,
        instanceId: `pl-imp-${ts}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      });
      plantsAdded++;
    }
  }

  return {
    nextRanches,
    nextPlants,
    ranchesAdded,
    ranchesUpdated,
    plantsAdded,
    plantsUpdated,
  };
}
