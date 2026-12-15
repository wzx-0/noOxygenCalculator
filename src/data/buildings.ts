import { BuildingRecipe } from '../types/oni';
import { SHARED_CATALOG } from './sharedCatalog';

export const BUILDINGS: BuildingRecipe[] = SHARED_CATALOG.buildings.map((b) => {
  const inputs = Array.isArray(b.inputs) ? b.inputs : [];
  const outputs = Array.isArray(b.outputs) ? b.outputs : [];
  const construction = Array.isArray(b.construction) ? b.construction : [];
  if (inputs === b.inputs && outputs === b.outputs && construction === b.construction) {
    return b;
  }
  return { ...b, inputs, outputs, construction };
});

export const BUILDING_MAP: Record<string, BuildingRecipe> = Object.fromEntries(
  BUILDINGS.map((b) => [b.id, b]),
);
