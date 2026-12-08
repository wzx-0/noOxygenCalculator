import {
  BuildingRecipe,
  GeyserSpec,
  MaterialItem,
  ProductionModuleTemplate,
} from '../types/oni';
import { SHARED_CATALOG } from './sharedCatalog';

export const IR_SUBMODULES = SHARED_CATALOG.industrialRev.submodules;

export type IrSubmodule = string;

export const IR_MATERIALS: MaterialItem[] = SHARED_CATALOG.industrialRev.materials;

export const IR_VANILLA_BUILDING_OVERRIDES: Record<string, Partial<BuildingRecipe>> =
  SHARED_CATALOG.industrialRev.vanillaBuildingOverrides;

export const IR_BUILDINGS: BuildingRecipe[] = SHARED_CATALOG.industrialRev.buildings;

export const IR_GEYSERS: GeyserSpec[] = SHARED_CATALOG.industrialRev.geysers;

export const IR_PRESET_MODULES: ProductionModuleTemplate[] =
  SHARED_CATALOG.industrialRev.productionModules;

export const IR_INTENTIONAL_NON_MASS_BUILDINGS: string[] =
  SHARED_CATALOG.industrialRev.intentionalNonMassBuildings;
