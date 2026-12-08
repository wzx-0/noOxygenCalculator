import rawCatalog from '../../shared/catalog.json';
import {
  BuildingRecipe,
  ColonyPreset,
  CritterByproductProcessor,
  CritterLifecycleSpec,
  CritterSpec,
  DlcId,
  DlcInfo,
  EntityEnvironmentSpec,
  FoodRecipe,
  GeyserSpec,
  MaterialItem,
  ProductionModuleTemplate,
  SupportToolInfo,
  WikiSubgraphPreset,
} from '../types/oni';

export interface SharedCatalogPlant {
  id: string;
  type: 'plant';
  name: string;
  enName: string;
  dlc: DlcId;
  category: string;
  unitLabel: string;
  wildOnly?: boolean;
  inputs: Array<{ materialId: string; amountPerCycle: number }>;
  outputs: Array<{ materialId: string; amountPerCycle: number }>;
  note: string;
  iconKey?: string;
  gamePrefabId?: string;
}

export interface SharedCatalogDlcShortcut {
  dlcId: DlcId;
  presetId: string;
  label: string;
  badge: string;
}

export interface SharedCatalogGraphExtraLink {
  source: string;
  target: string;
  ratePerCycle: number;
  materialId: string;
  relation: 'produces' | 'consumes' | 'phase_change' | 'mutates' | 'grazes';
  note: string;
}

export interface SharedCatalogDocument {
  schemaVersion: string;
  plannerVersion: string;
  exportedAt: string;
  dlcs: DlcInfo[];
  supportTools: Record<string, SupportToolInfo>;
  materials: MaterialItem[];
  buildings: BuildingRecipe[];
  critters: CritterSpec[];
  critterLifecycles: Record<string, CritterLifecycleSpec>;
  byproductProcessors: CritterByproductProcessor[];
  foodRecipes: FoodRecipe[];
  colonyPresets: ColonyPreset[];
  plants: SharedCatalogPlant[];
  plantEnvSpecs: Record<string, EntityEnvironmentSpec>;
  critterEnvSpecs: Record<string, EntityEnvironmentSpec>;
  geysers: GeyserSpec[];
  productionModules: ProductionModuleTemplate[];
  wikiSubgraphPresets: WikiSubgraphPreset[];
  dlcRouteShortcuts: SharedCatalogDlcShortcut[];
  graphExtraLinks?: SharedCatalogGraphExtraLink[];
  industrialRev: {
    submodules: string[];
    intentionalNonMassBuildings: string[];
    materials: MaterialItem[];
    buildings: BuildingRecipe[];
    geysers: GeyserSpec[];
    productionModules: ProductionModuleTemplate[];
    vanillaBuildingOverrides: Record<string, Partial<BuildingRecipe>>;
  };
}

/**
 * Single Source of Truth (SSOT) catalog shared identically across:
 * 1. Web SPA (src/)
 * 2. Heybox Mini-Program (heybox-miniapp/)
 * 3. ONI In-Game C# Mod (oni-mod/)
 */
export const SHARED_CATALOG = rawCatalog as unknown as SharedCatalogDocument;
