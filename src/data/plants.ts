import { DlcId } from '../types/oni';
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
  inputs: Array<{ materialId: string; amountPerCycle: number }>;
  outputs: Array<{ materialId: string; amountPerCycle: number }>;
  note: string;
  iconKey?: string;
  gamePrefabId?: string;
}

export const WIKI_PLANTS: EcoConverterSpec[] = SHARED_CATALOG.plants;

export const WIKI_PLANT_MAP: Record<string, EcoConverterSpec> = Object.fromEntries(
  WIKI_PLANTS.map((p) => [p.id, p]),
);
