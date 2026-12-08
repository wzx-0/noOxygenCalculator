import {
  CritterByproductProcessor,
  CritterSpec,
  FoodRecipe,
} from '../types/oni';
import { SHARED_CATALOG } from './sharedCatalog';

export const CRITTERS: CritterSpec[] = SHARED_CATALOG.critters;

export const CRITTER_MAP: Record<string, CritterSpec> = Object.fromEntries(
  CRITTERS.map((c) => [c.id, c]),
);

export const FOOD_RECIPES: FoodRecipe[] = SHARED_CATALOG.foodRecipes;

export const CRITTER_BYPRODUCT_PROCESSORS: CritterByproductProcessor[] =
  SHARED_CATALOG.byproductProcessors;

export const BYPRODUCT_PROCESSOR_MAP: Record<string, CritterByproductProcessor> =
  Object.fromEntries(CRITTER_BYPRODUCT_PROCESSORS.map((p) => [p.id, p]));

export const BYPRODUCT_PROCESSORS_BY_INPUT: Record<string, CritterByproductProcessor[]> =
  CRITTER_BYPRODUCT_PROCESSORS.reduce<Record<string, CritterByproductProcessor[]>>((acc, p) => {
    if (!acc[p.inputMaterialId]) acc[p.inputMaterialId] = [];
    acc[p.inputMaterialId].push(p);
    return acc;
  }, {});
