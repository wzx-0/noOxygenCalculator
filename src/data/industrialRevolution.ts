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

const RAW_IR_BUILDINGS: BuildingRecipe[] = SHARED_CATALOG.industrialRev.buildings;

const IR_GROUP_CONSTRUCTION_FALLBACK = new Map<string, BuildingRecipe['construction']>();
for (const b of RAW_IR_BUILDINGS) {
  if (Array.isArray(b.construction) && b.construction.length > 0) {
    if (b.machineGroup && !IR_GROUP_CONSTRUCTION_FALLBACK.has(b.machineGroup)) {
      IR_GROUP_CONSTRUCTION_FALLBACK.set(b.machineGroup, b.construction);
    }
    if (!IR_GROUP_CONSTRUCTION_FALLBACK.has(b.id)) {
      IR_GROUP_CONSTRUCTION_FALLBACK.set(b.id, b.construction);
    }
  }
}

export const IR_BUILDINGS: BuildingRecipe[] = RAW_IR_BUILDINGS.map((b) => {
  const construction = Array.isArray(b.construction)
    ? b.construction
    : (b.machineGroup ? IR_GROUP_CONSTRUCTION_FALLBACK.get(b.machineGroup) : undefined) ?? [];
  const inputs = Array.isArray(b.inputs) ? b.inputs : [];
  const outputs = Array.isArray(b.outputs) ? b.outputs : [];
  if (construction === b.construction && inputs === b.inputs && outputs === b.outputs) {
    return b;
  }
  return {
    ...b,
    inputs,
    outputs,
    construction,
  };
});

export const IR_GEYSERS: GeyserSpec[] = SHARED_CATALOG.industrialRev.geysers;

export const IR_PRESET_MODULES: ProductionModuleTemplate[] =
  SHARED_CATALOG.industrialRev.productionModules;

export const IR_INTENTIONAL_NON_MASS_BUILDINGS: string[] =
  SHARED_CATALOG.industrialRev.intentionalNonMassBuildings;
