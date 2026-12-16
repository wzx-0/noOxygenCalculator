import type {
  BuildingRecipe,
  GeyserSpec,
  MaterialItem,
  ProductionModuleTemplate,
} from '../types/oni';
import {
  ensureContentPackLoaded,
  getLoadedContentPack,
  isContentPackLoaded,
  subscribeContentPacks,
} from './contentPackRegistry';

export type IrSubmodule = string;

/**
 * Live-updated mutable references backed by ContentPackRegistry.
 * Remain empty until 'industrial_rev' pack is lazily loaded, avoiding 251KB startup overhead.
 */
export const IR_SUBMODULES: string[] = [];
export const IR_MATERIALS: MaterialItem[] = [];
export const IR_BUILDINGS: BuildingRecipe[] = [];
export const IR_GEYSERS: GeyserSpec[] = [];
export const IR_PRESET_MODULES: ProductionModuleTemplate[] = [];
export const IR_INTENTIONAL_NON_MASS_BUILDINGS: string[] = [];
export const IR_VANILLA_BUILDING_OVERRIDES: Record<string, Partial<BuildingRecipe>> = {};
export const IR_PREFERRED_PRODUCER_OVERRIDES: Record<string, string> = {};

function syncIrArraysFromRegistry() {
  const pack = getLoadedContentPack('industrial_rev');
  IR_SUBMODULES.length = 0;
  IR_MATERIALS.length = 0;
  IR_BUILDINGS.length = 0;
  IR_GEYSERS.length = 0;
  IR_PRESET_MODULES.length = 0;
  IR_INTENTIONAL_NON_MASS_BUILDINGS.length = 0;
  for (const k of Object.keys(IR_VANILLA_BUILDING_OVERRIDES)) {
    delete IR_VANILLA_BUILDING_OVERRIDES[k];
  }
  for (const k of Object.keys(IR_PREFERRED_PRODUCER_OVERRIDES)) {
    delete IR_PREFERRED_PRODUCER_OVERRIDES[k];
  }

  if (!pack) return;
  IR_SUBMODULES.push(...(pack.submodules || []));
  IR_MATERIALS.push(...pack.materials);
  IR_BUILDINGS.push(...pack.buildings);
  IR_GEYSERS.push(...(pack.geysers || []));
  IR_PRESET_MODULES.push(...(pack.productionModules || []));
  IR_INTENTIONAL_NON_MASS_BUILDINGS.push(...(pack.intentionalNonMassBuildings || []));
  Object.assign(IR_VANILLA_BUILDING_OVERRIDES, pack.vanillaBuildingOverrides || {});
  Object.assign(IR_PREFERRED_PRODUCER_OVERRIDES, pack.preferredProducerOverrides || {});
}

subscribeContentPacks(syncIrArraysFromRegistry);
syncIrArraysFromRegistry();

export function isIndustrialRevPackLoaded(): boolean {
  return isContentPackLoaded('industrial_rev');
}

export async function ensureIndustrialRevLoaded(): Promise<boolean> {
  const pack = await ensureContentPackLoaded('industrial_rev');
  return Boolean(pack);
}
