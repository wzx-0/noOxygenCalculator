import rawCoreCatalog from '../../shared/runtime/core-catalog.json';
import type {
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
  LivePreySpec,
  MaterialItem,
  PlantMutationSpec,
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
  growthCycles?: number;
  mutatable?: boolean;
  inputs: Array<{ materialId: string; amountPerCycle: number }>;
  outputs: Array<{ materialId: string; amountPerCycle: number }>;
  livePrey?: LivePreySpec;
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

export interface RawMachineGroup {
  groupId: string;
  machineName: string;
  buildingIds: string[];
}

export interface FoodEnergySpec {
  /** kcal per 1 material unit (1 for food_kcal, kcal/kg for meat/egg/fillet, kcal/份 for crops) */
  kcalPerUnit: number;
  unitLabel: string;
  isCookedEnergy?: boolean;
  basisLabel: string;
}

export interface GraphPackDocument {
  schemaVersion: string;
  wikiSubgraphPresets: WikiSubgraphPreset[];
  dlcRouteShortcuts: SharedCatalogDlcShortcut[];
  graphExtraLinks: SharedCatalogGraphExtraLink[];
}

/**
 * Generic pluggable Content Pack contract (supports Industrial Revolution, future official DLCs,
 * and community / user-defined mod packs).
 */
export interface ContentPackDocument {
  schemaVersion: string;
  packId: string;
  displayName: string;
  requiresDlcs?: DlcId[];
  submodules?: string[];
  intentionalNonMassBuildings?: string[];
  materials: MaterialItem[];
  buildings: BuildingRecipe[];
  geysers?: GeyserSpec[];
  productionModules?: ProductionModuleTemplate[];
  vanillaBuildingOverrides?: Record<string, Partial<BuildingRecipe>>;
  preferredProducerOverrides?: Record<string, string>;
  nonConservationWhitelist?: string[];
  machineGroups?: RawMachineGroup[];
}

export interface SharedCoreCatalogDocument {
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
  plantMutations?: PlantMutationSpec[];
  plantEnvSpecs: Record<string, EntityEnvironmentSpec>;
  critterEnvSpecs: Record<string, EntityEnvironmentSpec>;
  geysers: GeyserSpec[];
  productionModules: ProductionModuleTemplate[];
  machineGroups?: RawMachineGroup[];
  foodEnergyByMaterial?: Record<string, FoodEnergySpec>;
  preferredProducers?: Record<string, string>;
  naturalLeafMaterials?: string[];
}

/**
 * Core Single Source of Truth (SSOT) catalog loaded synchronously on startup.
 * Heavy optional packs (WikiGraph presets, Industrial Revolution & future Mod ContentPacks)
 * are split into dedicated lazy chunks under shared/runtime/.
 */
export const SHARED_CATALOG = rawCoreCatalog as unknown as SharedCoreCatalogDocument;
