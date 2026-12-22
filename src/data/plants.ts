import { DlcId, LivePreySpec, PlantMutationId, PlantMutationSpec } from '../types/oni';
import { SHARED_CATALOG } from './sharedCatalog';

export interface EcoConverterSpec {
  id: string;
  type: 'plant';
  name: string;
  enName: string;
  dlc: DlcId;
  category: string;
  unitLabel: string;
  wildOnly?: boolean;
  growthCycles?: number;
  mutatable?: boolean;
  inputs: Array<{ materialId: string; amountPerCycle: number }>;
  outputs: Array<{ materialId: string; amountPerCycle: number }>;
  livePrey?: LivePreySpec;
  note: string;
  iconKey?: string;
  gamePrefabId?: string;
}

export const WIKI_PLANTS: EcoConverterSpec[] = SHARED_CATALOG.plants;

export const WIKI_PLANT_MAP: Record<string, EcoConverterSpec> = Object.fromEntries(
  WIKI_PLANTS.map((p) => [p.id, p]),
);

const FALLBACK_ORIGINAL_MUTATION: PlantMutationSpec = {
  id: 'original',
  name: '普通',
  enName: 'Original',
  shortSummary: '原版标准植株',
  maturityMaxMod: 0,
  yieldAmountMod: 0,
  fertilizerUsageMod: 0,
  tempRangeMod: 0,
  minRadiationRads: 0,
  harvestTimeMod: 0,
  decorBonus: 0,
  selfHarvestOnGrown: false,
  note: '标准未变异植株，收获时正常掉落种子。',
};

export const PLANT_MUTATIONS: PlantMutationSpec[] =
  SHARED_CATALOG.plantMutations && SHARED_CATALOG.plantMutations.length > 0
    ? SHARED_CATALOG.plantMutations
    : [FALLBACK_ORIGINAL_MUTATION];

export const PLANT_MUTATION_MAP: Record<PlantMutationId, PlantMutationSpec> = Object.fromEntries(
  PLANT_MUTATIONS.map((m) => [m.id, m]),
) as Record<PlantMutationId, PlantMutationSpec>;

/** All 10 official Spaced Out! mutated plant strains (excluding 'original') */
export const MUTATED_PLANT_OPTIONS: PlantMutationSpec[] = PLANT_MUTATIONS.filter(
  (m) => m.id !== 'original',
);

export function getPlantMutationSpec(mutationId?: PlantMutationId | string): PlantMutationSpec {
  if (!mutationId || mutationId === 'original') {
    return PLANT_MUTATION_MAP.original || FALLBACK_ORIGINAL_MUTATION;
  }
  return (
    PLANT_MUTATION_MAP[mutationId as PlantMutationId] ||
    PLANT_MUTATION_MAP.original ||
    FALLBACK_ORIGINAL_MUTATION
  );
}
