import { BuildingRecipe } from '../types/oni';
import { SHARED_CATALOG } from './sharedCatalog';

export const BUILDINGS: BuildingRecipe[] = SHARED_CATALOG.buildings;

export const BUILDING_MAP: Record<string, BuildingRecipe> = Object.fromEntries(
  BUILDINGS.map((b) => [b.id, b]),
);
