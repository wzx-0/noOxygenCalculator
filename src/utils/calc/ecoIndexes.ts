import { WIKI_PLANTS, WIKI_PLANT_MAP, type EcoConverterSpec } from '../../data/plants';
import type { CritterSpec, DlcId } from '../../types/oni';

export interface PlantOutputCandidate {
  plant: EcoConverterSpec;
  amountPerCycle: number;
}

export interface CritterFeedCandidate {
  critterId: string;
  critterName: string;
  dietId: string;
  amountPerCycle: number;
  dlc: DlcId;
  isAquatic: boolean;
  isLiveGrazing?: boolean;
  domesticPerCritter?: number;
  wildPerCritter?: number;
}

export interface CritterLivePlantCandidate extends CritterFeedCandidate {
  isLiveGrazing: true;
  domesticPerCritter: number;
  wildPerCritter: number;
}

const shortEntityName = (name: string): string => name.split('(')[0].trim();

/**
 * Resolve a critter diet's livePlant specification to its canonical EcoConverterSpec in WIKI_PLANTS.
 */
export function resolveLivePlantSpec(
  lp?: { plantId?: string; plantName: string; enPlantName: string },
): EcoConverterSpec | undefined {
  if (!lp) return undefined;
  if (lp.plantId && WIKI_PLANT_MAP[lp.plantId]) return WIKI_PLANT_MAP[lp.plantId];
  const enLower = lp.enPlantName.toLowerCase();
  return WIKI_PLANTS.find((p) => {
    const pClean = shortEntityName(p.name);
    return (
      p.name.includes(lp.plantName) ||
      lp.plantName.includes(pClean) ||
      p.enName.toLowerCase().includes(enLower)
    );
  });
}

/**
 * Index plants by their output materialId (sorted descending by output rate)
 * for automatic Critter -> Plant pairing & balancing.
 */
export function buildPlantsByOutputMaterial(
  plants: EcoConverterSpec[],
): Map<string, PlantOutputCandidate[]> {
  const map = new Map<string, PlantOutputCandidate[]>();
  for (const p of plants) {
    for (const out of p.outputs) {
      if (out.amountPerCycle <= 0) continue;
      const list = map.get(out.materialId) || [];
      list.push({ plant: p, amountPerCycle: out.amountPerCycle });
      map.set(out.materialId, list);
    }
  }
  for (const list of map.values()) {
    list.sort((a, b) => b.amountPerCycle - a.amountPerCycle);
  }
  return map;
}

/**
 * Index critters by the solid/liquid/gas feed materialId they consume
 * (for reverse Plant -> Critter capacity hints).
 */
export function buildCrittersByFeedMaterial(
  critters: CritterSpec[],
  enabledDlcs?: DlcId[],
): Map<string, CritterFeedCandidate[]> {
  const map = new Map<string, CritterFeedCandidate[]>();
  for (const c of critters) {
    for (const d of c.diets) {
      if (d.dlc && enabledDlcs && !enabledDlcs.includes(d.dlc)) continue;
      if (!d.input || d.input.amountPerCycle <= 0) continue;
      const list = map.get(d.input.materialId) || [];
      list.push({
        critterId: c.id,
        critterName: shortEntityName(c.name),
        dietId: d.id,
        amountPerCycle: d.input.amountPerCycle,
        dlc: c.dlc,
        isAquatic: c.isAquatic,
      });
      map.set(d.input.materialId, list);
    }
  }
  return map;
}

/**
 * Index critters by the live plantId they graze directly (e.g. Drecko -> Balm Lily / Pincha / Mealwood).
 */
export function buildCrittersByLivePlantId(
  critters: CritterSpec[],
  enabledDlcs?: DlcId[],
): Map<string, CritterLivePlantCandidate[]> {
  const map = new Map<string, CritterLivePlantCandidate[]>();
  for (const c of critters) {
    for (const d of c.diets) {
      if (d.dlc && enabledDlcs && !enabledDlcs.includes(d.dlc)) continue;
      if (!d.livePlant || d.livePlant.domesticPerCritter <= 0) continue;
      const ps = resolveLivePlantSpec(d.livePlant);
      if (!ps) continue;
      const list = map.get(ps.id) || [];
      list.push({
        critterId: c.id,
        critterName: shortEntityName(c.name),
        dietId: d.id,
        amountPerCycle: d.livePlant.domesticPerCritter,
        dlc: c.dlc,
        isAquatic: c.isAquatic,
        isLiveGrazing: true,
        domesticPerCritter: d.livePlant.domesticPerCritter,
        wildPerCritter: d.livePlant.wildPerCritter,
      });
      map.set(ps.id, list);
    }
  }
  return map;
}
